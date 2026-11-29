"use client";

import { AuthStatusPill, AuthSummaryList } from "../primitives/AuthSummaryList";
import type { PlatformAdminSessionInfo } from "./usePlatformAdminLogin";

/** Post-verification session summary displayed to authenticated platform operators. */
export function PlatformAdminAuthenticatedView({ info }: { info: PlatformAdminSessionInfo }) {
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
    </div>
  );
}
