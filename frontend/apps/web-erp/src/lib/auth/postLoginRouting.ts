import type { WorkspaceContextDto } from "@japra/api-contract";
import { issuePosHandoff } from "./apiAuthClient";
import type { PostLoginRoutingResult } from "./types";

export type PostLoginPrimaryAction =
  | { kind: "external"; href: string; label: string }
  | { kind: "internal"; href: string; label: string }
  | { kind: "reset"; label: string };

export type ResolvedWorkspaceDestination =
  | { kind: "internal"; href: string }
  | { kind: "external"; href: string };

/** Returns true when `?preview=1` disables live auth auto-redirect for dev UI inspection. */
export function isPreviewQueryActive(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("preview") === "1";
}

/** Matches backend `User::isPureCashier()` (`$codes === ['CASHIER']`). */
export function isPureCashier(user: WorkspaceContextDto["user"]): boolean {
  return user.roles.length === 1 && user.roles[0] === "CASHIER";
}

/** Resolves the POS web app URL for cross-origin handoff, preferring NEXT_PUBLIC_POS_URL. */
export function resolvePosHandoffHref(destinationPath: string): string {
  const configured = process.env.NEXT_PUBLIC_POS_URL?.trim().replace(/\/+$/, "");
  if (configured) {
    return `${configured}${destinationPath}`;
  }

  if (typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1" || port === "3000") {
      return `${protocol}//${hostname}:3001${destinationPath}`;
    }
  }

  return `http://localhost:3001${destinationPath}`;
}

/** Mirrors backend `PostLoginRouter` rules for an already-authenticated `/api/auth/me` session. */
export async function resolveAuthenticatedWorkspaceDestination(
  context: WorkspaceContextDto,
): Promise<ResolvedWorkspaceDestination | null> {
  const { user, tenant } = context;

  if (tenant?.status === "HARD_SUSPENDED") {
    return user.is_tenant_admin ? { kind: "internal", href: "/workspace/billing" } : null;
  }

  if (user.is_tenant_admin && !tenant?.onboarding_completed_at) {
    const step = Math.max(1, Math.min(7, Number(tenant?.onboarding_step ?? 1) || 1));
    return { kind: "internal", href: `/onboarding/step-${step}` };
  }

  if (isPureCashier(user)) {
    const { handoffCode, redirectUrl } = await issuePosHandoff();
    if (handoffCode) {
      return {
        kind: "external",
        href: resolvePosHandoffHref(`/pos/register?handoff_code=${encodeURIComponent(handoffCode)}`),
      };
    }
    if (redirectUrl) {
      return { kind: "external", href: redirectUrl };
    }
    return null;
  }

  return { kind: "internal", href: "/dashboard" };
}

/** Navigates to either a resolved internal ERP route or an external POS handoff URL. */
export function navigateToPostLoginDestination(
  destinationPath: string,
  router: { replace: (href: string) => void },
): void {
  if (destinationPath.startsWith("/pos")) {
    window.location.assign(resolvePosHandoffHref(destinationPath));
    return;
  }
  if (destinationPath.startsWith("http://") || destinationPath.startsWith("https://")) {
    window.location.assign(destinationPath);
    return;
  }
  router.replace(destinationPath);
}

/** Derives the primary CTA target and label from a resolved post-login route. */
export function resolvePostLoginPrimaryAction(
  routing: PostLoginRoutingResult,
): PostLoginPrimaryAction {
  const { destinationPath } = routing;

  if (destinationPath.startsWith("/pos")) {
    return {
      kind: "external",
      href: resolvePosHandoffHref(destinationPath),
      label: "Buka Terminal POS",
    };
  }

  if (destinationPath.startsWith("/onboarding")) {
    return {
      kind: "internal",
      href: destinationPath,
      label: "Continue to Onboarding",
    };
  }

  if (destinationPath.startsWith("/dashboard") || destinationPath.startsWith("/workspace")) {
    return {
      kind: "internal",
      href: destinationPath,
      label: "Open Workspace",
    };
  }

  return {
    kind: "reset",
    label: "Switch Account / Flow",
  };
}
