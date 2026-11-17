import { SCAN_STRIPE_GLSL } from "./shaderSnippets";

// Keep t=0 spine/ribbon formulas synced with `evalSpineAtZero` in `./ribbonGeometry.ts`.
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

void buildKnotSpine(float u, float t, out vec3 outPos, out float outPhi, out float outQ) {
  float phi = 2.0 * u + 0.30 * sin(u - t * 0.45) + 0.12 * cos(2.0 * u + t * 0.30);
  float q = 3.0 * u + 0.34 * sin(u + t * 0.38);
  float rMod = 1.52 + 0.58 * cos(q) + 0.16 * sin(2.0 * u - t * 0.34);

  float px = rMod * cos(phi) * 1.14 + 0.18 * sin(u + t * 0.28);
  float py = rMod * sin(phi) * 1.04;
  float pz = 1.42 * sin(q) + 0.34 * cos(2.0 * u + t * 0.46);

  outPos = vec3(px, py, pz);
  outPhi = phi;
  outQ = q;
}

void buildRibbonFrame(
  float u,
  float t,
  out vec3 outCenter,
  out vec3 outNRib,
  out vec3 outBRib,
  out float outWRad,
  out float outTRad,
  out float outOuterMask
) {
  float du = 0.004;
  float phi0 = 0.0;
  float q0 = 0.0;
  float phiTmp = 0.0;
  float qTmp = 0.0;

  vec3 cPos = vec3(0.0);
  vec3 cNeg = vec3(0.0);
  buildKnotSpine(u, t, outCenter, phi0, q0);
  buildKnotSpine(u + du, t, cPos, phiTmp, qTmp);
  buildKnotSpine(u - du, t, cNeg, phiTmp, qTmp);

  vec3 tang = normalize(cPos - cNeg);
  vec3 majRadial = vec3(cos(phi0), sin(phi0), 0.0);
  vec3 nBase = normalize(cross(tang, majRadial));
  vec3 bBase = cross(nBase, tang);

  float tw = 2.0 * u + 0.65 * sin(u - t * 0.38) + 0.34 * sin(3.0 * u + t * 0.52);
  float ct = cos(tw);
  float st = sin(tw);

  outNRib = nBase * ct + bBase * st;
  outBRib = -nBase * st + bBase * ct;

  outOuterMask = 0.5 + 0.5 * cos(q0);
  float swell = 0.20 + 0.28 * outOuterMask + 0.05 * sin(2.0 * u + t * 0.42);
  outWRad = swell * (1.22 + 0.16 * sin(2.0 * u - t * 0.30));
  outTRad = swell * (0.86 + 0.10 * cos(3.0 * u + t * 0.25));
}

void evalRibbonSurface(
  float u,
  float v,
  float t,
  out vec3 outPos,
  out vec3 outNorm,
  out float outOuter
) {
  float du = 0.0035;
  vec3 c0 = vec3(0.0);
  vec3 n0 = vec3(0.0);
  vec3 b0 = vec3(0.0);
  float w0 = 0.0;
  float t0 = 0.0;
  buildRibbonFrame(u, t, c0, n0, b0, w0, t0, outOuter);

  float cv = cos(v);
  float sv = sin(v);
  float lxScale = cv + 0.08 * (sv * sv - 0.5);
  float lyScale = sv * (0.94 + 0.06 * cv);

  outPos = c0 + n0 * (w0 * lxScale) + b0 * (t0 * lyScale);

  float dlx = w0 * sv * (0.16 * cv - 1.0);
  float dly = t0 * (0.94 * cv + 0.06 * (cv * cv - sv * sv));
  vec3 dPdv = n0 * dlx + b0 * dly;

  vec3 cU1 = vec3(0.0);
  vec3 nU1 = vec3(0.0);
  vec3 bU1 = vec3(0.0);
  float wU1 = 0.0;
  float tU1 = 0.0;
  float outerTmp = 0.0;
  buildRibbonFrame(u + du, t, cU1, nU1, bU1, wU1, tU1, outerTmp);
  vec3 posU1 = cU1 + nU1 * (wU1 * lxScale) + bU1 * (tU1 * lyScale);

  outNorm = normalize(cross(posU1 - outPos, dPdv));
}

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

${SCAN_STRIPE_GLSL}

