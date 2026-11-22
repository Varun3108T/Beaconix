-- Phase 9: Reporting Indexes & Server-Side Tenant-Scoped Aggregation RPC
-- Applied to Supabase as: add_reporting_indexes_and_rpc

-- 1. Composite indexes justified by date-range and payment-status reporting queries
CREATE INDEX IF NOT EXISTS idx_invoices_user_issue_date
  ON public.invoices (user_id, issue_date);

CREATE INDEX IF NOT EXISTS idx_payments_user_payment_date
  ON public.payments (user_id, payment_date);

CREATE INDEX IF NOT EXISTS idx_payments_invoice_status
  ON public.payments (invoice_id, status);

-- 2. Server-side financial report aggregation RPC (SECURITY INVOKER -> respects RLS)
CREATE OR REPLACE FUNCTION public.get_financial_report(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_today DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_today DATE := COALESCE(p_today, CURRENT_DATE);
  v_prev_start DATE := NULL;
  v_prev_end DATE := NULL;
  v_span_days INTEGER;
  v_result JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_start_date IS NOT NULL AND p_end_date IS NOT NULL AND p_start_date > p_end_date THEN
    RAISE EXCEPTION 'Start date cannot be later than end date';
  END IF;

  IF p_start_date IS NOT NULL AND p_end_date IS NOT NULL THEN
    v_span_days := (p_end_date - p_start_date) + 1;
    v_prev_end := p_start_date - 1;
    v_prev_start := p_start_date - v_span_days;
  END IF;

  WITH
  invoice_paid_all AS (
    SELECT
      p.invoice_id,
      COALESCE(ROUND(SUM(p.amount), 2), 0) AS total_paid
    FROM public.payments p
    WHERE p.user_id = v_user_id
      AND p.status = 'Completed'
    GROUP BY p.invoice_id
  ),
  issued_invoices AS (
    SELECT
      i.id,
      i.customer_id,
      i.invoice_number,
      i.customer_name,
      i.issue_date,
      i.due_date,
      i.status,
      TRIM(i.currency) AS currency,
      i.total,
      COALESCE(ip.total_paid, 0) AS amount_paid,
      GREATEST(ROUND(i.total - COALESCE(ip.total_paid, 0), 2), 0) AS outstanding_amount
    FROM public.invoices i
    LEFT JOIN invoice_paid_all ip ON ip.invoice_id = i.id
    WHERE i.user_id = v_user_id
      AND i.status NOT IN ('Draft', 'Cancelled')
  ),
  period_invoices AS (
    SELECT *
    FROM issued_invoices
    WHERE (p_start_date IS NULL OR issue_date >= p_start_date)
      AND (p_end_date IS NULL OR issue_date <= p_end_date)
  ),
  prev_period_invoices AS (
    SELECT currency, COALESCE(ROUND(SUM(total), 2), 0) AS prev_invoiced
    FROM issued_invoices
    WHERE v_prev_start IS NOT NULL
      AND issue_date >= v_prev_start
      AND issue_date <= v_prev_end
    GROUP BY currency
  ),
  all_payments AS (
    SELECT
      p.id,
      p.payment_number,
      p.invoice_id,
      i.invoice_number,
      i.customer_id,
      i.customer_name,
      TRIM(i.currency) AS currency,
      p.payment_date,
      p.payment_method,
      p.amount,
      p.status
    FROM public.payments p
    JOIN public.invoices i ON i.id = p.invoice_id AND i.user_id = v_user_id
    WHERE p.user_id = v_user_id
  ),
  period_payments AS (
    SELECT *
    FROM all_payments
    WHERE (p_start_date IS NULL OR payment_date >= p_start_date)
      AND (p_end_date IS NULL OR payment_date <= p_end_date)
  ),
  prev_period_payments AS (
    SELECT currency, COALESCE(ROUND(SUM(amount), 2), 0) AS prev_collected
    FROM all_payments
    WHERE v_prev_start IS NOT NULL
      AND status = 'Completed'
      AND payment_date >= v_prev_start
      AND payment_date <= v_prev_end
    GROUP BY currency
  ),
  currencies_cte AS (
    SELECT DISTINCT currency FROM (
      SELECT currency FROM issued_invoices
      UNION
      SELECT currency FROM all_payments
    ) c
    ORDER BY currency
  ),
  open_receivables AS (
    SELECT
      id,
      invoice_number,
      customer_id,
      customer_name,
      issue_date,
      due_date,
      currency,
      total,
      amount_paid,
      outstanding_amount,
      CASE
        WHEN due_date IS NOT NULL AND due_date < v_today THEN (v_today - due_date)
        ELSE 0
      END AS days_overdue,
      CASE
        WHEN due_date IS NULL OR due_date >= v_today THEN 'not_yet_due'
        WHEN (v_today - due_date) BETWEEN 1 AND 30 THEN 'days_1_30'
        WHEN (v_today - due_date) BETWEEN 31 AND 60 THEN 'days_31_60'
        WHEN (v_today - due_date) BETWEEN 61 AND 90 THEN 'days_61_90'
        ELSE 'days_over_90'
      END AS aging_bucket,
      CASE
        WHEN due_date IS NOT NULL AND due_date < v_today THEN 'Overdue'
        WHEN amount_paid > 0 THEN 'Partially Paid'
        ELSE 'Sent'
      END AS effective_status
    FROM issued_invoices
    WHERE outstanding_amount > 0
  ),
  revenue_summary AS (
    SELECT
      c.currency,
      COALESCE((SELECT ROUND(SUM(pi.total), 2) FROM period_invoices pi WHERE pi.currency = c.currency), 0) AS total_invoiced,
      COALESCE((SELECT COUNT(*) FROM period_invoices pi WHERE pi.currency = c.currency), 0) AS invoice_count,
      COALESCE((SELECT ROUND(SUM(pp.amount), 2) FROM period_payments pp WHERE pp.currency = c.currency AND pp.status = 'Completed'), 0) AS total_collected,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency), 0) AS outstanding_balance,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.days_overdue > 0), 0) AS overdue_balance,
      COALESCE((SELECT prev.prev_invoiced FROM prev_period_invoices prev WHERE prev.currency = c.currency), 0) AS prev_invoiced,
      COALESCE((SELECT prev.prev_collected FROM prev_period_payments prev WHERE prev.currency = c.currency), 0) AS prev_collected
    FROM currencies_cte c
  ),
  use_daily AS (
    SELECT (p_start_date IS NOT NULL AND p_end_date IS NOT NULL AND (p_end_date - p_start_date) <= 31) AS is_daily
  ),
  invoiced_buckets AS (
    SELECT
      pi.currency,
      CASE WHEN (SELECT is_daily FROM use_daily) THEN TO_CHAR(pi.issue_date, 'YYYY-MM-DD') ELSE TO_CHAR(pi.issue_date, 'YYYY-MM') END AS period_key,
      ROUND(SUM(pi.total), 2) AS invoiced
    FROM period_invoices pi
    GROUP BY 1, 2
  ),
  collected_buckets AS (
    SELECT
      pp.currency,
      CASE WHEN (SELECT is_daily FROM use_daily) THEN TO_CHAR(pp.payment_date, 'YYYY-MM-DD') ELSE TO_CHAR(pp.payment_date, 'YYYY-MM') END AS period_key,
      ROUND(SUM(pp.amount), 2) AS collected
    FROM period_payments pp
    WHERE pp.status = 'Completed'
    GROUP BY 1, 2
  ),
  revenue_series AS (
    SELECT
      COALESCE(ib.currency, cb.currency) AS currency,
      COALESCE(ib.period_key, cb.period_key) AS period_key,
      COALESCE(ib.invoiced, 0) AS invoiced,
      COALESCE(cb.collected, 0) AS collected
    FROM invoiced_buckets ib
    FULL OUTER JOIN collected_buckets cb
      ON ib.currency = cb.currency AND ib.period_key = cb.period_key
    ORDER BY 1, 2
  ),
  receivables_summary AS (
    SELECT
      c.currency,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency), 0) AS total_outstanding,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.days_overdue > 0), 0) AS total_overdue,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.days_overdue = 0), 0) AS current_receivables,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.days_overdue > 0), 0) AS overdue_count,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.amount_paid > 0), 0) AS partially_paid_count,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.amount_paid = 0), 0) AS unpaid_count,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'not_yet_due'), 0) AS bucket_not_yet_due_amount,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'not_yet_due'), 0) AS bucket_not_yet_due_count,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_1_30'), 0) AS bucket_1_30_amount,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_1_30'), 0) AS bucket_1_30_count,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_31_60'), 0) AS bucket_31_60_amount,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_31_60'), 0) AS bucket_31_60_count,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_61_90'), 0) AS bucket_61_90_amount,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_61_90'), 0) AS bucket_61_90_count,
      COALESCE((SELECT ROUND(SUM(r.outstanding_amount), 2) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_over_90'), 0) AS bucket_over_90_amount,
      COALESCE((SELECT COUNT(*) FROM open_receivables r WHERE r.currency = c.currency AND r.aging_bucket = 'days_over_90'), 0) AS bucket_over_90_count
    FROM currencies_cte c
  ),
  payment_summary AS (
    SELECT
      c.currency,
      COALESCE((SELECT ROUND(SUM(pp.amount), 2) FROM period_payments pp WHERE pp.currency = c.currency AND pp.status = 'Completed'), 0) AS total_collected,
      COALESCE((SELECT COUNT(*) FROM period_payments pp WHERE pp.currency = c.currency AND pp.status = 'Completed'), 0) AS transaction_count,
      COALESCE((SELECT ROUND(AVG(pp.amount), 2) FROM period_payments pp WHERE pp.currency = c.currency AND pp.status = 'Completed'), 0) AS average_payment,
      COALESCE((SELECT ROUND(SUM(pp.amount), 2) FROM period_payments pp WHERE pp.currency = c.currency AND pp.status = 'Reversed'), 0) AS reversed_amount,
      COALESCE((SELECT COUNT(*) FROM period_payments pp WHERE pp.currency = c.currency AND pp.status = 'Reversed'), 0) AS reversed_count
    FROM currencies_cte c
  ),
  payment_methods_agg AS (
    SELECT
      pp.currency,
      pp.payment_method,
      COUNT(*) AS transaction_count,
      ROUND(SUM(pp.amount), 2) AS total_amount
    FROM period_payments pp
    WHERE pp.status = 'Completed'
    GROUP BY pp.currency, pp.payment_method
    ORDER BY pp.currency, total_amount DESC
  ),
  customer_invoiced AS (
    SELECT
      pi.customer_id,
      pi.currency,
      COUNT(*) AS invoice_count,
      ROUND(SUM(pi.total), 2) AS total_invoiced
    FROM period_invoices pi
    GROUP BY pi.customer_id, pi.currency
  ),
  customer_collected AS (
    SELECT
      pp.customer_id,
      pp.currency,
      ROUND(SUM(pp.amount), 2) AS total_collected
    FROM period_payments pp
    WHERE pp.status = 'Completed'
    GROUP BY pp.customer_id, pp.currency
  ),
  customer_outstanding AS (
    SELECT
      r.customer_id,
      r.currency,
      ROUND(SUM(r.outstanding_amount), 2) AS outstanding_balance
    FROM open_receivables r
    GROUP BY r.customer_id, r.currency
  ),
  customer_keys AS (
    SELECT customer_id, currency FROM customer_invoiced
    UNION
    SELECT customer_id, currency FROM customer_collected
    UNION
    SELECT customer_id, currency FROM customer_outstanding
  ),
  customer_perf AS (
    SELECT
      ck.customer_id,
      COALESCE(cust.name, 'Unknown Customer') AS customer_name,
      ck.currency,
      COALESCE(ci.invoice_count, 0) AS invoice_count,
      COALESCE(ci.total_invoiced, 0) AS total_invoiced,
      COALESCE(cc.total_collected, 0) AS total_collected,
      COALESCE(co.outstanding_balance, 0) AS outstanding_balance,
      CASE
        WHEN COALESCE(ci.invoice_count, 0) > 0
          THEN ROUND(COALESCE(ci.total_invoiced, 0) / ci.invoice_count, 2)
        ELSE 0
      END AS average_invoice_value
    FROM customer_keys ck
    LEFT JOIN public.customers cust ON cust.id = ck.customer_id AND cust.user_id = v_user_id
    LEFT JOIN customer_invoiced ci ON ci.customer_id = ck.customer_id AND ci.currency = ck.currency
    LEFT JOIN customer_collected cc ON cc.customer_id = ck.customer_id AND cc.currency = ck.currency
    LEFT JOIN customer_outstanding co ON co.customer_id = ck.customer_id AND co.currency = ck.currency
    ORDER BY total_invoiced DESC, total_collected DESC, customer_name ASC
  )
  SELECT jsonb_build_object(
    'meta', jsonb_build_object(
      'start_date', p_start_date,
      'end_date', p_end_date,
      'today', v_today,
      'prev_start_date', v_prev_start,
      'prev_end_date', v_prev_end,
      'granularity', CASE WHEN (SELECT is_daily FROM use_daily) THEN 'day' ELSE 'month' END,
      'total_customers', (SELECT COUNT(*) FROM public.customers WHERE user_id = v_user_id),
      'customers_with_invoices', (SELECT COUNT(DISTINCT customer_id) FROM period_invoices)
    ),
    'currencies', COALESCE((SELECT jsonb_agg(currency) FROM currencies_cte), '[]'::jsonb),
    'revenue_by_currency', COALESCE((SELECT jsonb_agg(r) FROM revenue_summary r), '[]'::jsonb),
    'revenue_series', COALESCE((SELECT jsonb_agg(s) FROM revenue_series s), '[]'::jsonb),
    'receivables_by_currency', COALESCE((SELECT jsonb_agg(rec) FROM receivables_summary rec), '[]'::jsonb),
    'receivables_rows', COALESCE((
      SELECT jsonb_agg(row_data) FROM (
        SELECT
          id, invoice_number, customer_name, issue_date, due_date,
          currency, total, amount_paid, outstanding_amount,
          days_overdue, aging_bucket, effective_status AS status
        FROM open_receivables
        ORDER BY days_overdue DESC, due_date ASC NULLS LAST, invoice_number ASC
      ) row_data
    ), '[]'::jsonb),
    'payment_summary_by_currency', COALESCE((SELECT jsonb_agg(ps) FROM payment_summary ps), '[]'::jsonb),
    'payment_methods', COALESCE((SELECT jsonb_agg(pm) FROM payment_methods_agg pm), '[]'::jsonb),
    'payment_rows', COALESCE((
      SELECT jsonb_agg(pr) FROM (
        SELECT
          id, payment_number, invoice_id, invoice_number, customer_name,
          payment_date, payment_method, currency, amount, status
        FROM period_payments
        ORDER BY payment_date DESC, payment_number DESC
      ) pr
    ), '[]'::jsonb),
    'customer_performance', COALESCE((SELECT jsonb_agg(cp) FROM customer_perf cp), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_financial_report(DATE, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_financial_report(DATE, DATE, DATE) TO authenticated;
