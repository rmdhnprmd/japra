import {
  ACESFilmicToneMapping,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  Shape,
  ShapeGeometry,
  WebGLRenderer,
} from "three";
import {
  createAdaptiveQualityController,
  getHeroAdaptiveDegraded,
  subscribeHeroAdaptiveDegraded,
} from "../../hero/core/state/adaptiveQuality";
import { subscribeTabVisibility } from "../../motion/visibility";
import { ResourceTracker } from "../architecture/stackMaterials";
import {
  createAppleLogoTexture,
  createMacbookScreenTexture,
  createMacbookTopDeckTexture,
} from "./macbookTextures";

export type UnifiedMacbookController = {
  toggleOpen: () => void;
  destroy: () => void;
};

const MAX_DPR = 2.5;
const MIN_SUPER_DPR = 2.0;
const CONSTRAINED_DPR = 1.75;
const MIN_FRAME_MS = 1000 / 60 - 4.0;

/** Creates a smooth rounded-corner 2D Shape centered at (0, 0) for the MacBook Pro M3 unibody & lid. */
function createRoundedRectShape(width: number, height: number, radius: number): Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.4, hh * 0.4);
  const s = new Shape();

  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  s.closePath();
  return s;
}

/**
 * Mounts the procedural Space-Grey 3D MacBook Pro 16" (M3/M4 Pro design) scene:
 * - Pre-compiles shader programs once on boot and tracks adaptive DPR & WebGL context recovery
 * - Caches bounding rect on pointerenter/scroll/resize (0 layout thrashing during pointermove)
 * - Authentic flat-edged unibody chassis with 4 bottom feet, MagSafe/Thunderbolt/HDMI/SD ports & thumb notch
 * - Top-case deck featuring perforated speaker grilles, recessed black keyboard well, 6-row Magic Keyboard & trackpad
 * - Interactive click/tap/keyboard clam-shell open & close animation
 */
