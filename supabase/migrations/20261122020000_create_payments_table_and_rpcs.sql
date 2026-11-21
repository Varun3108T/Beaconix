-- Phase 8: Payment Management & Tracking
-- Applied to Supabase as: create_payments_table_and_rpcs

-- 1. Extend document_sequences to support 'payment' numbering (PAY-00001)
ALTER TABLE public.document_sequences
  DROP CONSTRAINT IF EXISTS document_sequences_doc_type_check;

ALTER TABLE public.document_sequences
  ADD CONSTRAINT document_sequences_doc_type_check
  CHECK (doc_type IN ('quotation', 'invoice', 'payment'));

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

  INSERT INTO public.document_sequences (user_id, doc_type, last_number)
  VALUES (v_user_id, p_doc_type, 1)
  ON CONFLICT (user_id, doc_type)
  DO UPDATE SET last_number = public.document_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN v_prefix || LPAD(v_next::TEXT, 5, '0');
END;
$$;

-- 2. Create public.payments table
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) DEFAULT auth.uid(),
  invoice_id UUID NOT NULL,
  payment_number TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL,
  reference_number TEXT NULL,
  notes TEXT NULL,
  status TEXT NOT NULL DEFAULT 'Completed',
  reversal_reason TEXT NULL,
  reversed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payments_user_payment_number_key UNIQUE (user_id, payment_number),
  CONSTRAINT payments_invoice_user_fkey FOREIGN KEY (invoice_id, user_id)
    REFERENCES public.invoices(id, user_id) ON DELETE RESTRICT,
  CONSTRAINT payments_payment_number_check CHECK (trim(payment_number) <> ''),
  CONSTRAINT payments_amount_check CHECK (amount > 0),
  CONSTRAINT payments_method_check CHECK (
    payment_method IN ('Cash', 'Bank Transfer', 'UPI', 'Card', 'Cheque', 'Other')
  ),
  CONSTRAINT payments_status_check CHECK (status IN ('Completed', 'Reversed')),
  CONSTRAINT payments_reversal_audit_check CHECK (
    (status = 'Completed' AND reversal_reason IS NULL AND reversed_at IS NULL)
    OR
    (status = 'Reversed' AND reversal_reason IS NOT NULL AND trim(reversal_reason) <> '' AND reversed_at IS NOT NULL)
  )
);

CREATE TRIGGER set_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_payments_user_id ON public.payments (user_id);
CREATE INDEX idx_payments_invoice_id ON public.payments (invoice_id);
CREATE INDEX idx_payments_payment_date ON public.payments (payment_date);
CREATE INDEX idx_payments_status ON public.payments (status);
CREATE INDEX idx_payments_method ON public.payments (payment_method);

-- 3. Enable RLS & 4 CRUD policies scoped to auth.uid() = user_id
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_select_payments" ON public.payments
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "authenticated_insert_payments" ON public.payments
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "authenticated_update_payments" ON public.payments
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "authenticated_delete_payments" ON public.payments
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Grant SELECT, INSERT, UPDATE only to authenticated (DELETE revoked to prevent deleting financial history)
REVOKE ALL ON TABLE public.payments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payments TO authenticated;

