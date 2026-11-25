import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ARCHITECTURE } from "../../content/architectureContent";
import { BlueprintCell, PixelXMarker } from "../../primitives/BlueprintGrid";

type ArchitectureStep = (typeof ARCHITECTURE.steps)[number];

export function ArchitectureStepRow({
  step,
  isOpen,
  isLast,
  onSelect,
}: {
  step: ArchitectureStep;
  isOpen: boolean;
  isLast: boolean;
  onSelect: () => void;
}) {
  return (
    <BlueprintCell
      borders={{
        right: true,
        bottom: true,
        left: false,
      }}
      nodes={[{ corner: "br", mode: isLast ? "corner-br" : "tee-left" }]}
      className={cn(
        "flex-1 transition-colors duration-200 bp-border-l lg:border-l-0",
        isOpen ? "bg-[#d591fe]/16" : "hover:bg-[#121314]/[0.04]",
      )}
    >
      <PixelXMarker
        corner="bl"
        mode={isLast ? "corner-bl" : "tee-right"}
        className={isLast ? "lg:hidden" : undefined}
      />
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onSelect}
        className="flex w-full cursor-pointer items-start justify-between gap-4 px-5 py-6 text-left sm:px-8 sm:py-7 lg:px-7 lg:py-4"
      >
        <div>
          <h3 className="font-display text-[clamp(1.2rem,2vw,1.65rem)] leading-[1.15] font-semibold tracking-[-0.02em] text-[var(--nc-strong)]">
            {step.title}
          </h3>
        </div>
        <span className="mt-2 shrink-0 text-[var(--nc-strong)]">
          <PixelXMarker mode={isOpen ? "minus" : "cross"} />
        </span>
      </button>

      {isOpen ? (
        <div className="px-5 pb-6 sm:px-8 sm:pb-7 lg:px-7 lg:pb-4">
          <p className="font-mono max-w-[52ch] text-[0.8125rem] leading-[1.7] text-[var(--nc-muted)]">
            {step.body}
          </p>
          {isLast ? (
            <p className="font-mono mt-4 inline-flex items-center gap-2 bg-[#121314] px-3 py-1.5 text-[11px] font-medium tracking-[0.06em] text-[#d591fe] uppercase lg:mt-3">
              <Check className="size-3.5" aria-hidden />
              No month-end spreadsheet close required.
            </p>
          ) : null}
        </div>
      ) : null}
    </BlueprintCell>
  );
}
