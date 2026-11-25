import { BufferAttribute, BufferGeometry, StaticDrawUsage } from "three";
import type { UnpackedIntroPoses } from "./introMorphBinary";

/** Manages the ping-pong pose attributes and draw range for Act 1 intro particle morphing. */
export function createIntroPointsBuffers(poses: UnpackedIntroPoses) {
  const secondIdx = Math.min(1, poses.poseCount - 1);
  const posAArr = new Float32Array(poses.positions[0]);
  const normAArr = new Float32Array(poses.normals[0]);
  const posBArr = new Float32Array(poses.positions[secondIdx]);
  const normBArr = new Float32Array(poses.normals[secondIdx]);

  const geometry = new BufferGeometry();
  const posAAttr = new BufferAttribute(posAArr, 3).setUsage(StaticDrawUsage);
  const normAAttr = new BufferAttribute(normAArr, 3).setUsage(StaticDrawUsage);
  const posBAttr = new BufferAttribute(posBArr, 3).setUsage(StaticDrawUsage);
  const normBAttr = new BufferAttribute(normBArr, 3).setUsage(StaticDrawUsage);
  const delayAttr = new BufferAttribute(poses.delays, 1).setUsage(StaticDrawUsage);

  geometry.setAttribute("position", posAAttr);
  geometry.setAttribute("aNormA", normAAttr);
  geometry.setAttribute("aPosB", posBAttr);
  geometry.setAttribute("aNormB", normBAttr);
  geometry.setAttribute("aDelay", delayAttr);

  let currentPair = 0;

  return {
    geometry,
    setPosePair: (pairIndex: number) => {
      const clampedPair = Math.max(0, Math.min(poses.poseCount - 2, pairIndex));
      if (clampedPair === currentPair) return;
      currentPair = clampedPair;

      posAArr.set(poses.positions[clampedPair]);
      normAArr.set(poses.normals[clampedPair]);
      posBArr.set(poses.positions[clampedPair + 1]);
      normBArr.set(poses.normals[clampedPair + 1]);

      posAAttr.needsUpdate = true;
      normAAttr.needsUpdate = true;
      posBAttr.needsUpdate = true;
      normBAttr.needsUpdate = true;
    },
    setDrawCount: (count: number) => {
      geometry.setDrawRange(0, count);
    },
    dispose: () => {
      geometry.dispose();
    },
  };
}

