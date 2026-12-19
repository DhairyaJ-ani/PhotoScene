/**
 * Pure first-person movement math (no React/three imports).
 * Ported from warehouse-3d/lib/movement.ts.
 *
 * WASD moves on the horizontal (XZ) plane only — no flying, no physics.
 * The camera direction is supplied by the render layer from the camera's
 * actual world direction (PointerLockControls mutates camera.quaternion on
 * every mousemove, so position-derived yaw goes stale); this module turns
 * direction + key state + dt into a displacement, which makes the control
 * scheme unit-testable.
 */

export interface KeyState {
  forward: boolean; // W / ArrowUp
  backward: boolean; // S / ArrowDown
  left: boolean; // A / ArrowLeft
  right: boolean; // D / ArrowRight
}

export const EMPTY_KEYS: KeyState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
};

/** Walk speed in meters per second. */
export const WALK_SPEED = 4;

/** Clamp frame delta (seconds) so tab-away frames can't teleport. */
export const MAX_STEP = 0.1;

/** Scene plane is 10×10 m; keep the camera inside it with a small margin. */
export const ARENA_BOUNDS = { minX: -9.5, maxX: 9.5, minZ: -9.5, maxZ: 9.5 };

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Project the camera's look direction onto the XZ plane and return the
 * normalized (forward, right) unit vectors used for planar movement.
 * If the camera looks straight down/up the forward vector is degenerate;
 * we fall back to -Z so movement remains defined.
 */
export function planarBasis(
  lookX: number,
  lookZ: number,
): { forward: Vec2; right: Vec2 } {
  const len = Math.hypot(lookX, lookZ);
  if (len < 1e-6) {
    return { forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } };
  }
  const fx = lookX / len;
  const fz = lookZ / len;
  // Right-hand rule: right = forward rotated -90° around Y.
  return { forward: { x: fx, z: fz }, right: { x: -fz, z: fx } };
}

/**
 * Compute the displacement (meters) for one frame. Pure.
 *
 * @param keys  current key state
 * @param lookX camera world look-direction X (camera.getWorldDirection)
 * @param lookZ camera world look-direction Z
 * @param dt    frame delta time in seconds
 */
export function computeDisplacement(
  keys: KeyState,
  lookX: number,
  lookZ: number,
  dt: number,
): Vec2 {
  const step = Math.min(dt, MAX_STEP) * WALK_SPEED;
  const { forward, right } = planarBasis(lookX, lookZ);

  let dx = 0;
  let dz = 0;
  if (keys.forward) {
    dx += forward.x * step;
    dz += forward.z * step;
  }
  if (keys.backward) {
    dx -= forward.x * step;
    dz -= forward.z * step;
  }
  if (keys.right) {
    dx += right.x * step;
    dz += right.z * step;
  }
  if (keys.left) {
    dx -= right.x * step;
    dz -= right.z * step;
  }
  return { x: dx, z: dz };
}

/** Keep a position inside the scene bounds. */
export function clampToArena(
  pos: Vec2,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): Vec2 {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, pos.x)),
    z: Math.min(bounds.maxZ, Math.max(bounds.minZ, pos.z)),
  };
}