import type {
  PdpComplianceOverviewResponse,
  PdpProcessingClassification,
  PdpSubjectType,
} from "@japra/api-contract";
import { apiRequest } from "../../apiClient";

async function unwrap<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiRequest<T & { message?: string; error?: string }>(path, init);
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? `Request failed (${res.status})`);
  }
  return res.data;
}

export function fetchPdpComplianceOverview(): Promise<PdpComplianceOverviewResponse> {
  return unwrap<PdpComplianceOverviewResponse>("/api/workspace/compliance/pdp/overview");
}

export function requestPdpSubjectExport(payload: {
  subject_type: PdpSubjectType;
  subject_id: string;
}): Promise<{ request_id: string; status: string; exported_data: Record<string, unknown> }> {
  return unwrap("/api/workspace/compliance/pdp/export", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function requestPdpSubjectErasure(payload: {
  subject_type: PdpSubjectType;
  subject_id: string;
  legal_basis_note?: string;
  tax_data?: { nik?: string; npwp?: string };
}): Promise<{
  request_id: string;
  pseudonym_id: string;
  redacted_label: string;
  legal_override_applied: boolean;
}> {
  return unwrap("/api/workspace/compliance/pdp/erasure", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function upsertTenantRopaRecord(payload: {
  activity_code: string;
  activity_name: string;
  purpose: string;
  legal_basis: string;
  processing_classification: PdpProcessingClassification;
  data_categories: string[];
  retention_policy: string;
}): Promise<{ id: string; activity_code: string; status: string }> {
  return unwrap("/api/workspace/compliance/pdp/ropa", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
