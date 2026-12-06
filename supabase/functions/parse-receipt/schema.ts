// The receipt shape every provider must return. Claude is held to it by
// structured outputs (the API guarantees the JSON matches); OpenAI's reply is
// checked against the same schema after the fact.

import { z } from "npm:zod@4.6.7";

// A fresh schema per field so each keeps its own description (a shared one
// becomes a $ref and loses them). Plain number rather than .int(): zod's
// safe-integer bounds would end up as noise in the description, and index.ts
// rounds every amount anyway.
const cents = (what = "Amount") => z.number().describe(`${what}, as a whole number of cents. $12.34 is 1234.`);

const LineAdjustment = z.object({
  label: z.string(),
  amount: cents(),
});

export const ReceiptSchema = z.object({
  merchant: z.string().describe("Business name as printed"),
  date: z.string().nullable().describe("Purchase date as YYYY-MM-DD, or null if not printed"),
  items: z.array(z.object({
    name: z.string().describe("Item name as printed"),
    basePrice: cents("Unit price before add-ons or discounts"),
    quantity: z.number().describe("Whole number of units, at least 1"),
    extras: z.array(LineAdjustment).describe(
      "Add-ons (positive cents) and discounts (negative cents) for this item; empty if none",
    ),
  })),
  tax: cents("Tax"),
  tip: cents("Tip"),
  fees: z.array(LineAdjustment).describe("Service, delivery, resort fees and similar"),
  total: cents("Total actually printed on the receipt (0 if none is printed)"),
  confidence: z.number().describe("Your honest estimate, 0 to 1, of how accurately you read the receipt"),
});

export type ReceiptJson = z.infer<typeof ReceiptSchema>;
