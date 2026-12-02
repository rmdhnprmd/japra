import { formatIdr } from "@/lib/workspace/formatters";

export interface DocumentShareSummaryOptions {
  greetingName: string;
  introLine: string;
  metadataLines: Array<string | null | undefined>;
  lineSummaries: string[];
  totalLabel: string;
  totalAmount: number;
  notes?: string | null;
  closingLine: string;
}

/**
 * Formats a standardized multi-line summary body shared by document email and WhatsApp exports.
 */
export function buildDocumentShareSummaryText({
  greetingName,
  introLine,
  metadataLines,
  lineSummaries,
  totalLabel,
  totalAmount,
  notes,
  closingLine,
}: DocumentShareSummaryOptions): string {
  const parts = [
    `Hello ${greetingName},`,
    introLine,
    "",
    ...metadataLines.filter((line): line is string => Boolean(line)),
    "",
    "Line Items:",
    ...lineSummaries,
    "",
    `${totalLabel}: ${formatIdr(totalAmount)}`,
    notes ? `Notes: ${notes}` : null,
    "",
    closingLine,
  ].filter((part): part is string => part !== null);

  return parts.join("\n");
}

/**
 * Builds a mailto: fallback URL with optional custom message prepended to a document summary.
 */
export function buildDocumentMailtoUrl({
  email,
  subject,
  summary,
  customMessage,
}: {
  email: string;
  subject: string;
  summary: string;
  customMessage?: string;
}): string {
  const trimmedMessage = customMessage?.trim();
  const body = trimmedMessage ? `${trimmedMessage}\n\n${summary}` : summary;

  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Normalizes Indonesian phone input (08..., +62..., 62...) into WhatsApp wa.me numeric format.
 */
export function normalizeIndonesianPhoneForWhatsapp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D+/g, "");
  if (digits.length < 8) return null;

  if (digits.startsWith("62")) {
    return digits;
  }
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return `62${digits}`;
}

/**
 * Builds a pre-filled WhatsApp wa.me share URL when the target phone number is valid.
 */
export function buildDocumentWhatsappUrl(
  phoneNumber: string | null | undefined,
  text: string,
): string | null {
  const normalized = normalizeIndonesianPhoneForWhatsapp(phoneNumber);
  if (!normalized) return null;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}
