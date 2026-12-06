import type {
  OversightDetailItem,
  OversightTone,
} from "@/components/shared/OversightCardPrimitives";

export type ErpAlertVariant =
  | "sod-policy"
  | "tenant-admin"
  | "permission"
  | "module"
  | "not-found"
  | "conflict"
  | "session-unavailable"
  | "suspended";

export type ErpAlertTone = OversightTone;

export type ErpAlertDetailItem = OversightDetailItem;

export interface ErpAlertExplainerStep {
  id: string;
  title: string;
  caption: string;
}

export interface ErpAlertPreset {
  tone: ErpAlertTone;
  badgeLabel: string;
  defaultTitle: string;
  defaultDescription: string;
  sceneType: "gate" | "module" | "trace";
  leftNodeLabel: string;
  centerNodeLabel: string;
  rightNodeLabel: string;
  steps: readonly [ErpAlertExplainerStep, ErpAlertExplainerStep, ErpAlertExplainerStep];
}

export const ERP_ALERT_PRESETS: Record<ErpAlertVariant, ErpAlertPreset> = {
  "sod-policy": {
    tone: "warning",
    badgeLabel: "Segregation of Duties",
    defaultTitle: "Separated by Role & SoD Policy",
    defaultDescription:
      "Segregation of Duties keeps tenant governance separate from day-to-day operational mutations. Delegate this action to an operational staff role.",
    sceneType: "gate",
    leftNodeLabel: "Governance",
    centerNodeLabel: "SoD Firewall",
    rightNodeLabel: "Operations",
    steps: [
      {
        id: "identity",
        title: "Governance role detected",
        caption: "Your active session holds Tenant Admin oversight authority.",
      },
      {
        id: "policy",
        title: "SoD boundary enforced",
        caption: "Live workspaces separate maker mutations from governance roles.",
      },
      {
        id: "held",
        title: "Action held safely",
        caption: "Operational records remain protected for audit integrity.",
      },
    ],
  },
  "tenant-admin": {
    tone: "warning",
    badgeLabel: "Tenant Governance",
    defaultTitle: "Restricted to Tenant Governance",
    defaultDescription:
      "This configuration area is reserved for Tenant Admins and Co-Admins. Contact your workspace administrator if you need changes made here.",
    sceneType: "gate",
    leftNodeLabel: "Your Role",
    centerNodeLabel: "Admin Gate",
    rightNodeLabel: "Governance",
    steps: [
      {
        id: "identity",
        title: "Session verified",
        caption: "Signed in with an operational or branch-scoped role.",
      },
      {
        id: "policy",
        title: "Clearance checked",
        caption: "Route requires Tenant Admin or Co-Admin governance authority.",
      },
      {
        id: "held",
        title: "Settings protected",
        caption: "Tenant-wide configuration stays locked against unintended edits.",
      },
    ],
  },
  permission: {
    tone: "warning",
    badgeLabel: "RBAC Permission Guard",
    defaultTitle: "Restricted by RBAC Permission",
    defaultDescription:
      "Your current role does not include the RBAC permission required for this page. Ask a Tenant Admin to review your role matrix.",
    sceneType: "gate",
    leftNodeLabel: "Role Scope",
    centerNodeLabel: "RBAC Matrix",
    rightNodeLabel: "Target Page",
    steps: [
      {
        id: "identity",
        title: "Role claims loaded",
        caption: "Workspace evaluated your assigned RBAC permission codes.",
      },
      {
        id: "policy",
        title: "Permission gap found",
        caption: "One or more required capability codes are not granted.",
      },
      {
        id: "held",
        title: "Route access held",
        caption: "Protected endpoints are skipped before any request fires.",
      },
    ],
  },
  module: {
    tone: "lavender",
    badgeLabel: "Module Scope",
    defaultTitle: "Module Not Active in This Scope",
    defaultDescription:
      "This feature depends on an ERP module or add-on that is not enabled for the currently selected branch or subscription scope.",
    sceneType: "module",
    leftNodeLabel: "Active",
    centerNodeLabel: "Module Slot",
    rightNodeLabel: "Required",
    steps: [
      {
        id: "scope",
        title: "Branch scope inspected",
        caption: "Checked active modules enabled for your selected branch.",
      },
      {
        id: "slot",
        title: "Module slot inactive",
        caption: "The required operational module is currently turned off.",
      },
      {
        id: "activate",
        title: "Switch branch or enable",
        caption: "Select an enabled branch or ask an admin to activate it.",
      },
    ],
  },
  "not-found": {
    tone: "warning",
    badgeLabel: "Document Lookup",
    defaultTitle: "Document Not Found",
    defaultDescription:
      "We could not locate this record in your active branch scope. It may have been removed, archived, or belongs to a different branch.",
    sceneType: "trace",
    leftNodeLabel: "Record ID",
    centerNodeLabel: "Scope Trace",
    rightNodeLabel: "No Match",
    steps: [
      {
        id: "lookup",
        title: "Ledger lookup started",
        caption: "Searched the document index within your tenant boundary.",
      },
      {
        id: "scope",
        title: "Branch visibility checked",
        caption: "Verified row-level security and active branch access.",
      },
      {
        id: "missing",
        title: "No matching document",
        caption: "Return to the list view or retry if the record was just created.",
      },
    ],
  },
  conflict: {
    tone: "danger",
    badgeLabel: "Policy Conflict",
    defaultTitle: "Workspace Context Conflict",
    defaultDescription:
      "Your session state diverged from the current tenant policy or security rules. Review the block notice below and refresh your session.",
    sceneType: "gate",
    leftNodeLabel: "Session",
    centerNodeLabel: "Policy Sync",
    rightNodeLabel: "Workspace",
    steps: [
      {
        id: "state",
        title: "Context handshake sent",
        caption: "Client requested current tenant and RBAC state.",
      },
      {
        id: "conflict",
        title: "Policy rule triggered",
        caption: "Server returned a structured conflict block (409).",
      },
      {
        id: "recover",
        title: "Re-sync required",
        caption: "Retry the check or sign in again to refresh credentials.",
      },
    ],
  },
  "session-unavailable": {
    tone: "sky",
    badgeLabel: "Workspace Session",
    defaultTitle: "Workspace Session Unavailable",
    defaultDescription:
      "Sign in with your JapraERP account or reload to re-establish a verified connection to your workspace.",
    sceneType: "gate",
    leftNodeLabel: "Client",
    centerNodeLabel: "Auth Bridge",
    rightNodeLabel: "Workspace",
    steps: [
      {
        id: "connect",
        title: "Session check initiated",
        caption: "Verifying authentication cookie and tenant context.",
      },
      {
        id: "pause",
        title: "Connection interrupted",
        caption: "No active workspace session was returned by the server.",
      },
      {
        id: "reconnect",
        title: "Ready to reconnect",
        caption: "Sign in again or reload once the API is reachable.",
      },
    ],
  },
  suspended: {
    tone: "danger",
    badgeLabel: "Account Protection",
    defaultTitle: "Account Hard Suspended",
    defaultDescription:
      "Branch operations are temporarily paused. Complete your subscription recovery to restore all branches automatically with zero data loss.",
    sceneType: "gate",
    leftNodeLabel: "Branches",
    centerNodeLabel: "Billing Hold",
    rightNodeLabel: "Operations",
    steps: [
      {
        id: "status",
        title: "Subscription hold active",
        caption: "Tenant account entered Hard Suspended protection mode.",
      },
      {
        id: "pause",
        title: "Mutations paused",
        caption: "All operational writes are safely frozen across branches.",
      },
      {
        id: "restore",
        title: "Zero data loss",
        caption: "Records remain intact and resume immediately after recovery.",
      },
    ],
  },
};
