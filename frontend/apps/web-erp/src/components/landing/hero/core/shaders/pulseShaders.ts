export const PULSE_RING_VERTEX_SHADER = /* glsl */ `
precision highp float;

varying vec2 vCentered;

void main() {
  // Derive [-1, 1] ring space directly from mesh XY so RingGeometry and PlaneGeometry share identical coordinates.
  vCentered = position.xy * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PULSE_RING_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uRingColor;
uniform float uRingRadius;
uniform float uRingThickness;
uniform float uEchoRadius;
uniform float uEchoWeight;
uniform float uRingAlphaScale;
uniform float uMaxRingAlpha;
uniform float uMaxDistSq;

varying vec2 vCentered;

void main() {
  float distSq = dot(vCentered, vCentered);
  if (distSq > uMaxDistSq) discard;

  float dist = sqrt(distSq);
  float ring = smoothstep(uRingThickness, 0.0, abs(dist - uRingRadius));
  float echo = smoothstep(uRingThickness * 0.8, 0.0, abs(dist - uEchoRadius)) * uEchoWeight;

  float alpha = min((ring + echo) * uRingAlphaScale, uMaxRingAlpha);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(uRingColor, alpha);
}
`;
