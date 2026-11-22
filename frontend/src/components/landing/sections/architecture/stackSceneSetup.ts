import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  PointLight,
  Scene,
  WebGLRenderer,
} from "three";
import { STACK_PALETTE } from "./stackMaterials";

export const SLAB_BASE_Y = [1.56, 0.52, -0.52, -1.56] as const;
export const MAX_STACK_DPR = 1.5;
export const CONSTRAINED_STACK_DPR = 1.25;
export const FRUSTUM_SIZE = 3.85;
// Caps 120Hz+ ProMotion displays cleanly at ~60fps during active interaction, and 30fps when idle.
export const MIN_FRAME_INTERVAL_MS = 1000 / 60 - 5.0;
export const IDLE_FRAME_INTERVAL_MS = 1000 / 30 - 3.5;

/** Exploded-view vertical offset that opens a clear inspection window around the active layer. */
export function getExplodedOffsetY(idx: number, activeStep: number, isHovered: boolean): number {
  const hoverLift = isHovered && idx !== activeStep ? 0.08 : 0;
  if (idx === activeStep) return 0.06;
  return (idx < activeStep ? 0.34 : -0.24) + hoverLift;
}

/**
 * Isometric drawer slide-out: pulls the active layer forward (+X, +Z) like a
 * precision server blade so every 3D object on Layers 1, 2, and 3 is completely unobstructed.
 */
export function getSlideOutOffset(idx: number, activeStep: number, isHovered: boolean): number {
  if (idx === activeStep) return idx === 0 ? 0.14 : 0.72;
  if (isHovered) return 0.2;
  return idx < activeStep ? -0.16 : -0.06;
}

export type StackSceneRig = {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: OrthographicCamera;
  activeGlowLight: PointLight;
};

/** Creates the WebGLRenderer, OrthographicCamera, and consolidated 5-light studio rig. */
export function createStackSceneRig(
  initialStep: number,
  maxDpr = MAX_STACK_DPR,
): StackSceneRig | null {
  const targetDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: targetDpr < 1.5,
      stencil: false,
      depth: true,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
  } catch {
    return null;
  }

  renderer.domElement.className = "block h-full w-full cursor-pointer touch-pan-y";
  renderer.setPixelRatio(targetDpr);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  const scene = new Scene();
  // Tight near/far depth bounds around camera distance (~17.5 units) for optimal depth precision
  const camera = new OrthographicCamera(
    -FRUSTUM_SIZE,
    FRUSTUM_SIZE,
    FRUSTUM_SIZE,
    -FRUSTUM_SIZE,
    4,
    36,
  );
  camera.position.set(10.6, 9.0, 10.6);
  camera.lookAt(0.18, -0.12, 0.18);

  // Mathematically exact consolidation of HemisphereLight(0xf8fcfd, 0x1d2129, 1.05) + AmbientLight(0xffffff, 0.36)
  // saves 1 light evaluation per fragment across all PBR meshes with zero visual change.
  const ambBoost = new Color(0xffffff).multiplyScalar(0.36);
  const hemiSky = new Color(0xf8fcfd).multiplyScalar(1.05).add(ambBoost);
  const hemiGround = new Color(0x1d2129).multiplyScalar(1.05).add(ambBoost);
  const hemi = new HemisphereLight(hemiSky, hemiGround, 1.0);

  const keyLight = new DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(8.5, 16, 6.5);

  const fillLight = new DirectionalLight(0xd0dceb, 1.0);
  fillLight.position.set(-9, 7, 10);

  const rimLight = new DirectionalLight(0xe2e8f0, 0.85);
  rimLight.position.set(-8, 4, -9);

  // Dynamic lavender accent point light tracking directly above & in front of the active layer
  const activeGlowLight = new PointLight(STACK_PALETTE.lavender, 3.6, 7.5, 1.5);
  activeGlowLight.position.set(1.4, (SLAB_BASE_Y[initialStep] ?? 0) + 0.85, 1.4);

  scene.add(hemi, keyLight, fillLight, rimLight, activeGlowLight);

  return { renderer, scene, camera, activeGlowLight };
}

