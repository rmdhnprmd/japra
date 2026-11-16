import { cn } from "@/lib/utils";

/** Deterministic telemetry cadence bar heights (64 bars) for HUD spectrum frame. */
const SPECTRUM_BARS = [
  42, 68, 34, 82, 54, 48, 76, 60, 92, 46, 38, 64, 72, 44, 86, 52,
  40, 58, 88, 66, 48, 74, 36, 94, 62, 50, 78, 42, 66, 84, 48, 38,
  70, 56, 80, 44, 62, 90, 50, 36, 68, 76, 42, 82, 54, 64, 46, 88,
  58, 40, 72, 60, 84, 48, 34, 66, 74, 52, 78, 44, 62, 50, 38, 28,
] as const;

const WAVE_TOP_PATH =
  "M0,48 C28,12 52,12 80,48 C108,84 132,84 160,48 C188,12 212,12 240,48 C268,84 292,84 320,48 C348,12 372,12 400,48 C428,84 452,84 480,48 C508,12 532,12 560,48";

const WAVE_BOTTOM_PATH =
  "M0,48 C28,84 52,84 80,48 C108,12 132,12 160,48 C188,84 212,84 240,48 C268,12 292,12 320,48 C348,84 372,84 400,48 C428,12 452,12 480,48 C508,84 532,84 560,48";

const RULER_TICKS = Array.from({ length: 113 }, (_, i) => i);

/** 2-row horizontal block pulse cadence strip (SAVINGS / AUTOMATION LAYER rhythm). */
export function TelemetryCadenceStrip({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("grid w-full gap-2.5", className)}>
      <div className="flex items-center gap-3">
        <span className="h-[5px] w-[26%] bg-[var(--nc-strong)]" />
        <span className="h-[5px] w-[5%] bg-[var(--nc-strong)]" />
        <span className="ml-[24%] h-[5px] w-[8%] bg-[var(--nc-strong)]" />
        <span className="ml-auto h-[5px] w-[4%] bg-[var(--nc-strong)]" />
      </div>
      <div className="flex items-center">
        <span className="ml-[36%] h-[5px] w-[7%] bg-[var(--nc-strong)]" />
        <span className="ml-auto h-[5px] w-[22%] bg-[var(--nc-strong)]" />
      </div>
    </div>
  );
}

/** Caliper-bracketed vertical bar spectrum visualizing sub-10ms POS throughput bursts. */
export function HudSpectrumFrame({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 560 112"
      aria-hidden="true"
      className={cn("h-auto w-full text-[var(--nc-strong)]", className)}
    >
      {/* Top & bottom precision caliper corner brackets */}
      <path
        d="M8,16 L8,8 L142,8 L150,11 L410,11 L418,8 L552,8 L552,16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M8,96 L8,104 L142,104 L150,101 L410,101 L418,104 L552,104 L552,96"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />

      {/* 64 vertical telemetry spectrum bars */}
      {SPECTRUM_BARS.map((height, idx) => {
        const x = 16 + idx * 8.3;
        const barH = Math.round((height / 100) * 66);
        const y = 92 - barH;
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width="1.5"
            height={barH}
            fill="currentColor"
            opacity={idx % 3 === 0 ? 0.92 : 0.62}
          />
        );
      })}
    </svg>
  );
}

/** Dual-phase sine/cosine oscilloscope curves above millimeter tick ruler (72h offline sync). */
export function DualPhaseWaveRuler({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 560 120"
      aria-hidden="true"
      className={cn("h-auto w-full text-[var(--nc-strong)]", className)}
    >
      <path d={WAVE_TOP_PATH} fill="none" stroke="currentColor" strokeWidth="1" opacity="0.85" />
      <path d={WAVE_BOTTOM_PATH} fill="none" stroke="currentColor" strokeWidth="1" opacity="0.85" />

      {/* Precision ruler baseline & millimeter ticks */}
      <line x1="0" y1="112" x2="560" y2="112" stroke="currentColor" strokeWidth="1" />
      {RULER_TICKS.map((tick) => {
        const x = tick * 5;
        const isMajor = tick % 10 === 0;
        const isMid = tick % 5 === 0 && !isMajor;
        const top = isMajor ? 102 : isMid ? 105 : 108;
        return (
          <line
            key={tick}
            x1={x}
            y1={top}
            x2={x}
            y2="112"
            stroke="currentColor"
            strokeWidth="1"
            opacity={isMajor ? 0.9 : 0.6}
          />
        );
      })}
    </svg>
  );
}

