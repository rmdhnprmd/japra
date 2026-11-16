import { SCAN_STRIPE_GLSL } from "./shaderSnippets";

export const POINTS_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aPosKnot;
attribute vec3 aNormKnot;
attribute vec3 aPosHeart;
attribute vec3 aNormHeart;
attribute float aDelay;

uniform float uMorph;
uniform float uTime;
uniform float uProgress;
uniform float uBeatPeriod;
uniform float uBeatAmt;
uniform float uCamDist;
uniform float uPixelRatio;
uniform float uPointSizeKnot;
uniform float uPointSizeHeart;
uniform vec3 uHeartBase;
uniform vec3 uHeartHighlight;
uniform vec3 uHeartShadow;
uniform vec3 uHeartGlow;

varying vec3 vSculptedPreScan;
varying vec4 vLightParams;
varying vec4 vHeartScanParams;
varying float vEmber;

void main() {
  float m = smoothstep(0.0, 1.0, clamp(uMorph * 1.4 - aDelay * 0.4, 0.0, 1.0));
  vec3 pos = mix(aPosKnot, aPosHeart, m);
  vec3 objNorm = normalize(mix(aNormKnot, aNormHeart, m));

  // Cardiac lub-dub rhythm (T ~= 0.833s -> 72 BPM) activated after morph finishes
  float phase = mod(uTime, uBeatPeriod);
  float b1 = exp(-pow((phase - 0.10) / 0.068, 2.0));
  float b2 = 0.65 * exp(-pow((phase - 0.28) / 0.075, 2.0));
  float beat = (b1 + b2) * uBeatAmt;

  // Top 3.5% high-delay points radiate exclusively behind/around the outer heart silhouette
  float emberMask = smoothstep(0.965, 0.975, aDelay) * smoothstep(0.70, 1.0, m) * uBeatAmt;
  float emberCycle = fract(uTime * 0.38 + aDelay * 23.0);
  float emberVal = emberMask * sin(emberCycle * 3.14159265);
  float heartSurfaceWeight = smoothstep(0.55, 1.0, m);

  // Continuous diaphragm breathing & bottom-to-top living ripple between heartbeats
  float restingBreath = 0.024 * sin(uTime * 2.15);
  float breathRipple = sin(pos.y * 3.4 - uTime * 3.1 + pos.x * 1.9);
  pos *= (1.0 + restingBreath * heartSurfaceWeight + beat * 0.115);
  pos += objNorm * (breathRipple * 0.018 * heartSurfaceWeight);

  // Organic systolic pump: upper lobes plump outward while apex lifts subtly on lub
  float upperMask = smoothstep(-0.25, 0.85, pos.y);
  pos.x *= 1.0 + b1 * uBeatAmt * 0.045 * upperMask;
  pos.y += b1 * uBeatAmt * 0.026 * (0.25 + max(0.0, pos.y));

  float posLen = length(pos);
  if (posLen > 0.0001) {
    pos += (pos / posLen) * (beat * 0.048);
  }

  // Push ember halo sparks radially outside the perimeter & behind z=0 so the front face stays crisp
  if (emberMask > 0.01) {
    float xyLen = length(pos.xy);
    vec2 xyDir = xyLen > 0.001 ? (pos.xy / xyLen) : vec2(0.0, 1.0);
    float haloPush = (0.34 + 0.42 * emberCycle + beat * 0.14) * emberMask;
    pos.xy += xyDir * haloPush;
    pos.y += (0.06 + 0.24 * emberCycle) * emberMask;
    pos.x += sin(uTime * 2.4 + aDelay * 40.0) * 0.045 * emberCycle * emberMask;
    pos.z = mix(pos.z, min(pos.z, -0.24 - 0.12 * emberCycle), emberMask);
  }

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vec3 viewNormal = normalize(normalMatrix * objNorm);
  vec3 viewDir = normalize(-mvPos.xyz);
  float signedFacing = dot(viewNormal, viewDir);

  // Cull back-hemisphere heart points & fading embers BEFORE rasterization to halve GPU fragment work
  if ((m > 0.62 && emberVal < 0.05 && signedFacing < -0.18) || (emberMask > 0.01 && emberVal < 0.12)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vSculptedPreScan = vec3(0.0);
    vLightParams = vec4(0.0);
    vHeartScanParams = vec4(0.0);
    vEmber = 0.0;
    return;
  }

  float facing = clamp(signedFacing, 0.0, 1.0);
  vec3 keyDir = normalize(vec3(0.52, 0.68, 0.52));
  vec3 fillDir = normalize(vec3(-0.72, -0.34, 0.42));
  vec3 rimDir = normalize(vec3(-0.20, 0.54, -0.80));

  float keyNdotL = dot(viewNormal, keyDir);
  float keyDiff = pow(max(keyNdotL, 0.0), 1.32);
  float keyWrap = smoothstep(-0.38, 0.88, keyNdotL);
  float fillDiff = pow(max(dot(viewNormal, fillDir), 0.0), 1.45);
  float backRim = max(dot(viewNormal, rimDir), 0.0);

  vec3 halfDir = normalize(keyDir + viewDir);
  float keySpec = pow(max(dot(viewNormal, halfDir), 0.0), 30.0);
  float fresnel = pow(1.0 - facing, 2.40);

  float relZ = mvPos.z + uCamDist;
  float depthAtten = smoothstep(-1.45, 1.25, relZ);

  float bodyLum = clamp(
    (0.10 + 0.40 * keyWrap + 0.36 * keyDiff + 0.14 * fillDiff + 0.22 * backRim * fresnel) *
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
    0.34 * fresnel;
  float lum = clamp(smoothstep(0.06, 0.92, rawLum) * mix(0.42, 1.04, depthAtten), 0.0, 0.98);
  float contourDeflect = viewNormal.y * 1.45 - viewNormal.z * 0.75 + relZ * 0.55;

  // Travelling luminous wave gliding bottom-to-top every ~2.2s
  float sweepCoord = fract(uTime * 0.45) * 3.0 - 1.5;
  float sweepWave = exp(-pow((pos.y - sweepCoord) / 0.36, 2.0)) * smoothstep(0.55, 1.0, m);

  float bgMorph = smoothstep(0.25, 0.52, uProgress);
  float colorMorph = smoothstep(0.05, 0.42, max(bgMorph, m * 0.9));

  // Sculpted purple heart palette driven by bridgeParams, bounded strictly >= uHeartShadow
  vec3 heartScanLit = mix(uHeartHighlight, uHeartGlow, 0.45);

  vec3 sculptedBase = mix(uHeartShadow, uHeartBase, smoothstep(0.06, 0.48, bodyLum));
  sculptedBase = mix(sculptedBase, uHeartHighlight, smoothstep(0.30, 0.82, lum));

  if (emberVal > 0.01) {
    vSculptedPreScan = mix(uHeartHighlight, uHeartGlow, clamp(0.25 + beat * 0.65, 0.0, 1.0));
    vHeartScanParams = vec4(0.0);
    vLightParams = vec4(lum, bodyLum, contourDeflect, 1.0);
  } else {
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
  float basePx = mix(uPointSizeKnot, uPointSizeHeart, m);
  float emberScale = mix(1.0, 0.44 + 0.34 * sin(emberCycle * 3.14159265), emberMask);
  gl_PointSize = clamp(basePx * distScale * uPixelRatio * (1.0 + beat * 0.12) * emberScale, 1.4, 15.0);
}
`;

export const POINTS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uScanTime;
uniform float uScanFreq;
uniform float uPointsFade;
uniform float uSoftenDesat;
uniform float uSoftenLift;
uniform vec3 uHeartHighlight;
uniform vec3 uHeartGlow;

varying vec3 vSculptedPreScan;
varying vec4 vLightParams;
varying vec4 vHeartScanParams;
varying float vEmber;

${SCAN_STRIPE_GLSL}

void main() {
  if (uPointsFade <= 0.01) discard;

  float radial = length(gl_PointCoord - vec2(0.5));
  if (radial > 0.45) discard;

  if (vEmber > 0.01) {
    float emberFade = clamp(vEmber * 1.15, 0.0, 0.92) * smoothstep(0.45, 0.08, radial);
    if (emberFade < 0.14) discard;
    gl_FragColor = vec4(vSculptedPreScan, uPointsFade * emberFade);
    return;
  }

  float lum = vLightParams.x;
  float bodyLum = vLightParams.y;
  float contourDeflect = vLightParams.z;
  float colorMorph = vLightParams.w;

  float phase = gl_FragCoord.y * uScanFreq + contourDeflect - uScanTime;
  float aaWidth = clamp(0.28 * uScanFreq, 0.08, 0.34);
  float barG = scanStripe(phase, lum, aaWidth);

  vec3 knotRgb = vec3(0.20, 0.25, 0.33);
  if (colorMorph < 0.999) {
    vec3 knotHighlight = vec3(0.72, 0.78, 0.88);
    knotRgb = mix(knotRgb, knotHighlight, clamp(bodyLum * 0.52 + barG * 0.55, 0.0, 1.0));
  }

  vec3 heartScanLit = mix(uHeartHighlight, uHeartGlow, 0.45);
  vec3 sculpted = mix(
    vSculptedPreScan,
    heartScanLit,
    clamp(barG * vHeartScanParams.x + vHeartScanParams.y, 0.0, 1.0)
  );
  float glowBoost = clamp(vHeartScanParams.z + barG * vHeartScanParams.w, 0.0, 0.88);
  vec3 heartRgb = mix(sculpted, uHeartGlow, glowBoost);

  // Subtle saturation/backdrop dampening once morph finishes so dark overlay typography stays legible
  if (uSoftenDesat > 0.001 || uSoftenLift > 0.001) {
    float heartLum = dot(heartRgb, vec3(0.299, 0.587, 0.114));
    vec3 mutedHeart = mix(heartRgb, vec3(heartLum), clamp(uSoftenDesat, 0.0, 0.6));
    vec3 lavenderBackdrop = vec3(0.8353, 0.5686, 0.9961);
    heartRgb = mix(mutedHeart, lavenderBackdrop, clamp(uSoftenLift, 0.0, 0.5));
  }

  vec3 finalRgb = colorMorph >= 0.999 ? heartRgb : mix(knotRgb, heartRgb, colorMorph);
  gl_FragColor = vec4(finalRgb, uPointsFade);
}
`;

