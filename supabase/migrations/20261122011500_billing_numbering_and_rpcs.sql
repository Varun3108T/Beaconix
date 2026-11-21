-- Phase 7B: Document numbering, unique conversion link, and atomic billing RPCs
-- Applied to Supabase as:
--   1. billing_document_sequences
--   2. billing_conversion_rpc
--   3. billing_create_and_recalc_rpcs

-- 1. Enforce at most one invoice per quotation
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_unique_quotation_id
  ON public.invoices (quotation_id)
  WHERE quotation_id IS NOT NULL;

-- 2. Concurrency-safe per-user document sequence table
CREATE TABLE IF NOT EXISTS public.document_sequences (
  user_id UUID NOT NULL REFERENCES auth.users(id) DEFAULT auth.uid(),
  doc_type TEXT NOT NULL CHECK (doc_type IN ('quotation', 'invoice')),
  last_number INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  PRIMARY KEY (user_id, doc_type)
);

ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_select_document_sequences" ON public.document_sequences
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "authenticated_insert_document_sequences" ON public.document_sequences
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "authenticated_update_document_sequences" ON public.document_sequences
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON TABLE public.document_sequences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.document_sequences TO authenticated;

-- 3. Atomic document number generator (SECURITY INVOKER -> respects RLS)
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
  ELSE
    RAISE EXCEPTION 'Invalid document type: %', p_doc_type;
  END IF;

  INSERT INTO public.document_sequences (user_id, doc_type, last_number)
  VALUES (v_user_id, p_doc_type, 1)
  ON CONFLICT (user_id, doc_type)
  DO UPDATE SET last_number = public.document_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN v_prefix || LPAD(v_next::TEXT, 5, '0');
END;
$$;

-- 4. Atomic, idempotent Quotation-to-Invoice conversion RPC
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

  UPDATE public.quotations
  SET status = 'Converted'
  WHERE id = v_quote.id AND user_id = v_user_id;

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'already_converted', false
  );
END;
$$;

