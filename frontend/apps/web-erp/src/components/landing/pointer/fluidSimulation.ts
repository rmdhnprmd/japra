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
  resolveDyeGridSize,
  resolveGridSize,
} from "./fluidGlUtils";
import {
  BASE_VERTEX_SHADER,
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
  applySplats: (
    segmentCount: number,
    aspect: number,
    segGeom: Float32Array,
    segBounds: Float32Array,
    segForce: Float32Array,
    segDye: Float32Array,
  ) => void;
  step: (dt: number, dyeDissipation?: number) => void;
  setQuality: (nextQuality: FluidQualityProfile) => void;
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
  const dyeSize = resolveDyeGridSize(quality.dyeShortSide, viewportW, viewportH);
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
 * Owns the WebGL2 shader programs, FBO targets, and 8-pass Navier-Stokes step pipeline.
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
  let activeQuality = quality;

  // Monotonically grown dirty UV bounds [u0, v0, u1, v1] reset to empty on clearAllTargets()/resize.
  let hasActiveBounds = false;
  let boundU0 = 1;
  let boundV0 = 1;
  let boundU1 = 0;
  let boundV1 = 0;
  let peakVelMag = 0;

  function resetActiveBounds() {
    hasActiveBounds = false;
    boundU0 = 1;
    boundV0 = 1;
    boundU1 = 0;
    boundV1 = 0;
    peakVelMag = 0;
  }

  function includeUvBounds(u0: number, v0: number, u1: number, v1: number) {
    const cu0 = Math.max(0, Math.min(1, u0));
    const cv0 = Math.max(0, Math.min(1, v0));
    const cu1 = Math.max(0, Math.min(1, u1));
    const cv1 = Math.max(0, Math.min(1, v1));
    if (cu1 <= cu0 || cv1 <= cv0) return;
    if (!hasActiveBounds) {
      hasActiveBounds = true;
      boundU0 = cu0;
      boundV0 = cv0;
      boundU1 = cu1;
      boundV1 = cv1;
    } else {
      if (cu0 < boundU0) boundU0 = cu0;
      if (cv0 < boundV0) boundV0 = cv0;
      if (cu1 > boundU1) boundU1 = cu1;
      if (cv1 > boundV1) boundV1 = cv1;
    }
  }

  function applyScissorForSize(width: number, height: number): boolean {
    if (!hasActiveBounds) return false;
    const sx = Math.max(0, Math.floor(boundU0 * width) - 1);
    const sy = Math.max(0, Math.floor(boundV0 * height) - 1);
    const ex = Math.min(width, Math.ceil(boundU1 * width) + 1);
    const ey = Math.min(height, Math.ceil(boundV1 * height) + 1);
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw <= 0 || sh <= 0) return false;
    gl.scissor(sx, sy, sw, sh);
    return true;
  }

  function syncStaticUniforms() {
    if (!programs) return;
    const invRadius = 1 / SPLAT_RADIUS;
    const {
      splatVel,
      splatDye,
      curl,
      vorticity,
      divergence,
      pressure,
      gradSubtract,
      advect,
      display,
    } = programs;

    gl.useProgram(splatVel.program);
    gl.uniform1i(splatVel.uniforms.uTarget, 0);
    gl.uniform1f(splatVel.uniforms.uInvRadius, invRadius);

    gl.useProgram(splatDye.program);
    gl.uniform1i(splatDye.uniforms.uTarget, 0);
    gl.uniform1f(splatDye.uniforms.uInvRadius, invRadius);

    gl.useProgram(curl.program);
    gl.uniform1i(curl.uniforms.uVelocity, 0);

    gl.useProgram(vorticity.program);
    gl.uniform1i(vorticity.uniforms.uVelocity, 0);
    gl.uniform1i(vorticity.uniforms.uCurl, 1);
    gl.uniform1f(vorticity.uniforms.uCurlStrength, CURL_STRENGTH);

    gl.useProgram(divergence.program);
    gl.uniform1i(divergence.uniforms.uVelocity, 0);

    gl.useProgram(pressure.program);
    gl.uniform1i(pressure.uniforms.uDivergence, 0);
    gl.uniform1i(pressure.uniforms.uPressure, 1);

    gl.useProgram(gradSubtract.program);
    gl.uniform1i(gradSubtract.uniforms.uPressure, 0);
    gl.uniform1i(gradSubtract.uniforms.uVelocity, 1);

    gl.useProgram(advect.program);
    gl.uniform1i(advect.uniforms.uVelocity, 0);

    gl.useProgram(display.program);
    gl.uniform1i(display.uniforms.uDye, 0);
    gl.uniform1f(display.uniforms.uGain, DISPLAY_GAIN);
    gl.uniform1f(display.uniforms.uCurve, DISPLAY_CURVE);
  }

  function syncResizeUniforms() {
    if (!programs || !targets) return;
    const { velocity, dye, pressure } = targets;
    const {
      curl,
      vorticity,
      divergence,
      pressure: pressureProg,
      gradSubtract,
      advect,
      display,
    } = programs;

    gl.useProgram(curl.program);
    gl.uniform2f(curl.uniforms.uTexelSize, velocity.texelSizeX, velocity.texelSizeY);

    gl.useProgram(vorticity.program);
    gl.uniform2f(
      vorticity.uniforms.uTexelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );

    gl.useProgram(divergence.program);
    gl.uniform2f(
      divergence.uniforms.uTexelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );

    gl.useProgram(pressureProg.program);
    gl.uniform2f(
      pressureProg.uniforms.uTexelSize,
      pressure.texelSizeX,
      pressure.texelSizeY,
    );

    gl.useProgram(gradSubtract.program);
    gl.uniform2f(
      gradSubtract.uniforms.uTexelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );

    gl.useProgram(advect.program);
    gl.uniform2f(advect.uniforms.uTexelSize, velocity.texelSizeX, velocity.texelSizeY);

    if (display.uniforms.uDyeTexelSize) {
      gl.useProgram(display.program);
      gl.uniform2f(display.uniforms.uDyeTexelSize, dye.texelSizeX, dye.texelSizeY);
    }
  }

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
    resetActiveBounds();
    targets = createTargetBundle(
      gl,
      capabilities,
      activeQuality,
      viewportW,
      viewportH,
    );
    if (!targets) return false;
    syncResizeUniforms();
    return true;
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

    syncStaticUniforms();
    return resizeFbos(viewportW, viewportH);
  }

  if (!reinit(initialViewportW, initialViewportH)) {
    disposeResources();
    return null;
  }

  return {
    applySplats(
      segmentCount: number,
      aspect: number,
      segGeom: Float32Array,
      segBounds: Float32Array,
      segForce: Float32Array,
      segDye: Float32Array,
    ) {
      if (!vao || !programs || !targets || segmentCount <= 0) return;
      const { velocity, dye } = targets;
      const { splatVel, splatDye } = programs;

      const invAspect = aspect > 0 ? 1 / aspect : 1;
      for (let i = 0; i < segmentCount; i++) {
        const bBase = i * 4;
        includeUvBounds(
          segBounds[bBase] * invAspect,
          segBounds[bBase + 1],
          segBounds[bBase + 2] * invAspect,
          segBounds[bBase + 3],
        );
        const fBase = i * 2;
        const fMag = Math.hypot(segForce[fBase], segForce[fBase + 1]);
        if (fMag > peakVelMag) {
          peakVelMag = Math.min(1000, fMag);
        }
      }

      if (!hasActiveBounds) return;

      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      gl.bindVertexArray(vao);

      if (applyScissorForSize(velocity.width, velocity.height)) {
        gl.useProgram(splatVel.program);
        velocity.read.attach(0);
        gl.uniform1f(splatVel.uniforms.uAspectRatio, aspect);
        gl.uniform1i(splatVel.uniforms.uSegmentCount, segmentCount);
        gl.uniform4fv(splatVel.uniforms.uSegGeom, segGeom, 0, segmentCount * 4);
        gl.uniform4fv(splatVel.uniforms.uSegBounds, segBounds, 0, segmentCount * 4);
        gl.uniform2fv(splatVel.uniforms.uSegForce, segForce, 0, segmentCount * 2);
        blitTarget(gl, canvas, velocity.write);
        velocity.swap();
      }

      if (applyScissorForSize(dye.width, dye.height)) {
        gl.useProgram(splatDye.program);
        dye.read.attach(0);
        gl.uniform1f(splatDye.uniforms.uAspectRatio, aspect);
        gl.uniform1i(splatDye.uniforms.uSegmentCount, segmentCount);
        gl.uniform4fv(splatDye.uniforms.uSegGeom, segGeom, 0, segmentCount * 4);
        gl.uniform4fv(splatDye.uniforms.uSegBounds, segBounds, 0, segmentCount * 4);
        gl.uniform4fv(splatDye.uniforms.uSegDye, segDye, 0, segmentCount * 4);
        blitTarget(gl, canvas, dye.write);
        dye.swap();
      }

      gl.disable(gl.SCISSOR_TEST);
    },

    step(dt: number, dyeDissipation = DYE_DISSIPATION) {
      if (!vao || !programs || !targets || !hasActiveBounds) return;
      const { velocity, dye, divergence, curl, pressure } = targets;
      const {
        curl: curlProg,
        vorticity: vorticityProg,
        divergence: divergenceProg,
        pressure: pressureProg,
        gradSubtract: gradSubtractProg,
        advect: advectProg,
        display: displayProg,
      } = programs;

      // Expand dirty UV bounds conservatively for advection + finite-difference stencil
      const advectU =
        dt * peakVelMag * velocity.texelSizeX * 1.25 + 3 * velocity.texelSizeX;
      const advectV =
        dt * peakVelMag * velocity.texelSizeY * 1.25 + 3 * velocity.texelSizeY;
      boundU0 = Math.max(0, boundU0 - advectU);
      boundV0 = Math.max(0, boundV0 - advectV);
      boundU1 = Math.min(1, boundU1 + advectU);
      boundV1 = Math.min(1, boundV1 + advectV);
      peakVelMag /= 1 + VELOCITY_DISSIPATION * dt;

      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      gl.bindVertexArray(vao);

      if (applyScissorForSize(velocity.width, velocity.height)) {
        // 1. Curl
        gl.useProgram(curlProg.program);
        velocity.read.attach(0);
        blitTarget(gl, canvas, curl);

        // 2. Vorticity confinement
        gl.useProgram(vorticityProg.program);
        velocity.read.attach(0);
        curl.attach(1);
        gl.uniform1f(vorticityProg.uniforms.uDt, dt);
        blitTarget(gl, canvas, velocity.write);
        velocity.swap();

        // 3. Divergence
        gl.useProgram(divergenceProg.program);
        velocity.read.attach(0);
        blitTarget(gl, canvas, divergence);

        // 4. Jacobi pressure solve (first iteration folds dt-normalized PRESSURE_SCALE)
        const pressureScale = Math.pow(PRESSURE_SCALE, dt * 60);
        gl.useProgram(pressureProg.program);
        gl.uniform1f(pressureProg.uniforms.uScale, pressureScale);
        divergence.attach(0);
        for (let i = 0; i < activeQuality.pressureIterations; i++) {
          if (i === 1) {
            gl.uniform1f(pressureProg.uniforms.uScale, 1);
          }
          pressure.read.attach(1);
          blitTarget(gl, canvas, pressure.write);
          pressure.swap();
        }

        // 5. Gradient subtract
        gl.useProgram(gradSubtractProg.program);
        pressure.read.attach(0);
        velocity.read.attach(1);
        blitTarget(gl, canvas, velocity.write);
        velocity.swap();

        // 6. Advect velocity
        gl.useProgram(advectProg.program);
        gl.uniform2f(
          advectProg.uniforms.uSourceTexelSize,
          velocity.texelSizeX,
          velocity.texelSizeY,
        );
        velocity.read.attach(0);
        gl.uniform1i(advectProg.uniforms.uSource, 0);
        gl.uniform1f(advectProg.uniforms.uDt, dt);
        gl.uniform1f(
          advectProg.uniforms.uInvDecay,
          1 / (1 + VELOCITY_DISSIPATION * dt),
        );
        blitTarget(gl, canvas, velocity.write);
        velocity.swap();
      }

      if (applyScissorForSize(dye.width, dye.height)) {
        // 7. Advect dye
        gl.useProgram(advectProg.program);
        gl.uniform2f(
          advectProg.uniforms.uSourceTexelSize,
          dye.texelSizeX,
          dye.texelSizeY,
        );
        velocity.read.attach(0);
        dye.read.attach(1);
        gl.uniform1i(advectProg.uniforms.uSource, 1);
        gl.uniform1f(advectProg.uniforms.uDt, dt);
        gl.uniform1f(advectProg.uniforms.uInvDecay, 1 / (1 + dyeDissipation * dt));
        blitTarget(gl, canvas, dye.write);
        dye.swap();
      }

      if (applyScissorForSize(canvas.width, canvas.height)) {
        // 8. Display pass into transparent canvas (backbuffer auto-cleared outside scissor)
        gl.useProgram(displayProg.program);
        dye.read.attach(0);
        blitTarget(gl, canvas, null);
      }

      gl.disable(gl.SCISSOR_TEST);
    },

    clearAllTargets() {
      gl.disable(gl.SCISSOR_TEST);
      resetActiveBounds();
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

    setQuality(nextQuality: FluidQualityProfile) {
      activeQuality = nextQuality;
    },

    resizeFbos,
    reinit,
    destroy: disposeResources,
  };
}

