-- ============================================================================
-- VELOURA LUXURY - Forward Security, RLS, Storage & DPDP Hardening Migration
-- ============================================================================

-- 1. Lock down public.coupons SELECT RLS to admins only (prevents promo enumeration)
DROP POLICY IF EXISTS "Public can view active coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admins can view coupons" ON public.coupons;
CREATE POLICY "Admins can view coupons"
  ON public.coupons FOR SELECT
  USING ((SELECT private.is_admin()));

-- 2. Lock down public.reviews INSERT RLS (prevent anon PostgREST bypass & auto-approval)
ALTER TABLE public.reviews
  ALTER COLUMN is_approved SET DEFAULT FALSE;

DROP POLICY IF EXISTS "Authenticated users can create reviews" ON public.reviews;
DROP POLICY IF EXISTS "Authenticated users can submit pending reviews" ON public.reviews;
CREATE POLICY "Authenticated users can submit pending reviews"
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND is_approved = FALSE);

-- 3. Drop unrestricted anonymous INSERT storage policy on payment-proofs
DROP POLICY IF EXISTS "Users can upload payment proofs" ON storage.objects;

-- 4. Add order stock-restoration tracking and DPDP consent/unsubscribe columns
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS stock_restored BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS dpdp_consent_at TIMESTAMPTZ;

ALTER TABLE public.newsletter_subscribers
  ADD COLUMN IF NOT EXISTS unsubscribed_at TIMESTAMPTZ;

-- 5. Scrub old personal default placeholders if still unchanged
UPDATE public.store_settings
SET
  upi_id = 'veloura@upi',
  whatsapp_number = '919000000000',
  support_email = 'concierge@velouraluxury.com',
  support_phone = '+91 90000-00000',
  updated_at = NOW()
WHERE id = 1
  AND upi_id = '7977036308@fam';

