import {
  CURL_STRENGTH,
  DISPLAY_CURVE,
  DISPLAY_GAIN,
  DYE_DISSIPATION,
  PRESSURE_SCALE,
  SPLAT_RADIUS,
  VELOCITY_DISSIPATION,
  type DoubleFbo,
  type Fbo,
  type FluidCapabilities,
  type FluidQualityProfile,
  type ProgramHandle,
} from "./fluidConfig";
import {
  blitTarget,
  clearRenderTarget,
  createDoubleFbo,
  createFbo,
  createProgram,
  deleteDoubleFbo,
  deleteFbo,
  resolveGridSize,
} from "./fluidGlUtils";
import {
  BASE_VERTEX_SHADER,
  CLEAR_FRAGMENT,
  CURL_FRAGMENT,
  DIVERGENCE_FRAGMENT,
  GRADIENT_SUBTRACT_FRAGMENT,
  PRESSURE_FRAGMENT,
  SPLAT_DYE_FRAGMENT,
  SPLAT_VELOCITY_FRAGMENT,
  VORTICITY_FRAGMENT,
  createAdvectFragment,
  createDisplayFragment,
} from "./fluidShaders";

type FluidPrograms = {
  splatVel: ProgramHandle;
  splatDye: ProgramHandle;
  curl: ProgramHandle;
  vorticity: ProgramHandle;
  divergence: ProgramHandle;
  clear: ProgramHandle;
  pressure: ProgramHandle;
  gradSubtract: ProgramHandle;
  advect: ProgramHandle;
  display: ProgramHandle;
};

type FluidTargets = {
  velocity: DoubleFbo;
  dye: DoubleFbo;
  divergence: Fbo;
  curl: Fbo;
  pressure: DoubleFbo;
};

export type FluidSimulation = {
  applySplat: (
    u: number,
    v: number,
    forceX: number,
    forceY: number,
    amount: number,
    tintR: number,
    tintG: number,
    tintB: number,
    aspect: number,
  ) => void;
  step: (dt: number) => void;
  clearAllTargets: () => void;
  resizeFbos: (viewportW: number, viewportH: number) => boolean;
  reinit: (viewportW: number, viewportH: number) => boolean;
  destroy: () => void;
};

function createProgramBundle(
  gl: WebGL2RenderingContext,
  manualFiltering: boolean,
): FluidPrograms | null {
  const sources: Record<keyof FluidPrograms, string> = {
    splatVel: SPLAT_VELOCITY_FRAGMENT,
    splatDye: SPLAT_DYE_FRAGMENT,
    curl: CURL_FRAGMENT,
    vorticity: VORTICITY_FRAGMENT,
    divergence: DIVERGENCE_FRAGMENT,
    clear: CLEAR_FRAGMENT,
    pressure: PRESSURE_FRAGMENT,
    gradSubtract: GRADIENT_SUBTRACT_FRAGMENT,
    advect: createAdvectFragment(manualFiltering),
    display: createDisplayFragment(manualFiltering),
  };

  const built: Partial<FluidPrograms> = {};
  for (const key of Object.keys(sources) as Array<keyof FluidPrograms>) {
    const handle = createProgram(gl, BASE_VERTEX_SHADER, sources[key]);
    if (!handle) {
      disposeProgramBundle(gl, built);
      return null;
    }
    built[key] = handle;
  }
  return built as FluidPrograms;
}

function disposeProgramBundle(
  gl: WebGL2RenderingContext,
  programs: Partial<FluidPrograms> | null,
) {
  if (!programs) return;
  for (const handle of Object.values(programs)) {
    if (handle) gl.deleteProgram(handle.program);
  }
}

function createTargetBundle(
  gl: WebGL2RenderingContext,
  capabilities: FluidCapabilities,
  quality: FluidQualityProfile,
  viewportW: number,
  viewportH: number,
): FluidTargets | null {
  const simSize = resolveGridSize(quality.simShortSide, viewportW, viewportH);
  const dyeSize = resolveGridSize(quality.dyeShortSide, viewportW, viewportH);
  const { halfFloat, rgbaSpec, rgSpec, rSpec, filterMode } = capabilities;

  const velocity = createDoubleFbo(
    gl,
    simSize.width,
    simSize.height,
    rgSpec,
    filterMode,
    halfFloat,
  );
  const dye = createDoubleFbo(
    gl,
    dyeSize.width,
    dyeSize.height,
    rgbaSpec,
    filterMode,
    halfFloat,
  );
  const divergence = createFbo(
    gl,
    simSize.width,
    simSize.height,
    rSpec,
    gl.NEAREST,
    halfFloat,
  );
  const curl = createFbo(
    gl,
    simSize.width,
    simSize.height,
    rSpec,
    gl.NEAREST,
    halfFloat,
  );
  const pressure = createDoubleFbo(
    gl,
    simSize.width,
    simSize.height,
    rSpec,
    gl.NEAREST,
    halfFloat,
  );

  if (!velocity || !dye || !divergence || !curl || !pressure) {
    if (velocity) deleteDoubleFbo(gl, velocity);
    if (dye) deleteDoubleFbo(gl, dye);
    if (divergence) deleteFbo(gl, divergence);
    if (curl) deleteFbo(gl, curl);
    if (pressure) deleteDoubleFbo(gl, pressure);
    return null;
  }

  return { velocity, dye, divergence, curl, pressure };
}

