-- Phase 8 Security Hardening:
-- Applied to Supabase as: harden_payments_security_and_rpcs
-- 1. Revoke direct INSERT, UPDATE, DELETE on public.payments from authenticated (SELECT-only via RLS).
-- 2. Restrict recalculate_invoice_payment_status to internal execution only (revoke from authenticated).
-- 3. Harden record_payment and reverse_payment as narrowly scoped SECURITY DEFINER RPCs with explicit
--    auth.uid() and ownership checks, immutable search_path, and fully qualified object references.

-- 1. Restrict public.payments table grants to SELECT-only for authenticated users
REVOKE ALL ON TABLE public.payments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.payments TO authenticated;

-- 2. Harden recalculate_invoice_payment_status as internal-only helper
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

REVOKE ALL ON FUNCTION public.recalculate_invoice_payment_status(UUID) FROM PUBLIC, anon, authenticated;

-- 3. Harden record_payment as narrowly scoped SECURITY DEFINER RPC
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
SECURITY DEFINER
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

  IF p_invoice_id IS NULL THEN
    RAISE EXCEPTION 'Invoice ID is required';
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

  IF p_payment_method IS NULL OR p_payment_method NOT IN ('Cash', 'Bank Transfer', 'UPI', 'Card', 'Cheque', 'Other') THEN
    RAISE EXCEPTION 'Invalid payment method: %', COALESCE(p_payment_method, 'NULL');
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

REVOKE ALL ON FUNCTION public.record_payment(UUID, NUMERIC, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(UUID, NUMERIC, DATE, TEXT, TEXT, TEXT) TO authenticated;

-- 4. Harden reverse_payment as narrowly scoped SECURITY DEFINER RPC
CREATE OR REPLACE FUNCTION public.reverse_payment(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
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

  IF p_payment_id IS NULL THEN
    RAISE EXCEPTION 'Payment ID is required';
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

REVOKE ALL ON FUNCTION public.reverse_payment(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reverse_payment(UUID, TEXT) TO authenticated;
