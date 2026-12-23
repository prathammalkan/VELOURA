-- Service-only order creation and public newsletter writes.
BEGIN;
DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;
REVOKE INSERT ON public.orders FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.orders TO service_role;

DROP POLICY IF EXISTS "Anyone can subscribe to newsletter" ON public.newsletter_subscribers;
REVOKE INSERT ON public.newsletter_subscribers FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.newsletter_subscribers TO service_role;
ALTER TABLE public.newsletter_subscribers ADD COLUMN IF NOT EXISTS consent_at timestamptz;
-- Existing subscriptions are retained as legacy; new/refreshed subscriptions require consent.
ALTER TABLE public.newsletter_subscribers DROP CONSTRAINT IF EXISTS newsletter_new_consent;
CREATE OR REPLACE FUNCTION private.require_newsletter_consent()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status)
     AND NEW.status = 'subscribed' AND NEW.consent_at IS NULL THEN
    RAISE EXCEPTION 'Newsletter consent required';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS newsletter_new_consent ON public.newsletter_subscribers;
CREATE TRIGGER newsletter_new_consent BEFORE INSERT OR UPDATE OF status ON public.newsletter_subscribers
FOR EACH ROW EXECUTE FUNCTION private.require_newsletter_consent();

-- All proof objects are linked by order ID, uploaded server-side only.
UPDATE storage.buckets SET public = false, file_size_limit = 4194304,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp']
WHERE id = 'payment-proofs';
COMMIT;
