"use client";

import { PosThemeToggle } from "@/components/pos/theme/PosThemeToggle";
import { PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { ArrowLeft, Lock, LogOut } from "lucide-react";
import { getActorInitials } from "./posFormatters";

interface PosDrawerFooterProps {
  pos: PosSessionContextValue;
  showBackToErp: boolean;
  backHref: string;
  backLabel: string;
  onClose: () => void;
}

export function PosDrawerFooter({
  pos,
  showBackToErp,
  backHref,
  backLabel,
  onClose,
}: PosDrawerFooterProps) {
  const m = usePosMessages();
  const actorName = pos.bootstrap?.actor.full_name ?? "Kasir POS";
  const actorSub = pos.bootstrap?.actor.staff_id ?? "Terminal Kasir";

  return (
    <div className="space-y-2.5 border-t border-line pt-3">
      <div className="space-y-1">
        <p className="px-1 font-mono text-xs font-semibold uppercase tracking-wider text-muted">
          Tema Tampilan
        </p>
        <PosThemeToggle variant="segmented" />
      </div>

      {pos.bootstrap ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-xs font-semibold text-ink">
            {getActorInitials(actorName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{actorName}</p>
            <p className="truncate font-mono text-xs text-muted">{actorSub}</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <PosButton
          variant="secondary"
          size="md"
          disabled={!pos.bootstrap}
          leftIcon={<Lock className="size-3.5" aria-hidden />}
          onClick={() => {
            onClose();
            pos.lockTerminal();
          }}
        >
          {m.pos.nav.lockTerminal}
        </PosButton>
        <PosButton
          variant="danger"
          size="md"
          leftIcon={<LogOut className="size-3.5" aria-hidden />}
          onClick={() => {
            onClose();
            void pos.switchCashier();
          }}
        >
          {m.pos.nav.switchCashier}
        </PosButton>
      </div>

      {showBackToErp ? (
        <a
          href={backHref}
          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface text-xs font-medium text-muted transition hover:border-line-strong hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          <span>{backLabel}</span>
        </a>
      ) : null}
    </div>
  );
}
