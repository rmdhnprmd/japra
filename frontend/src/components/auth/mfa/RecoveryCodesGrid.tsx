"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { downloadRecoveryCodesTxt } from "@/lib/auth/recoveryCodes";

interface RecoveryCodesGridProps {
  issuerAccount: string;
  recoveryCodes: ReadonlyArray<string>;
}

export function RecoveryCodesGrid({ issuerAccount, recoveryCodes }: RecoveryCodesGridProps) {
  const [downloadedTxt, setDownloadedTxt] = useState(false);

  const handleDownloadCodes = () => {
    downloadRecoveryCodesTxt(issuerAccount, [...recoveryCodes]);
    setDownloadedTxt(true);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-ink">
          Backup Recovery Codes (10 single-use)
        </span>
        <button
          type="button"
          onClick={handleDownloadCodes}
          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-accent hover:underline"
        >
          <Download className="size-3.5" aria-hidden />
          <span>{downloadedTxt ? "Downloaded .TXT" : "Download .TXT"}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {recoveryCodes.map((code) => (
          <div
            key={code}
            className="flex items-center justify-between rounded-[5px] border border-line bg-bg/50 px-2.5 py-1.5 font-mono text-[11px]"
          >
            <span className="font-medium text-ink">{code}</span>
            <span className="text-[10px] text-muted">1x</span>
          </div>
        ))}
      </div>
    </div>
  );
}

