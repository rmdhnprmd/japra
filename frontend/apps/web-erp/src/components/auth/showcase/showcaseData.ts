export type ShowcaseVariant = "auth-01" | "auth-02" | "auth-03";

export const AUTH01_TIMELINE = [
  { time: "14:02", dot: "bg-danger", text: "PO #4021 exceeds Manager Limit (Rp 12,5 Jt)" },
  { time: "14:04", dot: "bg-warning", text: "Escalated to Tenant Admin · SoD verified" },
  { time: "14:11", dot: "bg-accent", text: "2FA / Online PIN authorized by Budi S." },
  { time: "14:12", dot: "bg-positive", text: "Committed · Ledger & Stock synced" },
] as const;

export const AUTH02_SKUS = [
  { name: "Arabica Espresso 1kg", qty: "42 bags", status: "OK", tone: "mint" },
  { name: "Oat Milk Barista 1L", qty: "14 ctns", status: "LOW", tone: "peach" },
  { name: "Bio Cup Lid 12oz", qty: "640 pcs", status: "OK", tone: "mint" },
] as const;

export const AUTH02_ROWS = [
  { tag: "SLUG", text: "kopi-nusantara · Outlet Sudirman (Active)" },
  { tag: "DPoP", text: "Device-Bound Token · 7d validity / 72h offline" },
  { tag: "RATE", text: "Max 5 failed attempts / (staff + slug + IP)" },
  { tag: "ROUTE", text: "Cashier → pos.japra.com/pos/register (60s)" },
] as const;

export const AUTH03_GATES = [
  { code: "01", title: "Approval Rules & Hard Cap Override" },
  { code: "02", title: "Reopen Closed Accounting Period" },
  { code: "03", title: "Force POS Decommission & Purge" },
] as const;

export const AUTH03_ROWS = [
  { tag: "TOTP", text: "Authenticator app paired · SHA-1 30s" },
  { tag: "BACKUP", text: "10 single-use recovery codes generated" },
  { tag: "SOD", text: "PT Strict profile · 2FA mandatory on override" },
  { tag: "COOLING", text: "24h PIN reset guard armed for high-risk ops" },
] as const;

export const SIGNUP_PROVISIONING_STEPS = [
  { code: "01", title: "Create account & accept UU PDP", status: "Ready" },
  { code: "02", title: "Verify unique workspace email", status: "1 Email = 1 Tenant" },
  { code: "03", title: "Launch guided setup wizard", status: "60s Handoff" },
] as const;

export const SIGNUP_WORKSPACE_SPECS = [
  { key: "Guided Setup", value: "6 steps for UMKM or 7 steps for PT/CV" },
  { key: "Business Modes", value: "Retail, Services, Manufacturing, and Agency" },
  { key: "Live Sandbox", value: "SANDBOX-POS-01 with sample data" },
  { key: "Session Guard", value: "Strict no-referrer · HttpOnly cookie" },
] as const;

export const SIGNUP_QUOTE = {
  quote:
    "We opened three retail branches in under 15 minutes. POS, inventory, and approval limits worked from day one.",
  initials: "RK",
  name: "Rina Kartika",
  role: "Founder · Kopi Nusantara Group (5 Branches)",
} as const;

export const SHOWCASE_QUOTES: Record<
  ShowcaseVariant,
  {
    statusText: string;
    quote: string;
    initials: string;
    name: string;
    role: string;
  }
> = {
  "auth-01": {
    statusText: "All branches synced · 99.98% uptime this quarter",
    quote:
      "Before JapraERP, we reconciled branch POS shifts and purchase approvals across spreadsheets. Now every branch closes on time with full audit control.",
    initials: "BS",
    name: "Budi Santoso",
    role: "Tenant Admin, Kopi Nusantara (8 Branches)",
  },
  "auth-02": {
    statusText: "POS terminals synced · 72h offline buffer & DPoP bound",
    quote:
      "Our baristas and warehouse clerks sign in with Staff IDs in under five seconds—no corporate email needed, and every shift closes straight to HQ.",
    initials: "RM",
    name: "Rina Maharani",
    role: "Branch Manager, Kopi Nusantara — Sudirman",
  },
  "auth-03": {
    statusText: "2FA Guard Active · 6 Sensitive Governance Actions Protected",
    quote:
      "Mandatory 2FA stopped unauthorized hard-cap overrides across our 14 outlets before they ever reached accounting.",
    initials: "RK",
    name: "Rina Kusuma",
    role: "Finance Controller · Kopi Nusantara",
  },
};
