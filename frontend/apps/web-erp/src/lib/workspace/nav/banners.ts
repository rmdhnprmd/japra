import type { WorkspaceContextDto } from "@japra/api-contract";
import { STATIC_SIDEBAR_STATUS_CARDS } from "./config";
import type { SidebarStatusCard, TopSystemBanner } from "./types";

/**
 * PRD 02 §5.3 Banner Stacking: returns AT MOST 1 sidebar status card in strict priority order.
 */
export function resolveSidebarStatusCard(ctx: WorkspaceContextDto): SidebarStatusCard | null {
  const status = (ctx.tenant?.status ?? "ACTIVE").toUpperCase();
  const isTa = ctx.user.is_tenant_admin;
  const staticCard = STATIC_SIDEBAR_STATUS_CARDS[status];
  if (staticCard) {
    if (isTa) {
      return staticCard;
    }
    return {
      tone: staticCard.tone,
      title: staticCard.title,
      subtitle: staticCard.subtitle,
    };
  }

  if (status === "TRIAL") {
    const days = ctx.tenant?.trial_days_left ?? 14;
    return {
      tone: "trial",
      title: `Trial: ${days} days left`,
      subtitle: isTa
        ? "Full add-on sandbox active. Upgrade anytime without data loss."
        : "Evaluation sandbox active across all add-on modules.",
      ...(isTa
        ? { ctaLabel: "Choose a plan", ctaHref: "/workspace/billing" }
        : {}),
    };
  }

  if (ctx.deputy) {
    const until = ctx.deputy.ends_at
      ? new Date(ctx.deputy.ends_at).toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "scheduled end";
    return {
      tone: "deputy",
      title: `Acting as Deputy until ${until}`,
      subtitle: ctx.deputy.grant_payroll_final
        ? "Cross-branch approvals & payroll final access granted."
        : "Cross-branch approvals active (Payroll final locked).",
    };
  }

  return null;
}

/**
 * PRD 02 §5.3 Top System Banner Stack: returns primary banner + overflow count for "+N more alerts".
 */
export function resolveTopSystemBanners(ctx: WorkspaceContextDto): TopSystemBanner[] {
  const banners: TopSystemBanner[] = [];

  if (ctx.is_support_session) {
    const expiresSuffix = ctx.support_session_expires_at
      ? ` Expires at ${new Date(ctx.support_session_expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
      : "";
    banners.push({
      priority: 1,
      tone: "danger",
      message: `Support session active by ${ctx.support_staff_name ?? "Japra Support"} — strict READ-ONLY mode enforced at PostgreSQL level.${expiresSuffix}`,
    });
  }

  if (ctx.tenant?.is_pin_cooling_active) {
    const until = ctx.tenant.pin_cooling_ends_at
      ? new Date(ctx.tenant.pin_cooling_ends_at).toLocaleString("en-US")
      : "24 hours";
    banners.push({
      priority: 2,
      tone: "warning",
      message: `24-hour high-risk cooling period active until ${until}. High-risk SoD and security changes are locked.`,
      ctaLabel: "Account Security",
      ctaHref: "/profile/security",
    });
  }

  if (ctx.user.force_change_credentials) {
    banners.push({
      priority: 3,
      tone: "warning",
      message: "Action required: Update your temporary password and/or POS PIN in Profile > Security.",
      ctaLabel: "Update Now",
      ctaHref: "/profile/security",
    });
  }

  if (ctx.user.is_tenant_admin && !ctx.user.is_mfa_enabled && ctx.tenant?.status === "TRIAL") {
    banners.push({
      priority: 4,
      tone: "warning",
      message: "Enable 2FA/MFA before activating a paid plan or executing high-risk workspace controls.",
      ctaLabel: "Enable 2FA",
      ctaHref: "/profile/security",
    });
  }

  return banners.sort((a, b) => a.priority - b.priority);
}
