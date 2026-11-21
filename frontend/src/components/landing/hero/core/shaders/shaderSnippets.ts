export const SCAN_STRIPE_GLSL = /* glsl */ `
float scanStripe(float phase, float lumVal, float aaWidth) {
  float carrier = 0.5 + 0.5 * cos(phase);
  float duty = clamp(lumVal * 0.94, 0.0, 0.94);
  float thr = 1.0 - duty;
  return smoothstep(thr - aaWidth, thr + aaWidth, carrier);
}
`;

