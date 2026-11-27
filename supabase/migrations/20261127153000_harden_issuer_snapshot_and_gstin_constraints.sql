-- Phase 11A Step 1 Hardening:
-- 1. Enforce format-only CHECK constraints on business_profiles.gstin and email (does not claim government registration verification).
-- 2. Enforce explicit owner match inside build_issuer_snapshot(UUID).
-- 3. Loudly reject ANY client-supplied issuer_snapshot on INSERT, Draft edit, Draft -> Sent issuance, and post-issuance updates,
--    while atomically capturing issuer_snapshot from public.business_profiles inside PostgreSQL during Draft -> Sent.

ALTER TABLE public.business_profiles
  ADD CONSTRAINT business_profiles_gstin_format_check
    CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$'),
  ADD CONSTRAINT business_profiles_email_format_check
    CHECK (email IS NULL OR email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

CREATE OR REPLACE FUNCTION public.build_issuer_snapshot(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid UUID := auth.uid();
  v_profile RECORD;
BEGIN
  IF v_auth_uid IS NULL OR p_user_id IS NULL OR p_user_id <> v_auth_uid THEN
    RAISE EXCEPTION 'Unauthorized issuer snapshot lookup';
  END IF;

  SELECT
    business_name,
    legal_name,
    email,
    phone,
    website,
    address_line_1,
    address_line_2,
    city,
    state,
    postal_code,
    country,
    gstin,
    tax_registration_number,
    payment_instructions,
    logo_path
  INTO v_profile
  FROM public.business_profiles
  WHERE user_id = v_auth_uid;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'business_name', v_profile.business_name,
    'legal_name', v_profile.legal_name,
    'email', v_profile.email,
    'phone', v_profile.phone,
    'website', v_profile.website,
    'address_line_1', v_profile.address_line_1,
    'address_line_2', v_profile.address_line_2,
    'city', v_profile.city,
    'state', v_profile.state,
    'postal_code', v_profile.postal_code,
    'country', v_profile.country,
    'gstin', v_profile.gstin,
    'tax_registration_number', v_profile.tax_registration_number,
    'payment_instructions', v_profile.payment_instructions,
    'logo_path', v_profile.logo_path,
    'captured_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.build_issuer_snapshot(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.build_issuer_snapshot(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_quotation_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_is_internal BOOLEAN := COALESCE(current_setting('beaconix.internal_rpc', true), 'false') = 'true';
  v_item_count INTEGER;
  v_sub NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_tax NUMERIC(14,2);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'Draft' THEN
      RAISE EXCEPTION 'New quotations must be created in Draft status';
    END IF;
    IF NEW.issuer_snapshot IS NOT NULL THEN
      RAISE EXCEPTION 'Client-supplied issuer_snapshot is not permitted';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'Draft' THEN
      RAISE EXCEPTION 'Only Draft quotations can be deleted (current status: %)', OLD.status;
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.quote_number IS DISTINCT FROM OLD.quote_number THEN
    RAISE EXCEPTION 'Quotation ownership and document number are immutable';
  END IF;

  -- Never trust client-supplied or client-mutated issuer_snapshot on any UPDATE
  IF NEW.issuer_snapshot IS DISTINCT FROM OLD.issuer_snapshot THEN
    RAISE EXCEPTION 'Direct modification of issuer_snapshot is not permitted';
  END IF;

  IF OLD.status = 'Converted' THEN
    RAISE EXCEPTION 'Converted quotations are locked and cannot be modified';
  END IF;

  IF OLD.status = 'Draft' AND NEW.status = 'Draft' THEN
    RETURN NEW;
  END IF;

  IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
     OR NEW.customer_phone IS DISTINCT FROM OLD.customer_phone
     OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
     OR NEW.valid_until IS DISTINCT FROM OLD.valid_until
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
     OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
     OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
     OR NEW.total IS DISTINCT FROM OLD.total
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.terms IS DISTINCT FROM OLD.terms THEN
    RAISE EXCEPTION 'Non-draft quotation details and amounts are immutable';
  END IF;

  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'Draft' AND NEW.status = 'Sent' THEN
    SELECT COUNT(*), COALESCE(SUM(line_subtotal), 0), COALESCE(SUM(line_discount), 0), COALESCE(SUM(line_tax), 0)
    INTO v_item_count, v_sub, v_disc, v_tax
    FROM public.quotation_items
    WHERE quotation_id = OLD.id AND user_id = OLD.user_id;

    IF v_item_count = 0 THEN
      RAISE EXCEPTION 'Cannot mark an empty quotation as Sent';
    END IF;

    IF OLD.subtotal <> v_sub OR OLD.discount_amount <> v_disc OR OLD.tax_amount <> v_tax OR OLD.total <> ROUND(v_sub - v_disc + v_tax, 2) THEN
      RAISE EXCEPTION 'Cannot issue quotation: header totals do not match line items';
    END IF;

    -- Atomically construct and freeze issuer_snapshot from the owner's business_profiles row
    NEW.issuer_snapshot := public.build_issuer_snapshot(OLD.user_id);
    RETURN NEW;
  END IF;

  IF OLD.status = 'Sent' AND NEW.status IN ('Accepted', 'Rejected', 'Expired') THEN
    RETURN NEW;
  END IF;

  IF v_is_internal AND OLD.status = 'Accepted' AND NEW.status = 'Converted' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid quotation status transition from % to %', OLD.status, NEW.status;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_quotation_immutability() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enforce_invoice_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_is_internal BOOLEAN := COALESCE(current_setting('beaconix.internal_rpc', true), 'false') = 'true';
  v_item_count INTEGER;
  v_sub NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_tax NUMERIC(14,2);
  v_completed_payments INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'Draft' THEN
      RAISE EXCEPTION 'New invoices must be created in Draft status';
    END IF;
    IF NEW.issuer_snapshot IS NOT NULL THEN
      RAISE EXCEPTION 'Client-supplied issuer_snapshot is not permitted';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'Draft' THEN
      RAISE EXCEPTION 'Only Draft invoices can be deleted (current status: %)', OLD.status;
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
     OR NEW.quotation_id IS DISTINCT FROM OLD.quotation_id THEN
    RAISE EXCEPTION 'Invoice ownership, document number, and source quotation are immutable';
  END IF;

  -- Never trust client-supplied or client-mutated issuer_snapshot on any UPDATE
  IF NEW.issuer_snapshot IS DISTINCT FROM OLD.issuer_snapshot THEN
    RAISE EXCEPTION 'Direct modification of issuer_snapshot is not permitted';
  END IF;

  IF OLD.status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cancelled invoices are locked and cannot be modified';
  END IF;

  IF OLD.status = 'Draft' AND NEW.status = 'Draft' THEN
    RETURN NEW;
  END IF;

  IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
     OR NEW.customer_phone IS DISTINCT FROM OLD.customer_phone
     OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
     OR NEW.due_date IS DISTINCT FROM OLD.due_date
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
     OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
     OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
     OR NEW.total IS DISTINCT FROM OLD.total
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.terms IS DISTINCT FROM OLD.terms THEN
    RAISE EXCEPTION 'Issued invoice details and amounts are immutable';
  END IF;

  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'Draft' AND NEW.status = 'Sent' THEN
    SELECT COUNT(*), COALESCE(SUM(line_subtotal), 0), COALESCE(SUM(line_discount), 0), COALESCE(SUM(line_tax), 0)
    INTO v_item_count, v_sub, v_disc, v_tax
    FROM public.invoice_items
    WHERE invoice_id = OLD.id AND user_id = OLD.user_id;

    IF v_item_count = 0 THEN
      RAISE EXCEPTION 'Cannot mark an empty invoice as Sent';
    END IF;

    IF OLD.subtotal <> v_sub OR OLD.discount_amount <> v_disc OR OLD.tax_amount <> v_tax OR OLD.total <> ROUND(v_sub - v_disc + v_tax, 2) THEN
      RAISE EXCEPTION 'Cannot issue invoice: header totals do not match line items';
    END IF;

    -- Atomically construct and freeze issuer_snapshot from the owner's business_profiles row
    NEW.issuer_snapshot := public.build_issuer_snapshot(OLD.user_id);
    RETURN NEW;
  END IF;

  IF OLD.status IN ('Sent', 'Overdue') AND NEW.status = 'Cancelled' THEN
    SELECT COUNT(*) INTO v_completed_payments
    FROM public.payments
    WHERE invoice_id = OLD.id AND user_id = OLD.user_id AND status = 'Completed';

    IF v_completed_payments > 0 THEN
      RAISE EXCEPTION 'Reverse all completed payments before cancelling this invoice';
    END IF;

    RETURN NEW;
  END IF;

  IF v_is_internal AND NEW.status IN ('Sent', 'Overdue', 'Partially Paid', 'Paid') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid or unauthorized invoice status transition from % to %', OLD.status, NEW.status;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_invoice_immutability() FROM PUBLIC, anon, authenticated;
