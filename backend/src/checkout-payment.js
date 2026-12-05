import { z } from "zod";

export const checkoutPaymentDetailsSchema = z.object({
  provider: z.enum(["edahab", "zaad", "bank_transfer", "sahal", "evc_plus"]),
  senderPhone: z.string().trim().min(5).max(40),
  paidAmount: z.number().finite().positive().max(1_000_000_000)
});

export function checkoutPaymentMethod(provider) {
  return provider === "bank_transfer" ? "bank_transfer" : "mobile_money";
}

export function paymentAmountMatchesTotal(amount, total) {
  if (!Number.isFinite(amount) || !Number.isFinite(total)) return false;
  return Math.round((amount + Number.EPSILON) * 100) === Math.round((total + Number.EPSILON) * 100);
}
