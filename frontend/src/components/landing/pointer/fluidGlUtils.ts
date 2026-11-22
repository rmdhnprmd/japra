import type {
  DoubleFbo,
  Fbo,
  FluidCapabilities,
  FormatSpec,
  ProgramHandle,
} from "./fluidConfig";

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertexSrc: string,
  fragmentSrc: string,
): ProgramHandle | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) {
      const loc = gl.getUniformLocation(program, info.name);
      uniforms[info.name] = loc;
      if (info.name.endsWith("[0]")) {
        uniforms[info.name.slice(0, -3)] = loc;
      }
    }
  }

  return { program, uniforms };
}

function isRenderTargetSupported(
  gl: WebGL2RenderingContext,
  internalFormat: number,
  format: number,
  type: number,
): boolean {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    return false;
  }

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    tex,
    0,
  );
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(tex);

  return status === gl.FRAMEBUFFER_COMPLETE;
}

export function probeFluidCapabilities(
  gl: WebGL2RenderingContext,
): FluidCapabilities | null {
  const colorBufferFloat = gl.getExtension("EXT_color_buffer_float");
  if (!colorBufferFloat) return null;

  const halfFloat = gl.HALF_FLOAT;
  if (!isRenderTargetSupported(gl, gl.RGBA16F, gl.RGBA, halfFloat)) {
    return null;
  }

  const rgbaSpec: FormatSpec = { internalFormat: gl.RGBA16F, format: gl.RGBA };
  const rgSpec: FormatSpec = isRenderTargetSupported(
    gl,
    gl.RG16F,
    gl.RG,
    halfFloat,
  )
    ? { internalFormat: gl.RG16F, format: gl.RG }
    : rgbaSpec;
  const rSpec: FormatSpec = isRenderTargetSupported(
    gl,
    gl.R16F,
    gl.RED,
    halfFloat,
  )
    ? { internalFormat: gl.R16F, format: gl.RED }
    : rgbaSpec;

  // WebGL2 core guarantees gl.LINEAR texture filtering for all HALF_FLOAT formats
  // (RGBA16F / RG16F / R16F); OES_texture_float_linear is only for 32-bit FLOAT.
  return {
    halfFloat,
    rgbaSpec,
    rgSpec,
    rSpec,
    filterMode: gl.LINEAR,
    manualFiltering: false,
  };
}

export function resolveGridSize(
  shortSide: number,
  viewportW: number,
  viewportH: number,
): { width: number; height: number } {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const aspect = safeW / safeH;
  if (aspect >= 1) {
    return {
      width: Math.max(1, Math.round(shortSide * aspect)),
      height: shortSide,
    };
  }
  return {
    width: shortSide,
    height: Math.max(1, Math.round(shortSide / aspect)),
  };
}

/**
 * Resolves the shared dye FBO and display canvas size, capping at `maxShortSide`
 * without HiDPI (`devicePixelRatio`) oversampling.
 */
export function resolveDyeGridSize(
  maxShortSide: number,
  viewportW: number,
  viewportH: number,
): { width: number; height: number } {
  const shortViewport = Math.min(Math.max(1, viewportW), Math.max(1, viewportH));
  const targetShortSide = Math.min(
    maxShortSide,
    Math.max(64, Math.round(shortViewport * 0.42)),
  );
  return resolveGridSize(targetShortSide, viewportW, viewportH);
}

export function createFbo(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  spec: FormatSpec,
  filter: number,
  halfFloat: number,
): Fbo | null {
  const texture = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!texture || !fbo) {
    if (texture) gl.deleteTexture(texture);
    if (fbo) gl.deleteFramebuffer(fbo);
    return null;
  }

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    spec.internalFormat,
    width,
    height,
    0,
    spec.format,
    halfFloat,
    null,
  );

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0,
  );
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  return {
    texture,
    fbo,
    width,
    height,
    texelSizeX: 1 / width,
    texelSizeY: 1 / height,
    attach(unit: number) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      return unit;
    },
  };
}

export function deleteFbo(gl: WebGL2RenderingContext, target: Fbo | null) {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteTexture(target.texture);
}

export function createDoubleFbo(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  spec: FormatSpec,
  filter: number,
  halfFloat: number,
): DoubleFbo | null {
  const first = createFbo(gl, width, height, spec, filter, halfFloat);
  const second = createFbo(gl, width, height, spec, filter, halfFloat);
  if (!first || !second) {
    if (first) deleteFbo(gl, first);
    if (second) deleteFbo(gl, second);
    return null;
  }
  return {
    width,
    height,
    texelSizeX: first.texelSizeX,
    texelSizeY: first.texelSizeY,
    read: first,
    write: second,
    swap() {
      const tmp = this.read;
      this.read = this.write;
      this.write = tmp;
    },
  };
}

export function deleteDoubleFbo(
  gl: WebGL2RenderingContext,
  target: DoubleFbo | null,
) {
  if (!target) return;
  deleteFbo(gl, target.read);
  deleteFbo(gl, target.write);
}

function bindViewportTarget(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  target: Fbo | null,
) {
  if (target === null) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  } else {
    gl.viewport(0, 0, target.width, target.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
  }
}

export function blitTarget(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  target: Fbo | null,
) {
  bindViewportTarget(gl, canvas, target);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function clearRenderTarget(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  target: Fbo | null,
) {
  bindViewportTarget(gl, canvas, target);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
}

