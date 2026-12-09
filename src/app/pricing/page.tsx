import type { Metadata } from "next";
import PricingPage from "@/components/landing/PricingPage";

export const metadata: Metadata = {
  title: "Pricing — Beaconix",
  description:
    "Simple, transparent pricing for Beaconix CRM, visual job scheduling, GST-ready quotations, invoices, and payment receipts.",
};

export default function PricingRoutePage() {
  return <PricingPage />;
}
