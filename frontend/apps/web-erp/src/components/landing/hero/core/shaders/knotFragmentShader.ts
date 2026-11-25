import {
  CONTOUR_DEFLECT_GLSL,
  SCAN_FRINGE_GLSL,
  SCAN_STRIPE_GLSL,
} from "./shaderSnippets";

export const KNOT_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uDuotone;
uniform float uScanDrift;
uniform float uScanFreq;
uniform float uAaWidth;
uniform float uCamDist;
uniform float uMeshFade;
uniform vec3 uGroundRgb;
uniform vec3 uHeroMaxRgb;
uniform vec3 uHeartShadow;
uniform vec3 uHeartBase;
uniform vec3 uHeartHighlight;

varying vec3 vViewPos;
varying vec3 vViewNormal;
varying float vRimCurvature;

const mediump vec3 KEY_DIR = vec3(0.548630, 0.678306, 0.488779);
const mediump vec3 FILL_DIR = vec3(-0.823851, -0.400792, 0.400792);
const mediump vec3 RIM_DIR = vec3(-0.220752, 0.581982, -0.782666);

${CONTOUR_DEFLECT_GLSL}
${SCAN_STRIPE_GLSL}
${SCAN_FRINGE_GLSL}

void computeKnotLuminance(
  mediump vec3 n,
  mediump vec3 viewDir,
  mediump float facing,
  float relZ,
  out mediump float outBodyLum,
  out mediump float outLum,
  out mediump float outEdgeFeather
) {
  mediump float keyNdotL = dot(n, KEY_DIR);
  mediump float keyDiff = pow(max(keyNdotL, 0.0), 1.35);
  mediump float keyWrap = smoothstep(-0.35, 0.85, keyNdotL);
  mediump float fillDiff = pow(max(dot(n, FILL_DIR), 0.0), 1.50);
  mediump float backRim = max(dot(n, RIM_DIR), 0.0);

  mediump vec3 halfDir = normalize(KEY_DIR + viewDir);
  mediump float keySpec = pow(max(dot(n, halfDir), 0.0), 36.0);
  mediump float fresnel = pow(1.0 - facing, 2.80);

  mediump float depthAtten = smoothstep(-1.45, 1.25, relZ);
  mediump float ao = mix(0.56, 1.04, vRimCurvature);
  outEdgeFeather = smoothstep(0.01, 0.14, facing);

  mediump float bodyShade =
    0.04 +
    0.34 * keyWrap +
    0.38 * keyDiff +
    0.11 * fillDiff +
    0.20 * backRim * fresnel;
  outBodyLum = clamp(bodyShade * mix(0.32, 1.0, depthAtten) * ao * outEdgeFeather, 0.0, 1.0);

  mediump float rawLum =
    0.02 +
    0.52 * keyDiff +
    0.16 * keyWrap +
    0.12 * fillDiff +
    0.44 * keySpec +
    0.34 * fresnel +
    0.22 * backRim * fresnel;

  mediump float shapedLum = smoothstep(0.08, 0.94, rawLum);
  outLum = clamp(
    shapedLum * mix(0.30, 1.04, depthAtten) * ao * outEdgeFeather,
    0.0,
    0.96
  );
}

mediump vec3 shadeHeroScanline(
  mediump vec3 n,
  float phase,
  mediump float bodyLum,
  mediump float lum,
  mediump float graze,
  mediump float barG
) {
  mediump float shift = scanShiftBase(n) * graze * 1.25 * (1.0 - uDuotone);
  mediump vec3 bars = scanStripeRgb(phase, shift, lum, graze, uAaWidth, barG);

  mediump vec3 bodyTint = mix(vec3(0.11, 0.13, 0.16), vec3(0.26, 0.30, 0.36), bodyLum);
  mediump vec3 coolSilver = vec3(0.64, 0.70, 0.78);
  mediump vec3 louverBase = mix(vec3(0.22, 0.27, 0.34), coolSilver, clamp(lum * 1.15, 0.0, 1.0));
  mediump vec3 litRgb = bars * louverBase;

  mediump float rLead = max(0.0, bars.r - bars.b) * graze;
  mediump float bLead = max(0.0, bars.b - bars.r) * graze;
  litRgb += (WARM_FRINGE_RGB * (rLead * 0.45) + CYAN_FRINGE_RGB * (bLead * 0.50)) * (1.0 - uDuotone);

  mediump vec3 solidCore = bodyTint * (0.42 * bodyLum);
  return clamp(
    uGroundRgb + solidCore * (1.0 - uDuotone * 0.35) + litRgb * 0.72,
    uGroundRgb,
    uHeroMaxRgb
  );
}

mediump vec3 shadeHeartDuotone(
  mediump float facing,
  mediump float bodyLum,
  mediump float lum,
  mediump float barG
) {
  mediump float silhouetteMask = smoothstep(0.02, 0.22, facing);
  mediump vec3 duotoneBody = mix(uHeartShadow, uHeartBase, clamp(bodyLum * 0.9, 0.0, 1.0));
  mediump vec3 duotoneStripe = mix(uHeartBase, uHeartHighlight, clamp(lum * 1.1, 0.0, 1.0));
  mediump vec3 duotoneSurface = mix(duotoneBody, duotoneStripe, barG * 0.76);
  return mix(uHeartShadow, duotoneSurface, silhouetteMask * 0.92);
}

void main() {
  mediump vec3 n = normalize(vViewNormal);
  mediump vec3 viewDir = normalize(-vViewPos);
  mediump float facing = clamp(dot(n, viewDir), 0.0, 1.0);
  float relZ = vViewPos.z + uCamDist;

  mediump float bodyLum;
  mediump float lum;
  mediump float edgeFeather;
  computeKnotLuminance(n, viewDir, facing, relZ, bodyLum, lum, edgeFeather);

  mediump float graze = pow(1.0 - facing, 1.85) * edgeFeather;
  float contourDeflect = computeContourDeflect(n, relZ);
  float phase = gl_FragCoord.y * uScanFreq + contourDeflect - uScanDrift;
  mediump float barG = scanStripe(phase, lum, uAaWidth);

  mediump vec3 heroRgb = vec3(0.0);
  if (uDuotone < 0.999) {
    heroRgb = shadeHeroScanline(n, phase, bodyLum, lum, graze, barG);
  }

  mediump vec3 finalRgb = heroRgb;
  if (uDuotone > 0.001) {
    mediump vec3 heartDuotoneRgb = shadeHeartDuotone(facing, bodyLum, lum, barG);
    finalRgb = uDuotone >= 0.999 ? heartDuotoneRgb : mix(heroRgb, heartDuotoneRgb, uDuotone);
  }

  gl_FragColor = vec4(finalRgb, uMeshFade);
}
`;
