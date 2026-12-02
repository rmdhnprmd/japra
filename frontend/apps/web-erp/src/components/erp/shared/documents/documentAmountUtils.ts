import { formatIdr } from "@/lib/workspace/formatters";

/**
 * Derives gross subtotal, discount, and tax amount for consistent ERP document card price breakdowns.
 */
export function computeDocumentCardAmounts(
  totalAmount: number,
  subtotal: number,
  discountAmount = 0,
): {
  grossSubtotal: number;
  discountAmount: number;
  taxAmount: number;
} {
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.max(0, Math.round((totalAmount - netSubtotal) * 100) / 100);
  return {
    grossSubtotal: subtotal,
    discountAmount,
    taxAmount,
  };
}

/**
 * Formats the secondary subtotal/discount/PPN breakdown displayed beneath the card total.
 */
export function formatDocumentBreakdownLabel(
  grossSubtotal: number,
  taxAmount: number,
  discountAmount = 0,
): string | null {
  if (taxAmount <= 0 && discountAmount <= 0) return null;
  const parts = [`Subtotal ${formatIdr(grossSubtotal)}`];
  if (discountAmount > 0) parts.push(`- Disc ${formatIdr(discountAmount)}`);
  if (taxAmount > 0) parts.push(`+ PPN ${formatIdr(taxAmount)}`);
  return parts.join(" ");
}
