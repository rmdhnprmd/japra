import type { WorkspaceContextDto } from "@japra/api-contract";

export interface DocumentBrandSource {
  branch_id?: string | null;
  branch_code?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  brand_name?: string | null;
  legal_name?: string | null;
  show_legal_subtitle?: boolean;
  logo_data_url?: string | null;
}

export interface ResolvedDocumentBrand {
  brandName: string;
  legalName: string | null;
  showLegalSubtitle: boolean;
  logoDataUrl: string | null;
  branchName: string | null;
  branchCode: string | null;
  branchLabel: string;
  branchAddress: string | null;
  branchPhone: string | null;
}

/**
 * Resolves printable A4 brand identity fields from a document payload with clean
 * fallbacks to the active workspace tenant and matching branch context.
 */
export function resolveDocumentBrandContext(
  doc: DocumentBrandSource,
  context: WorkspaceContextDto | null,
  fallbackBrandName?: string,
): ResolvedDocumentBrand {
  const ctxBranch = context?.user.branch;
  const branchMatchesContext = Boolean(ctxBranch && (!doc.branch_id || ctxBranch.id === doc.branch_id));
  const brandName =
    doc.brand_name?.trim() ||
    context?.tenant?.display_name?.trim() ||
    fallbackBrandName?.trim() ||
    "Company";
  const legalName = doc.legal_name?.trim() || context?.tenant?.legal_name?.trim() || null;
  const branchName = doc.branch_name ?? (branchMatchesContext ? ctxBranch?.name ?? null : null);
  const branchCode = doc.branch_code ?? (branchMatchesContext ? ctxBranch?.code ?? null : null);

  return {
    brandName,
    legalName,
    showLegalSubtitle:
      doc.show_legal_subtitle ??
      Boolean(legalName && legalName.toLowerCase() !== brandName.toLowerCase()),
    logoDataUrl: doc.logo_data_url ?? context?.tenant?.logo_data_url ?? null,
    branchName,
    branchCode,
    branchLabel: `${branchName ?? "Branch Office"}${branchCode ? ` (${branchCode})` : ""}`,
    branchAddress: doc.branch_address ?? (branchMatchesContext ? ctxBranch?.address ?? null : null),
    branchPhone: doc.branch_phone ?? (branchMatchesContext ? ctxBranch?.phone_number ?? null : null),
  };
}

/**
 * Formats a document creator/approver display label with optional role prefix without duplicating role text.
 */
export function formatDocumentUserWithRole(
  name: string | null | undefined,
  roleLabel: string | null | undefined,
  fallback: string,
): string {
  const cleanName = name?.trim() ?? "";
  if (!cleanName) return fallback;
  const cleanRole = roleLabel?.trim() ?? "";
  if (!cleanRole) return cleanName;
  const escapedRole = cleanRole.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = cleanName
    .replace(new RegExp(`^${escapedRole}(?:\\s*[-–—:]\\s*|\\s+)`, "i"), "")
    .trim();
  if (cleanName.toLowerCase() === cleanRole.toLowerCase() || !stripped) {
    return cleanRole;
  }
  return `${cleanRole} - ${stripped}`;
}
