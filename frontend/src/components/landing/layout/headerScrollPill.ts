import {
  type loadScrollTrigger,
  scheduleScrollTriggerRefresh,
} from "../motion/load-gsap";
import { MQ } from "../motion/tokens";

const SCROLL_TRIGGER_PX = 24;
const NAV_COMPACT_MAX_REM = 62;
const NAV_COMPACT_VW_RATIO = 0.9;
const NAV_VPAD_WIDE_REM = 0.5625;
const NAV_VPAD_COMPACT_REM = 0.25;
const NAV_HPAD_WIDE_REM = 1;
const NAV_HPAD_LEFT_COMPACT_REM = 0.875;
const NAV_HPAD_RIGHT_COMPACT_REM = 0.5;
const NAV_TOP_LIFT_REM = 0.25;

type ScrollTriggerBundle = Awaited<ReturnType<typeof loadScrollTrigger>>;

export type ScrollPillElements = {
  capsule: HTMLDivElement;
  pill: HTMLDivElement;
  left: HTMLDivElement;
  nav: HTMLElement;
  right: HTMLDivElement;
};

type NavScrollMetrics = {
  baseRadius: number;
  targetScaleX: number;
  targetScaleY: number;
  shiftLeftX: number;
  shiftRightX: number;
  shiftY: number;
};

type PillAnimState = {
  v: number;
  w: number;
};

function measureNavScrollMetrics(capsule: HTMLElement): NavScrollMetrics {
  const rootFontSize =
    Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const baseRadius =
    Number.parseFloat(getComputedStyle(capsule).borderTopLeftRadius) || 12;
  const wideWidth = capsule.offsetWidth;
  const wideHeight = capsule.offsetHeight;
  const vPadDiff = (NAV_VPAD_WIDE_REM - NAV_VPAD_COMPACT_REM) * rootFontSize;
  const hPadLeftDiff =
    (NAV_HPAD_WIDE_REM - NAV_HPAD_LEFT_COMPACT_REM) * rootFontSize;
  const hPadRightDiff =
    (NAV_HPAD_WIDE_REM - NAV_HPAD_RIGHT_COMPACT_REM) * rootFontSize;
  const topLift = NAV_TOP_LIFT_REM * rootFontSize;

  const targetScaleY =
    wideHeight > 0 ? Math.max(0.5, (wideHeight - vPadDiff * 2) / wideHeight) : 1;
  const compactWidth = Math.min(
    wideWidth,
    Math.min(
      NAV_COMPACT_MAX_REM * rootFontSize,
      window.innerWidth * NAV_COMPACT_VW_RATIO,
    ),
  );
  const targetScaleX = wideWidth > 0 ? compactWidth / wideWidth : 1;
  const halfShrinkX = (wideWidth - compactWidth) / 2;

  return {
    baseRadius,
    targetScaleX,
    targetScaleY,
    shiftLeftX: Math.max(0, halfShrinkX - hPadLeftDiff),
    shiftRightX: Math.max(0, halfShrinkX - hPadRightDiff),
    shiftY: -(topLift + vPadDiff),
  };
}

function applyPillTransforms(
  { pill, left, nav, right }: ScrollPillElements,
  metrics: NavScrollMetrics,
  state: PillAnimState,
) {
  const scaleY = 1 - (1 - metrics.targetScaleY) * state.v;
  const scaleX = 1 - (1 - metrics.targetScaleX) * state.w;
  const y = metrics.shiftY * state.v;
  const leftX = metrics.shiftLeftX * state.w;
  const rightX = metrics.shiftRightX * state.w;
  const yPx = y.toFixed(3);

  const rx = metrics.baseRadius / scaleX;
  const ry = metrics.baseRadius / scaleY;

  pill.style.transform = `translate3d(0, ${yPx}px, 0) scale(${scaleX.toFixed(5)}, ${scaleY.toFixed(5)})`;
  pill.style.borderRadius = `${rx.toFixed(2)}px / ${ry.toFixed(2)}px`;
  left.style.transform = `translate3d(${leftX.toFixed(3)}px, ${yPx}px, 0)`;
  nav.style.transform = `translate3d(0, ${yPx}px, 0)`;
  right.style.transform = `translate3d(${(-rightX).toFixed(3)}px, ${yPx}px, 0)`;
}

