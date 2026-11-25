/** §3.7 Architecture visualizer — technical credibility showcase. */
export const ARCHITECTURE = {
  title: "How JapraERP works, from checkout counter to boardroom.",
  intro:
    "Three layers—branch terminals, security gateway, and ledger core—turn front-line transactions into executive reporting.",
  steps: [
    {
      id: "edge",
      title: "Checkout happens at the branch",
      body: "Cashiers process carts in under 10 ms. When connectivity drops, terminals queue transactions locally in IndexedDB and keep operating for up to 72 hours.",
    },
    {
      id: "kernel",
      title: "Gateway verifies every transaction",
      body: "Idempotency-Key prevents duplicate charges during sync, and the engine validates authority against 24 SoD rules before posting.",
    },
    {
      id: "core",
      title: "Ledger core records in real time",
      body: "The core writes immutable double-entry journals, deducts branch inventory atomically (SELECT ... FOR UPDATE), and updates PSAK 202 moving-average COGS.",
    },
    {
      id: "bi",
      title: "Leadership sees results instantly",
      body: "Gross margin, cash flow, and receivables aging stream straight to executive dashboards—with no month-end spreadsheet close.",
    },
  ],
};

