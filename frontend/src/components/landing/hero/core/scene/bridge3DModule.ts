import {
  Mesh,
  NormalBlending,
  RingGeometry,
  ShaderMaterial,
  type Group,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from "three";
import { createMorphTierLoader, type MorphTierLoader } from "../geometry/morphTierLoader";
import type { PointsUniforms, PulseUniforms } from "../pose/heroPoseTypes";
import { POINTS_FRAGMENT_SHADER, POINTS_VERTEX_SHADER } from "../shaders/pointsShaders";
import { PULSE_RING_FRAGMENT_SHADER, PULSE_RING_VERTEX_SHADER } from "../shaders/pulseShaders";

export type Bridge3DSubsystem = {
  pointsMaterial: ShaderMaterial;
  pulseRingMesh: Mesh;
  morphLoader: MorphTierLoader;
  dispose: () => void;
};

export function createBridge3DSubsystem(params: {
  initialWidth: number;
  initialPointRatio: number;
  assembly: Group;
  pointsUniforms: PointsUniforms;
  pulseUniforms: PulseUniforms;
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  isContextLost: () => boolean;
}): Bridge3DSubsystem {
  const {
    initialWidth,
    initialPointRatio,
    assembly,
    pointsUniforms,
    pulseUniforms,
    scene,
    camera,
    renderer,
    isContextLost,
  } = params;

  const pointsMaterial = new ShaderMaterial({
    vertexShader: POINTS_VERTEX_SHADER,
    fragmentShader: POINTS_FRAGMENT_SHADER,
    uniforms: pointsUniforms,
    transparent: true,
    blending: NormalBlending,
    depthWrite: false,
    depthTest: true,
  });

  // Annulus bounds centered r in [0.22, 0.97], eliminating center-hole and outer-corner fragment discards.
  const pulseRingGeometry = new RingGeometry(0.11, 0.485, 48, 1);
  const pulseRingMaterial = new ShaderMaterial({
    vertexShader: PULSE_RING_VERTEX_SHADER,
    fragmentShader: PULSE_RING_FRAGMENT_SHADER,
    uniforms: pulseUniforms,
    transparent: true,
    blending: NormalBlending,
    depthWrite: false,
    depthTest: false,
  });

  const pulseRingMesh = new Mesh(pulseRingGeometry, pulseRingMaterial);
  pulseRingMesh.frustumCulled = false;
  pulseRingMesh.position.set(0, 0, -0.05);
  pulseRingMesh.scale.setScalar(3.8 * 2.15);
  pulseRingMesh.visible = false;
  pulseRingMesh.renderOrder = 0;
  assembly.add(pulseRingMesh);

  const morphLoader = createMorphTierLoader({
    initialWidth,
    initialPointRatio,
    assembly,
    pointsMaterial,
    pointsFadeUniform: pointsUniforms.uPointsFade,
    pointsMorphUniform: pointsUniforms.uMorph,
    pulseRingMesh,
    pulseAlphaUniform: pulseUniforms.uRingAlphaScale,
    scene,
    camera,
    renderer,
    isContextLost,
  });

  morphLoader.syncPointTier(initialWidth);

  return {
    pointsMaterial,
    pulseRingMesh,
    morphLoader,
    dispose: () => {
      morphLoader.dispose();
      assembly.remove(pulseRingMesh);
      pointsMaterial.dispose();
      pulseRingGeometry.dispose();
      pulseRingMaterial.dispose();
    },
  };
}

