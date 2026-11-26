-- Phase 10: Security Hardening, Financial Record Immutability, RLS InitPlan Optimization & FK Indexes
-- 1. Least-privilege function & table grants (fixes 0028_anon_security_definer_function_executable)
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

REVOKE TRUNCATE, TRIGGER ON TABLE public.customers FROM authenticated;
REVOKE TRUNCATE, TRIGGER ON TABLE public.jobs FROM authenticated;

-- 2. Optimize all 31 RLS policies to evaluate (select auth.uid()) once per statement (fixes 0003_auth_rls_initplan)
ALTER POLICY "authenticated_select_customers" ON public.customers USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_customers" ON public.customers WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_customers" ON public.customers USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_customers" ON public.customers USING ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_jobs" ON public.jobs USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_jobs" ON public.jobs WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_jobs" ON public.jobs USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_jobs" ON public.jobs USING ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_quotations" ON public.quotations USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_quotations" ON public.quotations WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_quotations" ON public.quotations USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_quotations" ON public.quotations USING ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_quotation_items" ON public.quotation_items USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_quotation_items" ON public.quotation_items WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_quotation_items" ON public.quotation_items USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_quotation_items" ON public.quotation_items USING ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_invoices" ON public.invoices USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_invoices" ON public.invoices WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_invoices" ON public.invoices USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_invoices" ON public.invoices USING ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_invoice_items" ON public.invoice_items USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_invoice_items" ON public.invoice_items WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_invoice_items" ON public.invoice_items USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_invoice_items" ON public.invoice_items USING ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_document_sequences" ON public.document_sequences USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_document_sequences" ON public.document_sequences WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_document_sequences" ON public.document_sequences USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER POLICY "authenticated_select_payments" ON public.payments USING ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_insert_payments" ON public.payments WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_update_payments" ON public.payments USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "authenticated_delete_payments" ON public.payments USING ((select auth.uid()) = user_id);

