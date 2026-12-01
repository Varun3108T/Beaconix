-- Phase 11A Step 2 Hardening:
-- 1. Enforce versioned UUID-based logo paths (<user_id>/logo-<uuid>.<png|jpg|webp>) on INSERT and UPDATE.
-- 2. Enforce database-level historical logo preservation: prevent UPDATE (overwrite) or DELETE
--    of any logo object referenced by an issued quotation or invoice issuer_snapshot.

ALTER POLICY "authenticated_insert_own_business_logos"
  ON storage.objects
  WITH CHECK (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND name ~ ('^' || (select auth.uid())::text || '/logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$')
  );

ALTER POLICY "authenticated_update_own_business_logos"
  ON storage.objects
  USING (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND NOT public.is_logo_referenced_by_issued_docs(name)
  )
  WITH CHECK (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND name ~ ('^' || (select auth.uid())::text || '/logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$')
  );

ALTER POLICY "authenticated_delete_own_business_logos"
  ON storage.objects
  USING (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND NOT public.is_logo_referenced_by_issued_docs(name)
  );
