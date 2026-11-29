"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { resolvePostLoginPrimaryAction } from "@/lib/auth/postLoginRouting";
import type { PostLoginRoutingResult } from "@/lib/auth/types";
import { AuthButton, AuthLinkButton } from "../primitives/AuthButton";
import { AuthCard } from "../primitives/AuthCard";
import {
  AuthStatusCardHeader,
  AuthSummaryList,
  type AuthSummaryRow,
} from "../primitives/AuthSummaryList";

interface PostLoginPreviewCardProps {
  routing: PostLoginRoutingResult;
  onReset: () => void;
}

function buildSummaryRows(routing: PostLoginRoutingResult): AuthSummaryRow[] {
  const rows: AuthSummaryRow[] = [
    {
      label: "Account",
      value: routing.identifier,
      valueClassName: "font-mono font-medium break-all",
    },
    {
      label: "Role",
      value: routing.roleLabel,
      valueClassName: "font-medium",
    },
    {
      label: "Scope",
      value: routing.branchLabel,
    },
  ];

  if (routing.handoffCode) {
    rows.push({
      label: "Handoff",
      value: routing.handoffCode,
      valueClassName: "font-mono text-[11px] break-all text-accent",
    });
  }

  rows.push({
    label: "Target Route",
    dividerTop: true,
    valueClassName:
      "flex items-start justify-end gap-1 font-mono text-[11.5px] font-semibold text-accent",
    value: (
      <>
        <span className="min-w-0 break-all">{routing.destinationLabel}</span>
        <ArrowRight className="mt-[3px] size-3 shrink-0" aria-hidden />
      </>
    ),
  });

  return rows;
}

export function PostLoginPreviewCard({ routing, onReset }: PostLoginPreviewCardProps) {
  const primaryAction = resolvePostLoginPrimaryAction(routing);
  const summaryRows = buildSummaryRows(routing);

  return (
    <AuthCard className="space-y-4">
      <AuthStatusCardHeader
        statusLabel="Session Ready (Preview)"
        metaLabel={routing.sessionCookieName}
        title="Post-Login Routing Resolved"
        description={routing.notes}
      />

      <AuthSummaryList rows={summaryRows} />

      <div className="space-y-2.5">
        {primaryAction.kind === "reset" ? (
          <>
            <AuthButton variant="primary" fullWidth onClick={onReset} className="text-[13px]">
              <RotateCcw className="size-3.5 shrink-0" aria-hidden />
              <span>{primaryAction.label}</span>
            </AuthButton>
            <AuthLinkButton href="/" variant="secondary" fullWidth className="text-[13px]">
              Back to Home
            </AuthLinkButton>
          </>
        ) : (
          <>
            <AuthLinkButton
              href={primaryAction.href}
              external={primaryAction.kind === "external"}
              variant="primary"
              fullWidth
              className="text-[13px]"
            >
              <span>{primaryAction.label}</span>
              <ArrowRight className="size-3.5 shrink-0" aria-hidden />
            </AuthLinkButton>

            <div className="grid grid-cols-2 gap-2.5">
              <AuthButton variant="secondary" onClick={onReset} className="text-[13px]">
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                <span>Switch</span>
              </AuthButton>
              <AuthLinkButton href="/" variant="secondary" className="text-[13px]">
                Back to Home
              </AuthLinkButton>
            </div>
          </>
        )}
      </div>
    </AuthCard>
  );
}
