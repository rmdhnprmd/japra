const TWO_PI = Math.PI * 2;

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

/**
 * Samples a single surface point & outward normal on the implicit heart into `positions`/`normals`
 * at particle index `i`, returning its uncentered `[px, py, pz]`.
 */
export function sampleSingleHeartPointAt(
  i: number,
  rng: () => number,
  positions: Float32Array,
  normals: Float32Array,
): [number, number, number] {
  const u = rng() * 2 - 1;
  const theta = rng() * TWO_PI;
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

  // Formula z -> Three.js Y, formula y -> Three.js Z
  const px = hx;
  const py = hz;
  const pz = hy;

  const pIdx = i * 3;
  positions[pIdx] = px;
  positions[pIdx + 1] = py;
  positions[pIdx + 2] = pz;

  const [nx, ny, nz] = evalHeartOutwardNormal(hx, hy, hz, dx, dy, dz);
  normals[pIdx] = nx;
  normals[pIdx + 1] = ny;
  normals[pIdx + 2] = nz;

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

/**
 * Samples `n` surface points on the star-shaped implicit heart via 28-step radial bisection,
 * centered by subtracting the mean position (raw Three.js Y-up units before knot matching).
 */
export function sampleHeartPoints(
  n: number,
  rng: () => number = Math.random,
): { positions: Float32Array; normals: Float32Array; height: number } {
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (let i = 0; i < n; i++) {
    const [px, py, pz] = sampleSingleHeartPointAt(i, rng, positions, normals);
    sumX += px;
    sumY += py;
    sumZ += pz;
  }

  const height = centerHeartPositions(positions, n, sumX, sumY, sumZ);
  return { positions, normals, height };
}