-- 5. Atomic quotation creation with authoritative server-side NUMERIC calculation
CREATE OR REPLACE FUNCTION public.create_quotation(
  p_customer_id UUID,
  p_issue_date DATE,
  p_valid_until DATE,
  p_currency CHAR(3),
  p_notes TEXT,
  p_terms TEXT,
  p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_customer_name TEXT;
  v_customer_phone TEXT;
  v_quotation_id UUID;
  v_quote_number TEXT;
  v_item JSONB;
  v_desc TEXT;
  v_qty NUMERIC(12,3);
  v_unit TEXT;
  v_unit_price NUMERIC(14,2);
  v_disc_pct NUMERIC(7,4);
  v_tax_pct NUMERIC(7,4);
  v_line_sub NUMERIC(14,2);
  v_line_disc NUMERIC(14,2);
  v_taxable NUMERIC(14,2);
  v_line_tax NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_doc_sub NUMERIC(14,2) := 0;
  v_doc_disc NUMERIC(14,2) := 0;
  v_doc_tax NUMERIC(14,2) := 0;
  v_doc_total NUMERIC(14,2) := 0;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one line item is required';
  END IF;
  IF p_valid_until IS NOT NULL AND p_valid_until < p_issue_date THEN
    RAISE EXCEPTION 'Valid until date cannot be earlier than issue date';
  END IF;

  SELECT name, phone INTO v_customer_name, v_customer_phone
  FROM public.customers WHERE id = p_customer_id AND user_id = v_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found or access denied'; END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_desc := TRIM(COALESCE(v_item->>'description', ''));
    IF v_desc = '' THEN RAISE EXCEPTION 'Item description cannot be empty'; END IF;
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_unit_price := (v_item->>'unit_price')::NUMERIC(14,2);
    v_disc_pct := COALESCE((v_item->>'discount_percent')::NUMERIC(7,4), 0);
    v_tax_pct := COALESCE((v_item->>'tax_percent')::NUMERIC(7,4), 0);

    IF v_qty <= 0 THEN RAISE EXCEPTION 'Quantity must be greater than zero'; END IF;
    IF v_unit_price < 0 THEN RAISE EXCEPTION 'Unit price cannot be negative'; END IF;
    IF v_disc_pct < 0 OR v_disc_pct > 100 THEN RAISE EXCEPTION 'Discount percentage must be between 0 and 100'; END IF;
    IF v_tax_pct < 0 OR v_tax_pct > 100 THEN RAISE EXCEPTION 'Tax percentage must be between 0 and 100'; END IF;

    v_line_sub := ROUND(v_qty * v_unit_price, 2);
    v_line_disc := ROUND(v_line_sub * v_disc_pct / 100, 2);
    v_taxable := v_line_sub - v_line_disc;
    v_line_tax := ROUND(v_taxable * v_tax_pct / 100, 2);

    v_doc_sub := v_doc_sub + v_line_sub;
    v_doc_disc := v_doc_disc + v_line_disc;
    v_doc_tax := v_doc_tax + v_line_tax;
  END LOOP;

  v_doc_total := ROUND(v_doc_sub - v_doc_disc + v_doc_tax, 2);
  v_quote_number := public.next_document_number('quotation');

  INSERT INTO public.quotations (
    user_id, customer_id, quote_number, issue_date, valid_until,
    status, currency, customer_name, customer_phone,
    subtotal, discount_amount, tax_amount, total, notes, terms
  )
  VALUES (
    v_user_id, p_customer_id, v_quote_number, p_issue_date, p_valid_until,
    'Draft', UPPER(COALESCE(NULLIF(TRIM(p_currency), ''), 'INR')),
    v_customer_name, v_customer_phone,
    v_doc_sub, v_doc_disc, v_doc_tax, v_doc_total,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    NULLIF(TRIM(COALESCE(p_terms, '')), '')
  )
  RETURNING id INTO v_quotation_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_desc := TRIM(v_item->>'description');
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_unit := NULLIF(TRIM(COALESCE(v_item->>'unit', '')), '');
    v_unit_price := (v_item->>'unit_price')::NUMERIC(14,2);
    v_disc_pct := COALESCE((v_item->>'discount_percent')::NUMERIC(7,4), 0);
    v_tax_pct := COALESCE((v_item->>'tax_percent')::NUMERIC(7,4), 0);

    v_line_sub := ROUND(v_qty * v_unit_price, 2);
    v_line_disc := ROUND(v_line_sub * v_disc_pct / 100, 2);
    v_taxable := v_line_sub - v_line_disc;
    v_line_tax := ROUND(v_taxable * v_tax_pct / 100, 2);
    v_line_total := ROUND(v_taxable + v_line_tax, 2);

    INSERT INTO public.quotation_items (
      user_id, quotation_id, description, quantity, unit,
      unit_price, discount_percent, tax_percent,
      line_subtotal, line_discount, line_tax, line_total
    )
    VALUES (
      v_user_id, v_quotation_id, v_desc, v_qty, v_unit,
      v_unit_price, v_disc_pct, v_tax_pct,
      v_line_sub, v_line_disc, v_line_tax, v_line_total
    );
  END LOOP;

  RETURN v_quotation_id;
END;
$$;

-- 6. Atomic invoice creation with authoritative server-side NUMERIC calculation
CREATE OR REPLACE FUNCTION public.create_invoice(
  p_customer_id UUID,
  p_issue_date DATE,
  p_due_date DATE,
  p_currency CHAR(3),
  p_notes TEXT,
  p_terms TEXT,
  p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_customer_name TEXT;
  v_customer_phone TEXT;
  v_invoice_id UUID;
  v_invoice_number TEXT;
  v_item JSONB;
  v_desc TEXT;
  v_qty NUMERIC(12,3);
  v_unit TEXT;
  v_unit_price NUMERIC(14,2);
  v_disc_pct NUMERIC(7,4);
  v_tax_pct NUMERIC(7,4);
  v_line_sub NUMERIC(14,2);
  v_line_disc NUMERIC(14,2);
  v_taxable NUMERIC(14,2);
  v_line_tax NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_doc_sub NUMERIC(14,2) := 0;
  v_doc_disc NUMERIC(14,2) := 0;
  v_doc_tax NUMERIC(14,2) := 0;
  v_doc_total NUMERIC(14,2) := 0;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one line item is required';
  END IF;
  IF p_due_date IS NOT NULL AND p_due_date < p_issue_date THEN
    RAISE EXCEPTION 'Due date cannot be earlier than issue date';
  END IF;

  SELECT name, phone INTO v_customer_name, v_customer_phone
  FROM public.customers WHERE id = p_customer_id AND user_id = v_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found or access denied'; END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_desc := TRIM(COALESCE(v_item->>'description', ''));
    IF v_desc = '' THEN RAISE EXCEPTION 'Item description cannot be empty'; END IF;
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_unit_price := (v_item->>'unit_price')::NUMERIC(14,2);
    v_disc_pct := COALESCE((v_item->>'discount_percent')::NUMERIC(7,4), 0);
    v_tax_pct := COALESCE((v_item->>'tax_percent')::NUMERIC(7,4), 0);

    IF v_qty <= 0 THEN RAISE EXCEPTION 'Quantity must be greater than zero'; END IF;
    IF v_unit_price < 0 THEN RAISE EXCEPTION 'Unit price cannot be negative'; END IF;
    IF v_disc_pct < 0 OR v_disc_pct > 100 THEN RAISE EXCEPTION 'Discount percentage must be between 0 and 100'; END IF;
    IF v_tax_pct < 0 OR v_tax_pct > 100 THEN RAISE EXCEPTION 'Tax percentage must be between 0 and 100'; END IF;

    v_line_sub := ROUND(v_qty * v_unit_price, 2);
    v_line_disc := ROUND(v_line_sub * v_disc_pct / 100, 2);
    v_taxable := v_line_sub - v_line_disc;
    v_line_tax := ROUND(v_taxable * v_tax_pct / 100, 2);

    v_doc_sub := v_doc_sub + v_line_sub;
    v_doc_disc := v_doc_disc + v_line_disc;
    v_doc_tax := v_doc_tax + v_line_tax;
  END LOOP;

  v_doc_total := ROUND(v_doc_sub - v_doc_disc + v_doc_tax, 2);
  v_invoice_number := public.next_document_number('invoice');

  INSERT INTO public.invoices (
    user_id, customer_id, quotation_id, invoice_number, issue_date, due_date,
    status, currency, customer_name, customer_phone,
    subtotal, discount_amount, tax_amount, total, notes, terms
  )
  VALUES (
    v_user_id, p_customer_id, NULL, v_invoice_number, p_issue_date, p_due_date,
    'Draft', UPPER(COALESCE(NULLIF(TRIM(p_currency), ''), 'INR')),
    v_customer_name, v_customer_phone,
    v_doc_sub, v_doc_disc, v_doc_tax, v_doc_total,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    NULLIF(TRIM(COALESCE(p_terms, '')), '')
  )
  RETURNING id INTO v_invoice_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_desc := TRIM(v_item->>'description');
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_unit := NULLIF(TRIM(COALESCE(v_item->>'unit', '')), '');
    v_unit_price := (v_item->>'unit_price')::NUMERIC(14,2);
    v_disc_pct := COALESCE((v_item->>'discount_percent')::NUMERIC(7,4), 0);
    v_tax_pct := COALESCE((v_item->>'tax_percent')::NUMERIC(7,4), 0);

    v_line_sub := ROUND(v_qty * v_unit_price, 2);
    v_line_disc := ROUND(v_line_sub * v_disc_pct / 100, 2);
    v_taxable := v_line_sub - v_line_disc;
    v_line_tax := ROUND(v_taxable * v_tax_pct / 100, 2);
    v_line_total := ROUND(v_taxable + v_line_tax, 2);

    INSERT INTO public.invoice_items (
      user_id, invoice_id, description, quantity, unit,
      unit_price, discount_percent, tax_percent,
      line_subtotal, line_discount, line_tax, line_total
    )
    VALUES (
      v_user_id, v_invoice_id, v_desc, v_qty, v_unit,
      v_unit_price, v_disc_pct, v_tax_pct,
      v_line_sub, v_line_disc, v_line_tax, v_line_total
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$$;

-- 7. Authoritative server-side recalculation for Draft quotations
CREATE OR REPLACE FUNCTION public.recalculate_quotation_totals(p_quotation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_status TEXT;
  v_sub NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_tax NUMERIC(14,2);
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT status INTO v_status FROM public.quotations WHERE id = p_quotation_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation not found or access denied'; END IF;
  IF v_status <> 'Draft' THEN RAISE EXCEPTION 'Only Draft quotations can be recalculated'; END IF;

  UPDATE public.quotation_items
  SET
    line_subtotal = ROUND(quantity * unit_price, 2),
    line_discount = ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2),
    line_tax = ROUND((ROUND(quantity * unit_price, 2) - ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2)) * tax_percent / 100, 2),
    line_total = ROUND(
      (ROUND(quantity * unit_price, 2) - ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2)) +
      ROUND((ROUND(quantity * unit_price, 2) - ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2)) * tax_percent / 100, 2),
      2
    )
  WHERE quotation_id = p_quotation_id AND user_id = v_user_id;

  SELECT COALESCE(SUM(line_subtotal), 0), COALESCE(SUM(line_discount), 0), COALESCE(SUM(line_tax), 0)
  INTO v_sub, v_disc, v_tax
  FROM public.quotation_items WHERE quotation_id = p_quotation_id AND user_id = v_user_id;

  UPDATE public.quotations
  SET subtotal = v_sub, discount_amount = v_disc, tax_amount = v_tax, total = ROUND(v_sub - v_disc + v_tax, 2)
  WHERE id = p_quotation_id AND user_id = v_user_id;
