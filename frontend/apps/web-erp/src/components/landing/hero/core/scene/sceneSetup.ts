import {
  FrontSide,
  Group,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";
import { MQ } from "../../../motion/tokens";
import { buildRibbonParameterGeometry } from "../geometry/ribbonGeometry";
import { FOV_DEG } from "../math/heroCoreMath";
import { KNOT_BASE_EULER } from "../math/heroThreeMath";
import type { KnotUniforms } from "../pose/heroPoseTypes";
import { KNOT_FRAGMENT_SHADER, KNOT_VERTEX_SHADER } from "../shaders/knotShaders";
import { getHeroIntroProgress, type HeroIntroProgress } from "../state/introProgressStore";

export type HeroStageElements = {
  stageTarget: HTMLElement | null;
  heroSection: HTMLElement | null;
  bridgeSection: HTMLElement | null;
  bridgeHeadline: HTMLElement | null;
  bridgeFrame: HTMLElement | null;
  isInitialIntroActive: boolean;
};

export type HeroKnotGraph = {
  scene: Scene;
  camera: PerspectiveCamera;
  assembly: Group;
  knotMesh: Mesh;
  dispose: () => void;
};

export type HeroSceneRuntimeState = {
  disposed: boolean;
  isContextLost: boolean;
  isIntroActive: boolean;
  isHeroRevealed: boolean;
  introProgress: HeroIntroProgress;
  isInView: boolean;
  isTabVisible: boolean;
  isCurtainHidden: boolean;
  reduceMotionQuery: MediaQueryList;
  canAnimate: () => boolean;
};

/** Creates the transparent low-power WebGLRenderer shared across Hero, Intro, and Bridge acts. */
export function createHeroWebGLRenderer(): WebGLRenderer | null {
  try {
    const renderer = new WebGLRenderer({
      alpha: true,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "pointer-events-none block h-full w-full";
    return renderer;
  } catch {
    return null;
  }
}

/** Builds the base Three.js Scene, PerspectiveCamera, and Hero ribbon knot assembly. */
export function createHeroKnotGraph(knotUniforms: KnotUniforms): HeroKnotGraph {
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV_DEG, 1, 0.1, 60);
  camera.position.set(0, 0, 6.2);

  const knotGeometry = buildRibbonParameterGeometry();
  const knotMaterial = new ShaderMaterial({
    vertexShader: KNOT_VERTEX_SHADER,
    fragmentShader: KNOT_FRAGMENT_SHADER,
    uniforms: knotUniforms,
    side: FrontSide,
    transparent: true,
    blending: NormalBlending,
    depthWrite: true,
    depthTest: true,
  });

  const knotMesh = new Mesh(knotGeometry, knotMaterial);
  knotMesh.frustumCulled = false;
  knotMesh.renderOrder = 1;

  const knotHolder = new Group();
  knotHolder.rotation.copy(KNOT_BASE_EULER);
  knotHolder.add(knotMesh);

  const assembly = new Group();
  assembly.add(knotHolder);
  scene.add(assembly);

  return {
    scene,
    camera,
    assembly,
    knotMesh,
    dispose: () => {
      knotGeometry.dispose();
      knotMaterial.dispose();
    },
  };
}

/** Resolves DOM anchors for the Hero/Bridge pinned stage and initial Act 1 intro state. */
export function queryHeroStageElements(wrapper: HTMLDivElement): HeroStageElements {
  const stageTarget = wrapper.closest<HTMLElement>("[data-bridge-pin]");
  const heroSection = wrapper.closest<HTMLElement>("#hero-section");
  const bridgeRoot = stageTarget ?? wrapper.parentElement;
  const bridgeSection = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-section]") ?? null;
  const bridgeHeadline = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-headline]") ?? null;
  const bridgeFrame = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-frame]") ?? null;

  const introRoot =
    wrapper.closest("[data-intro-state]") ?? document.querySelector("[data-intro-state]");
  const initialIntroState = introRoot?.getAttribute("data-intro-state");

  return {
    stageTarget,
    heroSection,
    bridgeSection,
    bridgeHeadline,
    bridgeFrame,
    isInitialIntroActive: Boolean(initialIntroState && initialIntroState !== "done"),
  };
}

/** Creates the shared mutable lifecycle state checked by the render loop and event listeners. */
export function createHeroSceneRuntimeState(
  isInitialIntroActive: boolean,
  initialProgress: number,
): HeroSceneRuntimeState {
  const reduceMotionQuery = window.matchMedia(MQ.reduce);

  const state: HeroSceneRuntimeState = {
    disposed: false,
    isContextLost: false,
    isIntroActive: isInitialIntroActive,
    isHeroRevealed: !isInitialIntroActive,
    introProgress: getHeroIntroProgress(),
    isInView: true,
    isTabVisible: !document.hidden,
    isCurtainHidden: initialProgress >= 0.998,
    reduceMotionQuery,
    canAnimate: () =>
      state.isInView &&
      state.isTabVisible &&
      (state.isHeroRevealed || state.isIntroActive) &&
      !state.isCurtainHidden &&
      !state.isContextLost &&
      !state.reduceMotionQuery.matches,
  };

  return state;
}