void main() {
  mediump vec3 n = normalize(vViewNormal);
  mediump vec3 viewDir = normalize(-vViewPos);
  mediump float facing = clamp(dot(n, viewDir), 0.0, 1.0);

  mediump float keyNdotL = dot(n, KEY_DIR);
  mediump float keyDiff = pow(max(keyNdotL, 0.0), 1.35);
  mediump float keyWrap = smoothstep(-0.35, 0.85, keyNdotL);
  mediump float fillDiff = pow(max(dot(n, FILL_DIR), 0.0), 1.50);
  mediump float backRim = max(dot(n, RIM_DIR), 0.0);

  mediump vec3 halfDir = normalize(KEY_DIR + viewDir);
  mediump float keySpec = pow(max(dot(n, halfDir), 0.0), 36.0);
  mediump float fresnel = pow(1.0 - facing, 2.80);

  float relZ = vViewPos.z + uCamDist;
  mediump float depthAtten = smoothstep(-1.45, 1.25, relZ);
  mediump float ao = mix(0.56, 1.04, vRimCurvature);
  mediump float edgeFeather = smoothstep(0.01, 0.14, facing);

  mediump float bodyShade =
    0.04 +
    0.34 * keyWrap +
    0.38 * keyDiff +
    0.11 * fillDiff +
    0.20 * backRim * fresnel;
  mediump float bodyLum = clamp(bodyShade * mix(0.32, 1.0, depthAtten) * ao * edgeFeather, 0.0, 1.0);

  mediump float rawLum =
    0.02 +
    0.52 * keyDiff +
    0.16 * keyWrap +
    0.12 * fillDiff +
    0.44 * keySpec +
    0.34 * fresnel +
    0.22 * backRim * fresnel;

  mediump float shapedLum = smoothstep(0.08, 0.94, rawLum);
  mediump float lum = clamp(
    shapedLum * mix(0.30, 1.04, depthAtten) * ao * edgeFeather,
    0.0,
    0.96
  );

  mediump float graze = pow(1.0 - facing, 1.85) * edgeFeather;
  float contourDeflect = n.y * 1.45 - n.z * 0.75 + relZ * 0.55;
  float phase = gl_FragCoord.y * uScanFreq + contourDeflect - uScanDrift;
  mediump float barG = scanStripe(phase, lum, uAaWidth);

  mediump vec3 heroRgb = vec3(0.0);
  if (uDuotone < 0.999) {
    mediump float shift = (n.y * 0.62 + n.x * 0.24 + 0.28) * graze * 1.25 * (1.0 - uDuotone);
    mediump float barR = scanStripe(phase + shift, clamp(lum * (1.0 + 0.14 * graze), 0.0, 1.0), uAaWidth);
    mediump float barB = scanStripe(phase - shift, clamp(lum * (1.0 + 0.16 * graze), 0.0, 1.0), uAaWidth);

    mediump vec3 bodyTint = mix(vec3(0.11, 0.13, 0.16), vec3(0.26, 0.30, 0.36), bodyLum);
    mediump vec3 coolSilver = vec3(0.64, 0.70, 0.78);
    mediump vec3 warmFringe = vec3(0.92, 0.44, 0.20);
    mediump vec3 cyanFringe = vec3(0.24, 0.76, 0.96);

    mediump vec3 louverBase = mix(vec3(0.22, 0.27, 0.34), coolSilver, clamp(lum * 1.15, 0.0, 1.0));
    mediump vec3 litRgb = vec3(barR, barG, barB) * louverBase;

    mediump float rLead = max(0.0, barR - barB) * graze;
    mediump float bLead = max(0.0, barB - barR) * graze;
    litRgb += (warmFringe * (rLead * 0.45) + cyanFringe * (bLead * 0.50)) * (1.0 - uDuotone);

    mediump vec3 solidCore = bodyTint * (0.42 * bodyLum);
    heroRgb = clamp(
      uGroundRgb + solidCore * (1.0 - uDuotone * 0.35) + litRgb * 0.72,
      uGroundRgb,
      uHeroMaxRgb
    );
  }

  mediump vec3 finalRgb = heroRgb;
  if (uDuotone > 0.001) {
    mediump float silhouetteMask = smoothstep(0.02, 0.22, facing);
    mediump vec3 duotoneBody = mix(uHeartShadow, uHeartBase, clamp(bodyLum * 0.9, 0.0, 1.0));
    mediump vec3 duotoneStripe = mix(uHeartBase, uHeartHighlight, clamp(lum * 1.1, 0.0, 1.0));
    mediump vec3 duotoneSurface = mix(duotoneBody, duotoneStripe, barG * 0.76);
    mediump vec3 heartDuotoneRgb = mix(uHeartShadow, duotoneSurface, silhouetteMask * 0.92);
    finalRgb = uDuotone >= 0.999 ? heartDuotoneRgb : mix(heroRgb, heartDuotoneRgb, uDuotone);
  }

  gl_FragColor = vec4(finalRgb, uMeshFade);
}
`;
