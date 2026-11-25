import { CONTOUR_DEFLECT_GLSL, POINTS_LIGHT_DIRS_GLSL } from "./shaderSnippets";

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
uniform float uKnotMorph;
uniform float uPointSize;
uniform float uPixelRatio;
uniform float uCamDist;

varying float vBodyLum;
varying float vLum;
varying float vGraze;
varying float vContourDeflect;
varying float vMorphEnergy;
varying vec3 vViewNorm;

${POINTS_LIGHT_DIRS_GLSL}
${CONTOUR_DEFLECT_GLSL}

vec3 applyKnotMorphOffset(
  vec3 basePos,
  vec3 startPos,
  vec3 targetPos,
  vec3 targetNorm,
  float m,
  float midBell
) {
  // Articulated 3-lobe ribbon unfurling from Ascension bust into Hero Ribbon Knot:
  // sweeps outward toward target knot loop XY radius + clean helical tangent (zero white-noise scatter)
  vec2 knotXY = targetPos.xy;
  float knotR = length(knotXY);
  vec2 loopDirXY = knotR > 0.001 ? (knotXY / knotR) : vec2(0.0, 1.0);
  float loopOpen = clamp((knotR - 0.55) * 0.30, 0.0, 0.34);

  vec3 chord = targetPos - startPos;
  vec3 ribbonTangent = normalize(
    vec3(-basePos.z, 0.22 * chord.y, basePos.x) + vec3(1e-4, 0.0, 0.0)
  );
  float lobeHarmonic = sin(atan(targetPos.y, targetPos.x) * 3.0 + targetPos.z * 1.8 - m * 3.14159265);
  vec3 strandNormalLift = targetNorm * (0.055 * lobeHarmonic);

  basePos.xy += loopDirXY * (loopOpen * midBell);
  basePos += (ribbonTangent * 0.16 + strandNormalLift) * midBell;
  return basePos;
}

vec3 applyBustMorphOffset(
  vec3 basePos,
  vec3 startPos,
  vec3 targetPos,
  float animTime,
  float midBell
) {
  // Bust-to-bust sculptural flow (0% -> 100% Alabaster stage)
  vec3 chord = targetPos - startPos;
  float chordSpan = clamp(length(chord) * 0.22, 0.025, 0.26);
  vec3 swirlTangent = normalize(
    vec3(-basePos.z, 0.16 * chord.y, basePos.x) + vec3(1e-4, 0.0, 0.0)
  );
  vec3 radialRaw = vec3(basePos.x, basePos.y * 0.38, basePos.z);
  vec3 radialDir = normalize(radialRaw + vec3(0.0, 0.0, 1e-4));
  vec3 flowCurl = vec3(
    sin(basePos.y * 2.6 + basePos.z * 1.5 + animTime * 2.5),
    cos(basePos.x * 2.4 - basePos.z * 1.4 - animTime * 2.3) * 0.65,
    sin(basePos.z * 2.5 - basePos.x * 1.6 + animTime * 2.4)
  );
  return basePos + (swirlTangent * (chordSpan * 0.55) + radialDir * 0.08 + flowCurl * 0.045) * midBell;
}

vec3 rotateY(vec3 v, float cy, float sy) {
  return vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
}

void computeIntroLuminance(
  vec3 viewNorm,
  vec3 viewDir,
  float signedFacing,
  float relZ,
  float midBell,
  out float outBodyLum,
  out float outLum,
  out float outGraze
) {
  float facing = clamp(signedFacing, 0.0, 1.0);
  float keyNdotL = dot(viewNorm, KEY_DIR);
  float keyDiff = pow(max(keyNdotL, 0.0), 1.55);
  float keyWrap = smoothstep(-0.32, 0.86, keyNdotL);
  float fillDiff = pow(max(dot(viewNorm, FILL_DIR), 0.0), 1.50);
  float backRim = max(dot(viewNorm, RIM_DIR), 0.0);

  vec3 halfDir = normalize(KEY_DIR + viewDir);
  float keySpec = pow(max(dot(viewNorm, halfDir), 0.0), 46.0);
  float microSpec = pow(max(dot(viewNorm, normalize(vec3(0.22, 0.45, 0.86) + viewDir)), 0.0), 64.0);
  float fresnel = pow(1.0 - facing, 2.35);
  float cavityShade = smoothstep(-0.18, 0.52, keyNdotL) * smoothstep(0.08, 0.72, facing);

  float depthAtten = smoothstep(-1.35, 1.20, relZ);
  float edgeFeather = mix(smoothstep(-0.04, 0.12, signedFacing), smoothstep(0.01, 0.14, facing), 0.35);
  edgeFeather = mix(edgeFeather, max(edgeFeather, 0.35), midBell);

  // Preserve deep shadow creases in mid-morph (no flat ambient washout) while boosting ridge speculars
  float ridgeHighlight = midBell * (0.26 * keySpec + 0.24 * fresnel);

  float bodyShade =
    0.03 +
    0.26 * keyWrap +
    0.44 * keyDiff +
    0.18 * cavityShade +
    0.10 * fillDiff +
    0.24 * backRim * fresnel;
  outBodyLum = clamp(bodyShade * mix(0.32, 1.0, depthAtten) * edgeFeather + ridgeHighlight * 0.35, 0.0, 1.0);

  float rawLum =
    0.02 +
    0.54 * keyDiff +
    0.14 * keyWrap +
    0.11 * fillDiff +
    0.48 * keySpec +
    0.28 * microSpec +
    0.38 * fresnel +
    0.22 * backRim * fresnel;
  outLum = clamp(smoothstep(0.05, 0.91, rawLum) * mix(0.30, 1.06, depthAtten) * edgeFeather + ridgeHighlight, 0.0, 0.99);
  outGraze = pow(1.0 - facing, 1.85) * edgeFeather;
}

