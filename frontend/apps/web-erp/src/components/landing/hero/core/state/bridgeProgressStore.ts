let bridgeProgressValue = 0;
let bridgeMorphValue = 0;
const progressListeners = new Set<(progress: number) => void>();
const morphListeners = new Set<(morph: number) => void>();

/** Updates the shared scroll-scrubbed transition progress (0 -> 1) consumed by the Hero 3D scene. */
export function setHeroBridgeProgress(progress: number) {
  const clamped = Math.max(0, Math.min(1, progress));
  if (clamped === bridgeProgressValue) return;
  bridgeProgressValue = clamped;
  progressListeners.forEach((listener) => listener(clamped));
}

export function getHeroBridgeProgress(): number {
  return bridgeProgressValue;
}

/** Updates the scrubbed knot -> heart morph progress (0 -> 1 across Phase 2-3). */
export function setHeroMorphProgress(morph: number) {
  const clamped = Math.max(0, Math.min(1, morph));
  if (clamped === bridgeMorphValue) return;
  bridgeMorphValue = clamped;
  morphListeners.forEach((listener) => listener(clamped));
}

export function getHeroMorphProgress(): number {
  return bridgeMorphValue;
}

export function subscribeHeroBridgeProgress(listener: (progress: number) => void): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

export function subscribeHeroMorphProgress(listener: (morph: number) => void): () => void {
  morphListeners.add(listener);
  return () => {
    morphListeners.delete(listener);
  };
}

