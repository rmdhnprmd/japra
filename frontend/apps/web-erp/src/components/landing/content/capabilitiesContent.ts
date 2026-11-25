import type { CapabilityDialItem } from "./types";

/** §3.3 Capabilities Dial — 8 core operational guarantees. */
export const CAPABILITIES_DIAL = {
  title: "Eight guarantees. One foundation.",
  intro:
    "Every POS sale, warehouse transfer, and financial entry runs on the same system—no end-of-day reconciliation required.",
  closing: {
    body: "Every guarantee runs inside one system—end late-night spreadsheet reconciliations.",
    cta: { label: "Explore the modules", href: "#modules" },
  },
  items: [
    {
      title: "Books always in balance",
      detail: "Debit = credit",
      tag: "Finance",
    },
    {
      title: "Instant POS checkout",
      detail: "Sub-10ms cart",
      tag: "POS",
    },
    {
      title: "72-hour offline continuity",
      detail: "Sell offline",
      tag: "Offline",
    },
    {
      title: "PSAK 202 cost accuracy",
      detail: "Moving-avg COGS",
      tag: "Inventory",
    },
    {
      title: "Isolated company data",
      detail: "Tenant isolation",
      tag: "Security",
    },
    {
      title: "Zero duplicate charges",
      detail: "Safe offline sync",
      tag: "Reliability",
    },
    {
      title: "24 fraud-prevention rules",
      detail: "SoD & audit log",
      tag: "Governance",
    },
    {
      title: "Live branch P&L reports",
      detail: "Live margin & cash",
      tag: "Analytics",
    },
  ] satisfies CapabilityDialItem[],
};

