import { KNOT_RIBBON_SURFACE_GLSL } from "./knotRibbonSurfaceGlsl";

export const KNOT_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aBasePos;
attribute vec3 aBaseNorm;
attribute float aBaseOuter;

uniform float uKnotAnimTime;
uniform float uSettleT;

varying vec3 vViewPos;
varying vec3 vViewNormal;
varying float vRimCurvature;

const float TWO_PI = 6.28318530718;

${KNOT_RIBBON_SURFACE_GLSL}

void main() {
  vec3 objPos;
  vec3 objNorm;
  float outerVal;

  if (uSettleT >= 0.999) {
    // Fully settled onto precomputed canonical t=0 pose: zero trigonometric work on GPU.
    objPos = aBasePos;
    objNorm = aBaseNorm;
    outerVal = aBaseOuter;
  } else {
    float u = uv.x * TWO_PI;
    float v = uv.y * TWO_PI;
    evalRibbonSurface(u, v, uKnotAnimTime, objPos, objNorm, outerVal);

    if (uSettleT > 0.001) {
      objPos = mix(objPos, aBasePos, uSettleT);
      objNorm = normalize(mix(objNorm, aBaseNorm, uSettleT));
      outerVal = mix(outerVal, aBaseOuter, uSettleT);
    }
  }

  vec4 mvPos = modelViewMatrix * vec4(objPos, 1.0);
  vViewPos = mvPos.xyz;
  vViewNormal = normalize(normalMatrix * objNorm);
  vRimCurvature = outerVal;

  gl_Position = projectionMatrix * mvPos;
}
`;
