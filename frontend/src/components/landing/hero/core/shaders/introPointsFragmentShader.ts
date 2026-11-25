import { SCAN_FRINGE_GLSL, SCAN_STRIPE_GLSL } from "./shaderSnippets";

export const INTRO_POINTS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uBgMorph;
uniform float uIntroFade;
uniform float uScanFreq;
uniform float uStageFreqScale;
uniform float uAaWidth;
uniform float uScanDrift;

varying float vBodyLum;
varying float vLum;
varying float vGraze;
varying float vContourDeflect;
varying float vMorphEnergy;
varying vec3 vViewNorm;

${SCAN_STRIPE_GLSL}
${SCAN_FRINGE_GLSL}

mediump vec3 shadeAlabasterStage(
  mediump vec3 bars,
  mediump float rLead,
  mediump float bLead,
  mediump float discRelief,
  mediump float reliefContrast
) {
  // Alabaster stage (#eef0f4): deep obsidian-gunmetal cavities + high-definition sculpted louver & continuous relief
  mediump vec3 alabasterCore = mix(vec3(0.042, 0.050, 0.066), vec3(0.23, 0.27, 0.35), vBodyLum);
  mediump vec3 alabasterLouver = mix(vec3(0.14, 0.18, 0.24), vec3(0.78, 0.84, 0.93), clamp(reliefContrast * 1.18, 0.0, 1.0));
  mediump vec3 louverMask = mix(vec3(0.32 + 0.26 * reliefContrast), vec3(1.0), bars);
  mediump vec3 alabasterLit = louverMask * alabasterLouver * discRelief;
  alabasterLit += WARM_FRINGE_RGB * (rLead * 0.34) + CYAN_FRINGE_RGB * (bLead * 0.40);
  alabasterLit += CYAN_FRINGE_RGB * (vMorphEnergy * 0.16 * bars.b);
  return clamp(
    alabasterCore * (0.44 * vBodyLum + 0.18) + alabasterLit * 0.78,
    vec3(0.038, 0.045, 0.060),
    vec3(0.80, 0.86, 0.94)
  );
}

mediump vec3 shadeHeroStage(
  mediump vec3 bars,
  mediump float rLead,
  mediump float bLead,
  mediump float discRelief,
  mediump float reliefContrast
) {
  // Obsidian Hero stage (#121314): retains continuous sculpted ribbon shading during Loading -> Knot (vMorphEnergy),
  // relaxing cleanly to exact knotMesh scanline contrast at rest (vMorphEnergy == 0) for zero-pop crossfade.
  mediump vec3 heroCore = mix(vec3(0.095, 0.115, 0.145), vec3(0.24, 0.28, 0.34), vBodyLum);
  mediump vec3 heroLouver = mix(vec3(0.20, 0.25, 0.32), vec3(0.64, 0.70, 0.79), clamp(vLum * 1.14, 0.0, 1.0));
  mediump float morphFill = vMorphEnergy * (0.20 + 0.22 * reliefContrast);
  mediump vec3 heroLouverMask = mix(vec3(morphFill), vec3(1.0), bars);
  mediump float heroDiscRelief = mix(1.0, discRelief, vMorphEnergy * 0.75);
  mediump vec3 heroLit = heroLouverMask * heroLouver * heroDiscRelief;
  heroLit += WARM_FRINGE_RGB * (rLead * 0.42) + CYAN_FRINGE_RGB * (bLead * 0.48);
  heroLit += CYAN_FRINGE_RGB * (vMorphEnergy * 0.18 * bars.b);
  return clamp(
    vec3(0.0706, 0.0745, 0.0784) + heroCore * (0.40 * vBodyLum) + heroLit * 0.71,
    vec3(0.0706, 0.0745, 0.0784),
    vec3(0.70, 0.75, 0.83)
  );
}

void main() {
  if (uIntroFade <= 0.002) discard;

  // Hard-edged crisp solid discs matching Bridge Points (no blurry fog halo)
  vec2 ptOffset = gl_PointCoord - vec2(0.5);
  float ptR2 = dot(ptOffset, ptOffset);
  if (ptR2 > 0.25) discard;

  float freqNorm = clamp((uStageFreqScale - 1.0) / 0.64, 0.0, 1.0);
  float stageAaWidth = clamp(uAaWidth * mix(1.0, 1.20, freqNorm), 0.08, 0.38);
  float phase = gl_FragCoord.y * (uScanFreq * uStageFreqScale) + vContourDeflect * mix(1.0, 1.28, freqNorm) - uScanDrift;
  mediump float barG = scanStripe(phase, vLum, stageAaWidth);
  mediump float shift = scanShiftBase(vViewNorm) * (vGraze + vMorphEnergy * 0.32) * 1.25;
  mediump vec3 bars = scanStripeRgb(phase, shift, vLum, vGraze, stageAaWidth, barG);

  mediump float rLead = max(0.0, bars.r - bars.b) * (vGraze + vMorphEnergy * 0.38);
  mediump float bLead = max(0.0, bars.b - bars.r) * (vGraze + vMorphEnergy * 0.38);

  // Micro-disc relief profile prevents overlapping points from flattening fine contours
  mediump float discRelief = mix(1.06, 0.90, smoothstep(0.02, 0.25, ptR2));
  mediump float reliefContrast = smoothstep(0.04, 0.94, vLum);

  mediump vec3 alabasterRgb = shadeAlabasterStage(bars, rLead, bLead, discRelief, reliefContrast);
  mediump vec3 heroRgb = shadeHeroStage(bars, rLead, bLead, discRelief, reliefContrast);

  mediump vec3 finalRgb = mix(alabasterRgb, heroRgb, uBgMorph);
  gl_FragColor = vec4(finalRgb, uIntroFade);
}
`;
