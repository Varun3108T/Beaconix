# Beaconix

**One calm workspace for your entire business motion.**

Beaconix is a multi-tenant business management web application for Indian service businesses, built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase PostgreSQL with Row-Level Security (RLS).

---

## Features

- **Customers & Job Pipelines** — Track active customers, assign jobs with due dates, filter by status, and monitor real-time completion rates.
- **Visual Job Calendar** — Plan daily, weekly, and monthly fieldwork on an interactive calendar with a slide-over day drawer and overdue alerts.
- **Quotations → Invoices** — Build itemized quotes with decimal-exact discounts and GST (`decimal.js`), then convert accepted quotes into sequentially numbered invoices atomically via PostgreSQL RPCs.
- **Partial Payments & Receipts** — Record partial or full payments, reverse mistakes with audit trails, and generate historical payment receipt PDFs.
- **Multi-Currency Reports** — Track revenue, receivables aging buckets, and customer performance with strict currency isolation and CSV/PDF exports.
- **Branded PDFs & Immutable Issuer Snapshots** — Configure your logo, GSTIN, default currency, and payment instructions. Issued quotations, invoices, and receipts freeze their business snapshot permanently.
- **AI Assistance (Human-in-the-Loop)** — Server-side AI helpers to draft quotation line items from a job description (`/api/ai/draft-quotation`) and extract customer details from pasted enquiry messages (`/api/ai/extract-customer`). Outputs are validated with Zod and loaded as editable drafts — nothing is ever saved or issued automatically.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) · React 19 · TypeScript 5
- **Styling & Motion:** Tailwind CSS 4 · Motion (`motion/react`) · Lucide Icons · Lazy-loaded 3D monolith with mobile & `prefers-reduced-motion` fallback
- **Database & Auth:** Supabase PostgreSQL · Supabase Auth (`@supabase/ssr`) · Supabase Storage · Row-Level Security (RLS)
- **Billing & PDFs:** `decimal.js` · `jsPDF` · `jspdf-autotable`
- **AI Validation:** Zod · Server-only provider-agnostic wrapper (`openai`, `anthropic`, or `gemini`)
- **Hosting:** Vercel

---

## Architecture

```mermaid
flowchart TD
    Browser["Browser (Next.js React UI)"] --> NextApp["Next.js App Router (SSR & Route Handlers)"]
    NextApp --> SupaAuth["Supabase Auth (SSR Cookies)"]
    NextApp --> SupaDB["Supabase PostgreSQL (Multi-tenant RLS + RPCs)"]
    NextApp --> SupaStorage["Supabase Storage (Business Logos)"]
    NextApp --> AI["/api/ai/* (Rate-limited, Zod-validated Wrapper)"]
    AI --> LLM["AI Provider (OpenAI / Anthropic / Gemini)"]
```

---

## Local Setup

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/Varun3108T/Beaconix.git
   cd Beaconix
   npm install
   ```

2. **Configure environment variables:**
   Create `.env.local` in the project root with the variables listed below.

3. **Apply Supabase migrations:**
   Apply the SQL migrations in `supabase/migrations/` in chronological order against your Supabase project.

4. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Run verification checks:**
   ```bash
   npm test
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

---

## Required Environment Variables

| Variable | Scope | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Your Supabase anon/publishable key |
| `AI_PROVIDER` | Server-only | AI provider: `openai`, `anthropic`, or `gemini` (defaults to `openai`) |
| `AI_API_KEY` | Server-only | API key for the selected AI provider (never exposed to browser code) |
| `AI_MODEL` | Server-only | Optional model override (e.g., `gpt-4o-mini`, `claude-3-5-haiku-latest`, `gemini-2.0-flash`) |

---

## Screenshots

> *Screenshots coming soon — add captures of the Landing Page, Workspace Dashboard, Visual Job Calendar, GST Quotation/Invoice Builder, AI Draft Assistant, and Reports & Aging views here.*

---

## Feedback & Issues

Found a bug or have a feature suggestion? Open an issue on [GitHub Issues](https://github.com/Varun3108T/Beaconix/issues).