END;
$$;

-- 8. Authoritative server-side recalculation for Draft invoices
CREATE OR REPLACE FUNCTION public.recalculate_invoice_totals(p_invoice_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_status TEXT;
  v_sub NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_tax NUMERIC(14,2);
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT status INTO v_status FROM public.invoices WHERE id = p_invoice_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found or access denied'; END IF;
  IF v_status <> 'Draft' THEN RAISE EXCEPTION 'Only Draft invoices can be recalculated'; END IF;

  UPDATE public.invoice_items
  SET
    line_subtotal = ROUND(quantity * unit_price, 2),
    line_discount = ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2),
    line_tax = ROUND((ROUND(quantity * unit_price, 2) - ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2)) * tax_percent / 100, 2),
    line_total = ROUND(
      (ROUND(quantity * unit_price, 2) - ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2)) +
      ROUND((ROUND(quantity * unit_price, 2) - ROUND(ROUND(quantity * unit_price, 2) * discount_percent / 100, 2)) * tax_percent / 100, 2),
      2
    )
  WHERE invoice_id = p_invoice_id AND user_id = v_user_id;

  SELECT COALESCE(SUM(line_subtotal), 0), COALESCE(SUM(line_discount), 0), COALESCE(SUM(line_tax), 0)
  INTO v_sub, v_disc, v_tax
  FROM public.invoice_items WHERE invoice_id = p_invoice_id AND user_id = v_user_id;

  UPDATE public.invoices
  SET subtotal = v_sub, discount_amount = v_disc, tax_amount = v_tax, total = ROUND(v_sub - v_disc + v_tax, 2)
  WHERE id = p_invoice_id AND user_id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.next_document_number(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_document_number(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.convert_quotation_to_invoice(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_quotation_to_invoice(UUID, DATE, DATE) TO authenticated;

REVOKE ALL ON FUNCTION public.create_quotation(UUID, DATE, DATE, CHAR(3), TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_quotation(UUID, DATE, DATE, CHAR(3), TEXT, TEXT, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.create_invoice(UUID, DATE, DATE, CHAR(3), TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invoice(UUID, DATE, DATE, CHAR(3), TEXT, TEXT, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.recalculate_quotation_totals(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recalculate_quotation_totals(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.recalculate_invoice_totals(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recalculate_invoice_totals(UUID) TO authenticated;
