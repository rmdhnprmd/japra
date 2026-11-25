"use client";

interface LostDeviceRecoveryNoticeProps {
  onOpenSetupPreview?: () => void;
}

export function LostDeviceRecoveryNotice({ onOpenSetupPreview }: LostDeviceRecoveryNoticeProps) {
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface p-3.5 text-[12px] text-muted">
      <p className="font-semibold text-ink">Enterprise Single-Owner Recovery (PRD 12 §2.4)</p>
      <p className="leading-relaxed">
        If a sole Tenant Admin loses both 2FA device and all 10 backup recovery codes, account
        unlock requires manual legal verification (Director KTP, NIB, SIUP, Notarial Deed) by Japra
        platform compliance.
      </p>
      {onOpenSetupPreview ? (
        <button
          type="button"
          onClick={onOpenSetupPreview}
          className="font-medium text-accent hover:underline"
        >
          Preview 2FA Enrollment &amp; Recovery Codes →
        </button>
      ) : null}
    </div>
  );
}

