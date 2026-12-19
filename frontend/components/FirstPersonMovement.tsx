"use client";

/**
 * First-person WASD movement in R3F using drei's KeyboardControls.
 *
 * Uses useKeyboardControls for reactive key state and useThree for camera access.
 */

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import { computeVelocity } from "@/lib/movement";

export type ControlKey = "forward" | "backward" | "left" | "right";

const keyMap: Array<{ name: ControlKey; keys: string[] }> = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "left", keys: ["ArrowLeft", "KeyA"] },
  { name: "right", keys: ["ArrowRight", "KeyD"] },
];

export function FirstPersonMovement() {
  const speedRef = useRef(4);
  const [, get] = useKeyboardControls<ControlKey>();
  const { camera } = useThree();

  useFrame(() => {
    const state = get();
    const vel = computeVelocity(
      { speed: speedRef.current, direction: { forward: state.forward as boolean, backward: state.backward as boolean, left: state.left as boolean, right: state.right as boolean } },
      -Math.atan2(camera.position.x, camera.position.z),
    );

    // Clamp movement to the scene bounds (±9.5 m on X/Z)
    const BOUNDS = 9.5;
    camera.position.x += vel.x * 0.016; // ~60fps step
    camera.position.z += vel.z * 0.016;

    if (camera.position.x > BOUNDS) camera.position.x = BOUNDS;
    if (camera.position.x < -BOUNDS) camera.position.x = -BOUNDS;
    if (camera.position.z > BOUNDS) camera.position.z = BOUNDS;
    if (camera.position.z < -BOUNDS) camera.position.z = -BOUNDS;
  });

  return null;
}
