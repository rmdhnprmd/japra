"use client";

import { Clock, ShieldAlert } from "lucide-react";
import type { AuthErrorPayload } from "@/lib/auth/types";
import { AuthButton } from "../primitives/AuthButton";
import { AuthCard } from "../primitives/AuthCard";
import { AuthInfoCallout } from "../primitives/AuthInfoCallout";
import { ErrorStatusBadge, formatHttpErrorBadge } from "../primitives/DismissibleErrorAlert";

interface MfaGateAlertProps {
  error: AuthErrorPayload;
  onDismiss: () => void;
  onReturnToWorkspace?: () => void;
  onStartMfaSetup?: () => void;
}

export function MfaGateAlert({
  error,
  onDismiss,
  onReturnToWorkspace,
  onStartMfaSetup,
}: MfaGateAlertProps) {
  return (
    <AuthCard role="alert" className="mb-5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ErrorStatusBadge
          text={formatHttpErrorBadge(error.httpStatus, error.code)}
          icon={ShieldAlert}
          className="text-[10.5px]"
        />
        <span className="font-mono text-[10px] font-semibold tracking-wide text-muted">
          HARD-ENFORCED GATE
        </span>
      </div>

      <h2 className="mt-3 text-[15px] font-semibold text-ink">{error.title}</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{error.message}</p>

      {error.pinCooling ? (
        <AuthInfoCallout
          tone="peach"
          density="compact"
          className="mt-3"
          titleClassName="flex items-center gap-1.5 font-mono text-[10.5px]"
          descriptionClassName="mt-1 leading-relaxed"
          title={
            <>
              <Clock className="size-3.5 shrink-0" aria-hidden />
              <span>
                {error.pinCooling.code} ({error.pinCooling.remainingLabel})
              </span>
            </>
          }
          description={error.pinCooling.description}
        />
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2.5">
        <AuthButton
          variant="secondary"
          onClick={onReturnToWorkspace ?? onDismiss}
          className="flex-1 px-3"
        >
          Return to Workspace
        </AuthButton>
        {error.allowsMfaSetup && onStartMfaSetup ? (
          <AuthButton variant="danger" onClick={onStartMfaSetup} className="flex-1 px-3">
            Set Up 2FA Now
          </AuthButton>
        ) : null}
      </div>
    </AuthCard>
  );
}
