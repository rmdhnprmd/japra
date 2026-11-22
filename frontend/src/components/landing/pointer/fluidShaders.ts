import { MAX_PENDING_SEGMENTS } from "./fluidConfig";

/**
 * Raw WebGL2 (#version 300 es) GLSL shaders for the zero-dependency Eulerian
 * Navier-Stokes fluid "mist" trail. Uses gl_VertexID full-screen triangles so
 * no vertex buffer allocation is required.
 */

export const BASE_VERTEX_SHADER = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uTexelSize;

out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;

void main() {
  float x = gl_VertexID == 1 ? 3.0 : -1.0;
  float y = gl_VertexID == 2 ? 3.0 : -1.0;
  vUv = vec2(x, y) * 0.5 + 0.5;
  vL = vUv - vec2(uTexelSize.x, 0.0);
  vR = vUv + vec2(uTexelSize.x, 0.0);
  vT = vUv + vec2(0.0, uTexelSize.y);
  vB = vUv - vec2(0.0, uTexelSize.y);
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

const CAPSULE_WEIGHT_HELPER = /* glsl */ `
float capsuleWeight(vec2 uv, vec4 geom, float invRadius) {
  vec2 pa = uv - geom.xy;
  vec2 ba = geom.zw;
  float baDot = dot(ba, ba);
  float h = baDot > 1e-10 ? clamp(dot(pa, ba) / baDot, 0.0, 1.0) : 0.5;
  vec2 diff = pa - ba * h;
  float arg = dot(diff, diff) * invRadius;
  if (arg >= 9.0) return 0.0;
  float taper = 0.72 + 0.28 * sin(h * 3.14159265);
  return exp(-arg) * taper;
}
`;

export const SPLAT_VELOCITY_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

#define MAX_SEGMENTS ${MAX_PENDING_SEGMENTS}

in vec2 vUv;
uniform sampler2D uTarget;
uniform float uAspectRatio;
uniform float uInvRadius;
uniform int uSegmentCount;
uniform vec4 uSegGeom[MAX_SEGMENTS];
uniform vec4 uSegBounds[MAX_SEGMENTS];
uniform vec2 uSegForce[MAX_SEGMENTS];

out vec4 fragColor;
${CAPSULE_WEIGHT_HELPER}

void main() {
  vec2 uv = vec2(vUv.x * uAspectRatio, vUv.y);
  vec2 splat = vec2(0.0);

  for (int i = 0; i < MAX_SEGMENTS; i++) {
    if (i >= uSegmentCount) break;
    vec4 b = uSegBounds[i];
    if (uv.x < b.x || uv.y < b.y || uv.x > b.z || uv.y > b.w) continue;
    float w = capsuleWeight(uv, uSegGeom[i], uInvRadius);
    if (w > 0.0) {
      splat += w * uSegForce[i];
    }
  }

  vec2 base = texture(uTarget, vUv).xy;
  fragColor = vec4(base + splat, 0.0, 1.0);
}
`;

export const SPLAT_DYE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

#define MAX_SEGMENTS ${MAX_PENDING_SEGMENTS}

in vec2 vUv;
uniform sampler2D uTarget;
uniform float uAspectRatio;
uniform float uInvRadius;
uniform int uSegmentCount;
uniform vec4 uSegGeom[MAX_SEGMENTS];
uniform vec4 uSegBounds[MAX_SEGMENTS];
uniform vec4 uSegDye[MAX_SEGMENTS];

out vec4 fragColor;
${CAPSULE_WEIGHT_HELPER}

void main() {
  vec2 uv = vec2(vUv.x * uAspectRatio, vUv.y);
  vec3 addRgb = vec3(0.0);
  float addA = 0.0;

  for (int i = 0; i < MAX_SEGMENTS; i++) {
    if (i >= uSegmentCount) break;
    vec4 b = uSegBounds[i];
    if (uv.x < b.x || uv.y < b.y || uv.x > b.z || uv.y > b.w) continue;
    float w = capsuleWeight(uv, uSegGeom[i], uInvRadius);
    if (w > 0.0) {
      vec4 dyeParam = uSegDye[i];
      addRgb += dyeParam.rgb * w;
      addA += dyeParam.a * w;
    }
  }

  vec4 base = texture(uTarget, vUv);
  vec3 nextRgb = clamp(base.rgb + addRgb, 0.0, 4.0);
  float nextA = clamp(base.a + addA, 0.0, 4.0);
  fragColor = vec4(nextRgb, nextA);
}
`;

export const CURL_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
uniform sampler2D uVelocity;

out vec4 fragColor;

void main() {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  float vorticity = R - L - T + B;
  fragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
}
`;

export const VORTICITY_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float uCurlStrength;
uniform float uDt;

out vec4 fragColor;

void main() {
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;

  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= uCurlStrength * C;
  force.y *= -1.0;

  vec2 vel = texture(uVelocity, vUv).xy;
  vel += force * uDt;
  vel = clamp(vel, -1000.0, 1000.0);
  fragColor = vec4(vel, 0.0, 1.0);
}
`;

export const DIVERGENCE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
uniform sampler2D uVelocity;

out vec4 fragColor;

void main() {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;

  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;

  float div = 0.5 * (R - L + T - B);
  fragColor = vec4(div, 0.0, 0.0, 1.0);
}
`;

export const PRESSURE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform float uScale;

out vec4 fragColor;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float divergence = texture(uDivergence, vUv).x;
  float pressure = ((L + R + B + T) * uScale - divergence) * 0.25;
  fragColor = vec4(pressure, 0.0, 0.0, 1.0);
}
`;

export const GRADIENT_SUBTRACT_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
uniform sampler2D uPressure;
uniform sampler2D uVelocity;

out vec4 fragColor;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 vel = texture(uVelocity, vUv).xy;
  vel.xy -= vec2(R - L, T - B);
  fragColor = vec4(vel, 0.0, 1.0);
}
`;

const BILERP_HELPER = /* glsl */ `
vec4 bilerp(sampler2D sam, vec2 uv, vec2 tsize) {
  vec2 st = uv / tsize - 0.5;
  vec2 iuv = floor(st);
  vec2 fuv = fract(st);
  vec4 a = texture(sam, (iuv + vec2(0.5, 0.5)) * tsize);
  vec4 b = texture(sam, (iuv + vec2(1.5, 0.5)) * tsize);
  vec4 c = texture(sam, (iuv + vec2(0.5, 1.5)) * tsize);
  vec4 d = texture(sam, (iuv + vec2(1.5, 1.5)) * tsize);
  return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
}
`;

export function createAdvectFragment(manualFiltering: boolean): string {
  return /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexelSize;
uniform vec2 uSourceTexelSize;
uniform float uDt;
uniform float uInvDecay;

out vec4 fragColor;
${manualFiltering ? BILERP_HELPER : ""}

void main() {
  vec2 vel = ${
    manualFiltering
      ? "bilerp(uVelocity, vUv, uTexelSize).xy;"
      : "texture(uVelocity, vUv).xy;"
  }
  vec2 coord = vUv - uDt * vel * uTexelSize;
  vec4 result = ${
    manualFiltering
      ? "bilerp(uSource, coord, uSourceTexelSize);"
      : "texture(uSource, coord);"
  }
  fragColor = result * uInvDecay;
}
`;
}

export function createDisplayFragment(manualFiltering: boolean): string {
  return /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
uniform sampler2D uDye;
uniform vec2 uDyeTexelSize;
uniform float uGain;
uniform float uCurve;

out vec4 fragColor;
${manualFiltering ? BILERP_HELPER : ""}

void main() {
  vec4 dye = ${
    manualFiltering
      ? "bilerp(uDye, vUv, uDyeTexelSize);"
      : "texture(uDye, vUv);"
  }
  float d = dye.a;
  if (d <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }
  float a = uGain * (1.0 - exp(-d * uCurve));
  vec3 tint = clamp(dye.rgb / d, 0.0, 1.0);
  fragColor = vec4(tint * a, a);
}
`;
}