function disposeTargetBundle(
  gl: WebGL2RenderingContext,
  targets: FluidTargets | null,
) {
  if (!targets) return;
  deleteDoubleFbo(gl, targets.velocity);
  deleteDoubleFbo(gl, targets.dye);
  deleteFbo(gl, targets.divergence);
  deleteFbo(gl, targets.curl);
  deleteDoubleFbo(gl, targets.pressure);
}

/**
 * Owns the WebGL2 shader programs, FBO targets, and 9-pass Navier-Stokes step pipeline.
 */
export function createFluidSimulation(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  capabilities: FluidCapabilities,
  quality: FluidQualityProfile,
  initialViewportW: number,
  initialViewportH: number,
): FluidSimulation | null {
  let vao: WebGLVertexArrayObject | null = null;
  let programs: FluidPrograms | null = null;
  let targets: FluidTargets | null = null;

  function disposeResources() {
    disposeTargetBundle(gl, targets);
    targets = null;
    disposeProgramBundle(gl, programs);
    programs = null;
    if (vao) {
      gl.deleteVertexArray(vao);
      vao = null;
    }
  }

  function resizeFbos(viewportW: number, viewportH: number): boolean {
    disposeTargetBundle(gl, targets);
    targets = createTargetBundle(gl, capabilities, quality, viewportW, viewportH);
    return targets !== null;
  }

  function reinit(viewportW: number, viewportH: number): boolean {
    disposeProgramBundle(gl, programs);
    programs = null;
    if (vao) {
      gl.deleteVertexArray(vao);
      vao = null;
    }

    vao = gl.createVertexArray();
    if (!vao) return false;

    programs = createProgramBundle(gl, capabilities.manualFiltering);
    if (!programs) {
      disposeResources();
      return false;
    }

    return resizeFbos(viewportW, viewportH);
  }

  if (!reinit(initialViewportW, initialViewportH)) {
    disposeResources();
    return null;
  }

  return {
    applySplat(
      u: number,
      v: number,
      forceX: number,
      forceY: number,
      amount: number,
      tintR: number,
      tintG: number,
      tintB: number,
      aspect: number,
    ) {
      if (!vao || !programs || !targets) return;
      const { velocity, dye } = targets;
      const { splatVel, splatDye } = programs;

      gl.useProgram(splatVel.program);
      gl.uniform2f(
        splatVel.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform1i(splatVel.uniforms.uTarget, velocity.read.attach(0));
      gl.uniform1f(splatVel.uniforms.uAspectRatio, aspect);
      gl.uniform2f(splatVel.uniforms.uPoint, u, v);
      gl.uniform2f(splatVel.uniforms.uForce, forceX, forceY);
      gl.uniform1f(splatVel.uniforms.uRadius, SPLAT_RADIUS);
      blitTarget(gl, vao, canvas, velocity.write);
      velocity.swap();

      gl.useProgram(splatDye.program);
      gl.uniform2f(splatDye.uniforms.uTexelSize, dye.texelSizeX, dye.texelSizeY);
      gl.uniform1i(splatDye.uniforms.uTarget, dye.read.attach(0));
      gl.uniform1f(splatDye.uniforms.uAspectRatio, aspect);
      gl.uniform2f(splatDye.uniforms.uPoint, u, v);
      gl.uniform3f(splatDye.uniforms.uTint, tintR, tintG, tintB);
      gl.uniform1f(splatDye.uniforms.uAmount, amount);
      gl.uniform1f(splatDye.uniforms.uRadius, SPLAT_RADIUS);
      blitTarget(gl, vao, canvas, dye.write);
      dye.swap();
    },

    step(dt: number) {
      if (!vao || !programs || !targets) return;
      const { velocity, dye, divergence, curl, pressure } = targets;
      const {
        curl: curlProg,
        vorticity: vorticityProg,
        divergence: divergenceProg,
        clear: clearProg,
        pressure: pressureProg,
        gradSubtract: gradSubtractProg,
        advect: advectProg,
        display: displayProg,
      } = programs;

      gl.disable(gl.BLEND);

      // 1. Curl
      gl.useProgram(curlProg.program);
      gl.uniform2f(
        curlProg.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform1i(curlProg.uniforms.uVelocity, velocity.read.attach(0));
      blitTarget(gl, vao, canvas, curl);

      // 2. Vorticity confinement
      gl.useProgram(vorticityProg.program);
      gl.uniform2f(
        vorticityProg.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform1i(vorticityProg.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(vorticityProg.uniforms.uCurl, curl.attach(1));
      gl.uniform1f(vorticityProg.uniforms.uCurlStrength, CURL_STRENGTH);
      gl.uniform1f(vorticityProg.uniforms.uDt, dt);
      blitTarget(gl, vao, canvas, velocity.write);
      velocity.swap();

      // 3. Divergence
      gl.useProgram(divergenceProg.program);
      gl.uniform2f(
        divergenceProg.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform1i(divergenceProg.uniforms.uVelocity, velocity.read.attach(0));
      blitTarget(gl, vao, canvas, divergence);

      // 4. Pressure scale pre-pass
      gl.useProgram(clearProg.program);
      gl.uniform2f(
        clearProg.uniforms.uTexelSize,
        pressure.texelSizeX,
        pressure.texelSizeY,
      );
      gl.uniform1i(clearProg.uniforms.uTexture, pressure.read.attach(0));
      gl.uniform1f(clearProg.uniforms.uValue, PRESSURE_SCALE);
      blitTarget(gl, vao, canvas, pressure.write);
      pressure.swap();

      // 5. Jacobi pressure solve
      gl.useProgram(pressureProg.program);
      gl.uniform2f(
        pressureProg.uniforms.uTexelSize,
        pressure.texelSizeX,
        pressure.texelSizeY,
      );
      gl.uniform1i(pressureProg.uniforms.uDivergence, divergence.attach(0));
      for (let i = 0; i < quality.pressureIterations; i++) {
        gl.uniform1i(pressureProg.uniforms.uPressure, pressure.read.attach(1));
        blitTarget(gl, vao, canvas, pressure.write);
        pressure.swap();
      }

      // 6. Gradient subtract
      gl.useProgram(gradSubtractProg.program);
      gl.uniform2f(
        gradSubtractProg.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform1i(gradSubtractProg.uniforms.uPressure, pressure.read.attach(0));
      gl.uniform1i(gradSubtractProg.uniforms.uVelocity, velocity.read.attach(1));
      blitTarget(gl, vao, canvas, velocity.write);
      velocity.swap();

      // 7. Advect velocity
      gl.useProgram(advectProg.program);
      gl.uniform2f(
        advectProg.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform2f(
        advectProg.uniforms.uSourceTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      const velUnit = velocity.read.attach(0);
      gl.uniform1i(advectProg.uniforms.uVelocity, velUnit);
      gl.uniform1i(advectProg.uniforms.uSource, velUnit);
      gl.uniform1f(advectProg.uniforms.uDt, dt);
      gl.uniform1f(advectProg.uniforms.uDissipation, VELOCITY_DISSIPATION);
      blitTarget(gl, vao, canvas, velocity.write);
      velocity.swap();

      // 8. Advect dye
      gl.uniform2f(
        advectProg.uniforms.uTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform2f(
        advectProg.uniforms.uSourceTexelSize,
        dye.texelSizeX,
        dye.texelSizeY,
      );
      gl.uniform1i(advectProg.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(advectProg.uniforms.uSource, dye.read.attach(1));
      gl.uniform1f(advectProg.uniforms.uDt, dt);
      gl.uniform1f(advectProg.uniforms.uDissipation, DYE_DISSIPATION);
      blitTarget(gl, vao, canvas, dye.write);
      dye.swap();

      // 9. Display pass into transparent canvas
      gl.useProgram(displayProg.program);
      gl.uniform2f(displayProg.uniforms.uTexelSize, dye.texelSizeX, dye.texelSizeY);
      gl.uniform2f(
        displayProg.uniforms.uDyeTexelSize,
        dye.texelSizeX,
        dye.texelSizeY,
      );
      gl.uniform1i(displayProg.uniforms.uDye, dye.read.attach(0));
      gl.uniform1f(displayProg.uniforms.uGain, DISPLAY_GAIN);
      gl.uniform1f(displayProg.uniforms.uCurve, DISPLAY_CURVE);
      blitTarget(gl, vao, canvas, null);
    },

    clearAllTargets() {
      if (targets) {
        clearRenderTarget(gl, canvas, targets.velocity.read);
        clearRenderTarget(gl, canvas, targets.velocity.write);
        clearRenderTarget(gl, canvas, targets.dye.read);
        clearRenderTarget(gl, canvas, targets.dye.write);
        clearRenderTarget(gl, canvas, targets.pressure.read);
        clearRenderTarget(gl, canvas, targets.pressure.write);
        clearRenderTarget(gl, canvas, targets.divergence);
        clearRenderTarget(gl, canvas, targets.curl);
      }
      clearRenderTarget(gl, canvas, null);
    },

    resizeFbos,
    reinit,
    destroy: disposeResources,
  };
}

