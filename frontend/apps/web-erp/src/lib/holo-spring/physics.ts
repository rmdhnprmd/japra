export interface HoloTargetState {
  rx: number;
  ry: number;
  px: number;
  py: number;
  active: number;
}

export interface HoloSpringState extends HoloTargetState {
  vrx: number;
  vry: number;
  vpx: number;
  vpy: number;
  vActive: number;
}

const SPRING_STIFFNESS = 220;
const SPRING_DAMPING = 22;
const SETTLE_EPSILON = 0.0008;

const SPRING_AXES = [
  ["rx", "vrx"],
  ["ry", "vry"],
  ["px", "vpx"],
  ["py", "vpy"],
  ["active", "vActive"],
] as const;

export function createInitialTargetState(): HoloTargetState {
  return { rx: 0, ry: 0, px: 0.5, py: 0.5, active: 0 };
}

export function createInitialSpringState(): HoloSpringState {
  return {
    ...createInitialTargetState(),
    vrx: 0,
    vry: 0,
    vpx: 0,
    vpy: 0,
    vActive: 0,
  };
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  dt: number,
): [number, number] {
  const force = (target - value) * SPRING_STIFFNESS;
  const accel = force - velocity * SPRING_DAMPING;
  const nextVelocity = velocity + accel * dt;
  const nextValue = value + nextVelocity * dt;
  return [nextValue, nextVelocity];
}

/** Advances all spring axes by `dt` seconds and returns whether the spring has settled. */
export function advanceSpringState(
  state: HoloSpringState,
  target: HoloTargetState,
  dt: number,
): boolean {
  let settled = true;

  for (const [key, velKey] of SPRING_AXES) {
    const [nextValue, nextVelocity] = stepSpring(
      state[key],
      state[velKey],
      target[key],
      dt,
    );
    state[key] = nextValue;
    state[velKey] = nextVelocity;

    if (
      Math.abs(target[key] - nextValue) >= SETTLE_EPSILON ||
      Math.abs(nextVelocity) >= SETTLE_EPSILON
    ) {
      settled = false;
    }
  }

  if (settled) {
    for (const [key, velKey] of SPRING_AXES) {
      state[key] = target[key];
      state[velKey] = 0;
    }
  }

  return settled;
}

