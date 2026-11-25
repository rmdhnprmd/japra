// Keep t=0 spine/ribbon formulas synced with `evalSpineAtZero` / `evalRibbonFrameAtZero` in `../geometry/ribbonSurfaceMath.ts`.
export const KNOT_RIBBON_SURFACE_GLSL = /* glsl */ `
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
`;
