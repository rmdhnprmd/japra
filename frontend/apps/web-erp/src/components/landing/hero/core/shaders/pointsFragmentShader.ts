import { SCAN_STRIPE_GLSL } from "./shaderSnippets";

export const POINTS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uScanTime;
uniform float uScanFreq;
uniform float uAaWidth;
uniform float uPointsFade;
uniform float uSoftenEnabled;
uniform float uSoftenDesat;
uniform float uSoftenLift;
uniform float uIsFullHeartColor;
uniform vec3 uHeartScanLit;
uniform vec3 uHeartGlow;

varying vec3 vSculptedPreScan;
varying vec4 vLightParams;
varying vec4 vHeartScanParams;
varying float vEmber;

${SCAN_STRIPE_GLSL}

void main() {
  vec2 ptOffset = gl_PointCoord - vec2(0.5);
  float radialSq = dot(ptOffset, ptOffset);
  if (radialSq > 0.2401) discard;

  if (vEmber > 0.01) {
    float radial = sqrt(radialSq);
    float emberFade = clamp(vEmber * 1.15, 0.0, 0.92) * smoothstep(0.49, 0.087, radial);
    if (emberFade < 0.14) discard;
    gl_FragColor = vec4(vSculptedPreScan, uPointsFade * emberFade);
    return;
  }

  mediump float lum = vLightParams.x;
  mediump float bodyLum = vLightParams.y;
  float contourDeflect = vLightParams.z;
  mediump float colorMorph = vLightParams.w;

  float phase = gl_FragCoord.y * uScanFreq + contourDeflect - uScanTime;
  mediump float barG = scanStripe(phase, lum, uAaWidth);

  mediump vec3 sculpted = mix(
    vSculptedPreScan,
    uHeartScanLit,
    clamp(barG * vHeartScanParams.x + vHeartScanParams.y, 0.0, 1.0)
  );
  mediump float glowBoost = clamp(vHeartScanParams.z + barG * vHeartScanParams.w, 0.0, 0.88);
  mediump vec3 heartRgb = mix(sculpted, uHeartGlow, glowBoost);

  if (uSoftenEnabled > 0.5) {
    mediump float heartLum = dot(heartRgb, vec3(0.299, 0.587, 0.114));
    mediump vec3 mutedHeart = mix(heartRgb, vec3(heartLum), clamp(uSoftenDesat, 0.0, 0.6));
    mediump vec3 lavenderBackdrop = vec3(0.8353, 0.5686, 0.9961);
    heartRgb = mix(mutedHeart, lavenderBackdrop, clamp(uSoftenLift, 0.0, 0.5));
  }

  mediump vec3 finalRgb = heartRgb;
  if (uIsFullHeartColor < 0.5) {
    mediump vec3 knotRgb = mix(
      vec3(0.20, 0.25, 0.33),
      vec3(0.72, 0.78, 0.88),
      clamp(bodyLum * 0.52 + barG * 0.55, 0.0, 1.0)
    );
    finalRgb = mix(knotRgb, heartRgb, colorMorph);
  }

  gl_FragColor = vec4(finalRgb, uPointsFade);
}
`;