void main() {
  float yWave = clamp((position.y + 2.4) / 4.8, 0.0, 1.0);
  float stagger = clamp(aDelay * 0.72 + yWave * 0.28, 0.0, 1.0);
  float m = smoothstep(0.0, 1.0, uMorphScaled - stagger * 0.36);

  // During Loading -> Knot (uKnotMorph > 0.5), advance target ribbon geometry slightly faster
  // and carve open the 3 toroidal negative-space windows early so it never forms a central blob.
  float shapeM = uKnotMorph > 0.5 ? smoothstep(0.0, 1.0, pow(m, 0.80)) : m;
  vec3 basePos = mix(position, aPosB, shapeM);
  vec3 baseNorm = normalize(mix(aNormA, aNormB, shapeM) + vec3(0.0, 0.0, 1e-4));

  // Smooth kinetic bell peaking mid-flight (0 at rest poses -> 1 at m=0.5)
  float midBell = pow(max(0.0, sin(m * 3.14159265)), 1.12) * uMorphArc;

  if (uKnotMorph > 0.5) {
    basePos = applyKnotMorphOffset(basePos, position, aPosB, aNormB, m, midBell);
  } else {
    basePos = applyBustMorphOffset(basePos, position, aPosB, uAnimTime, midBell);
  }

  // Subtle living breath + ascending surface harmonic ripple (keeps sharp contours in flight)
  float breathCycle = sin(uAnimTime * 2.25) * 0.007;
  float surfaceWave = sin(basePos.y * 3.1 - uAnimTime * 2.9 + basePos.x * 1.7 + basePos.z * 1.3);
  float microFloat = sin(uAnimTime * 3.6 + aDelay * 12.56637) * 0.004;
  basePos *= (1.0 + breathCycle * uBreathAmp);
  basePos += baseNorm * ((surfaceWave * (0.002 + 0.009 * midBell) + microFloat * (0.10 + 0.25 * midBell)) * uBreathAmp);

  // Coherent helical torsion along Y during mid-flight combined with idle turntable rotation
  float torsionAmp = uKnotMorph > 0.5 ? 0.44 : 0.36;
  float swirlTheta = midBell * (torsionAmp + 0.14 * sin(basePos.y * 1.5 - m * 1.5708));
  float totalRotY = uPoseRotY + swirlTheta;
  float cy = cos(totalRotY);
  float sy = sin(totalRotY);
  vec3 posRot = rotateY(basePos, cy, sy);
  vec3 normRot = rotateY(baseNorm, cy, sy);

  vec4 mvPos = modelViewMatrix * vec4(posRot, 1.0);
  vec3 viewNorm = normalize(normalMatrix * normRot);
  vec3 viewDir = normalize(-mvPos.xyz);
  float signedFacing = dot(viewNorm, viewDir);

  // Relax back-hemisphere culling slightly during mid-morph while bounding full-screen overdraw
  float cullThreshold = mix(-0.26, -0.44, midBell);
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

  float relZ = mvPos.z + uCamDist;
  float bodyLum;
  float lum;
  float graze;
  computeIntroLuminance(viewNorm, viewDir, signedFacing, relZ, midBell, bodyLum, lum, graze);
  vBodyLum = bodyLum;
  vLum = lum;
  vGraze = graze;
  vContourDeflect = computeContourDeflect(viewNorm, relZ);
  vMorphEnergy = midBell;
  vViewNorm = viewNorm;

  gl_Position = projectionMatrix * mvPos;
  // Tiny clip-space depth bias (~0.045 world units) keeps front surface particles crisp over
  // solid knotMesh chords during crossfade while back ribbon lobes stay depth-occluded.
  gl_Position.z -= 0.00025 * gl_Position.w;
  float distScale = uCamDist / max(0.5, -mvPos.z);
  float kineticPulse = 1.0 + midBell * 0.05;
  // 0.90x sprite quad paired with radialSq <= 0.25 keeps identical 0.45 disc radius with 19% fewer discarded rim fragments
  gl_PointSize = clamp(uPointSize * distScale * uPixelRatio * kineticPulse * 0.90, 1.4, 26.0);
}
`;
