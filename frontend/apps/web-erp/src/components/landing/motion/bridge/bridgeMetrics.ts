import { getStableViewportHeight } from "../viewport";
import {
  applyBridgeLayoutCssVars,
  computeBridgeFrameLayout,
  readRootRemScale,
} from "../../hero/core/layout/bridgeFrameLayout";
import {
  measureHeroGridMetrics,
  type HeroGridMetrics,
} from "../../hero/core/layout/heroGridMetrics";
import {
  computeDesktopLabelOffsets,
  computeMobileLabelOffsets,
  type BridgeDomMeasurements,
  type LabelOffsets,
} from "./bridgeLabelOffsets";

const DEFAULT_VIEWPORT_HEIGHT = 800;
const DEFAULT_LABEL_HEIGHT_PX = 14;

export type FrameMetrics = LabelOffsets & {
  heroGrid: HeroGridMetrics;
};

function readBridgeDomMeasurements(
  bridgeSectionEl: HTMLElement,
  leftLabelEl: HTMLElement | null,
  rightLabelEl: HTMLElement | null,
  headlineEl: HTMLElement | null,
): BridgeDomMeasurements {
  const bpContainer =
    headlineEl?.parentElement ??
    leftLabelEl?.parentElement ??
    rightLabelEl?.parentElement ??
    null;

  return {
    viewportW:
      document.documentElement.clientWidth || window.innerWidth || bridgeSectionEl.clientWidth,
    viewportH: getStableViewportHeight(
      bridgeSectionEl.clientHeight || DEFAULT_VIEWPORT_HEIGHT,
    ),
    remScale: readRootRemScale(),
    hasContainer: bpContainer !== null,
    hasLeftLabel: leftLabelEl !== null,
    hasRightLabel: rightLabelEl !== null,
    bpOffsetHeight: bpContainer ? bpContainer.offsetHeight : 0,
    bpOffsetWidth: bpContainer ? bpContainer.offsetWidth : 0,
    leftH: leftLabelEl ? leftLabelEl.offsetHeight : DEFAULT_LABEL_HEIGHT_PX,
    rightH: rightLabelEl ? rightLabelEl.offsetHeight : DEFAULT_LABEL_HEIGHT_PX,
    leftOffsetTop: leftLabelEl ? leftLabelEl.offsetTop : 0,
    rightOffsetTop: rightLabelEl ? rightLabelEl.offsetTop : 0,
    leftOffsetLeft: leftLabelEl ? leftLabelEl.offsetLeft : 0,
    leftOffsetWidth: leftLabelEl ? leftLabelEl.offsetWidth : 0,
    rightOffsetLeft: rightLabelEl ? rightLabelEl.offsetLeft : 0,
    headlineHeightPx: headlineEl ? headlineEl.offsetHeight : 0,
  };
}

export function measureFrameMetrics(
  bridgeSectionEl: HTMLElement,
  frameEl: HTMLElement,
  heroSection: HTMLElement | null,
  viewportEl: HTMLElement | null,
  leftLabelEl: HTMLElement | null,
  rightLabelEl: HTMLElement | null,
  headlineEl: HTMLElement | null,
  isMobile: boolean,
): FrameMetrics {
  // Batch ALL DOM layout reads BEFORE writing CSS variables to avoid read-after-write layout thrashing.
  const dom = readBridgeDomMeasurements(
    bridgeSectionEl,
    leftLabelEl,
    rightLabelEl,
    headlineEl,
  );
  const layout = computeBridgeFrameLayout(dom.viewportW, dom.viewportH, dom.remScale);
  const heroGrid = measureHeroGridMetrics(heroSection, viewportEl, layout);
  applyBridgeLayoutCssVars(bridgeSectionEl, frameEl, layout);

  const labelOffsets = isMobile
    ? computeMobileLabelOffsets(layout, dom)
    : computeDesktopLabelOffsets(layout, dom);

  return {
    ...labelOffsets,
    heroGrid,
  };
}

export function metricsDiffer(a: FrameMetrics, b: FrameMetrics): boolean {
  return (
    a.phase2LeftX !== b.phase2LeftX ||
    a.phase2RightX !== b.phase2RightX ||
    a.mobileLeftPhase2Y !== b.mobileLeftPhase2Y ||
    a.mobileRightPhase2Y !== b.mobileRightPhase2Y ||
    a.mobileLeftPhase3Y !== b.mobileLeftPhase3Y ||
    a.mobileRightPhase3Y !== b.mobileRightPhase3Y ||
    a.heroGrid.svgWidth !== b.heroGrid.svgWidth ||
    a.heroGrid.svgHeight !== b.heroGrid.svgHeight ||
    a.heroGrid.heroLeft !== b.heroGrid.heroLeft ||
    a.heroGrid.heroBottom !== b.heroGrid.heroBottom ||
    a.heroGrid.compactLeft !== b.heroGrid.compactLeft ||
    a.heroGrid.compactBottom !== b.heroGrid.compactBottom ||
    a.heroGrid.bottomSplit.mode !== b.heroGrid.bottomSplit.mode
  );
}