export function mountUnifiedMacbookScene(
  mount: HTMLDivElement,
  onOpenChange?: (isOpen: boolean) => void,
): UnifiedMacbookController | null {
  const hardwareConstrained = (navigator.hardwareConcurrency ?? 8) <= 4;
  let maxDpr =
    hardwareConstrained || getHeroAdaptiveDegraded() ? CONSTRAINED_DPR : MAX_DPR;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      stencil: false,
      depth: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
  } catch {
    return null;
  }

  const getTargetBaseDpr = () =>
    Math.min(
      Math.max(window.devicePixelRatio || 1, MIN_SUPER_DPR),
      maxDpr,
    );

  const adaptive = createAdaptiveQualityController(getTargetBaseDpr());
  let lastAppliedDpr = adaptive.getEffectiveDpr();
  renderer.setPixelRatio(lastAppliedDpr);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.domElement.className =
    "block h-full w-full cursor-pointer touch-pan-y select-none";

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.5, 40);
  camera.position.set(0, 2.55, 6.05);
  camera.lookAt(0, 0.25, 0);

  // Studio Lighting Rig tailored to highlight Space-Grey anodized aluminum & chrome Apple logo
  const hemi = new HemisphereLight(0xf8fcfd, 0x1d2026, 1.38);
  const keyLight = new DirectionalLight(0xffffff, 2.75);
  keyLight.position.set(4.5, 7.5, 5.0);

  const fillLight = new DirectionalLight(0xd8e0ea, 1.48);
  fillLight.position.set(-5.0, 3.5, 4.5);

  const rimLight = new DirectionalLight(0xe4ecff, 1.65);
  rimLight.position.set(-3.5, 4.0, -5.5);

  // Screen glow point light reflecting onto keyboard deck
  const screenGlowLight = new PointLight(0xd591fe, 1.85, 4.2, 1.5);
  screenGlowLight.position.set(0, 0.95, 0.25);

  scene.add(hemi, keyLight, fillLight, rimLight, screenGlowLight);

  const tracker = new ResourceTracker();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Root turntable group
  const rootGroup = new Group();
  scene.add(rootGroup);

  // Floating laptop assembly group (centered on geometric center in X/Z/Y so 360° orbit never clips edges)
  const laptopGroup = new Group();
  laptopGroup.position.set(0, -0.34, 0.16);
  laptopGroup.scale.setScalar(0.96);
  rootGroup.add(laptopGroup);

  // Authentic M3/M4 Space-Grey Anodized Aluminum Materials
  const chassisMat = tracker.trackMat(
    new MeshStandardMaterial({
      color: 0x6c7179,
      metalness: 0.78,
      roughness: 0.27,
    }),
  );
  const darkTrimMat = tracker.trackMat(
    new MeshStandardMaterial({
      color: 0x121418,
      metalness: 0.45,
      roughness: 0.45,
    }),
  );
  const portRecessMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: 0x08090b,
    }),
  );
  const edgeWireMat = tracker.trackMat(
    new LineBasicMaterial({
      color: 0xbec6d0,
      transparent: true,
      opacity: 0.22,
    }),
  );

  // 1. Unibody Base Deck (16" MacBook Pro aspect ratio: 35.57cm x 24.81cm -> 2.54 x 1.74 units)
  const BASE_W = 2.54;
  const BASE_D = 1.74;
  const BASE_H = 0.068;
  const CORNER_R = 0.145;

  const baseShape = createRoundedRectShape(BASE_W, BASE_D, CORNER_R);
  const baseGeo = tracker.trackGeo(
    new ExtrudeGeometry(baseShape, {
      depth: BASE_H,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.016,
    }),
  );
  baseGeo.rotateX(Math.PI / 2);
  baseGeo.translate(0, BASE_H, 0);
  baseGeo.computeVertexNormals();

  const baseMesh = new Mesh(baseGeo, chassisMat);
  laptopGroup.add(baseMesh);

  const baseEdges = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(baseGeo, 28)),
    edgeWireMat,
  );
  laptopGroup.add(baseEdges);

  // 4 Circular Rubber Feet on Bottom Case (authentic MacBook Pro bottom discs)
  const footGeo = tracker.trackGeo(new CylinderGeometry(0.11, 0.11, 0.012, 16));
  const footPositions: Array<[number, number]> = [
    [-BASE_W * 0.37, -BASE_D * 0.36],
    [BASE_W * 0.37, -BASE_D * 0.36],
    [-BASE_W * 0.37, BASE_D * 0.36],
    [BASE_W * 0.37, BASE_D * 0.36],
  ];
  for (const [fx, fz] of footPositions) {
    const foot = new Mesh(footGeo, darkTrimMat);
    foot.position.set(fx, -0.014, fz);
    laptopGroup.add(foot);
  }

  // Front lip thumb-scoop notch
  const notchGeo = tracker.trackGeo(new BoxGeometry(0.42, 0.024, 0.036));
  const notchMesh = new Mesh(notchGeo, darkTrimMat);
  notchMesh.position.set(0, BASE_H + 0.004, BASE_D * 0.5 + 0.004);
  laptopGroup.add(notchMesh);

  // Left-side Ports (MagSafe 3, 2x Thunderbolt 4 USB-C, 3.5mm Audio Jack)
  const leftSideX = -BASE_W * 0.5 - 0.015;
  const portY = BASE_H * 0.52;
  const magsafeMesh = new Mesh(
    tracker.trackGeo(new BoxGeometry(0.012, 0.022, 0.11)),
    portRecessMat,
  );
  magsafeMesh.position.set(leftSideX, portY, -0.56);
  laptopGroup.add(magsafeMesh);

  const usbcGeo = tracker.trackGeo(new BoxGeometry(0.012, 0.018, 0.072));
  const usbc1 = new Mesh(usbcGeo, portRecessMat);
  usbc1.position.set(leftSideX, portY, -0.4);
  const usbc2 = new Mesh(usbcGeo, portRecessMat);
  usbc2.position.set(leftSideX, portY, -0.27);
  const audioJack = new Mesh(
    tracker.trackGeo(new BoxGeometry(0.012, 0.018, 0.028)),
    portRecessMat,
  );
  audioJack.position.set(leftSideX, portY, -0.15);
  laptopGroup.add(usbc1, usbc2, audioJack);

  // Right-side Ports (HDMI, Thunderbolt 4 USB-C, SDXC Card Slot)
  const rightSideX = BASE_W * 0.5 + 0.015;
  const hdmiMesh = new Mesh(
    tracker.trackGeo(new BoxGeometry(0.012, 0.022, 0.115)),
    portRecessMat,
  );
  hdmiMesh.position.set(rightSideX, portY, -0.54);
  const usbc3 = new Mesh(usbcGeo, portRecessMat);
  usbc3.position.set(rightSideX, portY, -0.38);
  const sdSlot = new Mesh(
    tracker.trackGeo(new BoxGeometry(0.012, 0.014, 0.18)),
    portRecessMat,
  );
  sdSlot.position.set(rightSideX, portY, -0.18);
  laptopGroup.add(hdmiMesh, usbc3, sdSlot);

  // Full Top-Case Deck Overlay (Speaker Grilles + Recessed Black Keyboard Well + 6-Row Keys + Force Touch Trackpad)
  const deckTex = tracker.trackTex(createMacbookTopDeckTexture(maxAniso));
  const deckGeo = tracker.trackGeo(new PlaneGeometry(BASE_W - 0.06, BASE_D - 0.06));
  deckGeo.rotateX(-Math.PI / 2);
  const deckMat = tracker.trackMat(
    new MeshStandardMaterial({
      map: deckTex,
      transparent: true,
      roughness: 0.42,
      metalness: 0.25,
    }),
  );
  const deckMesh = new Mesh(deckGeo, deckMat);
  deckMesh.position.set(0, BASE_H + 0.017, 0.01);
  laptopGroup.add(deckMesh);

  // Recessed Matte-Black Display Hinge Clutch
  const hingeGeo = tracker.trackGeo(new BoxGeometry(1.76, 0.036, 0.055));
  const hingeMesh = new Mesh(hingeGeo, darkTrimMat);
  hingeMesh.position.set(0, BASE_H + 0.008, -BASE_D * 0.5 + 0.038);
  laptopGroup.add(hingeMesh);

  // 2. Articulated Display Lid Group (pivots from rear edge so lid & base have identical 1:1 footprint when closed)
  const lidPivot = new Group();
  lidPivot.position.set(0, BASE_H + 0.018, -BASE_D * 0.5);
  // Open angle: ~106 degrees (-0.28 rad); Closed angle: flush 1:1 over base deck (+Math.PI / 2)
  const BASE_OPEN_RAD = -0.28;
  const CLOSED_LID_RAD = Math.PI * 0.5;
  lidPivot.rotation.x = BASE_OPEN_RAD;
  laptopGroup.add(lidPivot);

  // Lid height === BASE_D (1.74) and same bevelSize (0.018) so closed clamshell edges match 100% flush!
  const LID_H = BASE_D;
  const LID_THICK = 0.026;
  const lidShape = createRoundedRectShape(BASE_W, LID_H, CORNER_R);
  const lidGeo = tracker.trackGeo(
    new ExtrudeGeometry(lidShape, {
      depth: LID_THICK,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.009,
    }),
  );
  // Center horizontally and align bottom edge with rear hinge pivot at y = 0
  lidGeo.translate(0, LID_H * 0.5, -LID_THICK);
  lidGeo.computeVertexNormals();

  const lidMesh = new Mesh(lidGeo, chassisMat);
  lidPivot.add(lidMesh);

  const lidEdges = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(lidGeo, 28)),
    edgeWireMat,
  );
  lidPivot.add(lidEdges);

  // Inner Glossy Black Bezel Frame (concentric rounded ShapeGeometry so bezel corners never poke outside the rounded aluminum lid)
  const bezelShape = createRoundedRectShape(
    BASE_W - 0.024,
    LID_H - 0.024,
    CORNER_R - 0.012,
  );
  const bezelGeo = tracker.trackGeo(new ShapeGeometry(bezelShape, 24));
  const bezelMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: 0x060709,
    }),
  );
  const bezelMesh = new Mesh(bezelGeo, bezelMat);
  bezelMesh.position.set(0, LID_H * 0.5, 0.01);
  lidPivot.add(bezelMesh);

  // High-DPI Glowing JapraERP Unified Stack Retina Screen (uniform 0.056 top/side inset so rounded top corners are 100% concentric with lid)
  const screenTex = tracker.trackTex(createMacbookScreenTexture(maxAniso));
  const screenGeo = tracker.trackGeo(new PlaneGeometry(BASE_W - 0.112, LID_H - 0.132));
  const screenMat = tracker.trackMat(
    new MeshBasicMaterial({
      map: screenTex,
      transparent: true,
      opacity: 1,
      toneMapped: false,
    }),
  );
  const screenMesh = new Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, LID_H * 0.5 + 0.01, 0.012);
  lidPivot.add(screenMesh);

  // Outer Lid Back Apple Logo Emblem (glossy dark mirror finish centered at exact 50% vertical & horizontal center of lid)
  const appleLogoTex = tracker.trackTex(createAppleLogoTexture(maxAniso));
  const appleLogoGeo = tracker.trackGeo(new PlaneGeometry(0.38, 0.38));
  appleLogoGeo.rotateY(Math.PI);
  const appleLogoMat = tracker.trackMat(
    new MeshStandardMaterial({
      map: appleLogoTex,
      transparent: true,
      metalness: 0.96,
      roughness: 0.08,
    }),
  );
  const appleLogoMesh = new Mesh(appleLogoGeo, appleLogoMat);
  appleLogoMesh.position.set(0, LID_H * 0.5, -LID_THICK - 0.01);
  lidPivot.add(appleLogoMesh);

  // Pre-compile all shader programs once before first frame
  renderer.compile(scene, camera);

  // Resize, Cached Rect & Animation Loop State
  let lastW = 0;
  let lastH = 0;
  let cachedRect: DOMRect | null = null;
  let isInView = false;
  let isTabVisible = !document.hidden;
  let isContextLost = false;
  let firstFrameAfterWake = true;
  let rafId: number | null = null;
  let lastNow = performance.now();
  let lastRenderMs = 0;
  let elapsed = 0;

  let turntableYaw = -0.36;
  let pointerX = 0;
  let pointerY = 0;
  let isHovered = false;
  let hoverMix = 0;

  // Click / Tap Lid Open-Close State (1 = fully open, 0 = closed clam-shell)
  let isOpen = true;
  let openMix = 1;

  const invalidateRect = () => {
    cachedRect = null;
  };

  const getCanvasRect = (): DOMRect => {
    if (!cachedRect) {
      cachedRect = renderer.domElement.getBoundingClientRect();
    }
    return cachedRect;
  };

  const syncRendererDpr = (force = false) => {
    const nextDpr = Math.min(adaptive.getEffectiveDpr(), maxDpr);
    if (!force && nextDpr === lastAppliedDpr) return false;
    lastAppliedDpr = nextDpr;
    renderer.setPixelRatio(nextDpr);
    if (lastW > 0 && lastH > 0) {
      renderer.setSize(lastW, lastH, false);
    }
    return true;
  };

  const resize = (force = false) => {
    const rect = mount.getBoundingClientRect();
    const w = Math.max(180, Math.floor(rect.width));
    const h = Math.max(180, Math.floor(rect.height));
    const dprChanged = adaptive.setBaseDpr(getTargetBaseDpr());
    const sizeChanged = w !== lastW || h !== lastH;
    if (!force && !sizeChanged && !dprChanged) return;

    lastW = w;
    lastH = h;
    cachedRect = null;
    syncRendererDpr(true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  resize(true);
  mount.replaceChildren(renderer.domElement);
  mount.setAttribute("data-webgl-ready", "true");
  mount.setAttribute("data-macbook-open", "true");

  const canRender = () => isInView && isTabVisible && !isContextLost;

  const stopLoop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tick = (now: number) => {
    rafId = null;
    if (!canRender()) return;

    const rawFrameMs = now - lastRenderMs;
    if (!firstFrameAfterWake && rawFrameMs < MIN_FRAME_MS) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }
    if (!firstFrameAfterWake && rawFrameMs > 0) {
      if (adaptive.recordFrame(rawFrameMs)) {
        syncRendererDpr();
      }
    }
    firstFrameAfterWake = false;
    lastRenderMs = now;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    elapsed += dt;

    const smooth = 1 - Math.exp(-8 * dt);
    const lidSmooth = 1 - Math.exp(-10 * dt);
    hoverMix += ((isHovered ? 1 : 0) - hoverMix) * smooth;
    openMix += ((isOpen ? 1 : 0) - openMix) * lidSmooth;

    // Continuous 360° rotation (slows gently when user hovers to inspect the screen)
    const spinSpeed = isHovered ? 0.22 : 0.48;
    turntableYaw += dt * spinSpeed;

    const targetYaw = turntableYaw + pointerX * 0.45;
    const targetPitch = pointerY * 0.22;

    rootGroup.rotation.y += (targetYaw - rootGroup.rotation.y) * smooth;
    rootGroup.rotation.x += (targetPitch - rootGroup.rotation.x) * smooth;

    // Subtle floating bob + smooth clam-shell open/close articulation & power-down glow
    const closedOffsetY = (1 - openMix) * 0.14;
    const closedOffsetZ = (1 - openMix) * -0.12;
    laptopGroup.position.y = -0.34 + closedOffsetY + Math.sin(elapsed * 1.8) * 0.04;
    laptopGroup.position.z = 0.16 + closedOffsetZ;

    const openAngle = BASE_OPEN_RAD - hoverMix * 0.06;
    lidPivot.rotation.x = CLOSED_LID_RAD + (openAngle - CLOSED_LID_RAD) * openMix;

    // Dim screen display, culling draw calls when completely shut
    const powerFactor = Math.max(0, Math.min(1, (openMix - 0.12) / 0.88));
    screenMesh.visible = powerFactor > 0.005;
    bezelMesh.visible = openMix > 0.02;
    screenMat.opacity = powerFactor;
    screenGlowLight.intensity =
      (1.85 + hoverMix * 1.1 + Math.sin(elapsed * 2.6) * 0.25) * powerFactor;

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (!canRender() || rafId !== null) return;
    firstFrameAfterWake = true;
    lastNow = performance.now();
    adaptive.resetWindow();
    rafId = window.requestAnimationFrame(tick);
  };

  renderer.render(scene, camera);

  const ro = new ResizeObserver(() => {
    resize(false);
    if (canRender()) {
      renderer.render(scene, camera);
    }
  });
  ro.observe(mount);

  const io = new IntersectionObserver(
    (entries) => {
      isInView = entries.some((entry) => entry.isIntersecting);
      if (canRender()) {
        invalidateRect();
        startLoop();
      } else {
        stopLoop();
      }
    },
    { rootMargin: "140px 0px", threshold: 0.01 },
  );
  io.observe(mount);

  const unsubVis = subscribeTabVisibility((visible) => {
    isTabVisible = visible;
    if (canRender()) {
      startLoop();
    } else {
      stopLoop();
    }
  });

  const unsubQuality = subscribeHeroAdaptiveDegraded((degraded) => {
    const nextMaxDpr =
      hardwareConstrained || degraded ? CONSTRAINED_DPR : MAX_DPR;
    if (nextMaxDpr === maxDpr) return;
    maxDpr = nextMaxDpr;
    adaptive.setBaseDpr(getTargetBaseDpr());
    if (syncRendererDpr() && canRender()) {
      renderer.render(scene, camera);
    }
  });

  const canvas = renderer.domElement;

  const onPointerEnter = () => {
    cachedRect = canvas.getBoundingClientRect();
  };

  const onPointerMove = (e: PointerEvent) => {
    const rect = getCanvasRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    isHovered = true;
  };

  const onPointerLeave = () => {
    pointerX = 0;
    pointerY = 0;
    isHovered = false;
  };

  const toggleOpen = () => {
    isOpen = !isOpen;
    mount.setAttribute("data-macbook-open", String(isOpen));
    onOpenChange?.(isOpen);
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    isContextLost = true;
    stopLoop();
    mount.removeAttribute("data-webgl-ready");
  };

  const onContextRestored = () => {
    isContextLost = false;
    resize(true);
    mount.setAttribute("data-webgl-ready", "true");
    startLoop();
  };

  window.addEventListener("scroll", invalidateRect, { passive: true });
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  canvas.addEventListener("pointerenter", onPointerEnter, { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
  canvas.addEventListener("click", toggleOpen);

  return {
    toggleOpen,
    destroy() {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      unsubVis();
      unsubQuality();
      window.removeEventListener("scroll", invalidateRect);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      canvas.removeEventListener("pointerenter", onPointerEnter);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", toggleOpen);
      tracker.disposeAll();
      renderer.dispose();
      canvas.remove();
      mount.removeAttribute("data-webgl-ready");
      mount.removeAttribute("data-macbook-open");
    },
  };
}
