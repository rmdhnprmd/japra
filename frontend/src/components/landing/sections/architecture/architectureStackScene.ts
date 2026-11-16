import type { RefObject } from "react";
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Raycaster,
  Scene,
  Vector2,
  WebGLRenderer,
  type Material,
  type Texture,
} from "three";
import { subscribeTabVisibility } from "../../motion/visibility";

type PatternType = "contour" | "circuit" | "dots" | "grid";

const LAYER_CONFIGS: ReadonlyArray<{
  name: string;
  pattern: PatternType;
}> = [
  { name: "Branch Devices", pattern: "contour" },
  { name: "24 SoD Gateway", pattern: "circuit" },
  { name: "ACID Ledger Core", pattern: "dots" },
  { name: "Executive BI", pattern: "grid" },
];

const SLAB_POSITIONS_Y = [1.45, 0.48, -0.48, -1.45] as const;
const LOGICAL_TEX_SIZE = 512;
const PHYSICAL_TEX_SIZE = 256;
const MAX_STACK_DPR = 1.5;

function getSlabOffsetY(idx: number, activeStep: number): number {
  if (idx === activeStep) return 0.26;
  return idx < activeStep ? 0.14 : -0.14;
}

function createSlabTexture(pattern: PatternType, active: boolean): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = PHYSICAL_TEX_SIZE;
  canvas.height = PHYSICAL_TEX_SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const scale = PHYSICAL_TEX_SIZE / LOGICAL_TEX_SIZE;
    ctx.scale(scale, scale);

    ctx.fillStyle = active ? "#d591fe" : "#18191e";
    ctx.fillRect(0, 0, LOGICAL_TEX_SIZE, LOGICAL_TEX_SIZE);

    ctx.strokeStyle = active ? "rgba(74, 16, 118, 0.58)" : "rgba(175, 184, 194, 0.24)";
    ctx.fillStyle = active ? "rgba(74, 16, 118, 0.58)" : "rgba(175, 184, 194, 0.28)";
    ctx.lineWidth = active ? 2.8 : 2.2;

    if (pattern === "contour") {
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        const r = 34 + i * 24;
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.2) {
          const wobble = Math.sin(a * 4 + i) * 14 + Math.cos(a * 3 - i) * 8;
          const x = LOGICAL_TEX_SIZE * 0.5 + (r + wobble) * Math.cos(a);
          const y = LOGICAL_TEX_SIZE * 0.5 + (r + wobble) * Math.sin(a);
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (pattern === "circuit") {
      for (let row = 0; row < 10; row++) {
        const baseY = 32 + row * 48;
        ctx.beginPath();
        for (let x = 0; x <= LOGICAL_TEX_SIZE; x += 24) {
          const y = baseY + Math.sin(x * 0.022 + row * 0.9) * 16;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (pattern === "dots") {
      for (let y = 24; y < LOGICAL_TEX_SIZE; y += 28) {
        for (let x = 24; x < LOGICAL_TEX_SIZE; x += 28) {
          ctx.fillRect(x, y, 4, 4);
        }
      }
    } else {
      for (let i = 24; i < LOGICAL_TEX_SIZE; i += 36) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, LOGICAL_TEX_SIZE);
        ctx.moveTo(0, i);
        ctx.lineTo(LOGICAL_TEX_SIZE, i);
        ctx.stroke();
      }
      // Subtle pixel × watermarks in corners of Layer 4 texture
      for (let y = 38; y < LOGICAL_TEX_SIZE; y += 72) {
        for (let x = 38; x < LOGICAL_TEX_SIZE; x += 72) {
          ctx.fillRect(x - 4, y - 4, 2, 2);
          ctx.fillRect(x + 2, y - 4, 2, 2);
          ctx.fillRect(x - 1, y - 1, 2, 2);
          ctx.fillRect(x - 4, y + 2, 2, 2);
          ctx.fillRect(x + 2, y + 2, 2, 2);
        }
      }
    }

    // Crisp rim outline
    ctx.strokeStyle = active ? "rgba(255, 255, 255, 0.5)" : "rgba(175, 184, 194, 0.2)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, LOGICAL_TEX_SIZE - 4, LOGICAL_TEX_SIZE - 4);
  }

  const texture = new CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export type ArchitectureStackController = {
  setActiveStep: (step: number) => void;
  destroy: () => void;
};

/**
 * Mounts the Orthographic 4-layer isometric stack with tree-shaken Three.js imports,
 * shared side materials, reduced-VRAM 256px textures, and viewport/tab-aware rAF sleep.
 */
export function mountArchitectureStackScene(
  mount: HTMLDivElement,
  initialStep: number,
  onSelectRef: RefObject<((stepIndex: number) => void) | undefined>,
): ArchitectureStackController | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      stencil: false,
      depth: true,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
  } catch {
    return null;
  }

  const canvas = renderer.domElement;
  canvas.className = "block h-full w-full cursor-pointer touch-pan-y";
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_STACK_DPR));

  const scene = new Scene();
  const frustum = 4.9;
  const camera = new OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 100);
  camera.position.set(10, 8.6, 10);
  camera.lookAt(0, 0, 0);

  const ambient = new AmbientLight(0xffffff, 1.15);
  const keyLight = new DirectionalLight(0xffffff, 1.45);
  keyLight.position.set(8, 16, 7);
  const rimLight = new DirectionalLight(0xd591fe, 0.65);
  rimLight.position.set(-8, -4, 8);
  scene.add(ambient, keyLight, rimLight);

  const group = new Group();
  scene.add(group);

  const boxGeo = new BoxGeometry(3.85, 0.16, 3.85);
  const activeSideMat = new MeshStandardMaterial({
    color: 0xa855f7,
    roughness: 0.48,
    metalness: 0.1,
  });
  const inactiveSideMat = new MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.72,
    metalness: 0.15,
  });

  const texturesToDispose: Texture[] = [];
  const materialsToDispose: Material[] = [activeSideMat, inactiveSideMat];

  let activeStep = initialStep;
  let targetRotX = 0;
  let targetRotY = 0;
  let isInView = true;
  let isTabVisible = !document.hidden;
  let isContextLost = false;
  let lastWidth = 0;
  let lastHeight = 0;
  let rafId: number | null = null;

  const slabs = LAYER_CONFIGS.map((cfg, idx) => {
    const activeTex = createSlabTexture(cfg.pattern, true);
    const inactiveTex = createSlabTexture(cfg.pattern, false);
    texturesToDispose.push(activeTex, inactiveTex);

    const activeTopMat = new MeshStandardMaterial({
      map: activeTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    const inactiveTopMat = new MeshStandardMaterial({
      map: inactiveTex,
      roughness: 0.65,
      metalness: 0.14,
    });
    materialsToDispose.push(activeTopMat, inactiveTopMat);

    const isActive = idx === activeStep;
    const side = isActive ? activeSideMat : inactiveSideMat;
    const top = isActive ? activeTopMat : inactiveTopMat;
    const mesh = new Mesh(boxGeo, [side, side, top, side, side, side]);
    mesh.position.y = SLAB_POSITIONS_Y[idx] + getSlabOffsetY(idx, activeStep);
    mesh.userData.stepIndex = idx;
    group.add(mesh);

    return {
      mesh,
      activeTopMat,
      inactiveTopMat,
    };
  });

  const resize = (force = false) => {
    const rect = mount.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));
    if (!force && width === lastWidth && height === lastHeight) return false;

    lastWidth = width;
    lastHeight = height;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.left = -frustum * aspect;
    camera.right = frustum * aspect;
    camera.top = frustum;
    camera.bottom = -frustum;
    camera.updateProjectionMatrix();
    return true;
  };

  resize(true);
  mount.replaceChildren(canvas);

  const stopRender = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tick = () => {
    rafId = null;
    if (isContextLost || !isInView || !isTabVisible) return;

    let settled = true;

    const dRotX = targetRotX - group.rotation.x;
    const dRotY = targetRotY - group.rotation.y;
    if (Math.abs(dRotX) > 0.0006 || Math.abs(dRotY) > 0.0006) {
      group.rotation.x += dRotX * 0.14;
      group.rotation.y += dRotY * 0.14;
      settled = false;
    }

    slabs.forEach((slab, idx) => {
      const targetY = SLAB_POSITIONS_Y[idx] + getSlabOffsetY(idx, activeStep);
      const diffY = targetY - slab.mesh.position.y;
      if (Math.abs(diffY) > 0.001) {
        slab.mesh.position.y += diffY * 0.16;
        settled = false;
      }
    });

    renderer.render(scene, camera);
    if (!settled) {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const wakeRender = () => {
    if (isContextLost || !isInView || !isTabVisible) return;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  mount.setAttribute("data-webgl-ready", "true");
  renderer.render(scene, camera);

  const ro = new ResizeObserver(() => {
    if (resize(false)) {
      wakeRender();
    }
  });
  ro.observe(mount);

  const io = new IntersectionObserver(
    (entries) => {
      isInView = entries.some((entry) => entry.isIntersecting);
      if (isInView && isTabVisible) {
        wakeRender();
      } else {
        stopRender();
      }
    },
    { rootMargin: "120px 0px", threshold: 0.01 },
  );
  io.observe(mount);

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    isTabVisible = visible;
    if (isInView && isTabVisible) {
      wakeRender();
    } else {
      stopRender();
    }
  });

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  const onPointerMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    targetRotY = nx * 0.22;
    targetRotX = ny * 0.14;
    wakeRender();
  };

  const onPointerLeave = () => {
    targetRotX = 0;
    targetRotY = 0;
    wakeRender();
  };

  const onCanvasClick = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(
      slabs.map((s) => s.mesh),
      false,
    );
    if (hits.length > 0) {
      const hitIndex = hits[0].object.userData.stepIndex;
      if (typeof hitIndex === "number") {
        onSelectRef.current?.(hitIndex);
      }
    }
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    isContextLost = true;
    stopRender();
    mount.removeAttribute("data-webgl-ready");
  };

  const onContextRestored = () => {
    isContextLost = false;
    resize(true);
    mount.setAttribute("data-webgl-ready", "true");
    if (isInView && isTabVisible) {
      wakeRender();
    }
  };

  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
  canvas.addEventListener("click", onCanvasClick);

  return {
    setActiveStep(nextStep: number) {
      activeStep = nextStep;
      slabs.forEach((slab, idx) => {
        const isActive = idx === nextStep;
        const side = isActive ? activeSideMat : inactiveSideMat;
        const top = isActive ? slab.activeTopMat : slab.inactiveTopMat;
        slab.mesh.material = [side, side, top, side, side, side];
      });
      wakeRender();
    },
    destroy() {
      stopRender();
      ro.disconnect();
      io.disconnect();
      unsubscribeVisibility();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onCanvasClick);
      boxGeo.dispose();
      texturesToDispose.forEach((t) => t.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      renderer.dispose();
      canvas.remove();
      mount.removeAttribute("data-webgl-ready");
    },
  };
}

