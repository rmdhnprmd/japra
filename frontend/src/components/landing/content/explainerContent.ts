/** §3.4 Problem vs Solution — Operational contrast showcase. */
export const EXPLAINER = {
  title: "From scattered spreadsheets to one unified ledger.",
  runOnLine: "Now it runs on JapraERP.",
  modes: {
    after: {
      toggleLabel: "With JapraERP",
      heroStat: "100%",
      heroCaption: "Real-time branch ledger sync",
      metrics: [
        {
          value: "<10 MS",
          label: "POS checkout & instant branch stock lock",
        },
        {
          value: "24 RULES",
          label: "Automated separation-of-duties checks",
        },
      ],
    },
    before: {
      toggleLabel: "Before JapraERP",
      heroStat: "0%",
      heroCaption: "Real-time multi-branch sync",
      metrics: [
        {
          value: "NIGHTLY",
          label: "Manual CSV & spreadsheet re-keying",
        },
        {
          value: "0 CHECKS",
          label: "Cross-branch approval enforcement",
        },
      ],
    },
  },
  ctas: {
    trial: { label: "Free Trial", href: "/pricing" },
    demo: { label: "Book Demo", href: "#cta" },
  },
  bottomLead:
    "Zero overnight batch imports, built to connect every branch and ledger in real time.",
  modulesCallout: {
    title: "Unified Stack",
    subtitle: "Connected to your full branch and finance workflow",
    body: "Run sub-10ms POS checkout with 72-hour offline continuity, PSAK 202 moving-average COGS, 3-way purchasing match, and balanced double-entry accounting.",
    cta: { label: "Explore Modules", href: "#modules" },
  },
} as const;
