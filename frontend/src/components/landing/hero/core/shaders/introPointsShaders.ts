import { SCAN_STRIPE_GLSL } from "./shaderSnippets";

export const INTRO_POINTS_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aPosB;
attribute vec3 aNormA;
attribute vec3 aNormB;
attribute float aDelay;

uniform float uMorphScaled;
uniform float uPoseRotY;
uniform float uAnimTime;
uniform float uBreathAmp;
uniform float uMorphArc;
uniform float uPointSize;
uniform float uPixelRatio;
uniform float uCamDist;

varying float vBodyLum;
varying float vLum;
varying float vGraze;
varying float vContourDeflect;
varying float vMorphEnergy;
varying vec3 vViewNorm;

const vec3 KEY_DIR = vec3(0.519170, 0.678915, 0.519170);
const vec3 FILL_DIR = vec3(-0.799803, -0.377685, 0.466552);
const vec3 RIM_DIR = vec3(-0.202902, 0.547835, -0.811608);

void main() {
  // Organic bottom-to-top + spiral wave blended with per-point stochastic stagger
  float yWave = clamp((position.y + 2.4) / 4.8, 0.0, 1.0);
  float spiralWave = 0.5 + 0.5 * sin(position.x * 1.9 + position.y * 1.35 + position.z * 1.6);
  float stagger = clamp(aDelay * 0.58 + yWave * 0.28 + spiralWave * 0.14, 0.0, 1.0);
  float m = smoothstep(0.0, 1.0, uMorphScaled - stagger * 0.4);

  vec3 basePos = mix(position, aPosB, m);
  vec3 baseNorm = normalize(mix(aNormA, aNormB, m) + vec3(0.0, 0.0, 1e-4));

  // Smooth kinetic bell peaking mid-flight (0 at rest poses -> 1 at m=0.5)
  float midBell = pow(max(0.0, sin(m * 3.14159265)), 1.15) * uMorphArc;

  // Volumetric radial bloom + harmonic 3D curl during transition
  vec3 radialRaw = vec3(basePos.x, basePos.y * 0.42, basePos.z);
  float radialLen = length(radialRaw);
  vec3 radialDir = radialLen > 0.001 ? (radialRaw / radialLen) : vec3(0.0, 0.0, 1.0);
  vec3 curlOffset = vec3(
    sin(basePos.y * 2.5 + uAnimTime * 3.4 + aDelay * 6.2831853),
    cos(basePos.x * 2.3 - uAnimTime * 3.1 + aDelay * 4.712389),
    sin(basePos.z * 2.4 + uAnimTime * 2.9 - aDelay * 5.235987)
  );
  basePos += (radialDir * (0.24 + 0.18 * aDelay) + curlOffset * 0.13) * midBell;

  // Continuous living breath + ascending surface harmonic ripple (tapers cleanly before Hero Knot handoff)
  float breathCycle = sin(uAnimTime * 2.25) * 0.016;
  float surfaceWave = sin(basePos.y * 3.1 - uAnimTime * 2.9 + basePos.x * 1.7 + basePos.z * 1.3);
  float microFloat = sin(uAnimTime * 3.8 + aDelay * 18.84955) * 0.011;
  basePos *= (1.0 + breathCycle * uBreathAmp);
  basePos += baseNorm * ((surfaceWave * 0.022 + microFloat * (0.65 + 1.85 * midBell)) * uBreathAmp);

  // Coherent helical swirl around Y during mid-flight combined with idle turntable rotation
  float swirlTheta = midBell * (0.62 + 0.34 * sin(aDelay * 6.2831853 + basePos.y * 1.25));
  float totalRotY = uPoseRotY + swirlTheta;
  float cy = cos(totalRotY);
  float sy = sin(totalRotY);
  vec3 posRot = vec3(
    basePos.x * cy + basePos.z * sy,
    basePos.y,
    -basePos.x * sy + basePos.z * cy
  );
  vec3 normRot = vec3(
    baseNorm.x * cy + baseNorm.z * sy,
    baseNorm.y,
    -baseNorm.x * sy + baseNorm.z * cy
  );

  vec4 mvPos = modelViewMatrix * vec4(posRot, 1.0);
  vec3 viewNorm = normalize(normalMatrix * normRot);
  vec3 viewDir = normalize(-mvPos.xyz);
  float signedFacing = dot(viewNorm, viewDir);

  // Relax back-hemisphere culling during mid-morph swirl so arcing silhouette particles stay visible
  float cullThreshold = mix(-0.18, -0.68, midBell);
  if (signedFacing < cullThreshold) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vBodyLum = 0.0;
    vLum = 0.0;
    vGraze = 0.0;
    vContourDeflect = 0.0;
    vMorphEnergy = 0.0;
    vViewNorm = vec3(0.0, 0.0, 1.0);
    return;
  }

  float facing = clamp(signedFacing, 0.0, 1.0);
  float keyNdotL = dot(viewNorm, KEY_DIR);
  float keyDiff = pow(max(keyNdotL, 0.0), 1.32);
  float keyWrap = smoothstep(-0.38, 0.88, keyNdotL);
  float fillDiff = pow(max(dot(viewNorm, FILL_DIR), 0.0), 1.45);
  float backRim = max(dot(viewNorm, RIM_DIR), 0.0);

  vec3 halfDir = normalize(KEY_DIR + viewDir);
  float keySpec = pow(max(dot(viewNorm, halfDir), 0.0), 34.0);
  float fresnel = pow(1.0 - facing, 2.60);

  float relZ = mvPos.z + uCamDist;
  float depthAtten = smoothstep(-1.45, 1.25, relZ);
  float edgeFeather = mix(smoothstep(-0.04, 0.12, signedFacing), smoothstep(0.01, 0.14, facing), 0.35);
  edgeFeather = mix(edgeFeather, max(edgeFeather, 0.35), midBell);

  float bodyShade =
    0.05 +
    0.35 * keyWrap +
    0.38 * keyDiff +
    0.11 * fillDiff +
    0.20 * backRim * fresnel;
  float bodyLum = clamp(bodyShade * mix(0.36, 1.0, depthAtten) * edgeFeather + midBell * 0.14, 0.0, 1.0);

  float rawLum =
    0.03 +
    0.52 * keyDiff +
    0.16 * keyWrap +
    0.12 * fillDiff +
    0.44 * keySpec +
    0.34 * fresnel +
    0.20 * backRim * fresnel;
  float lum = clamp(smoothstep(0.07, 0.93, rawLum) * mix(0.34, 1.04, depthAtten) * edgeFeather + midBell * 0.18, 0.0, 0.98);

  vBodyLum = bodyLum;
  vLum = lum;
  vGraze = pow(1.0 - facing, 1.85) * edgeFeather;
  vContourDeflect = viewNorm.y * 1.45 - viewNorm.z * 0.75 + relZ * 0.55;
  vMorphEnergy = midBell;
  vViewNorm = viewNorm;

  gl_Position = projectionMatrix * mvPos;
  // Tiny clip-space depth bias (~0.045 world units) keeps front surface particles crisp over
  // solid knotMesh chords during crossfade while back ribbon lobes stay depth-occluded.
  gl_Position.z -= 0.00025 * gl_Position.w;
  float distScale = uCamDist / max(0.5, -mvPos.z);
  float kineticPulse = 1.0 + midBell * (0.28 + 0.12 * sin(uAnimTime * 7.5 + aDelay * 12.566));
  gl_PointSize = clamp(uPointSize * distScale * uPixelRatio * kineticPulse, 1.4, 15.0);
}
`;

export const INTRO_POINTS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uBgMorph;
uniform float uIntroFade;
uniform float uScanFreq;
uniform float uAaWidth;
uniform float uScanDrift;

varying float vBodyLum;
varying float vLum;
varying float vGraze;
varying float vContourDeflect;
varying float vMorphEnergy;
varying vec3 vViewNorm;

${SCAN_STRIPE_GLSL}

void main() {
  if (uIntroFade <= 0.002) discard;

  // Hard-edged crisp solid discs matching Bridge Points (no blurry fog halo)
  vec2 ptOffset = gl_PointCoord - vec2(0.5);
  if (dot(ptOffset, ptOffset) > 0.2025) discard;

  float phase = gl_FragCoord.y * uScanFreq + vContourDeflect - uScanDrift;
  mediump float barG = scanStripe(phase, vLum, uAaWidth);
  mediump float shift = (vViewNorm.y * 0.62 + vViewNorm.x * 0.24 + 0.28) * (vGraze + vMorphEnergy * 0.35) * 1.25;
  mediump float barR = scanStripe(phase + shift, clamp(vLum * (1.0 + 0.14 * vGraze), 0.0, 1.0), uAaWidth);
  mediump float barB = scanStripe(phase - shift, clamp(vLum * (1.0 + 0.16 * vGraze), 0.0, 1.0), uAaWidth);

  mediump vec3 warmFringe = vec3(0.92, 0.44, 0.20);
  mediump vec3 cyanFringe = vec3(0.24, 0.76, 0.96);
  mediump float rLead = max(0.0, barR - barB) * (vGraze + vMorphEnergy * 0.4);
  mediump float bLead = max(0.0, barB - barR) * (vGraze + vMorphEnergy * 0.4);

  // Alabaster stage (#eef0f4): dark monolithic gunmetal core + crisp steel-silver louvers
  mediump vec3 alabasterCore = mix(vec3(0.075, 0.085, 0.105), vec3(0.21, 0.25, 0.32), vBodyLum);
  mediump vec3 alabasterLouver = mix(vec3(0.18, 0.22, 0.28), vec3(0.66, 0.72, 0.82), clamp(vLum * 1.15, 0.0, 1.0));
  mediump vec3 alabasterLit = vec3(barR, barG, barB) * alabasterLouver;
  alabasterLit += warmFringe * (rLead * 0.32) + cyanFringe * (bLead * 0.38);
  alabasterLit += cyanFringe * (vMorphEnergy * 0.16 * barB);
  mediump vec3 alabasterRgb = clamp(
    alabasterCore * (0.50 * vBodyLum + 0.28) + alabasterLit * 0.74,
    vec3(0.06, 0.07, 0.09),
    vec3(0.70, 0.76, 0.84)
  );

  // Obsidian Hero stage (#121314): closely matched to knotMesh luminance so crossfade has zero salt-and-pepper sparkle
  mediump vec3 heroCore = mix(vec3(0.095, 0.115, 0.145), vec3(0.24, 0.28, 0.34), vBodyLum);
  mediump vec3 heroLouver = mix(vec3(0.20, 0.25, 0.32), vec3(0.62, 0.68, 0.77), clamp(vLum * 1.12, 0.0, 1.0));
  mediump vec3 heroLit = vec3(barR, barG, barB) * heroLouver;
  heroLit += warmFringe * (rLead * 0.42) + cyanFringe * (bLead * 0.48);
  heroLit += cyanFringe * (vMorphEnergy * 0.22 * barB);
  mediump vec3 heroRgb = clamp(
    vec3(0.0706, 0.0745, 0.0784) + heroCore * (0.40 * vBodyLum) + heroLit * 0.70,
    vec3(0.0706, 0.0745, 0.0784),
    vec3(0.69, 0.74, 0.82)
  );

  mediump vec3 finalRgb = mix(alabasterRgb, heroRgb, uBgMorph);
  gl_FragColor = vec4(finalRgb, uIntroFade);
}
`;
