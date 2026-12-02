export type PdpRequestType = "EXPORT" | "ERASURE";
export type PdpSubjectType = "USER" | "EMPLOYEE" | "CUSTOMER" | "SUPPLIER";
export type PdpProcessingClassification = "PSEUDONYMIZATION" | "ENCRYPTION" | "ANONYMIZATION";

export interface PdpDataSubjectRequestItem {
  id: string;
  request_type: PdpRequestType;
  subject_type: PdpSubjectType;
  subject_id: string;
  status: "PENDING" | "COMPLETED" | "FAILED";
  pseudonym_id: string | null;
  redacted_label: string | null;
  legal_override_applied: boolean;
  legal_basis_note: string | null;
  result_summary: Record<string, unknown>;
  processed_at: string | null;
  created_at: string;
}

export interface TenantRopaRecordItem {
  id: string;
  activity_code: string;
  activity_name: string;
  purpose: string;
  legal_basis: string;
  processing_classification: PdpProcessingClassification;
  data_categories: string[];
  retention_policy: string;
  is_active: boolean;
}

export interface TaxVaultMetadataItem {
  id: string;
  entity_type: string;
  entity_id: string;
  pseudonym_id: string;
  kms_key_id: string;
  retention_until: string;
  created_at: string;
}

export interface EscalationFatigueAlert {
  triggered: boolean;
  threshold_per_day: number;
  consecutive_business_days_required: number;
  daily_counts: Array<{
    date: string;
    escalated_count: number;
    exceeds_threshold: boolean;
  }>;
  recommendation: string | null;
}

export interface PdpComplianceOverviewResponse {
  data_subject_requests: PdpDataSubjectRequestItem[];
  ropa_records: TenantRopaRecordItem[];
  tax_vault_summary: {
    total_records: number;
    entries: TaxVaultMetadataItem[];
  };
  escalation_fatigue_alert: EscalationFatigueAlert;
}
