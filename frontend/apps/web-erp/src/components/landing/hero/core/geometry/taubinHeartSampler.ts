import { TWO_PI } from "../math/heroCoreMath";
import {
  centerHeartPositions,
  evalRadialSurfaceHit,
  HEART_JACOBIAN_MAX,
  heartF,
  writeHeartHitAt,
} from "./taubinHeartMath";

export { centerHeartPositions, heartF };

const HEART_STRAT_OVERSAMPLE = 2.95;

function gcd(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function tryWriteHeartHit(
  i: number,
  u: number,
  theta: number,
  rng: () => number,
  positions: Float32Array,
  normals: Float32Array,
): [number, number, number] | null {
  const hit = evalRadialSurfaceHit(u, theta);
  if (rng() * HEART_JACOBIAN_MAX <= hit.areaWeight) {
    return writeHeartHitAt(i, hit, positions, normals);
  }
  return null;
}

/**
 * Samples a single area-uniform surface point & outward normal on the implicit heart into
 * `positions`/`normals` at particle index `i`, returning its uncentered `[px, py, pz]`.
 */
export function sampleSingleHeartPointAt(
  i: number,
  rng: () => number,
  positions: Float32Array,
  normals: Float32Array,
): [number, number, number] {
  while (true) {
    const u = rng() * 2 - 1;
    const theta = rng() * TWO_PI;
    const point = tryWriteHeartHit(i, u, theta, rng, positions, normals);
    if (point) return point;
  }
}

/**
 * Creates an incremental, coprime-strided stratified spherical sampler with surface-area
 * Jacobian rejection so particles are evenly distributed without lobe holes or Poisson voids,
 * while every index prefix remains spatially uniform under `setDrawRange`.
 */
export function createStratifiedHeartPointSampler(
  targetPointCount: number,
  rng: () => number,
): (i: number, positions: Float32Array, normals: Float32Array) => [number, number, number] {
  const candidateBudget = Math.max(16, Math.ceil(targetPointCount * HEART_STRAT_OVERSAMPLE));
  const nu = Math.max(4, Math.round(Math.sqrt(candidateBudget / Math.PI)));
  const ntheta = Math.max(4, Math.ceil(candidateBudget / nu));
  const totalCells = nu * ntheta;

  let stride = Math.max(1, Math.floor(totalCells * 0.61803398875));
  while (gcd(stride, totalCells) !== 1) {
    stride++;
  }

  let cellIdx = Math.floor(rng() * totalCells) % totalCells;
  let cellsVisited = 0;

  return (i: number, positions: Float32Array, normals: Float32Array) => {
    while (cellsVisited < totalCells) {
      const currentCell = cellIdx;
      cellIdx = (cellIdx + stride) % totalCells;
      cellsVisited++;

      const iu = Math.floor(currentCell / ntheta);
      const it = currentCell - iu * ntheta;
      const u = ((iu + rng()) / nu) * 2 - 1;
      const theta = ((it + rng()) / ntheta) * TWO_PI;
      const point = tryWriteHeartHit(i, u, theta, rng, positions, normals);
      if (point) return point;
    }

    return sampleSingleHeartPointAt(i, rng, positions, normals);
  };
}

/**
 * Samples `n` area-uniform surface points on the star-shaped implicit heart via stratified
 * radial bisection, centered by subtracting the mean position (raw Three.js Y-up units).
 */
export function sampleHeartPoints(
  n: number,
  rng: () => number = Math.random,
): { positions: Float32Array; normals: Float32Array; height: number } {
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const sampleNext = createStratifiedHeartPointSampler(n, rng);

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (let i = 0; i < n; i++) {
    const [px, py, pz] = sampleNext(i, positions, normals);
    sumX += px;
    sumY += py;
    sumZ += pz;
  }

  const height = centerHeartPositions(positions, n, sumX, sumY, sumZ);
  return { positions, normals, height };
}
