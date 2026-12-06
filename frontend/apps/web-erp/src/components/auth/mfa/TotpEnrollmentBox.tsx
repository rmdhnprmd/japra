"use client";

import { TotpQrCode } from "@/components/shared/TotpQrCode";
import { CopyableCodeBox } from "../primitives/CopyableCodeBox";

export function TotpEnrollmentBox({
  totpSecret,
  otpAuthUri,
  issuerAccount,
}: {
  totpSecret: string;
  otpAuthUri: string;
  issuerAccount: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-bg/50 p-3 sm:flex-row sm:items-center">
      <TotpQrCode otpAuthUri={otpAuthUri} size={120} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-[11.5px] font-medium text-muted">Manual TOTP Secret Key</p>
        <CopyableCodeBox value={totpSecret} ariaLabel="Copy TOTP secret key" />
        <p className="text-[11px] text-muted">Account: {issuerAccount}</p>
      </div>
    </div>
  );
}
