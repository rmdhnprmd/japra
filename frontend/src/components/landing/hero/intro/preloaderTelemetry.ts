export const TOP_SCROLL_THRESHOLD_PX = 48;
export const STATUS_INIT = "Initializing unified double-entry ledger…";

const STATUS_SYNC = "Syncing multi-branch POS & inventory…";
const STATUS_READY = "One source of truth. Ready.";

export type PreloaderRefs = {
  overlay: HTMLDivElement | null;
  trailCurtain: HTMLDivElement | null;
  mainCurtain: HTMLDivElement | null;
  statusEl: HTMLParagraphElement | null;
  stageBadgeEl: HTMLSpanElement | null;
  stepEls: Array<HTMLLIElement | null>;
  parityCardEl: HTMLDivElement | null;
  parityTextEl: HTMLSpanElement | null;
  drBarEl: HTMLSpanElement | null;
  crBarEl: HTMLSpanElement | null;
  drValEl: HTMLSpanElement | null;
  crValEl: HTMLSpanElement | null;
  latencyEl: HTMLParagraphElement | null;
  counterEl: HTMLSpanElement | null;
  bar: HTMLSpanElement | null;
};

export function createTelemetrySyncer(refs: PreloaderRefs) {
  let lastPct = -1;
  let lastStage = -1;
  let lastStep2Done: boolean | null = null;
  let lastBalanced: boolean | null = null;
  let lastLatencyTier = -1;
  let lastDrVal = "";
  let lastCrVal = "";

  return (raw: number) => {
    const pct = Math.round(raw);
    if (refs.counterEl && pct !== lastPct) {
      lastPct = pct;
      refs.counterEl.textContent = String(pct).padStart(3, "0");
    }

    const stage = pct >= 78 ? 2 : pct >= 38 ? 1 : 0;
    const step2Done = pct >= 96;
    if (stage !== lastStage || step2Done !== lastStep2Done) {
      lastStage = stage;
      lastStep2Done = step2Done;
      if (stage === 2) {
        if (refs.statusEl) refs.statusEl.textContent = STATUS_READY;
        if (refs.stageBadgeEl) refs.stageBadgeEl.textContent = "STAGE 03 / 03";
        refs.stepEls[0]?.setAttribute("data-preloader-step", "done");
        refs.stepEls[1]?.setAttribute("data-preloader-step", "done");
        refs.stepEls[2]?.setAttribute(
          "data-preloader-step",
          step2Done ? "done" : "active",
        );
      } else if (stage === 1) {
        if (refs.statusEl) refs.statusEl.textContent = STATUS_SYNC;
        if (refs.stageBadgeEl) refs.stageBadgeEl.textContent = "STAGE 02 / 03";
        refs.stepEls[0]?.setAttribute("data-preloader-step", "done");
        refs.stepEls[1]?.setAttribute("data-preloader-step", "active");
        refs.stepEls[2]?.setAttribute("data-preloader-step", "idle");
      } else {
        if (refs.statusEl) refs.statusEl.textContent = STATUS_INIT;
        if (refs.stageBadgeEl) refs.stageBadgeEl.textContent = "STAGE 01 / 03";
        refs.stepEls[0]?.setAttribute("data-preloader-step", "active");
        refs.stepEls[1]?.setAttribute("data-preloader-step", "idle");
        refs.stepEls[2]?.setAttribute("data-preloader-step", "idle");
      }
    }

    // Debit leads slightly while Credit converges smoothly to parity at completion.
    const drPct = raw >= 95 ? 100 : Math.min(100, raw * 1.04);
    const crPct =
      raw >= 95 ? 100 : Math.max(0, Math.min(100, (raw - 5) * 1.06));
    const isBalanced = pct >= 95;

    if (refs.drBarEl) {
      refs.drBarEl.style.transform = `scaleX(${(drPct / 100).toFixed(4)})`;
    }
    if (refs.crBarEl) {
      refs.crBarEl.style.transform = `scaleX(${(crPct / 100).toFixed(4)})`;
    }
    if (refs.drValEl) {
      const nextDrVal = drPct.toFixed(2).padStart(5, "0");
      if (nextDrVal !== lastDrVal) {
        lastDrVal = nextDrVal;
        refs.drValEl.textContent = nextDrVal;
      }
    }
    if (refs.crValEl) {
      const nextCrVal = crPct.toFixed(2).padStart(5, "0");
      if (nextCrVal !== lastCrVal) {
        lastCrVal = nextCrVal;
        refs.crValEl.textContent = nextCrVal;
      }
    }
    if (isBalanced !== lastBalanced) {
      lastBalanced = isBalanced;
      refs.parityCardEl?.setAttribute(
        "data-preloader-parity",
        isBalanced ? "balanced" : "reconciling",
      );
      if (refs.parityTextEl) {
        refs.parityTextEl.textContent = isBalanced
          ? "DR = CR · BALANCED"
          : "RECONCILING";
      }
    }

    const latencyTier = isBalanced ? 2 : stage >= 1 ? 1 : 0;
    if (refs.latencyEl && latencyTier !== lastLatencyTier) {
      lastLatencyTier = latencyTier;
      refs.latencyEl.textContent =
        latencyTier === 2
          ? "08 MS · READY"
          : latencyTier === 1
            ? "12 MS · SYNC"
            : "-- MS · INIT";
    }
  };
}

