/**
 * Pure first-person movement math (WASD + velocity).
 * Adapted from warehouse-3d lib/movement.ts.
 */

export interface MovementState {
  speed: number;
  direction: { forward: boolean; backward: boolean; left: boolean; right: boolean };
}

/** Returns a velocity vector (x, z) given the current key state and camera yaw. */
export function computeVelocity(
  movement: MovementState,
  cameraYaw: number,
): { x: number; z: number } {
  const { speed, direction } = movement;
  if (!direction.forward && !direction.backward && !direction.left && !direction.right) {
    return { x: 0, z: 0 };
  }

  // Camera yaw: how much the camera has rotated around Y (radians).
  const cos = Math.cos(cameraYaw);
  const sin = Math.sin(cameraYaw);

  let dx = 0;
  let dz = 0;

  if (direction.forward) {
    dx += sin * speed;
    dz += cos * speed;
  }
  if (direction.backward) {
    dx -= sin * speed;
    dz -= cos * speed;
  }
  if (direction.left) {
    dx -= cos * speed;
    dz += sin * speed;
  }
  if (direction.right) {
    dx += cos * speed;
    dz -= sin * speed;
  }

  return { x: dx, z: dz };
}
