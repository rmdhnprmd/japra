import { CONTOUR_DEFLECT_GLSL, POINTS_LIGHT_DIRS_GLSL } from "./shaderSnippets";

export const POINTS_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aPosKnot;
attribute vec3 aNormKnot;
attribute vec3 aPosHeart;
attribute vec3 aNormHeart;
attribute float aDelay;

uniform float uMorphScaled;
uniform float uIsFullMorph;
uniform float uBeatB1Amt;
uniform float uBeatTotal;
uniform float uBeatAmt;
uniform float uRestingBreath;
uniform float uRippleTime;
uniform float uEmberTime;
uniform float uEmberWobbleTime;
uniform float uSweepCoord;
uniform float uBgMorph;
uniform float uCamDist;
uniform float uPixelRatio;
uniform float uPointSizeKnot;
uniform float uPointSizeHeart;
uniform float uCompactPointScale;
uniform vec3 uHeartBase;
uniform vec3 uHeartHighlight;
uniform vec3 uHeartShadow;
uniform vec3 uHeartGlowBase;

varying vec3 vSculptedPreScan;
varying vec4 vLightParams;
varying vec4 vHeartScanParams;
varying float vEmber;

${POINTS_LIGHT_DIRS_GLSL}
${CONTOUR_DEFLECT_GLSL}

vec3 applyHeartMotion(vec3 pos, vec3 objNorm, float heartSurfaceWeight, float beat) {
  // Continuous diaphragm breathing & bottom-to-top living ripple between heartbeats
  float breathRipple = sin(pos.y * 3.4 - uRippleTime + pos.x * 1.9);
  pos *= (1.0 + uRestingBreath * heartSurfaceWeight + beat * 0.115);
  pos += objNorm * (breathRipple * 0.018 * heartSurfaceWeight);

  // Organic systolic pump: upper lobes plump outward while apex lifts subtly on lub
  if (uBeatB1Amt > 0.0001) {
    float upperMask = smoothstep(-0.25, 0.85, pos.y);
    pos.x *= 1.0 + uBeatB1Amt * 0.045 * upperMask;
    pos.y += uBeatB1Amt * 0.026 * (0.25 + max(0.0, pos.y));
  }

  if (beat > 0.0001) {
    float posLen = length(pos);
    if (posLen > 0.0001) {
      pos += (pos / posLen) * (beat * 0.048);
    }
  }

  return pos;
}

vec3 applyEmberHaloPush(vec3 pos, float delay, float emberMask, float emberCycle, float beat) {
  // Push ember halo sparks radially outside the perimeter & behind z=0 so the front face stays crisp
  float xyLen = length(pos.xy);
  vec2 xyDir = xyLen > 0.001 ? (pos.xy / xyLen) : vec2(0.0, 1.0);
  float haloPush = (0.34 + 0.42 * emberCycle + beat * 0.14) * emberMask;
  pos.xy += xyDir * haloPush;
  pos.y += (0.06 + 0.24 * emberCycle) * emberMask;
  pos.x += sin(uEmberWobbleTime + delay * 40.0) * 0.045 * emberCycle * emberMask;
  pos.z = mix(pos.z, min(pos.z, -0.24 - 0.12 * emberCycle), emberMask);
  return pos;
}

void computePointsLuminance(
  vec3 viewNormal,
  vec3 viewDir,
  float facing,
  float relZ,
  out float outBodyLum,
  out float outLum,
  out float outFresnel
) {
  float keyNdotL = dot(viewNormal, KEY_DIR);
  float keyDiff = pow(max(keyNdotL, 0.0), 1.32);
  float keyWrap = smoothstep(-0.38, 0.88, keyNdotL);
  float fillDiff = pow(max(dot(viewNormal, FILL_DIR), 0.0), 1.45);
  float backRim = max(dot(viewNormal, RIM_DIR), 0.0);

  vec3 halfDir = normalize(KEY_DIR + viewDir);
  float keySpec = pow(max(dot(viewNormal, halfDir), 0.0), 30.0);
  outFresnel = pow(1.0 - facing, 2.40);

  float depthAtten = smoothstep(-1.45, 1.25, relZ);

  outBodyLum = clamp(
    (0.10 + 0.40 * keyWrap + 0.36 * keyDiff + 0.14 * fillDiff + 0.22 * backRim * outFresnel) *
    mix(0.42, 1.0, depthAtten),
    0.0,
    1.0
  );

  float rawLum =
    0.08 +
    0.52 * keyDiff +
    0.18 * keyWrap +
    0.12 * fillDiff +
    0.44 * keySpec +
    0.34 * outFresnel;
  outLum = clamp(smoothstep(0.06, 0.92, rawLum) * mix(0.42, 1.04, depthAtten), 0.0, 0.98);
}

