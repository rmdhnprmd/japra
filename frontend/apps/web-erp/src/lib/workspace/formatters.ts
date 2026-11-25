export function formatIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDateTimeId(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  return new Date(value).toLocaleString("id-ID");
}
