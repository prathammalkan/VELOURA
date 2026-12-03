-- ============================================================================
-- VELOURA LUXURY - Hardened Security, E-Commerce & Full Admin Upgrade Migration
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Private schema for SECURITY DEFINER helpers (unexposed to PostgREST Data API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

-- 2. Extend public.users securely
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS address JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Private admin check helper (avoids recursive RLS & prevents exposed security definer)
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = (SELECT auth.uid())
      AND is_admin = TRUE
      AND is_active = TRUE
  );
$$;

-- Trigger to auto-create public.users on auth signup with strict is_admin = false
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, is_admin, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    FALSE,
    TRUE
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- Enable strict RLS on public.users
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile or admins view all" ON public.users;
CREATE POLICY "Users can view own profile or admins view all"
  ON public.users FOR SELECT
  USING ((SELECT auth.uid()) = id OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Users can insert own non-admin profile" ON public.users;
CREATE POLICY "Users can insert own non-admin profile"
  ON public.users FOR INSERT
  WITH CHECK (
    (SELECT auth.uid()) = id
    AND is_admin = FALSE
    AND is_active = TRUE
  );

DROP POLICY IF EXISTS "Users can update own safe fields" ON public.users;
CREATE POLICY "Users can update own safe fields"
  ON public.users FOR UPDATE
  USING ((SELECT auth.uid()) = id)
  WITH CHECK (
    (SELECT auth.uid()) = id
    AND is_admin = (SELECT u.is_admin FROM public.users u WHERE u.id = (SELECT auth.uid()))
    AND is_active = (SELECT u.is_active FROM public.users u WHERE u.id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Admins can manage all users" ON public.users;
CREATE POLICY "Admins can manage all users"
  ON public.users FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- 3. Categories Table
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active categories" ON public.categories;
CREATE POLICY "Public can view active categories"
  ON public.categories FOR SELECT
  USING (is_active = TRUE OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can manage categories" ON public.categories;
CREATE POLICY "Admins can manage categories"
  ON public.categories FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

INSERT INTO public.categories (name, slug, description, display_order)
VALUES
  ('Necklaces', 'necklaces', 'Delicate chains, pendants, and statement collars.', 1),
  ('Earrings', 'earrings', 'Sculpted drops, pearls, and everyday hoops.', 2),
  ('Bracelets', 'bracelets', 'Hand-finished tennis bracelets and gold cuffs.', 3),
  ('Rings', 'rings', 'Eternity bands, solitaires, and stackable rings.', 4)
ON CONFLICT (name) DO NOTHING;

-- 4. Upgrade Products Table & RLS
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS sku TEXT,
  ADD COLUMN IF NOT EXISTS stock INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS material TEXT DEFAULT '18k Gold Plated Brass',
  ADD COLUMN IF NOT EXISTS weight TEXT DEFAULT '12g',
  ADD COLUMN IF NOT EXISTS dimensions TEXT DEFAULT 'Standard Fit',
  ADD COLUMN IF NOT EXISTS compare_at_price NUMERIC,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view products" ON public.products;
CREATE POLICY "Public can view products"
  ON public.products FOR SELECT
  USING (is_active = TRUE OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can manage products" ON public.products;
CREATE POLICY "Admins can manage products"
  ON public.products FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_products_active ON public.products (is_active);

-- 5. Coupons / Promo Codes Table
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value NUMERIC NOT NULL CHECK (discount_value > 0),
  min_order_amount NUMERIC NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount NUMERIC CHECK (max_discount IS NULL OR max_discount >= 0),
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admins can view coupons" ON public.coupons;
CREATE POLICY "Admins can view coupons"
  ON public.coupons FOR SELECT
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can manage coupons" ON public.coupons;
CREATE POLICY "Admins can manage coupons"
  ON public.coupons FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

INSERT INTO public.coupons (code, description, discount_type, discount_value, min_order_amount, is_active)
VALUES ('VELOURA10', 'Welcome luxury privilege — 10% off your order', 'percent', 10, 499, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 6. Upgrade Orders Table & Eliminate Guest-Order Data Leak RLS Bug
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_number TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS shipping_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_proof_url TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'UPI',
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_fee NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT,
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS stock_restored BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS dpdp_consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- CRITICAL FIX: Removed `OR user_id IS NULL` which previously exposed all guest orders to anonymous queries
DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
CREATE POLICY "Users can view own orders"
  ON public.orders FOR SELECT
  USING ((SELECT auth.uid()) = user_id OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;
CREATE POLICY "Users can insert own orders"
  ON public.orders FOR INSERT
  WITH CHECK (
    (
      ((SELECT auth.uid()) IS NOT NULL AND (SELECT auth.uid()) = user_id)
      OR ((SELECT auth.uid()) IS NULL AND user_id IS NULL)
    )
    AND status = 'Pending Verification'
    AND total >= 0
  );

DROP POLICY IF EXISTS "Admins can update orders" ON public.orders;
CREATE POLICY "Admins can update orders"
  ON public.orders FOR UPDATE
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
CREATE POLICY "Admins can delete orders"
  ON public.orders FOR DELETE
  USING ((SELECT private.is_admin()));

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);

-- 7. Reviews Table
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT DEFAULT '',
  comment TEXT NOT NULL,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view approved reviews" ON public.reviews;
CREATE POLICY "Public can view approved reviews"
  ON public.reviews FOR SELECT
  USING (is_approved = TRUE OR (SELECT auth.uid()) = user_id OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Authenticated users can create reviews" ON public.reviews;
CREATE POLICY "Authenticated users can create reviews"
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND is_approved = FALSE);

DROP POLICY IF EXISTS "Admins can manage reviews" ON public.reviews;
CREATE POLICY "Admins can manage reviews"
  ON public.reviews FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON public.reviews (product_id);

-- 8. Newsletter Subscribers Table
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed', 'unsubscribed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can subscribe to newsletter" ON public.newsletter_subscribers;
CREATE POLICY "Anyone can subscribe to newsletter"
  ON public.newsletter_subscribers FOR INSERT
  WITH CHECK (status = 'subscribed');

DROP POLICY IF EXISTS "Admins can manage subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Admins can manage subscribers"
  ON public.newsletter_subscribers FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- 9. Store Settings Table (Singleton Row)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'Veloura Luxury',
  announcement_text TEXT NOT NULL DEFAULT 'Free Shipping on all orders above ₹999 | Use code VELOURA10 for 10% off',
  upi_id TEXT NOT NULL DEFAULT 'veloura@upi',
  whatsapp_number TEXT NOT NULL DEFAULT '919000000000',
  support_email TEXT NOT NULL DEFAULT 'concierge@velouraluxury.com',
  support_phone TEXT NOT NULL DEFAULT '+91 90000-00000',
  gpay_qr_url TEXT DEFAULT '',
  free_shipping_threshold NUMERIC NOT NULL DEFAULT 999,
  shipping_fee NUMERIC NOT NULL DEFAULT 79,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read store settings" ON public.store_settings;
CREATE POLICY "Public can read store settings"
  ON public.store_settings FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins can update store settings" ON public.store_settings;
CREATE POLICY "Admins can update store settings"
  ON public.store_settings FOR ALL
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 10. Immutable Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT DEFAULT '',
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can read audit logs"
  ON public.admin_audit_logs FOR SELECT
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can insert audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can insert audit logs"
  ON public.admin_audit_logs FOR INSERT
  WITH CHECK ((SELECT private.is_admin()));

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);

-- 11. Storage Buckets & Hardened Policies
INSERT INTO storage.buckets (id, name, public)
VALUES ('veloura-assets', 'veloura-assets', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-proofs', 'payment-proofs', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

DROP POLICY IF EXISTS "Public can view assets" ON storage.objects;
CREATE POLICY "Public can view assets" ON storage.objects FOR SELECT
  USING (bucket_id = 'veloura-assets');

DROP POLICY IF EXISTS "Admins can insert assets" ON storage.objects;
CREATE POLICY "Admins can insert assets" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'veloura-assets' AND (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can update assets" ON storage.objects;
CREATE POLICY "Admins can update assets" ON storage.objects FOR UPDATE
  USING (bucket_id = 'veloura-assets' AND (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can delete assets" ON storage.objects;
CREATE POLICY "Admins can delete assets" ON storage.objects FOR DELETE
  USING (bucket_id = 'veloura-assets' AND (SELECT private.is_admin()));

-- Direct anonymous storage uploads are prohibited; /api/upload handles payment proofs via service_role
DROP POLICY IF EXISTS "Users can upload payment proofs" ON storage.objects;

DROP POLICY IF EXISTS "Admins can view payment proofs" ON storage.objects;
CREATE POLICY "Admins can view payment proofs" ON storage.objects FOR SELECT
  USING (bucket_id = 'payment-proofs' AND (SELECT private.is_admin()));

-- 12. Atomic Server-Side Order Creation RPC (prevents price tampering & race conditions)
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
    coupon_code, payment_status, payment_proof_url, items, shipping_details, customer_email
  )
  VALUES (
    p_user_id, v_order_number, 'Pending Verification', v_total, v_subtotal, v_discount, v_shipping_fee,
    NULLIF(upper(trim(COALESCE(p_coupon_code, ''))), ''),
    CASE WHEN p_payment_proof_url IS NOT NULL AND length(p_payment_proof_url) > 0 THEN 'Pending Review' ELSE 'Unpaid' END,
    p_payment_proof_url,
    v_validated_items,
    p_shipping,
    p_customer_email
  )
  RETURNING id INTO v_order_id;

  RETURN QUERY SELECT v_order_id, v_order_number, v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.create_secure_order(UUID, JSONB, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_secure_order(UUID, JSONB, JSONB, TEXT, TEXT, TEXT) TO service_role;
