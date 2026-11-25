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
import { STEP_ACCENT_COLORS } from "./stackMaterials";

// Retina-sharp pixel ratio caps & zoomed single-stage orthographic frustum
export const MAX_STACK_DPR = 2.0;
export const CONSTRAINED_STACK_DPR = 1.5;
export const FRUSTUM_SIZE = 2.78;
// Caps 120Hz+ ProMotion displays cleanly at ~60fps during active interaction, and 30fps when idle.
export const MIN_FRAME_INTERVAL_MS = 1000 / 60 - 5.0;
export const IDLE_FRAME_INTERVAL_MS = 1000 / 30 - 3.5;

export type StackSceneRig = {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: OrthographicCamera;
  activeGlowLight: PointLight;
};

/**
 * Creates the Retina-crisp WebGLRenderer (with unconditional MSAA), zoomed OrthographicCamera,
 * and north.cloud Obsidian + Nebula Lavender + Mint-Emerald 5-light studio rig.
 */
export function createStackSceneRig(
  initialStep: number,
  maxDpr = MAX_STACK_DPR,
): StackSceneRig | null {
  const targetDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      // Always enable hardware MSAA so diagonal isometric bevels & edges stay razor-sharp
      antialias: true,
      stencil: false,
      depth: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
  } catch {
    return null;
  }

  renderer.domElement.className = "block h-full w-full cursor-pointer touch-pan-y";
  renderer.setPixelRatio(targetDpr);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;

  const scene = new Scene();
  // Tight near/far depth bounds around camera distance (~17.2 units) for optimal depth precision
  const camera = new OrthographicCamera(
    -FRUSTUM_SIZE,
    FRUSTUM_SIZE,
    FRUSTUM_SIZE,
    -FRUSTUM_SIZE,
    4,
    34,
  );
  camera.position.set(10.4, 8.8, 10.4);
  camera.lookAt(0, 0.3, 0);

  // Alabaster sky + deep Obsidian-Slate ground hemisphere bounce
  const ambBoost = new Color(0xf8fcfd).multiplyScalar(0.32);
  const hemiSky = new Color(0xf8fcfd).multiplyScalar(1.08).add(ambBoost);
  const hemiGround = new Color(0x1e222a).multiplyScalar(1.05).add(ambBoost);
  const hemi = new HemisphereLight(hemiSky, hemiGround, 1.0);

  // Crisp Alabaster key light for razor-sharp specular bevel highlights
  const keyLight = new DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(8.5, 16, 6.5);

  // Cool Slate-Silver fill light from front-left to define dark obsidian facets
  const fillLight = new DirectionalLight(0xc4d0e0, 1.05);
  fillLight.position.set(-9.5, 7.5, 10);

  // Nebula Lavender back-rim kicker light for signature brand silhouette separation
  const rimLight = new DirectionalLight(0xd591fe, 1.32);
  rimLight.position.set(-8.5, 5.5, -9.5);

  // Step-reactive Nebula Lavender / Mint-Emerald accent point light above & forward of the diorama
  const initialAccent = STEP_ACCENT_COLORS[initialStep] ?? STEP_ACCENT_COLORS[0];
  const activeGlowLight = new PointLight(initialAccent, 3.6, 8.5, 1.45);
  activeGlowLight.position.set(1.15, 1.45, 1.15);

  scene.add(hemi, keyLight, fillLight, rimLight, activeGlowLight);

  return { renderer, scene, camera, activeGlowLight };
}
