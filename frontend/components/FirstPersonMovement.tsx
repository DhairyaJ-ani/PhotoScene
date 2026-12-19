"use client";

/**
 * First-person WASD movement in R3F using drei's KeyboardControls.
 *
 * Yaw comes from the camera's actual world direction
 * (camera.getWorldDirection): PointerLockControls mutates
 * camera.quaternion on every mousemove, so the old position-derived yaw
 * (-atan2(position.x, position.z)) went stale the moment the user looked
 * around and made W move sideways. The math lives in lib/movement.ts
 * (pure, ported from warehouse-3d); this component only wires the key
 * state + camera direction into it each frame. Camera height is never
 * modified — movement is planar.
 */

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import * as THREE from "three";
import {
  ARENA_BOUNDS,
  clampToArena,
  computeDisplacement,
  type KeyState,
} from "@/lib/movement";

export type ControlKey = "forward" | "backward" | "left" | "right";

export function FirstPersonMovement() {
  const [, get] = useKeyboardControls<ControlKey>();
  const camera = useThree((state) => state.camera);
  // three.js cameras are mutable external objects (PointerLockControls
  // mutates their quaternion on every mousemove). Holding the handle in a
  // ref is the React Compiler's sanctioned way to model mutability, which
  // keeps react-hooks/immutability satisfied for the per-frame writes.
  // The default camera instance is stable for the Canvas lifetime, so the
  // useRef initial value never needs re-syncing.
  const cameraRef = useRef(camera);
  const lookDir = useMemo(() => new THREE.Vector3(), []);

  useFrame((_state, delta) => {
    const cam = cameraRef.current;
    // World direction is the only source of truth for yaw — PLC mutates
    // camera.quaternion directly, bypassing camera.rotation bookkeeping.
    cam.getWorldDirection(lookDir);
    const keys = get() as KeyState;
    const { x, z } = computeDisplacement(keys, lookDir.x, lookDir.z, delta);
    if (x === 0 && z === 0) return;

    const next = clampToArena(
      { x: cam.position.x + x, z: cam.position.z + z },
      ARENA_BOUNDS,
    );
    cam.position.x = next.x;
    cam.position.z = next.z;
  });

  return null;
}