-- 4. Authoritative invoice payment balance & status recalculation RPC
CREATE OR REPLACE FUNCTION public.recalculate_invoice_payment_status(p_invoice_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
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

  SELECT id, status, total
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
  ELSE
    v_new_status := 'Sent';
  END IF;

  IF v_new_status <> v_invoice.status THEN
    UPDATE public.invoices
    SET status = v_new_status
    WHERE id = p_invoice_id AND user_id = v_user_id;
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

-- 5. Transactional, concurrency-safe Record Payment RPC
CREATE OR REPLACE FUNCTION public.record_payment(
  p_invoice_id UUID,
  p_amount NUMERIC,
  p_payment_date DATE,
  p_payment_method TEXT,
  p_reference_number TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_invoice RECORD;
  v_amount NUMERIC(14,2);
  v_total_paid NUMERIC(14,2);
  v_outstanding NUMERIC(14,2);
  v_payment_number TEXT;
  v_payment_id UUID;
  v_summary JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_amount IS NULL THEN
    RAISE EXCEPTION 'Payment amount is required';
  END IF;

  v_amount := ROUND(p_amount, 2);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  IF p_payment_date IS NULL THEN
    RAISE EXCEPTION 'Payment date is required';
  END IF;

  IF p_payment_method NOT IN ('Cash', 'Bank Transfer', 'UPI', 'Card', 'Cheque', 'Other') THEN
    RAISE EXCEPTION 'Invalid payment method: %', p_payment_method;
  END IF;

  SELECT id, status, total, currency
  INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found or access denied';
  END IF;

  IF v_invoice.status = 'Draft' THEN
    RAISE EXCEPTION 'Cannot record a payment against a Draft invoice. Mark the invoice as Sent first.';
  END IF;

  IF v_invoice.status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cannot record a payment against a Cancelled invoice.';
  END IF;

  SELECT COALESCE(ROUND(SUM(amount), 2), 0)
  INTO v_total_paid
  FROM public.payments
  WHERE invoice_id = p_invoice_id
    AND user_id = v_user_id
    AND status = 'Completed';

  v_outstanding := ROUND(v_invoice.total - v_total_paid, 2);

  IF v_outstanding <= 0 THEN
    RAISE EXCEPTION 'Invoice is already fully paid.';
  END IF;

  IF v_amount > v_outstanding THEN
    RAISE EXCEPTION 'Payment amount (%) exceeds outstanding balance (%)', v_amount, v_outstanding;
  END IF;

  v_payment_number := public.next_document_number('payment');

  INSERT INTO public.payments (
    user_id, invoice_id, payment_number, amount, payment_date,
    payment_method, reference_number, notes, status
  )
  VALUES (
    v_user_id, p_invoice_id, v_payment_number, v_amount, p_payment_date,
    p_payment_method,
    NULLIF(TRIM(COALESCE(p_reference_number, '')), ''),
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    'Completed'
  )
  RETURNING id INTO v_payment_id;

  v_summary := public.recalculate_invoice_payment_status(p_invoice_id);

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'payment_number', v_payment_number,
    'invoice_id', p_invoice_id,
    'invoice_status', v_summary->>'status',
    'total_paid', (v_summary->>'total_paid')::NUMERIC(14,2),
    'outstanding_balance', (v_summary->>'outstanding_balance')::NUMERIC(14,2)
  );
END;
$$;

-- 6. Transactional, auditable Reverse Payment RPC
CREATE OR REPLACE FUNCTION public.reverse_payment(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_payment RECORD;
  v_clean_reason TEXT;
  v_summary JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_clean_reason := TRIM(COALESCE(p_reason, ''));
  IF v_clean_reason = '' THEN
    RAISE EXCEPTION 'A reversal reason is required';
  END IF;

  SELECT id, invoice_id, payment_number, status
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found or access denied';
  END IF;

  IF v_payment.status = 'Reversed' THEN
    RAISE EXCEPTION 'Payment % has already been reversed', v_payment.payment_number;
  END IF;

  PERFORM 1
  FROM public.invoices
  WHERE id = v_payment.invoice_id AND user_id = v_user_id
  FOR UPDATE;

  UPDATE public.payments
  SET
    status = 'Reversed',
    reversal_reason = v_clean_reason,
    reversed_at = now()
  WHERE id = p_payment_id AND user_id = v_user_id;

  v_summary := public.recalculate_invoice_payment_status(v_payment.invoice_id);

  RETURN jsonb_build_object(
    'payment_id', v_payment.id,
    'payment_number', v_payment.payment_number,
    'invoice_id', v_payment.invoice_id,
    'invoice_status', v_summary->>'status',
    'total_paid', (v_summary->>'total_paid')::NUMERIC(14,2),
    'outstanding_balance', (v_summary->>'outstanding_balance')::NUMERIC(14,2)
  );
END;
$$;

-- 7. Function execute grants
REVOKE ALL ON FUNCTION public.next_document_number(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_document_number(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.recalculate_invoice_payment_status(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recalculate_invoice_payment_status(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.record_payment(UUID, NUMERIC, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(UUID, NUMERIC, DATE, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.reverse_payment(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reverse_payment(UUID, TEXT) TO authenticated;
