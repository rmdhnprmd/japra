export type EntityType = "UMKM" | "CV" | "PT";
export type SodProfile = "STRICT" | "LIGHT";
export type BusinessUnitType = "RETAIL" | "SERVICES" | "MANUFACTURING" | "AGENCY";
export type ManagerLimitPreset = "CONSERVATIVE" | "MODERATE" | "FLEXIBLE" | "CONFIGURE_LATER";

export type DocumentTraceStepStatus =
  | "completed"
  | "active"
  | "partial"
  | "pending"
  | "warning"
  | "cancelled";

export interface DocumentTraceLinkDto {
  id: string;
  number: string;
  status: string;
  href: string | null;
  is_current: boolean;
  meta: string | null;
}

export interface DocumentTraceActionDto {
  label: string;
  href: string | null;
}

export interface DocumentTraceEligibleUserDto {
  id: string;
  full_name: string;
  role_label: string;
  avatar_data_url?: string | null;
}

export interface DocumentTraceResponsibilityDto {
  action_label: string;
  role_labels: string[];
  eligible_users: DocumentTraceEligibleUserDto[];
  total_eligible_count: number;
  is_viewer_eligible: boolean;
  sod_restricted: boolean;
}

export interface DocumentTraceReminderDto {
  can_remind: boolean;
  document_type: string;
  document_id: string;
  stage_key: string;
  cooldown_minutes: number;
  next_available_at: string | null;
  last_reminded_at: string | null;
  last_reminded_by: string | null;
}

export interface SendDocumentReminderRequestDto {
  document_type: string;
  document_id: string;
  stage_key: string;
}

export interface SendDocumentReminderResponseDto {
  data: {
    recipient_count: number;
    reminder: DocumentTraceReminderDto;
  };
}

export interface DocumentTraceStepDto {
  key: string;
  icon_key: string;
  label: string;
  status: DocumentTraceStepStatus;
  status_label: string;
  timestamp: string | null;
  actor_name: string | null;
  actor_avatar_data_url?: string | null;
  metric_text: string | null;
  explainer_text: string;
  is_current_stage: boolean;
  documents: DocumentTraceLinkDto[];
  next_action: DocumentTraceActionDto | null;
  next_responsibility?: DocumentTraceResponsibilityDto | null;
  reminder?: DocumentTraceReminderDto | null;
}

export type DocumentSlaState =
  | "on_track"
  | "at_risk"
  | "breached"
  | "paused"
  | "completed_on_time"
  | "completed_overdue"
  | "cancelled";

export interface DocumentSlaDto {
  approval_item_id: string;
  approval_href: string;
  subject_type: string;
  status: string;
  tier_level: number;
  approver_label: string;
  sla_state: DocumentSlaState;
  started_at: string | null;
  sla_due_at: string | null;
  sla_paused_at: string | null;
  decided_at: string | null;
  timezone: string;
  remaining_seconds: number | null;
  total_window_seconds: number | null;
  elapsed_percent: number;
  is_active: boolean;
  is_overdue: boolean;
}

export interface PaginationMetaDto {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  from: number | null;
  to: number | null;
  has_more: boolean;
}

export interface DocumentTraceDto {
  flow_key: string;
  flow_variant: "standard" | "standalone";
  current_stage_key: string;
  current_document_id: string;
  progress_percent: number;
  summary_text: string;
  sla?: DocumentSlaDto | null;
  steps: DocumentTraceStepDto[];
}
