-- Phase 11A: Private Supabase Storage Bucket & User-Scoped Policies for Business Logos
-- 1. Create private bucket with strict MIME type and 2 MB file size limits
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-logos',
  'business-logos',
  false,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Restrict all object operations in business-logos to the owning authenticated user's folder (<user_id>/...)
CREATE POLICY "authenticated_select_own_business_logos"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

CREATE POLICY "authenticated_insert_own_business_logos"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

CREATE POLICY "authenticated_update_own_business_logos"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

CREATE POLICY "authenticated_delete_own_business_logos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'business-logos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 3. Helper to check whether a logo path is still referenced by any issued quotation or invoice snapshot
--    so replaced logos are preserved for historical PDFs and unreferenced logos can be cleaned up safely.
CREATE OR REPLACE FUNCTION public.is_logo_referenced_by_issued_docs(p_logo_path TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL OR p_logo_path IS NULL OR trim(p_logo_path) = '' THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.quotations
    WHERE user_id = v_user_id
      AND issuer_snapshot IS NOT NULL
      AND issuer_snapshot->>'logo_path' = p_logo_path
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.invoices
    WHERE user_id = v_user_id
      AND issuer_snapshot IS NOT NULL
      AND issuer_snapshot->>'logo_path' = p_logo_path
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.is_logo_referenced_by_issued_docs(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_logo_referenced_by_issued_docs(TEXT) TO authenticated;
