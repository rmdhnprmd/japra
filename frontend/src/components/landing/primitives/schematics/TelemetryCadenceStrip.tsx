import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

interface CadenceBlockSpec {
  className: string;
  delay: string;
}

interface CadenceLaneSpec {
  id: string;
  direction: "fwd" | "rev";
  rowClassName?: string;
  blocks: readonly CadenceBlockSpec[];
}

const CADENCE_LANES: readonly CadenceLaneSpec[] = [
  {
    id: "forward",
    direction: "fwd",
    rowClassName: "gap-3",
    // Forward sweep (0s -> 1.73s, left -> right)
    blocks: [
      { className: "w-[26%]", delay: "0.06s" },
      { className: "w-[5%]", delay: "0.48s" },
      { className: "ml-[24%] w-[8%]", delay: "0.98s" },
      { className: "ml-auto w-[4%]", delay: "1.56s" },
    ],
  },
  {
    id: "ack",
    direction: "rev",
    // Return ACK sweep (1.80s -> 3.46s, right -> left; DOM order stays left -> right)
    blocks: [
      { className: "ml-[36%] w-[7%]", delay: "2.68s" },
      { className: "ml-auto w-[22%]", delay: "1.92s" },
    ],
  },
];

function CadenceBlock({
  className,
  delay,
  reverse = false,
}: CadenceBlockSpec & { reverse?: boolean }) {
  return (
    <span
      className={cn(
        "bp-cadence-bar relative h-[5px] bg-[var(--nc-strong)]",
        reverse ? "origin-right" : "origin-left",
        className,
      )}
      style={{ "--bp-cadence-delay": delay } as CSSProperties}
    >
      <span className="bp-cadence-glow pointer-events-none absolute inset-0 bg-[#d591fe]" />
    </span>
  );
}

function CadenceLane({ direction, rowClassName, blocks }: CadenceLaneSpec) {
  const isReverse = direction === "rev";

  return (
    <div className="bp-cadence-lane relative overflow-hidden">
      <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 border-t border-dotted border-[var(--nc-border)] opacity-60" />
      <div className={cn("relative flex items-center", rowClassName)}>
        {blocks.map((block, index) => (
          <CadenceBlock
            key={`${direction}-${index}`}
            className={block.className}
            delay={block.delay}
            reverse={isReverse}
          />
        ))}
      </div>
      <div
        className={cn(
          "bp-cadence-packet pointer-events-none absolute inset-0 flex items-center",
          isReverse ? "bp-cadence-packet--rev justify-end" : "bp-cadence-packet--fwd",
        )}
      >
        <span
          className={cn(
            "h-[5px] w-8 from-transparent via-[#d591fe]/70 to-[#d591fe]",
            isReverse ? "bg-gradient-to-l" : "bg-gradient-to-r",
          )}
        />
      </div>
    </div>
  );
}

/** 2-row dual-bus ledger handshake cadence strip (POS -> Ledger -> ACK rhythm). */
export function TelemetryCadenceStrip({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-pause-offscreen
      data-offscreen
      className={cn("bp-cadence-strip grid w-full gap-2.5", className)}
    >
      {CADENCE_LANES.map((lane) => (
        <CadenceLane key={lane.id} {...lane} />
      ))}
    </div>
  );
}

