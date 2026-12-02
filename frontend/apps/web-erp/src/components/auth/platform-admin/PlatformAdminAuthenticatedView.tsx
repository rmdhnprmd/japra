"use client";

import Link from "next/link";
import { defaultRouteForPlatformRole } from "@/components/platform/platformNavConfig";
import { AuthStatusPill, AuthSummaryList } from "../primitives/AuthSummaryList";
import type { PlatformAdminSessionInfo } from "./usePlatformAdminLogin";

/** Post-verification session summary displayed to authenticated platform operators. */
export function PlatformAdminAuthenticatedView({ info }: { info: PlatformAdminSessionInfo }) {
  const consoleHref = defaultRouteForPlatformRole(info.platformRole);

  return (
    <div className="space-y-4">
      <AuthStatusPill label="Platform Session Established" />
      <AuthSummaryList
        className="rounded-xl"
        rows={[
          { label: "Operator", value: info.email, valueClassName: "font-mono" },
          {
            label: "Platform Role",
            value: info.platformRole,
            valueClassName: "font-mono font-semibold",
          },
          {
            label: "Cookie",
            value: "japra_admin_session (SameSite=Strict)",
            valueClassName: "font-mono text-accent",
          },
          { label: "Idle Lock", value: "15 minutes", valueClassName: "font-mono" },
        ]}
      />
      <Link
        href={consoleHref}
        className="inline-flex w-full items-center justify-center rounded-xl bg-ink px-4 py-2.5 text-xs font-medium text-canvas transition hover:opacity-90"
      >
        Open Super Admin Platform Console
      </Link>
    </div>
  );
}
