export type FluidMistController = {
  onPointerMove: (
    clientX: number,
    clientY: number,
    splatEnabled: boolean,
    tintR: number,
    tintG: number,
    tintB: number,
  ) => void;
  resetPointer: () => void;
  pause: () => void;
  destroy: () => void;
};

export type Fbo = {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  attach: (unit: number) => number;
};

export type DoubleFbo = {
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  read: Fbo;
  write: Fbo;
  swap: () => void;
};

export type ProgramHandle = {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

export type FormatSpec = {
  internalFormat: number;
  format: number;
};

export type FluidCapabilities = {
  halfFloat: number;
  rgbaSpec: FormatSpec;
  rgSpec: FormatSpec;
  rSpec: FormatSpec;
  filterMode: number;
  manualFiltering: boolean;
};

export type FluidQualityProfile = {
  simShortSide: number;
  dyeShortSide: number;
  pressureIterations: number;
  maxTraceSteps: number;
};

// Active Mist preset parameters (natural inertia + low GPU fillrate tuning)
export const CURL_STRENGTH = 18;
export const VELOCITY_DISSIPATION = 0.72;
export const DYE_DISSIPATION = 2.0;
export const PRESSURE_SCALE = 0.8;
export const SPLAT_RADIUS = 0.00215;
export const SPLAT_FORCE = 2900;
export const DISPLAY_GAIN = 0.42;
export const DISPLAY_CURVE = 1.6;
export const TRACE_STEP_PX = 6;
export const POINTER_SMOOTH_HZ = 28;
export const VELOCITY_SMOOTH_HZ = 20;
// Locks visible mist cleanly to ~60fps VSync (stepping down to ~30fps only when degraded).
export const ACTIVE_FRAME_INTERVAL_MS = 1000 / 60 - 3.5;
export const DEGRADED_FRAME_INTERVAL_MS = 1000 / 30 - 3.5;
export const IDLE_SLEEP_MS = 1800;
export const IDLE_DISSIPATION_DELAY_MS = 550;
export const IDLE_DISSIPATION_RAMP_MS = 550;
export const IDLE_DISSIPATION_BOOST = 2.8;
export const DYE_SLEEP_THRESHOLD = 0.006;
export const RESIZE_DEBOUNCE_MS = 150;
export const MAX_PENDING_SEGMENTS = 8;
export const SEGMENT_STRIDE = 7;

export function resolveFluidQualityProfile(
  hardwareConcurrency = navigator.hardwareConcurrency ?? 8,
  degraded = false,
): FluidQualityProfile {
  const constrained = hardwareConcurrency <= 4 || degraded;
  return {
    simShortSide: constrained ? 72 : 96,
    dyeShortSide: constrained ? 240 : 320,
    pressureIterations: constrained ? 4 : 6,
    maxTraceSteps: constrained ? 12 : 16,
  };
}