-- 3. Covering indexes for composite foreign keys (fixes 0001_unindexed_foreign_keys)
CREATE INDEX IF NOT EXISTS idx_customers_user_id ON public.customers (user_id);
CREATE INDEX IF NOT EXISTS idx_jobs_customer_user ON public.jobs (customer_id, user_id);
CREATE INDEX IF NOT EXISTS idx_quotations_customer_user ON public.quotations (customer_id, user_id);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation_user ON public.quotation_items (quotation_id, user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_user ON public.invoices (customer_id, user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_quotation_user ON public.invoices (quotation_id, user_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_user ON public.invoice_items (invoice_id, user_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_user ON public.payments (invoice_id, user_id);

-- 4. Guard document_sequences against direct client tampering while allowing next_document_number()
CREATE OR REPLACE FUNCTION public.next_document_number(p_doc_type TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_next INTEGER;
  v_prefix TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_doc_type = 'quotation' THEN
    v_prefix := 'QT-';
  ELSIF p_doc_type = 'invoice' THEN
    v_prefix := 'INV-';
  ELSIF p_doc_type = 'payment' THEN
    v_prefix := 'PAY-';
  ELSE
    RAISE EXCEPTION 'Invalid document type: %', p_doc_type;
  END IF;

  PERFORM set_config('beaconix.allow_seq_write', 'true', true);

  INSERT INTO public.document_sequences (user_id, doc_type, last_number)
  VALUES (v_user_id, p_doc_type, 1)
  ON CONFLICT (user_id, doc_type)
  DO UPDATE SET last_number = public.document_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  PERFORM set_config('beaconix.allow_seq_write', 'false', true);

  RETURN v_prefix || LPAD(v_next::TEXT, 5, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_document_sequence_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(current_setting('beaconix.allow_seq_write', true), 'false') <> 'true' THEN
    RAISE EXCEPTION 'Direct modification of document_sequences is not permitted';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Deleting document_sequences rows is not permitted';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.last_number < OLD.last_number THEN
    RAISE EXCEPTION 'Document sequence numbers cannot be decremented';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_document_sequence_guard() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER guard_document_sequences_write
  BEFORE INSERT OR UPDATE OR DELETE ON public.document_sequences
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_document_sequence_guard();

-- 5. Enforce Quotation & Quotation Item Immutability and Valid Lifecycle Transitions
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
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'Draft' THEN
      RAISE EXCEPTION 'Only Draft quotations can be deleted (current status: %)', OLD.status;
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.quote_number IS DISTINCT FROM OLD.quote_number THEN
    RAISE EXCEPTION 'Quotation ownership and document number are immutable';
  END IF;

  IF OLD.status = 'Converted' THEN
    RAISE EXCEPTION 'Converted quotations are locked and cannot be modified';
  END IF;

  IF OLD.status = 'Draft' AND NEW.status = 'Draft' THEN
    RETURN NEW;
  END IF;

  -- Any update where OLD.status <> 'Draft' OR transitioning out of 'Draft' must not alter financial/header fields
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

CREATE TRIGGER enforce_quotations_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.quotations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_quotation_immutability();

CREATE OR REPLACE FUNCTION public.enforce_quotation_item_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_parent_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.quotation_id ELSE NEW.quotation_id END;
  v_user_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;
  v_parent_status TEXT;
  v_sub NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_tax NUMERIC(14,2);
BEGIN
  SELECT status INTO v_parent_status
  FROM public.quotations
  WHERE id = v_parent_id AND user_id = v_user_id;

  IF v_parent_status IS DISTINCT FROM 'Draft' THEN
    RAISE EXCEPTION 'Line items can only be modified while the quotation is in Draft status';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Authoritatively compute line item amounts so client writes cannot forge line totals
  v_sub := ROUND(NEW.quantity * NEW.unit_price, 2);
  v_disc := ROUND(v_sub * NEW.discount_percent / 100, 2);
  v_tax := ROUND((v_sub - v_disc) * NEW.tax_percent / 100, 2);
  NEW.line_subtotal := v_sub;
  NEW.line_discount := v_disc;
  NEW.line_tax := v_tax;
  NEW.line_total := ROUND((v_sub - v_disc) + v_tax, 2);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_quotation_item_immutability() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enforce_quotation_items_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.quotation_items
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_quotation_item_immutability();

-- 6. Enforce Invoice & Invoice Item Immutability and Payment-Controlled Status Transitions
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
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'Draft' THEN
      RAISE EXCEPTION 'Only Draft invoices can be deleted (current status: %)', OLD.status;
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
     OR NEW.quotation_id IS DISTINCT FROM OLD.quotation_id THEN
    RAISE EXCEPTION 'Invoice ownership, document number, and source quotation are immutable';
  END IF;

  IF OLD.status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cancelled invoices are locked and cannot be modified';
  END IF;

  IF OLD.status = 'Draft' AND NEW.status = 'Draft' THEN
    RETURN NEW;
  END IF;

  -- Any update where OLD.status <> 'Draft' OR transitioning out of 'Draft' must not alter financial/header fields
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

  -- Paid / Partially Paid / Overdue / Sent recalculations are permitted exclusively via internal payment RPCs
  IF v_is_internal AND NEW.status IN ('Sent', 'Overdue', 'Partially Paid', 'Paid') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid or unauthorized invoice status transition from % to %', OLD.status, NEW.status;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_invoice_immutability() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enforce_invoices_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_immutability();

CREATE OR REPLACE FUNCTION public.enforce_invoice_item_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_parent_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END;
  v_user_id UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;
  v_parent_status TEXT;
  v_sub NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_tax NUMERIC(14,2);
BEGIN
  SELECT status INTO v_parent_status
  FROM public.invoices
  WHERE id = v_parent_id AND user_id = v_user_id;

  IF v_parent_status IS DISTINCT FROM 'Draft' THEN
    RAISE EXCEPTION 'Line items can only be modified while the invoice is in Draft status';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Authoritatively compute line item amounts so client writes cannot forge line totals
  v_sub := ROUND(NEW.quantity * NEW.unit_price, 2);
  v_disc := ROUND(v_sub * NEW.discount_percent / 100, 2);
  v_tax := ROUND((v_sub - v_disc) * NEW.tax_percent / 100, 2);
  NEW.line_subtotal := v_sub;
  NEW.line_discount := v_disc;
  NEW.line_tax := v_tax;
  NEW.line_total := ROUND((v_sub - v_disc) + v_tax, 2);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_invoice_item_immutability() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enforce_invoice_items_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_item_immutability();

-- 7. Update convert_quotation_to_invoice & recalculate_invoice_payment_status to set internal RPC context
--    and preserve Overdue status when reversing all payments on a past-due invoice
CREATE OR REPLACE FUNCTION public.convert_quotation_to_invoice(
  p_quotation_id UUID,
  p_issue_date DATE,
  p_due_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_quote RECORD;
  v_existing_invoice RECORD;
  v_invoice_id UUID;
  v_invoice_number TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_due_date IS NOT NULL AND p_due_date < p_issue_date THEN
    RAISE EXCEPTION 'Invoice due date cannot be earlier than issue date';
  END IF;

  SELECT *
  INTO v_quote
  FROM public.quotations
  WHERE id = p_quotation_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quotation not found or access denied';
  END IF;

  SELECT id, invoice_number
  INTO v_existing_invoice
  FROM public.invoices
  WHERE quotation_id = p_quotation_id AND user_id = v_user_id
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'invoice_id', v_existing_invoice.id,
      'invoice_number', v_existing_invoice.invoice_number,
      'already_converted', true
    );
  END IF;

  IF v_quote.status <> 'Accepted' THEN
    RAISE EXCEPTION 'Only Accepted quotations can be converted to an invoice (current status: %)', v_quote.status;
  END IF;

  v_invoice_number := public.next_document_number('invoice');

  INSERT INTO public.invoices (
    user_id, customer_id, quotation_id, invoice_number,
    issue_date, due_date, status, currency,
    customer_name, customer_phone,
    subtotal, discount_amount, tax_amount, total,
    notes, terms
  )
  VALUES (
    v_user_id, v_quote.customer_id, v_quote.id, v_invoice_number,
    p_issue_date, p_due_date, 'Draft', v_quote.currency,
    v_quote.customer_name, v_quote.customer_phone,
    v_quote.subtotal, v_quote.discount_amount, v_quote.tax_amount, v_quote.total,
    v_quote.notes, v_quote.terms
  )
  RETURNING id INTO v_invoice_id;

  INSERT INTO public.invoice_items (
    user_id, invoice_id, description, quantity, unit,
    unit_price, discount_percent, tax_percent,
    line_subtotal, line_discount, line_tax, line_total
  )
  SELECT
    v_user_id, v_invoice_id, description, quantity, unit,
    unit_price, discount_percent, tax_percent,
    line_subtotal, line_discount, line_tax, line_total
  FROM public.quotation_items
  WHERE quotation_id = v_quote.id AND user_id = v_user_id
  ORDER BY created_at ASC, id ASC;

  PERFORM set_config('beaconix.internal_rpc', 'true', true);

  UPDATE public.quotations
  SET status = 'Converted'
  WHERE id = v_quote.id AND user_id = v_user_id;

  PERFORM set_config('beaconix.internal_rpc', 'false', true);

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'already_converted', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.convert_quotation_to_invoice(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_quotation_to_invoice(UUID, DATE, DATE) TO authenticated;

CREATE OR REPLACE FUNCTION public.recalculate_invoice_payment_status(p_invoice_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_invoice RECORD;
  v_total_paid NUMERIC(14,2);
  v_outstanding NUMERIC(14,2);
  v_new_status TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_invoice_id IS NULL THEN
    RAISE EXCEPTION 'Invoice ID is required';
  END IF;

  SELECT id, status, total, due_date
  INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found or access denied';
  END IF;

  SELECT COALESCE(ROUND(SUM(amount), 2), 0)
  INTO v_total_paid
  FROM public.payments
  WHERE invoice_id = p_invoice_id
    AND user_id = v_user_id
    AND status = 'Completed';

  v_outstanding := ROUND(v_invoice.total - v_total_paid, 2);

  IF v_invoice.status IN ('Draft', 'Cancelled') THEN
    v_new_status := v_invoice.status;
  ELSIF v_outstanding <= 0 THEN
    v_new_status := 'Paid';
  ELSIF v_total_paid > 0 THEN
    v_new_status := 'Partially Paid';
  ELSIF v_invoice.due_date IS NOT NULL AND v_invoice.due_date < CURRENT_DATE THEN
    v_new_status := 'Overdue';
  ELSE
    v_new_status := 'Sent';
  END IF;

  IF v_new_status <> v_invoice.status THEN
    PERFORM set_config('beaconix.internal_rpc', 'true', true);

    UPDATE public.invoices
    SET status = v_new_status
    WHERE id = p_invoice_id AND user_id = v_user_id;

    PERFORM set_config('beaconix.internal_rpc', 'false', true);
  END IF;

  RETURN jsonb_build_object(
    'invoice_id', v_invoice.id,
    'invoice_total', v_invoice.total,
    'total_paid', v_total_paid,
    'outstanding_balance', GREATEST(v_outstanding, 0),
    'status', v_new_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_invoice_payment_status(UUID) FROM PUBLIC, anon, authenticated;
