import { SCAN_STRIPE_GLSL } from "./shaderSnippets";

// Keep t=0 spine/ribbon formulas synced with `evalKnotSpineStatic` in `./staticKnotGeometry.ts`.
export const KNOT_VERTEX_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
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
  float u = uv.x * TWO_PI;
  float v = uv.y * TWO_PI;
  float knotAnimTime = uTime * 0.85;

  vec3 objPos = vec3(0.0);
  vec3 objNorm = vec3(0.0);
  float outerVal = 0.0;
  evalRibbonSurface(u, v, knotAnimTime, objPos, objNorm, outerVal);

  // Settle smoothly from live undulating ribbon to canonical t=0 pose right before particle morph begins
  if (uSettleT > 0.001) {
    vec3 basePos = vec3(0.0);
    vec3 baseNorm = vec3(0.0);
    float baseOuter = 0.0;
    evalRibbonSurface(u, v, 0.0, basePos, baseNorm, baseOuter);
    objPos = mix(objPos, basePos, uSettleT);
    objNorm = normalize(mix(objNorm, baseNorm, uSettleT));
    outerVal = mix(outerVal, baseOuter, uSettleT);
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

uniform float uTime;
uniform float uProgress;
uniform float uScanFreq;
uniform float uCamDist;
uniform float uMeshFade;
uniform vec3 uHeartShadow;
uniform vec3 uHeartBase;
uniform vec3 uHeartHighlight;

varying vec3 vViewPos;
varying vec3 vViewNormal;
varying float vRimCurvature;

${SCAN_STRIPE_GLSL}

void main() {
  if (uMeshFade <= 0.002) discard;

  vec3 n = normalize(vViewNormal);
  vec3 viewDir = normalize(-vViewPos);
  float facing = clamp(dot(n, viewDir), 0.0, 1.0);

  vec3 keyDir = normalize(vec3(0.55, 0.68, 0.49));
  vec3 fillDir = normalize(vec3(-0.74, -0.36, 0.36));
  vec3 rimDir = normalize(vec3(-0.22, 0.58, -0.78));

  float keyNdotL = dot(n, keyDir);
  float keyDiff = pow(max(keyNdotL, 0.0), 1.35);
  float keyWrap = smoothstep(-0.35, 0.85, keyNdotL);
  float fillDiff = pow(max(dot(n, fillDir), 0.0), 1.50);
  float backRim = max(dot(n, rimDir), 0.0);

  vec3 halfDir = normalize(keyDir + viewDir);
  float keySpec = pow(max(dot(n, halfDir), 0.0), 36.0);
  float fresnel = pow(1.0 - facing, 2.80);

  float relZ = vViewPos.z + uCamDist;
  float depthAtten = smoothstep(-1.45, 1.25, relZ);
  float ao = mix(0.56, 1.04, vRimCurvature);
  float edgeFeather = smoothstep(0.01, 0.14, facing);

  float bodyShade =
    0.04 +
    0.34 * keyWrap +
    0.38 * keyDiff +
    0.11 * fillDiff +
    0.20 * backRim * fresnel;
  float bodyLum = clamp(bodyShade * mix(0.32, 1.0, depthAtten) * ao * edgeFeather, 0.0, 1.0);

  float rawLum =
    0.02 +
    0.52 * keyDiff +
    0.16 * keyWrap +
    0.12 * fillDiff +
    0.44 * keySpec +
    0.34 * fresnel +
    0.22 * backRim * fresnel;

  float shapedLum = smoothstep(0.08, 0.94, rawLum);
  float lum = clamp(
    shapedLum * mix(0.30, 1.04, depthAtten) * ao * edgeFeather,
    0.0,
    0.96
  );

  float bgMorph = smoothstep(0.25, 0.52, uProgress);
  float duotone = smoothstep(0.25, 0.52, uProgress);

  float graze = pow(1.0 - facing, 1.85) * edgeFeather;
  float contourDeflect = n.y * 1.45 - n.z * 0.75 + relZ * 0.55;
  float scanDrift = duotone * uTime * 1.35;
  float phase = gl_FragCoord.y * uScanFreq + contourDeflect - scanDrift;
  float aaWidth = clamp(0.28 * uScanFreq, 0.08, 0.34);
  float shift = (n.y * 0.62 + n.x * 0.24 + 0.28) * graze * 1.25 * (1.0 - duotone);

  float barR = scanStripe(phase + shift, clamp(lum * (1.0 + 0.14 * graze), 0.0, 1.0), aaWidth);
  float barG = scanStripe(phase, lum, aaWidth);
  float barB = scanStripe(phase - shift, clamp(lum * (1.0 + 0.16 * graze), 0.0, 1.0), aaWidth);

  vec3 darkGround = vec3(0.0706, 0.0745, 0.0784);
  vec3 accentGround = vec3(0.8353, 0.5686, 0.9961);
  vec3 groundRgb = mix(darkGround, accentGround, bgMorph);

  vec3 bodyTint = mix(vec3(0.11, 0.13, 0.16), vec3(0.26, 0.30, 0.36), bodyLum);
  vec3 coolSilver = vec3(0.64, 0.70, 0.78);
  vec3 warmFringe = vec3(0.92, 0.44, 0.20);
  vec3 cyanFringe = vec3(0.24, 0.76, 0.96);

  vec3 louverBase = mix(vec3(0.22, 0.27, 0.34), coolSilver, clamp(lum * 1.15, 0.0, 1.0));
  vec3 litRgb = vec3(barR, barG, barB) * louverBase;

  float rLead = max(0.0, barR - barB) * graze;
  float bLead = max(0.0, barB - barR) * graze;
  litRgb += (warmFringe * (rLead * 0.45) + cyanFringe * (bLead * 0.50)) * (1.0 - duotone);

  vec3 solidCore = bodyTint * (0.42 * bodyLum);
  vec3 heroRgb = clamp(
    groundRgb + solidCore * (1.0 - bgMorph * 0.35) + litRgb * 0.72,
    groundRgb,
    mix(vec3(0.70, 0.75, 0.82), vec3(0.95, 0.82, 1.0), bgMorph)
  );

  float silhouetteMask = smoothstep(0.02, 0.22, facing);
  vec3 duotoneBody = mix(uHeartShadow, uHeartBase, clamp(bodyLum * 0.9, 0.0, 1.0));
  vec3 duotoneStripe = mix(uHeartBase, uHeartHighlight, clamp(lum * 1.1, 0.0, 1.0));
  vec3 duotoneSurface = mix(duotoneBody, duotoneStripe, barG * 0.76);
  vec3 heartDuotoneRgb = mix(uHeartShadow, duotoneSurface, silhouetteMask * 0.92);

  vec3 finalRgb = mix(heroRgb, heartDuotoneRgb, duotone);
  gl_FragColor = vec4(finalRgb, uMeshFade);
}
`;
