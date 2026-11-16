export const PULSE_RING_VERTEX_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PULSE_RING_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uBeatPeriod;
uniform float uBeatAmt;
uniform vec3 uRingColor;
uniform float uRingOpacity;

varying vec2 vUv;

void main() {
  if (uBeatAmt <= 0.01) discard;

  float p = mod(uTime, uBeatPeriod);
  float cycle = mod(p - 0.10 + uBeatPeriod, uBeatPeriod) / uBeatPeriod;
  if (cycle > 0.84) discard;

  float wave = cycle / 0.84;
  float easeWave = 1.0 - pow(1.0 - wave, 2.2);

  float dist = length(vUv * 2.0 - 1.0);
  float radius = mix(0.28, 0.94, easeWave);
  float thickness = mix(0.024, 0.011, easeWave);
  float ring = smoothstep(thickness, 0.0, abs(dist - radius));

  // Subtle trailing dub echo ring behind the primary lub wavefront
  float echoRadius = radius - 0.13;
  float echo = wave > 0.14
    ? smoothstep(thickness * 0.8, 0.0, abs(dist - echoRadius)) * 0.45 * smoothstep(0.14, 0.28, wave)
    : 0.0;

  // Normalize fade envelope so peak ring opacity lands cleanly at uRingOpacity
  float rawFade = smoothstep(0.0, 0.08, wave) * pow(1.0 - wave, 1.65);
  float fade = clamp(rawFade / 0.871, 0.0, 1.0);
  float alpha = clamp((ring + echo) * fade * uBeatAmt * uRingOpacity, 0.0, uRingOpacity);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(uRingColor, alpha);
}
`;

