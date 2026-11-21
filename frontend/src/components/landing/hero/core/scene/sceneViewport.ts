import type { PerspectiveCamera, WebGLRenderer } from "three";
import { getStableViewportHeight } from "../../../motion/viewport";
import type { IntroPointsUniforms } from "../geometry/introMorphSubsystem";
import {
  applyBridgeLayoutCssVars,
  type BridgeLayoutMetrics,
  computeBridgeFrameLayout,
  measureBridgeLayoutMetrics,
  readRootRemScale,
} from "../layout/bridgeFrameLayout";
import { MOBILE_BREAKPOINT_PX, TWO_PI } from "../math/heroCoreMath";
import type { KnotUniforms, PointsUniforms } from "../pose/heroPoseTypes";
import type { AdaptiveQualityController } from "../state/adaptiveQuality";

export type SceneViewportDeps = {
  mount: HTMLDivElement;
  initialWidth: number;
  bridgeSection: HTMLElement | null;
  bridgeHeadline: HTMLElement | null;
  bridgeFrame: HTMLElement | null;
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  adaptive: AdaptiveQualityController;
  knotUniforms: KnotUniforms;
  pointsUniforms: PointsUniforms;
  introPointsUniforms: IntroPointsUniforms;
  onWidthSyncTiers: (width: number) => void;
};

export type SceneViewportController = {
  updateSize: (force?: boolean) => void;
  reapplyResolution: () => void;
  getViewportWidth: () => number;
  getViewportHeight: () => number;
  getLastAppliedDpr: () => number;
  getLayoutMetrics: () => BridgeLayoutMetrics;
};

/**
 * Owns WebGL canvas resolution, camera projection aspect, scanline frequency uniforms,
 * and batched DOM read -> CSS variable write synchronization for the Hero/Bridge stage.
 */
export function createSceneViewportController(
  deps: SceneViewportDeps,
): SceneViewportController {
  const {
    mount,
    initialWidth,
    bridgeSection,
    bridgeHeadline,
    bridgeFrame,
    renderer,
    camera,
    adaptive,
    knotUniforms,
    pointsUniforms,
    introPointsUniforms,
    onWidthSyncTiers,
  } = deps;

  let viewportWidth = initialWidth;
  let viewportHeight = 800;
  let lastWidth = 0;
  let lastHeight = 0;
  let lastAppliedWidth = 0;
  let lastAppliedHeight = 0;
  let lastAppliedDpr = 0;
  let layoutMetrics: BridgeLayoutMetrics = measureBridgeLayoutMetrics(
    viewportWidth,
    viewportHeight,
    bridgeHeadline,
  );

  const syncLayoutMetrics = () => {
    // Batch all DOM reads BEFORE writing CSS custom properties to avoid layout thrashing.
    const liveW = document.documentElement.clientWidth || window.innerWidth || viewportWidth;
    const liveH = getStableViewportHeight(viewportHeight);
    const remScale = readRootRemScale();
    const headlineHeightPx = bridgeHeadline ? bridgeHeadline.offsetHeight : 0;

    const frameLayout = computeBridgeFrameLayout(liveW, liveH, remScale);
    applyBridgeLayoutCssVars(bridgeSection, bridgeFrame, frameLayout);

    layoutMetrics = {
      viewportWidth: frameLayout.viewportWidth,
      viewportHeight: frameLayout.viewportHeight,
      headlineHeightPx,
      frameLeftPx: frameLayout.frameLeftPx,
      frameRightPx: frameLayout.frameRightPx,
      frameTopPx: frameLayout.frameTopPx,
      frameBottomPx: frameLayout.frameBottomPx,
    };
  };

  const applyRendererResolution = (width: number, height: number, force = false) => {
    const isMobile = width < MOBILE_BREAKPOINT_PX;
    const effectiveDpr = adaptive.getEffectiveDpr();
    if (
      !force &&
      width === lastAppliedWidth &&
      height === lastAppliedHeight &&
      effectiveDpr === lastAppliedDpr
    ) {
      return;
    }

    lastAppliedWidth = width;
    lastAppliedHeight = height;
    lastAppliedDpr = effectiveDpr;
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(width, height, false);

    pointsUniforms.uPixelRatio.value = effectiveDpr;
    pointsUniforms.uPointSizeKnot.value = isMobile ? 3.5 : 3.2;
    pointsUniforms.uPointSizeHeart.value = isMobile ? 4.9 : 4.6;
    introPointsUniforms.uPixelRatio.value = effectiveDpr;

    const scanPitchCssPx = Math.min(7.2, Math.max(4.4, Math.min(width, height) * 0.0074));
    const scanPitchBufferPx = scanPitchCssPx * effectiveDpr;
    const scanFreq = TWO_PI / Math.max(2.6, scanPitchBufferPx);
    const aaWidth = Math.max(0.08, Math.min(0.34, 0.28 * scanFreq));
    knotUniforms.uScanFreq.value = scanFreq;
    knotUniforms.uAaWidth.value = aaWidth;
    pointsUniforms.uScanFreq.value = scanFreq;
    pointsUniforms.uAaWidth.value = aaWidth;
    introPointsUniforms.uScanFreq.value = scanFreq;
    introPointsUniforms.uAaWidth.value = aaWidth;
  };

  const updateSize = (force = false) => {
    const width = Math.max(
      300,
      Math.floor(mount.clientWidth || mount.getBoundingClientRect().width),
    );
    const height = Math.max(
      300,
      Math.floor(mount.clientHeight || mount.getBoundingClientRect().height),
    );
    const dprChanged = adaptive.setBaseDpr(window.devicePixelRatio || 1);
    const sizeChanged = width !== lastWidth || height !== lastHeight;
    if (!force && !sizeChanged && !dprChanged) {
      syncLayoutMetrics();
      return;
    }

    lastWidth = width;
    lastHeight = height;
    viewportWidth = width;
    viewportHeight = height;

    onWidthSyncTiers(width);
    applyRendererResolution(width, height, force || sizeChanged || dprChanged);

    if (sizeChanged || force) {
      const aspect = width / height;
      const camZ = aspect < 1 ? 6.2 + (1 - aspect) * 2.6 : 6.2;
      camera.aspect = aspect;
      camera.position.z = camZ;
      knotUniforms.uCamDist.value = camZ;
      pointsUniforms.uCamDist.value = camZ;
      introPointsUniforms.uCamDist.value = camZ;
      camera.updateProjectionMatrix();
    }
    syncLayoutMetrics();
  };

  const reapplyResolution = () => {
    if (lastWidth > 0 && lastHeight > 0) {
      applyRendererResolution(lastWidth, lastHeight);
    }
  };

  return {
    updateSize,
    reapplyResolution,
    getViewportWidth: () => viewportWidth,
    getViewportHeight: () => viewportHeight,
    getLastAppliedDpr: () => lastAppliedDpr,
    getLayoutMetrics: () => layoutMetrics,
  };
}

