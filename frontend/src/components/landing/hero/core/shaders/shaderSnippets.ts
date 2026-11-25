export const SCAN_STRIPE_GLSL = /* glsl */ `
float scanStripe(float phase, float lumVal, float aaWidth) {
  float carrier = 0.5 + 0.5 * cos(phase);
  float duty = clamp(lumVal * 0.94, 0.0, 0.94);
  float thr = 1.0 - duty;
  return smoothstep(thr - aaWidth, thr + aaWidth, carrier);
}
`;

export const POINTS_LIGHT_DIRS_GLSL = /* glsl */ `
const vec3 KEY_DIR = vec3(0.519170, 0.678915, 0.519170);
const vec3 FILL_DIR = vec3(-0.799803, -0.377685, 0.466552);
const vec3 RIM_DIR = vec3(-0.202902, 0.547835, -0.811608);
`;

export const CONTOUR_DEFLECT_GLSL = /* glsl */ `
float computeContourDeflect(vec3 viewNorm, float relZ) {
  return viewNorm.y * 1.45 - viewNorm.z * 0.75 + relZ * 0.55;
}
`;

// Expects SCAN_STRIPE_GLSL to be injected above this snippet.
export const SCAN_FRINGE_GLSL = /* glsl */ `
const mediump vec3 WARM_FRINGE_RGB = vec3(0.92, 0.44, 0.20);
const mediump vec3 CYAN_FRINGE_RGB = vec3(0.24, 0.76, 0.96);

mediump float scanShiftBase(mediump vec3 viewNorm) {
  return viewNorm.y * 0.62 + viewNorm.x * 0.24 + 0.28;
}

mediump vec3 scanStripeRgb(
  float phase,
  mediump float shift,
  mediump float lumVal,
  mediump float graze,
  float aaWidth,
  mediump float barG
) {
  mediump float barR = scanStripe(phase + shift, clamp(lumVal * (1.0 + 0.14 * graze), 0.0, 1.0), aaWidth);
  mediump float barB = scanStripe(phase - shift, clamp(lumVal * (1.0 + 0.16 * graze), 0.0, 1.0), aaWidth);
  return vec3(barR, barG, barB);
}
`;
