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

// Active Mist preset parameters (naturally fuller mist tuning)
export const CURL_STRENGTH = 14;
export const VELOCITY_DISSIPATION = 0.9;
export const DYE_DISSIPATION = 2.1;
export const PRESSURE_SCALE = 0.8;
export const SPLAT_RADIUS = 0.00255;
export const SPLAT_FORCE = 3200;
export const DISPLAY_GAIN = 0.72;
export const DISPLAY_CURVE = 2.6;
export const TRACE_STEP_PX = 6;
export const IDLE_SLEEP_MS = 2400;
export const RESIZE_DEBOUNCE_MS = 150;
export const MAX_PENDING_SEGMENTS = 16;
export const SEGMENT_STRIDE = 7;

export function resolveFluidQualityProfile(
  hardwareConcurrency = navigator.hardwareConcurrency ?? 8,
): FluidQualityProfile {
  const constrained = hardwareConcurrency <= 4;
  return {
    simShortSide: constrained ? 96 : 128,
    dyeShortSide: constrained ? 448 : 640,
    pressureIterations: constrained ? 12 : 16,
    maxTraceSteps: constrained ? 12 : 20,
  };
}

