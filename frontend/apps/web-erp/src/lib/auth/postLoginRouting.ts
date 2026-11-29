import type { PostLoginRoutingResult } from "./types";

export type PostLoginPrimaryAction =
  | { kind: "external"; href: string; label: string }
  | { kind: "internal"; href: string; label: string }
  | { kind: "reset"; label: string };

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
