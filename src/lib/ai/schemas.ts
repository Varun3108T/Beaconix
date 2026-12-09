import { z } from "zod";

export const draftQuotationRequestSchema = z.object({
  jobDescription: z
    .string()
    .trim()
    .min(10, "Please describe the job in at least 10 characters.")
    .max(3000, "Job description must be 3,000 characters or fewer."),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/)
    .optional(),
});

export const aiQuotationLineItemSchema = z.object({
  description: z.string().trim().min(1).max(240),
  quantity: z.number().finite().positive().max(100000),
  unit: z.string().trim().max(32).default(""),
  unit_price: z.number().finite().nonnegative().max(100000000),
  discount_percent: z.number().finite().min(0).max(100).default(0),
  tax_percent: z.number().finite().min(0).max(100).default(18),
});

export const aiQuotationDraftSchema = z.object({
  items: z.array(aiQuotationLineItemSchema).min(1).max(25),
  notes: z.string().trim().max(1500).default(""),
  suggestedValidDays: z.number().int().min(1).max(90).default(14),
});

export type AiQuotationDraft = z.infer<typeof aiQuotationDraftSchema>;

export const extractCustomerRequestSchema = z.object({
  enquiryText: z
    .string()
    .trim()
    .min(6, "Please paste an enquiry message (at least 6 characters).")
    .max(3000, "Enquiry message must be 3,000 characters or fewer."),
});

export const aiCustomerExtractionSchema = z.object({
  name: z.string().trim().max(140).default(""),
  phone: z.string().trim().max(40).default(""),
  email: z.string().trim().max(160).default(""),
  address: z.string().trim().max(300).default(""),
  notes: z.string().trim().max(1000).default(""),
  suggestedJobTitle: z.string().trim().max(160).default(""),
});

export type AiCustomerExtraction = z.infer<typeof aiCustomerExtractionSchema>;
