export interface ApprovalTimelineEntryDto {
  action: string;
  actor_id?: string | null;
  actor_name: string;
  role: string;
  tier_level?: number;
  rule_code?: string | null;
  notes?: string | null;
  settlement?: Record<string, unknown> | null;
  at: string;
}

export type ApprovalTabKey =
  | "needs_my_decision"
  | "payroll_final"
  | "pending"
  | "escalated"
  | "history"
  | "my_submissions";

export interface ApprovalItemDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code: string | null;
  branch_timezone: string;
  subject_type: string;
  subject_id: string;
  subject_reference: string | null;
  subject_summary: string | null;
  maker_user_id: string;
  maker_name: string;
  amount: number;
  tier_level: 1 | 2;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REQUEST_CHANGES" | "ESCALATED" | "CANCELLED";
  rule_code: string | null;
  resubmit_count: number;
  version: number;
  first_submitted_at: string | null;
  cumulative_age_hours: number;
  sla_due_at: string | null;
  sla_paused_at: string | null;
  is_overdue: boolean;
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  has_anomaly_flag: boolean;
  requires_single_owner_override: boolean;
  is_payroll_final: boolean;
  payroll_sub_batch: "REGULAR" | "EXECUTIVE" | "OWNER" | null;
  is_period_reopen: boolean;
  auditor_oversight?: {
    requires_auditor_oversight: boolean;
    auditor_challenge_expires_at: string | null;
    dev_auditor_token?: string | null;
  } | null;
  bulk_eligible: boolean;
  bulk_ineligible_reason: string | null;
  is_maker: boolean;
  can_approve: boolean;
  can_resubmit: boolean;
  timeline: ApprovalTimelineEntryDto[];
}

export interface ApprovalsIndexResponseDto {
  tab: ApprovalTabKey;
  counts: {
    needs_my_decision: number;
    payroll_final: number;
    pending: number;
    escalated: number;
    my_submissions: number;
  };
  subscription_read_only: boolean;
  can_access_payroll_final: boolean;
  is_deputy: boolean;
  items: ApprovalItemDto[];
}

export interface BulkApproveResultDto {
  approved_count: number;
  skipped_count: number;
  summary: string;
  approved_ids: string[];
  skipped: Array<{
    id: string;
    subject_reference?: string | null;
    reason: string;
    rule_code: string | null;
  }>;
}
