import type { Metadata } from "next";
import FeaturesPage from "@/components/landing/FeaturesPage";

export const metadata: Metadata = {
  title: "Features — Beaconix",
  description:
    "Explore Beaconix modules: Customer CRM, Visual Job Calendar, GST Quotations & Invoices, Partial Payment Receipts, and Multi-Tenant RLS Security.",
};

export default function FeaturesRoutePage() {
  return <FeaturesPage />;
}
