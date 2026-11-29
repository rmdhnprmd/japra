const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Tunai",
  QRIS: "QRIS",
  DEBIT_CARD: "Kartu Debit",
  TRANSFER: "Transfer",
  SPLIT: "Split Bayar",
};

export function formatPaymentMethodLabel(method: string | null | undefined): string {
  if (!method) return "—";
  const mapped = PAYMENT_METHOD_LABELS[method];
  if (mapped) return mapped;
  return method
    .trim()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}