void main() {
  float m;
  vec3 pos;
  vec3 objNorm;
  float heartSurfaceWeight;

  if (uIsFullMorph > 0.5) {
    m = 1.0;
    pos = aPosHeart;
    objNorm = aNormHeart;
    heartSurfaceWeight = 1.0;
  } else {
    m = smoothstep(0.0, 1.0, uMorphScaled - aDelay * 0.4);
    pos = mix(aPosKnot, aPosHeart, m);
    objNorm = normalize(mix(aNormKnot, aNormHeart, m));
    heartSurfaceWeight = smoothstep(0.55, 1.0, m);
  }

  float beat = uBeatTotal;

  // Top 3.5% high-delay points radiate exclusively behind/around the outer heart silhouette
  float emberMask = 0.0;
  float emberCycle = 0.0;
  float sinEmberCycle = 0.0;
  float emberVal = 0.0;
  if (uBeatAmt > 0.001) {
    emberMask = smoothstep(0.965, 0.975, aDelay) * smoothstep(0.70, 1.0, m) * uBeatAmt;
    if (emberMask > 0.01) {
      emberCycle = fract(uEmberTime + aDelay * 23.0);
      sinEmberCycle = sin(emberCycle * 3.14159265);
      emberVal = emberMask * sinEmberCycle;
    }
  }

  pos = applyHeartMotion(pos, objNorm, heartSurfaceWeight, beat);
  if (emberMask > 0.01) {
    pos = applyEmberHaloPush(pos, aDelay, emberMask, emberCycle, beat);
  }

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vec3 viewNormal = normalize(normalMatrix * objNorm);
  vec3 viewDir = normalize(-mvPos.xyz);
  float signedFacing = dot(viewNormal, viewDir);

  // Cull back-hemisphere heart points & fading embers BEFORE rasterization to cut GPU fragment overdraw
  float backCullThreshold = mix(-0.18, -0.04, smoothstep(0.62, 0.90, m));
  if ((m > 0.62 && emberVal < 0.05 && signedFacing < backCullThreshold) || (emberMask > 0.01 && emberVal < 0.12)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vSculptedPreScan = vec3(0.0);
    vLightParams = vec4(0.0);
    vHeartScanParams = vec4(0.0);
    vEmber = 0.0;
    return;
  }

  float facing = clamp(signedFacing, 0.0, 1.0);
  float relZ = mvPos.z + uCamDist;
  float bodyLum;
  float lum;
  float fresnel;
  computePointsLuminance(viewNormal, viewDir, facing, relZ, bodyLum, lum, fresnel);
  float contourDeflect = computeContourDeflect(viewNormal, relZ);

  if (emberVal > 0.01) {
    vSculptedPreScan = uHeartGlowBase;
    vHeartScanParams = vec4(0.0);
    vLightParams = vec4(lum, bodyLum, contourDeflect, 1.0);
  } else {
    float sweepDist = (pos.y - uSweepCoord) / 0.36;
    float sweepWave = exp(-(sweepDist * sweepDist)) * heartSurfaceWeight;
    float colorMorph = uIsFullMorph > 0.5
      ? 1.0
      : smoothstep(0.05, 0.42, max(uBgMorph, m * 0.9));

    vec3 sculptedBase = mix(uHeartShadow, uHeartBase, smoothstep(0.06, 0.48, bodyLum));
    sculptedBase = mix(sculptedBase, uHeartHighlight, smoothstep(0.30, 0.82, lum));

    vSculptedPreScan = sculptedBase;
    vHeartScanParams = vec4(
      0.48 + 0.34 * lum,
      sweepWave * 0.34,
      beat * (0.42 + 0.30 * fresnel) + sweepWave * 0.22,
      beat * 0.36
    );
    vLightParams = vec4(lum, bodyLum, contourDeflect, colorMorph);
  }
  vEmber = emberVal;

  gl_Position = projectionMatrix * mvPos;

  float distScale = uCamDist / max(0.5, -mvPos.z);
  float basePx = uIsFullMorph > 0.5 ? uPointSizeHeart : mix(uPointSizeKnot, uPointSizeHeart, m);
  float emberScale = emberMask > 0.01 ? mix(1.0, 0.44 + 0.34 * sinEmberCycle, emberMask) : 1.0;
  // Tighter 0.918x sprite quad paired with radialSq <= 0.2401 keeps identical disc diameter with ~15.7% fewer rim fragments
  gl_PointSize = clamp(
    basePx * distScale * uPixelRatio * (1.0 + beat * 0.12) * emberScale * uCompactPointScale * 0.918,
    1.4,
    24.0
  );
}
`;