function resetPillStyles({ capsule, pill, left, nav, right }: ScrollPillElements) {
  capsule.removeAttribute("data-pill-anim");
  pill.style.transform = "";
  pill.style.borderRadius = "";
  left.style.transform = "";
  nav.style.transform = "";
  right.style.transform = "";
}

/** Registers the GSAP ScrollTrigger desktop pill compression controller and returns a cleanup function. */
export function mountHeaderScrollPill(
  { gsap, ScrollTrigger }: ScrollTriggerBundle,
  elements: ScrollPillElements,
): () => void {
  const { capsule } = elements;
  const mm = gsap.matchMedia();

  mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
    let metrics = measureNavScrollMetrics(capsule);
    const initialCompact = window.scrollY >= SCROLL_TRIGGER_PX;
    const state: PillAnimState = { v: initialCompact ? 1 : 0, w: initialCompact ? 1 : 0 };
    let vTween: gsap.core.Tween | null = null;
    let wTween: gsap.core.Tween | null = null;
    let isCompact = initialCompact;

    const apply = () => applyPillTransforms(elements, metrics, state);

    const releasePillAnimIfSettled = () => {
      if (!vTween?.isActive() && !wTween?.isActive()) {
        capsule.removeAttribute("data-pill-anim");
      }
    };

    const animateToCompact = (compact: boolean) => {
      if (compact === isCompact) return;
      isCompact = compact;
      vTween?.kill();
      wTween?.kill();
      capsule.setAttribute("data-pill-anim", "true");

      if (compact) {
        vTween = gsap.to(state, {
          v: 1,
          duration: 0.16 * Math.max(0.25, 1 - state.v),
          ease: "power2.out",
          onUpdate: apply,
          onComplete: releasePillAnimIfSettled,
        });
        wTween = gsap.to(state, {
          w: 1,
          delay: 0.06 * (1 - state.v),
          duration: 0.56 * Math.max(0.3, 1 - state.w),
          ease: "power3.out",
          onUpdate: apply,
          onComplete: releasePillAnimIfSettled,
        });
      } else {
        wTween = gsap.to(state, {
          w: 0,
          duration: 0.52 * Math.max(0.3, state.w),
          ease: "power3.out",
          onUpdate: apply,
          onComplete: releasePillAnimIfSettled,
        });
        vTween = gsap.to(state, {
          v: 0,
          delay: 0.08 * state.w,
          duration: 0.18 * Math.max(0.25, state.v),
          ease: "power2.out",
          onUpdate: apply,
          onComplete: releasePillAnimIfSettled,
        });
      }
    };

    apply();

    const trigger = ScrollTrigger.create({
      start: SCROLL_TRIGGER_PX,
      end: () => Math.max(10_000, document.documentElement.scrollHeight + 10_000),
      invalidateOnRefresh: true,
      refreshPriority: -10,
      onToggle: ({ isActive }) => {
        animateToCompact(isActive);
      },
      onRefresh: ({ isActive }) => {
        metrics = measureNavScrollMetrics(capsule);
        if (!vTween?.isActive() && !wTween?.isActive()) {
          isCompact = isActive;
          state.v = isActive ? 1 : 0;
          state.w = isActive ? 1 : 0;
        }
        apply();
      },
    });

    return () => {
      vTween?.kill();
      wTween?.kill();
      trigger.kill();
      resetPillStyles(elements);
    };
  });

  scheduleScrollTriggerRefresh(ScrollTrigger);

  return () => {
    mm.revert();
  };
}
