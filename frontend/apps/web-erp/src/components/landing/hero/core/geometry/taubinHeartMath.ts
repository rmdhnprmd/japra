export const HEART_JACOBIAN_MAX = 2.4;

export type HeartSurfaceHit = {
  hx: number;
  hy: number;
  hz: number;
  nx: number;
  ny: number;
  nz: number;
  areaWeight: number;
};

/**
 * Taubin implicit heart surface (z = vertical axis, y = depth):
 * f(x, y, z) = (x^2 + 2.25 y^2 + z^2 - 1)^3 - x^2 z^3 - (9/80) y^2 z^3 = 0
 * Inside is f < 0, outside is f > 0.
 */
export function heartF(x: number, y: number, z: number): number {
  const a = x * x + 2.25 * y * y + z * z - 1;
  return a * a * a - x * x * z * z * z - (9 / 80) * y * y * z * z * z;
}

function evalHeartOutwardNormal(
  x: number,
  y: number,
  z: number,
  fallbackDx: number,
  fallbackDy: number,
  fallbackDz: number,
): [number, number, number] {
  const a = x * x + 2.25 * y * y + z * z - 1;
  const aa3 = 3 * a * a;
  const z2 = z * z;
  const z3 = z2 * z;

  const gx = 2 * x * (aa3 - z3);
  const gy = y * (13.5 * a * a - 0.225 * z3);
  const gz = z * (2 * aa3 - 3 * z * (x * x + 0.1125 * y * y));

  // Map (gx, gy, gz) -> Three.js (X, Y=gz, Z=gy)
  const nx = gx;
  const ny = gz;
  const nz = gy;
  const len = Math.hypot(nx, ny, nz);

  if (len > 1e-5) {
    return [nx / len, ny / len, nz / len];
  }

  const fbLen = Math.hypot(fallbackDx, fallbackDz, fallbackDy) || 1;
  return [fallbackDx / fbLen, fallbackDz / fbLen, fallbackDy / fbLen];
}

export function evalRadialSurfaceHit(u: number, theta: number): HeartSurfaceHit {
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  const dx = s * Math.cos(theta);
  const dy = s * Math.sin(theta);
  const dz = u;

  let lo = 0;
  let hi = 2.5;
  for (let k = 0; k < 28; k++) {
    const mid = (lo + hi) * 0.5;
    if (heartF(dx * mid, dy * mid, dz * mid) < 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const r = (lo + hi) * 0.5;
  const hx = dx * r;
  const hy = dy * r;
  const hz = dz * r;
  const [nx, ny, nz] = evalHeartOutwardNormal(hx, hy, hz, dx, dy, dz);
  // Radial-to-surface-area Jacobian dA / dOmega = r^2 / |n · d| prevents sparse upper lobes.
  const normalDotRay = Math.abs(nx * dx + ny * dz + nz * dy);
  const areaWeight = (r * r) / Math.max(0.08, normalDotRay);

  return { hx, hy, hz, nx, ny, nz, areaWeight };
}

export function writeHeartHitAt(
  i: number,
  hit: HeartSurfaceHit,
  positions: Float32Array,
  normals: Float32Array,
): [number, number, number] {
  // Formula z -> Three.js Y, formula y -> Three.js Z
  const px = hit.hx;
  const py = hit.hz;
  const pz = hit.hy;

  const pIdx = i * 3;
  positions[pIdx] = px;
  positions[pIdx + 1] = py;
  positions[pIdx + 2] = pz;

  normals[pIdx] = hit.nx;
  normals[pIdx + 1] = hit.ny;
  normals[pIdx + 2] = hit.nz;

  return [px, py, pz];
}

export function centerHeartPositions(
  positions: Float32Array,
  n: number,
  sumX: number,
  sumY: number,
  sumZ: number,
): number {
  const meanX = sumX / n;
  const meanY = sumY / n;
  const meanZ = sumZ / n;

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const pIdx = i * 3;
    positions[pIdx] -= meanX;
    const y = positions[pIdx + 1] - meanY;
    positions[pIdx + 1] = y;
    positions[pIdx + 2] -= meanZ;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return Math.max(1e-4, maxY - minY);
}
