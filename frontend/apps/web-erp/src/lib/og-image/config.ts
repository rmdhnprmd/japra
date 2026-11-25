export type OgImageVariant = "home" | "pricing" | "about" | "login" | "signup";

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };
export const OG_IMAGE_VERSION = "2";

export interface OgSpecItem {
  label: string;
  accent?: boolean;
}

export interface OgVariantContent {
  badge: string;
  headlinePrimary: string;
  headlineSoft: string;
  summary: string;
  specs: ReadonlyArray<OgSpecItem>;
  routeLabel: string;
}

export const OG_VARIANTS: Record<OgImageVariant, OgVariantContent> = {
  home: {
    badge: "00 // MULTI-BRANCH CLOUD ERP & POS",
    headlinePrimary: "ONE SOURCE OF TRUTH.",
    headlineSoft: "MULTI-BRANCH OPERATIONS WITHOUT FRICTION.",
    summary:
      "Sub-10ms POS checkout, 72-hour offline continuity, automated double-entry ledger, and 24 SoD control rules across every branch.",
    specs: [
      { label: "Book a Business Demo", accent: true },
      { label: "< 10ms POS · 72h Offline" },
    ],
    routeLabel: "japra.com",
  },
  pricing: {
    badge: "00 // PRICING & BRANCH LICENSING",
    headlinePrimary: "PLANS THAT SCALE",
    headlineSoft: "WITH EVERY ACTIVE BRANCH.",
    summary:
      "Start with a 14-day free trial, then pay per active branch. Every plan includes 72-hour offline POS and strict per-company tenant isolation.",
    specs: [
      { label: "14-Day Free Trial", accent: true },
      { label: "5 Tiers · 9 Parameters" },
    ],
    routeLabel: "japra.com/pricing",
  },
  about: {
    badge: "00 // PT JAPRA SOLUSI TEKNOLOGI",
    headlinePrimary: "THE OPERATING SYSTEM",
    headlineSoft: "FOR MULTI-BRANCH BUSINESS.",
    summary:
      "Unified ERP and POS infrastructure connecting storefront checkout, warehouse stock, and verified double-entry accounting across Southeast Asia.",
    specs: [
      { label: "Japra Technologies", accent: true },
      { label: "PSAK 202 · PostgreSQL RLS" },
    ],
    routeLabel: "japra.com/about",
  },
  login: {
    badge: "APP.JAPRA.COM // TENANT WORKSPACE",
    headlinePrimary: "SIGN IN TO WORKSPACE.",
    headlineSoft: "ROLE-AWARE ACCESS ACROSS EVERY BRANCH.",
    summary:
      "Authenticate via Work Email, Enterprise SSO, or Branch Staff ID with TOTP & FIDO2 WebAuthn 2FA and Host-Only session binding.",
    specs: [
      { label: "2FA / MFA Protected", accent: true },
      { label: "Email · SSO · Staff ID" },
    ],
    routeLabel: "japra.com/login",
  },
  signup: {
    badge: "JAPRA.COM/SIGNUP // 14-DAY FREE TRIAL",
    headlinePrimary: "CREATE YOUR WORKSPACE.",
    headlineSoft: "MULTI-BRANCH ERP, POS & SOD IN MINUTES.",
    summary:
      "Start a 14-day free trial with no credit card required. Adaptive 6-step UMKM or 7-step PT/CV onboarding with instant sandbox preview.",
    specs: [
      { label: "14-Day Free Trial", accent: true },
      { label: "No Credit Card · UU PDP" },
    ],
    routeLabel: "japra.com/signup",
  },
};
