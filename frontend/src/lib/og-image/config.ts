export type OgImageVariant = "home" | "login";

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };

export const PILL_STYLES = {
  lavender: {
    backgroundColor: "#251933",
    border: "1px solid rgba(213, 145, 254, 0.36)",
    color: "#d591fe",
  },
  sky: {
    backgroundColor: "#1b222c",
    border: "1px solid rgba(175, 184, 194, 0.32)",
    color: "#afb8c2",
  },
  mint: {
    backgroundColor: "#0e2923",
    border: "1px solid rgba(52, 211, 153, 0.32)",
    color: "#6ee7b7",
  },
} as const;

export type PillTone = keyof typeof PILL_STYLES;

export interface OgPill {
  label: string;
  tone: PillTone;
}

export interface OgVariantContent {
  badge: string;
  headlinePrimary: string;
  headlineAccent: string;
  summary: string;
  pills: ReadonlyArray<OgPill>;
}

export const OG_VARIANTS: Record<OgImageVariant, OgVariantContent> = {
  home: {
    badge: "MULTI-BRANCH CLOUD ERP & POS",
    headlinePrimary: "One source of truth.",
    headlineAccent: "Multi-branch operations without friction.",
    summary:
      "Sub-10ms POS checkout, 72-hour offline continuity, automated double-entry ledger, and 24 SoD control rules across every branch.",
    pills: [
      { label: "< 10ms POS Checkout", tone: "lavender" },
      { label: "72h Offline Continuity", tone: "sky" },
      { label: "PSAK 202 · PostgreSQL RLS", tone: "mint" },
    ],
  },
  login: {
    badge: "APP.JAPRA.COM · TENANT WORKSPACE",
    headlinePrimary: "Sign in to your workspace.",
    headlineAccent: "Role-aware access across every branch.",
    summary:
      "Authenticate via Work Email, Enterprise SSO, or Branch Staff ID with 2FA/MFA protection and Host-Only session binding.",
    pills: [
      { label: "Work Email & Zero JIT SSO", tone: "lavender" },
      { label: "Branch Staff ID & POS Handoff", tone: "sky" },
      { label: "TOTP & FIDO2 WebAuthn 2FA", tone: "mint" },
    ],
  },
};