-- 6. Harden public.create_secure_order RPC and restrict execution to service_role only
CREATE OR REPLACE FUNCTION public.create_secure_order(
  p_user_id UUID,
  p_items JSONB,
  p_shipping JSONB,
  p_coupon_code TEXT DEFAULT NULL,
  p_payment_proof_url TEXT DEFAULT NULL,
  p_customer_email TEXT DEFAULT NULL
)
RETURNS TABLE(order_id UUID, order_number TEXT, total_amount NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item JSONB;
  v_product RECORD;
  v_qty INTEGER;
  v_subtotal NUMERIC := 0;
  v_discount NUMERIC := 0;
  v_shipping_fee NUMERIC := 0;
  v_total NUMERIC := 0;
  v_threshold NUMERIC := 999;
  v_base_shipping NUMERIC := 79;
  v_coupon RECORD;
  v_validated_items JSONB := '[]'::jsonb;
  v_order_id UUID;
  v_order_number TEXT;
BEGIN
  IF p_user_id IS NOT NULL AND (SELECT auth.uid()) IS NOT NULL AND p_user_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Unauthorized user mismatch';
  END IF;

  IF p_payment_proof_url IS NOT NULL AND length(p_payment_proof_url) > 0 AND p_payment_proof_url !~ '^proofs/[0-9a-f-]+\.(jpg|png|webp)$' THEN
    RAISE EXCEPTION 'Invalid payment proof reference';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must include at least one item';
  END IF;

  SELECT free_shipping_threshold, shipping_fee
    INTO v_threshold, v_base_shipping
  FROM public.store_settings
  WHERE id = 1;

  v_threshold := COALESCE(v_threshold, 999);
  v_base_shipping := COALESCE(v_base_shipping, 79);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
    IF v_qty <= 0 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT id, name, price, stock, image, is_active
      INTO v_product
    FROM public.products
    WHERE id = (v_item->>'id')::UUID
    FOR UPDATE;

    IF NOT FOUND OR v_product.is_active IS FALSE THEN
      RAISE EXCEPTION 'Product not available: %', v_item->>'id';
    END IF;

    IF v_product.stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for %', v_product.name;
    END IF;

    UPDATE public.products
      SET stock = stock - v_qty, updated_at = NOW()
    WHERE id = v_product.id;

    v_subtotal := v_subtotal + (v_product.price * v_qty);
    v_validated_items := v_validated_items || jsonb_build_object(
      'id', v_product.id,
      'name', v_product.name,
      'price', v_product.price,
      'quantity', v_qty,
      'image', COALESCE(v_product.image, '')
    );
  END LOOP;

  IF p_coupon_code IS NOT NULL AND length(trim(p_coupon_code)) > 0 THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE upper(code) = upper(trim(p_coupon_code))
      AND is_active = TRUE
      AND (expires_at IS NULL OR expires_at > NOW())
      AND (usage_limit IS NULL OR used_count < usage_limit)
    FOR UPDATE;

    IF FOUND AND v_subtotal >= v_coupon.min_order_amount THEN
      IF v_coupon.discount_type = 'percent' THEN
        v_discount := ROUND((v_subtotal * v_coupon.discount_value) / 100.0, 2);
        IF v_coupon.max_discount IS NOT NULL AND v_discount > v_coupon.max_discount THEN
          v_discount := v_coupon.max_discount;
        END IF;
      ELSE
        v_discount := LEAST(v_subtotal, v_coupon.discount_value);
      END IF;

      UPDATE public.coupons
        SET used_count = used_count + 1
      WHERE id = v_coupon.id;
    END IF;
  END IF;

  IF (v_subtotal - v_discount) < v_threshold THEN
    v_shipping_fee := v_base_shipping;
  ELSE
    v_shipping_fee := 0;
  END IF;

  v_total := GREATEST(0, (v_subtotal - v_discount) + v_shipping_fee);
  v_order_number := 'VLR-' || to_char(NOW(), 'YYMMDD') || '-' || upper(substr(replace(uuid_generate_v4()::text, '-', ''), 1, 5));

  INSERT INTO public.orders (
    user_id, order_number, status, total, subtotal, discount_amount, shipping_fee,
    coupon_code, payment_status, payment_proof_url, items, shipping_details, customer_email, dpdp_consent_at
  )
  VALUES (
    p_user_id, v_order_number, 'Pending Verification', v_total, v_subtotal, v_discount, v_shipping_fee,
    NULLIF(upper(trim(COALESCE(p_coupon_code, ''))), ''),
    CASE WHEN p_payment_proof_url IS NOT NULL AND length(p_payment_proof_url) > 0 THEN 'Pending Review' ELSE 'Unpaid' END,
    p_payment_proof_url,
    v_validated_items,
    p_shipping,
    p_customer_email,
    NOW()
  )
  RETURNING id INTO v_order_id;

  RETURN QUERY SELECT v_order_id, v_order_number, v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.create_secure_order(UUID, JSONB, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_secure_order(UUID, JSONB, JSONB, TEXT, TEXT, TEXT) TO service_role;

-- 7. Atomic stock restoration RPC for order cancellations (service_role only)
CREATE OR REPLACE FUNCTION public.restore_order_stock(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order RECORD;
  v_item JSONB;
  v_qty INTEGER;
  v_pid UUID;
BEGIN
  SELECT id, items, stock_restored
    INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.stock_restored IS TRUE THEN
    RETURN FALSE;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(v_order.items, '[]'::jsonb))
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
    IF v_qty > 0 THEN
      BEGIN
        v_pid := (v_item->>'id')::UUID;
        UPDATE public.products
          SET stock = stock + v_qty, updated_at = NOW()
        WHERE id = v_pid;
      EXCEPTION WHEN invalid_text_representation THEN
        -- Ignore non-UUID legacy item ids safely
        NULL;
      END;
    END IF;
  END LOOP;

  UPDATE public.orders
    SET stock_restored = TRUE, updated_at = NOW()
  WHERE id = p_order_id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.restore_order_stock(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_order_stock(UUID) TO service_role;
