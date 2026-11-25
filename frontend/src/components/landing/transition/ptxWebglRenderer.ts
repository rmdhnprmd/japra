import { PTX_CONFIG, type PtxScalarField } from "./ptxTypes";

/**
 * Ephemeral WebGL1/2 Shader Engine for Melon Studio-style Page Transitions (module 82035).
 * Supports both:
 * - Tier 1 ("burn" `through` mode): renders the glowing Option A (Nebula Lavender + Plasma)
 *   ember rim and dithered film-grain particle spray along the Marching Squares contour front.
 * - Tier 2 ("grain" `cover/uncover` fallback mode): renders the 2-phase radial fBm burn wave
 *   cooling into solid Obsidian Black (#121314) and burning away on uncover.
 *
 * Strictly enforces pixel budget (`dprMax: 1.5`, `pxMax: 2,903,040`) and releases the WebGL
 * context immediately via `WEBGL_lose_context` upon completion so zero persistent GPU memory is held.
 */

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Fragment shader implementing:
 * - Bilinear decoding of the 16-bit RG packed scalar field texture (`u_field`).
 * - Per-pixel dynamic film-grain hash noise (`gr`) and patchy 2D ember value noise (`vnoise`).
 * - Option A 5-stop heat color ramp:
 *   0.00: Obsidian Black  #121314 (0.0706, 0.0745, 0.0784)
 *   0.40: Deep Ultraviolet #481d6e (0.2824, 0.1137, 0.4314)
 *   0.72: Nebula Lavender #d591fe (0.8353, 0.5686, 0.9961)
 *   0.92: Plasma Peach    #fdba74 (0.9922, 0.7294, 0.4549)
 *   1.02: Incandescent    #f8fcfd (0.9725, 0.9882, 0.9922)
 * - `u_shader_mode`:
 *   0 = Tier 1 "through" rim only (transparent interior & exterior)
 *   1 = Tier 2 "cover" (interior cools to solid Obsidian Black #121314)
 *   2 = Tier 2 "uncover" (exterior is solid Obsidian Black #121314, interior reveals new page)
 */
const FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D u_field;
uniform vec2 u_res;
uniform vec2 u_css_res;
uniform vec2 u_grid;
uniform float u_cell;
uniform vec2 u_range;
uniform vec2 u_origin;
uniform float u_level;
uniform float u_band;
uniform float u_spray;
uniform float u_core;
uniform float u_heat;
uniform float u_seed;
uniform int u_shader_mode;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float samplePackedField(vec2 ixiy) {
  vec2 uv = (clamp(ixiy, vec2(0.0), u_grid - 1.0) + 0.5) / u_grid;
  vec4 tex = texture2D(u_field, uv);
  float norm = (tex.r * 255.0 * 256.0 + tex.g * 255.0) / 65535.0;
  return u_range.x + norm * (u_range.y - u_range.x);
}

float sampleFieldBilinear(vec2 cssPx) {
  vec2 gPos = cssPx / u_cell + 1.0;
  vec2 i0 = floor(gPos);
  vec2 f = gPos - i0;
  float v00 = samplePackedField(i0);
  float v10 = samplePackedField(i0 + vec2(1.0, 0.0));
  float v01 = samplePackedField(i0 + vec2(0.0, 1.0));
  float v11 = samplePackedField(i0 + vec2(1.0, 1.0));
  return mix(mix(v00, v10, f.x), mix(v01, v11, f.x), f.y);
}

vec3 colorRamp(float h) {
  float t = clamp(h, 0.0, 1.05);
  vec3 c0 = vec3(0.0706, 0.0745, 0.0784); // #121314 Obsidian Black
  vec3 c1 = vec3(0.2824, 0.1137, 0.4314); // #481d6e Deep Ultraviolet
  vec3 c2 = vec3(0.8353, 0.5686, 0.9961); // #d591fe Nebula Lavender
  vec3 c3 = vec3(0.9922, 0.7294, 0.4549); // #fdba74 Plasma Peach
  vec3 c4 = vec3(0.9725, 0.9882, 0.9922); // #f8fcfd Incandescent White

  if (t < 0.40) {
    return mix(c0, c1, smoothstep(0.0, 0.40, t));
  } else if (t < 0.72) {
    return mix(c1, c2, smoothstep(0.40, 0.72, t));
  } else if (t < 0.92) {
    return mix(c2, c3, smoothstep(0.72, 0.92, t));
  } else {
    return mix(c3, c4, smoothstep(0.92, 1.02, t));
  }
}

void main() {
  // Convert gl_FragCoord (bottom-left origin) to top-left CSS pixel coordinates
  vec2 fragTopLeft = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 cssPx = fragTopLeft * (u_css_res / u_res);

  float base = sampleFieldBilinear(cssPx);
  float c = u_level - base;

  // Per-frame film-grain hash & patchy ember variation normalized by shorter viewport side
  float shortSide = min(u_css_res.x, u_css_res.y);
  vec2 q = cssPx / max(1.0, shortSide);
  float gr = hash12(floor(fragTopLeft) + vec2(u_seed * 17.13, u_seed * 31.71));
  float patchNoise = vnoise(q * 4.2 + u_origin * 7.0 + u_level * 1.3);

  vec3 obsidian = vec3(0.0706, 0.0745, 0.0784);

  if (u_shader_mode == 0) {
    // Tier 1 ("burn" through mode): only render the glowing rim & dither spray
    if (c < -u_spray || c > u_band * 3.6) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float alpha = 0.0;
    float heat = 0.0;

    if (c < 0.0) {
      // Ahead of burn front: dithered particle spray
      float sp = smoothstep(-u_spray, 0.0, c);
      float prob = sp * sp;
      if (gr < prob) {
        alpha = min(1.0, sp * 0.96);
        heat = (0.36 + 0.64 * sp) * (0.82 + 0.32 * patchNoise);
      }
    } else {
      // Behind burn front: incandescent core line + exponential ember decay
      float cov = exp(-c / u_band);
      float core = 1.0 - smoothstep(0.0, u_core, c);
      heat = (cov * 0.86 + core * 0.46) * (0.85 + 0.30 * patchNoise) + (gr - 0.5) * 0.1;
      float ditherTail = step(gr, cov * 3.6);
      alpha = mix(cov * ditherTail, min(1.0, cov * 1.18), smoothstep(0.14, 0.38, cov));
    }

    vec3 col = colorRamp(heat * u_heat);
    gl_FragColor = vec4(col * alpha, alpha);
    return;
  }

  if (u_shader_mode == 1) {
    // Tier 2 ("grain" Phase 1 — Cover): burn from origin, cooling interior into solid Obsidian Black
    if (c < -u_spray) {
      gl_FragColor = vec4(0.0);
      return;
    }
    if (c < 0.0) {
      float sp = smoothstep(-u_spray, 0.0, c);
      if (gr < sp * sp) {
        float heat = (0.35 + 0.65 * sp) * (0.82 + 0.32 * patchNoise) * u_heat;
        vec3 col = colorRamp(heat);
        gl_FragColor = vec4(col * sp, sp);
      } else {
        gl_FragColor = vec4(0.0);
      }
      return;
    }
    float cov = exp(-c / u_band);
    float core = 1.0 - smoothstep(0.0, u_core, c);
    float heat = (cov * 0.88 + core * 0.44) * (0.85 + 0.30 * patchNoise) * u_heat;
    vec3 col = mix(obsidian, colorRamp(heat), clamp(heat * 1.25, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  // Tier 2 ("grain" Phase 2 — Uncover): interior (c > 0) burns open to transparent, exterior is Obsidian Black
  if (c > u_band * 3.4) {
    gl_FragColor = vec4(0.0);
    return;
  }
  if (c > 0.0) {
    float cov = exp(-c / u_band);
    float core = 1.0 - smoothstep(0.0, u_core, c);
    float heat = (cov * 0.88 + core * 0.45) * (0.85 + 0.30 * patchNoise) * u_heat;
    float ditherTail = step(gr, cov * 3.8);
    float alpha = mix(cov * ditherTail, min(1.0, cov * 1.15), smoothstep(0.15, 0.4, cov));
    vec3 col = colorRamp(heat);
    gl_FragColor = vec4(col * alpha, alpha);
    return;
  }
  float sp = smoothstep(-u_spray, 0.0, c);
  float sprayMask = step(gr, sp * sp);
  float heat = (0.38 + 0.62 * sp) * (0.82 + 0.32 * patchNoise) * u_heat * sprayMask;
  vec3 col = mix(obsidian, colorRamp(heat), clamp(heat * 1.2, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

export type PtxWebglRenderer = {
  renderFrame: (params: {
    level: number;
    heat?: number;
    shaderMode?: 0 | 1 | 2;
    band?: number;
    spray?: number;
    core?: number;
  }) => void;
  destroy: () => void;
};

function compileShader(
  gl: WebGLRenderingContext,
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

/**
 * Computes capped backing canvas pixel dimensions (`dprMax: 1.5`, `pxMax: 2,903,040`).
 */
function resolveCanvasSize(cssW: number, cssH: number): { width: number; height: number } {
  const rawDpr = Math.min(window.devicePixelRatio || 1, PTX_CONFIG.dprMax);
  let width = Math.max(1, Math.round(cssW * rawDpr));
  let height = Math.max(1, Math.round(cssH * rawDpr));
  const totalPx = width * height;
  if (totalPx > PTX_CONFIG.pxMax) {
    const ratio = Math.sqrt(PTX_CONFIG.pxMax / totalPx);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }
  return { width, height };
}

/**
 * Mounts an ephemeral WebGL renderer on the target `<canvas>` and uploads the 16-bit packed scalar field.
 * Returns `null` if WebGL is unavailable on the device.
 */
export function createPtxWebglRenderer(
  canvas: HTMLCanvasElement,
  scalar: PtxScalarField,
): PtxWebglRenderer | null {
  const { width, height } = resolveCanvasSize(scalar.w, scalar.h);
  canvas.width = width;
  canvas.height = height;

  const gl =
    (canvas.getContext("webgl", {
      alpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    }) as WebGLRenderingContext | null) ||
    (canvas.getContext("experimental-webgl", {
      alpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      premultipliedAlpha: true,
    }) as WebGLRenderingContext | null);

  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  gl.useProgram(prog);

  // Full-screen triangle buffer
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );

  const aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  // Upload 16-bit RG packed scalar field texture (NEAREST so shader does exact bilinear float interpolation)
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    scalar.gx,
    scalar.gy,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    scalar.packedRgba,
  );

  // Uniform locations
  const uField = gl.getUniformLocation(prog, "u_field");
  const uRes = gl.getUniformLocation(prog, "u_res");
  const uCssRes = gl.getUniformLocation(prog, "u_css_res");
  const uGrid = gl.getUniformLocation(prog, "u_grid");
  const uCell = gl.getUniformLocation(prog, "u_cell");
  const uRange = gl.getUniformLocation(prog, "u_range");
  const uOrigin = gl.getUniformLocation(prog, "u_origin");
  const uLevel = gl.getUniformLocation(prog, "u_level");
  const uBand = gl.getUniformLocation(prog, "u_band");
  const uSpray = gl.getUniformLocation(prog, "u_spray");
  const uCore = gl.getUniformLocation(prog, "u_core");
  const uHeat = gl.getUniformLocation(prog, "u_heat");
  const uSeed = gl.getUniformLocation(prog, "u_seed");
  const uShaderMode = gl.getUniformLocation(prog, "u_shader_mode");

  gl.uniform1i(uField, 0);
  gl.uniform2f(uRes, width, height);
  gl.uniform2f(uCssRes, scalar.w, scalar.h);
  gl.uniform2f(uGrid, scalar.gx, scalar.gy);
  gl.uniform1f(uCell, scalar.cell);
  gl.uniform2f(uRange, scalar.min, scalar.max);
  gl.uniform2f(uOrigin, scalar.originX, scalar.originY);

  gl.viewport(0, 0, width, height);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  let destroyed = false;
  let frameCount = 0;

  return {
    renderFrame({
      level,
      heat = 1.0,
      shaderMode = 0,
      band = PTX_CONFIG.burn.band,
      spray = PTX_CONFIG.burn.spray,
      core = PTX_CONFIG.burn.core,
    }) {
      if (destroyed) return;
      frameCount = (frameCount + 1) % 4096;

      gl.uniform1f(uLevel, level);
      gl.uniform1f(uBand, band);
      gl.uniform1f(uSpray, spray);
      gl.uniform1f(uCore, core);
      gl.uniform1f(uHeat, heat);
      gl.uniform1f(uSeed, frameCount * 0.73);
      gl.uniform1i(uShaderMode, shaderMode);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      try {
        if (tex) gl.deleteTexture(tex);
        if (vbo) gl.deleteBuffer(vbo);
        gl.deleteProgram(prog);
        const loseExt = gl.getExtension("WEBGL_lose_context");
        loseExt?.loseContext();
      } catch {
        // Ignore context loss disposal errors
      }
    },
  };
}

