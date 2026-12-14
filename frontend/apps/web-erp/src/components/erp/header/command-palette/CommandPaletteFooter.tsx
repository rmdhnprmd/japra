import { ErpKeycap } from "@/components/erp/shared/ui/ErpKeycap";

interface CommandPaletteFooterProps {
  resultCount: number;
}

export function CommandPaletteFooter({ resultCount }: CommandPaletteFooterProps) {
  return (
    <div className="flex items-center justify-between border-t border-line bg-surface-2/40 px-5 py-2.5 text-[11px] text-muted">
      <div className="flex items-center gap-4">
        <span className="inline-flex items-center gap-1.5">
          <ErpKeycap>↑</ErpKeycap>
          <ErpKeycap>↓</ErpKeycap>
          <span>Navigate</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ErpKeycap>↵</ErpKeycap>
          <span>Open</span>
        </span>
      </div>
      <span className="font-mono text-[10.5px] tabular-nums text-muted">
        {resultCount} {resultCount === 1 ? "result" : "results"}
      </span>
    </div>
  );
}
