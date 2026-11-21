const WINDOW_SIZE = 60;
const LOW_FPS_THRESHOLD = 45;
const HIGH_FPS_THRESHOLD = 58;
const DOWNGRADE_SUSTAINED_MS = 2000;
const UPGRADE_SUSTAINED_MS = 5000;
const DPR_STEP = 0.25;
const MIN_DPR = 1.0;
const POINT_STEP = 0.25;
const MIN_POINT_RATIO = 0.5;
const MAX_SAMPLE_MS = 250;

export type AdaptiveQualitySnapshot = {
  enabled: boolean;
  isDegraded: boolean;
  tier: number;
  maxTier: number;
  baseDpr: number;
  currentDpr: number;
  pointRatio: number;
  windowAvgFps: number;
  windowSampleCount: number;
  lowFpsElapsedMs: number;
  highFpsElapsedMs: number;
};

export type AdaptiveQualityController = {
  recordFrame: (frameMs: number) => boolean;
  setBaseDpr: (deviceDpr: number) => boolean;
  setEnabled: (enabled: boolean) => boolean;
  resetWindow: () => void;
  getEffectiveDpr: () => number;
  getPointRatio: () => number;
  getSnapshot: () => AdaptiveQualitySnapshot;
};

function computeMaxDprSteps(baseDpr: number): number {
  if (baseDpr <= MIN_DPR) return 0;
  return Math.ceil((baseDpr - MIN_DPR - 1e-6) / DPR_STEP);
}

function computeQualityForTier(baseDpr: number, tier: number): { dpr: number; pointRatio: number } {
  const maxDprSteps = computeMaxDprSteps(baseDpr);
  if (tier <= 0) {
    return { dpr: baseDpr, pointRatio: 1.0 };
  }
  if (tier <= maxDprSteps) {
    const dpr = Math.max(MIN_DPR, Number((baseDpr - tier * DPR_STEP).toFixed(3)));
    return { dpr, pointRatio: 1.0 };
  }
  const pointSteps = tier - maxDprSteps;
  const pointRatio = Math.max(MIN_POINT_RATIO, Number((1.0 - pointSteps * POINT_STEP).toFixed(3)));
  return { dpr: Math.min(baseDpr, MIN_DPR), pointRatio };
}

export function createAdaptiveQualityController(initialDeviceDpr: number): AdaptiveQualityController {
  let enabled = true;
  let baseDpr = Math.max(MIN_DPR, Math.min(initialDeviceDpr || 1, 1.5));
  let tier = 0;
  let maxPointSteps = Math.round((1.0 - MIN_POINT_RATIO) / POINT_STEP);
  let maxTier = computeMaxDprSteps(baseDpr) + maxPointSteps;

  const ring = new Float64Array(WINDOW_SIZE);
  let ringIdx = 0;
  let sampleCount = 0;
  let ringSumMs = 0;

  let lowFpsElapsedMs = 0;
  let highFpsElapsedMs = 0;
  let currentDpr = baseDpr;
  let pointRatio = 1.0;

  const syncTierValues = () => {
    const next = computeQualityForTier(baseDpr, tier);
    const changed = next.dpr !== currentDpr || next.pointRatio !== pointRatio;
    currentDpr = next.dpr;
    pointRatio = next.pointRatio;
    return changed;
  };

  const resetWindow = () => {
    ring.fill(0);
    ringIdx = 0;
    sampleCount = 0;
    ringSumMs = 0;
    lowFpsElapsedMs = 0;
    highFpsElapsedMs = 0;
  };

  const recordFrame = (frameMs: number): boolean => {
    if (!enabled || frameMs <= 0 || frameMs >= MAX_SAMPLE_MS) {
      return false;
    }

    if (sampleCount === WINDOW_SIZE) {
      ringSumMs -= ring[ringIdx];
    } else {
      sampleCount++;
    }
    ring[ringIdx] = frameMs;
    ringSumMs += frameMs;
    ringIdx = (ringIdx + 1) % WINDOW_SIZE;

    if (sampleCount < WINDOW_SIZE) {
      return false;
    }

    const avgMs = ringSumMs / sampleCount;
    const avgFps = avgMs > 0 ? 1000 / avgMs : 60;

    if (avgFps < LOW_FPS_THRESHOLD) {
      highFpsElapsedMs = 0;
      if (tier < maxTier) {
        lowFpsElapsedMs += frameMs;
        if (lowFpsElapsedMs >= DOWNGRADE_SUSTAINED_MS) {
          tier++;
          resetWindow();
          return syncTierValues();
        }
      }
    } else {
      lowFpsElapsedMs = 0;
      if (tier > 0 && avgFps >= HIGH_FPS_THRESHOLD) {
        highFpsElapsedMs += frameMs;
        if (highFpsElapsedMs >= UPGRADE_SUSTAINED_MS) {
          tier--;
          resetWindow();
          return syncTierValues();
        }
      } else {
        highFpsElapsedMs = 0;
      }
    }

    return false;
  };

  const setBaseDpr = (deviceDpr: number): boolean => {
    const nextBase = Math.max(MIN_DPR, Math.min(deviceDpr || 1, 1.5));
    if (nextBase === baseDpr) return false;
    baseDpr = nextBase;
    maxPointSteps = Math.round((1.0 - MIN_POINT_RATIO) / POINT_STEP);
    maxTier = computeMaxDprSteps(baseDpr) + maxPointSteps;
    if (tier > maxTier) tier = maxTier;
    return syncTierValues();
  };

  const setEnabled = (nextEnabled: boolean): boolean => {
    if (enabled === nextEnabled) return false;
    enabled = nextEnabled;
    resetWindow();
    if (!enabled) {
      tier = 0;
      return syncTierValues();
    }
    return false;
  };

  const getSnapshot = (): AdaptiveQualitySnapshot => {
    const avgMs = sampleCount > 0 ? ringSumMs / sampleCount : 16.67;
    return {
      enabled,
      isDegraded: tier > 0,
      tier,
      maxTier,
      baseDpr,
      currentDpr,
      pointRatio,
      windowAvgFps: avgMs > 0 ? Number((1000 / avgMs).toFixed(1)) : 60,
      windowSampleCount: sampleCount,
      lowFpsElapsedMs: Math.round(lowFpsElapsedMs),
      highFpsElapsedMs: Math.round(highFpsElapsedMs),
    };
  };

  return {
    recordFrame,
    setBaseDpr,
    setEnabled,
    resetWindow,
    getEffectiveDpr: () => currentDpr,
    getPointRatio: () => pointRatio,
    getSnapshot,
  };
}

