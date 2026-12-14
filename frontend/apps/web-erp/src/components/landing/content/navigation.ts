/**
 * Build-time navigation & footer content for the public site / Company Profile.
 * Single source: PRD 11 §3 (11-spesifikasi-halaman-publik-dan-company-profile.md).
 */

export const NAV_ITEMS = [
  { label: "Solutions & Modules", href: "/#modules" },
  { label: "Architecture", href: "/#architecture" },
  { label: "Docs", href: "/docs" },
  { label: "About Us", href: "/about" },
  { label: "Pricing", href: "/pricing" },
] as const;

export const HEADER_ACTIONS = {
  login: { label: "Sign In to ERP", shortLabel: "Sign In", href: "/login" },
  demo: { label: "Schedule Demo", shortLabel: "Demo", href: "#cta" },
};

/** §3.10 Footer. */
export const FOOTER = {
  greeting: "One ledger for multi-branch growth across Indonesia.",
  ecosystem: [
    { label: "About Us", href: "/about" },
    { label: "Pricing & Plans", href: "/pricing" },
    { label: "Modules", href: "/#modules" },
    { label: "Architecture", href: "/#architecture" },
    { label: "Documentation", href: "/docs" },
    { label: "Changelog", href: "/changelog" },
    { label: "System Status", href: "/status" },
    { label: "ERP Portal", href: "/login" },
  ],
  legal: [
    { label: "Privacy Policy (UU PDP)", href: "/privacy" },
    { label: "Terms of Service (SaaS SLA)", href: "/terms" },
    { label: "Security Statement", href: "/security" },
  ],
  copyright: "© 2026 PT Japra Solusi Teknologi. All rights reserved.",
};
