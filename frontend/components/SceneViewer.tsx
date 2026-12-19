"use client";

/**
 * The R3F canvas: camera, lights, depth mesh and first-person controls.
 * Data arrives as props (fetched from GET /api/scenes/:id by the page).
 * Pattern adapted from warehouse-3d/components/Viewer.tsx.
 */

import { useState, useEffect, Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { PointerLockControls, KeyboardControls, OrbitControls } from "@react-three/drei";
import { FirstPersonMovement } from "@/components/FirstPersonMovement";
import type { ControlKey } from "@/components/FirstPersonMovement";
import { DepthMesh } from "@/components/DepthMesh";
import { SceneErrorBoundary } from "@/components/SceneErrorBoundary";

/** Camera start: center of the scene at eye height 1.6 m. */
const CAMERA_START = [0, 1.6, 5] as const;

const KEYBOARD_MAP: Array<{ name: ControlKey; keys: string[] }> = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "left", keys: ["ArrowLeft", "KeyA"] },
  { name: "right", keys: ["ArrowRight", "KeyD"] },
];

interface SceneViewerProps {
  imageUrl: string;
  depthMapUrl: string;
  /** Called when user wants to return to upload view. */
  onReset?: () => void;
}

export function SceneViewer({ imageUrl, depthMapUrl, onReset }: SceneViewerProps) {
  const [locked, setLocked] = useState(false);
  // Mutually exclusive control schemes: first-person (pointer-lock
  // mouse-look + WASD) vs orbit (drag-rotate / wheel-zoom / right-drag-pan
  // around the scene center). Exactly one is mounted at a time.
  const [orbitMode, setOrbitMode] = useState(false);

  // Exposed for headless, text-only QA probes (mirrors __photoSceneCamera).
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__photoSceneOrbitMode =
      orbitMode;
  }, [orbitMode]);

  const toggleControls = () => {
    // Never leave a stale pointer lock behind when switching schemes.
    if (document.pointerLockElement) document.exitPointerLock();
    setOrbitMode((m) => !m);
  };

  return (
    <div className="canvas-fullscreen">
      <KeyboardControls map={KEYBOARD_MAP}>
        <Canvas
          camera={{ fov: 70, near: 0.1, far: 300, position: CAMERA_START }}
          dpr={[1, 2]}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          onCreated={(state) => {
            // Exposed for e2e tests to assert camera movement (AC4).
            (window as unknown as Record<string, unknown>).__photoSceneCamera = state.camera;
          }}
        >
          {/* Dark cinematic background */}
          <color attach="background" args={["#0b0e12"]} />

          {/* Ambient fill so the scene is never pitch black */}
          <ambientLight intensity={0.45} />

          {/* Key light: low sun raking across the "photo world" */}
          <directionalLight position={[30, 40, 20]} intensity={1.4} />

          {/* Fill point lights for soft shadow recovery */}
          <pointLight position={[-6, 8, -10]} intensity={40} distance={50} decay={2} />
          <pointLight position={[6, 8, 10]} intensity={40} distance={50} decay={2} />

          {/* Depth-displaced terrain — suspended while textures load, and
              wrapped in an error boundary so a failed texture load shows a
              flat placeholder plane instead of blanking the whole scene. */}
          <Suspense
            fallback={
              <gridHelper args={[10, 10, "#44557a", "#22304a"]} position={[0, -1, 0]} />
            }
          >
            <SceneErrorBoundary>
              <DepthMesh imageUrl={imageUrl} depthMapUrl={depthMapUrl} width={10} maxDisplacement={2.0} />
            </SceneErrorBoundary>
          </Suspense>

          {/* Controls — exactly one scheme mounted at a time:
              first-person (pointer-lock mouse-look + WASD) or orbit
              (drag-rotate / wheel-zoom / pan around the scene center). */}
          {orbitMode ? (
            <OrbitControls target={[0, 0, 0]} enableDamping />
          ) : (
            <>
              <FirstPersonMovement />
              {/* selector scopes click-to-lock to the canvas so HUD buttons
                  (control toggle, "Back") never fire a pointer-lock attempt */}
              <PointerLockControls
                selector="canvas"
                onLock={() => setLocked(true)}
                onUnlock={() => setLocked(false)}
              />
            </>
          )}
        </Canvas>
      </KeyboardControls>

      {/* HUD overlay — positioned above the canvas via pointer-events-none */}
      <div className="pointer-events-none absolute inset-0 z-50 flex flex-col justify-between p-6">
        <div className="flex flex-col items-start gap-2 self-start">
          <div className="rounded-full bg-black/70 px-4 py-1.5 text-xs text-white backdrop-blur-sm">
            PhotoScene
          </div>
          <button
            type="button"
            onClick={toggleControls}
            aria-pressed={orbitMode}
            className="pointer-events-auto cursor-pointer rounded-full bg-black/70 px-4 py-1.5 text-xs text-white backdrop-blur-sm hover:bg-black/90"
          >
            Controls: {orbitMode ? "Orbit" : "First-person"}
          </button>
        </div>
        <div className="flex items-center gap-3 self-end">
          {orbitMode ? (
            <span className="scene-hud pointer-events-auto">
              Drag to orbit · scroll to zoom · right-drag to pan
            </span>
          ) : locked ? (
            <span className="scene-hud pointer-events-auto">
              WASD to move · mouse to look · Esc to release
            </span>
          ) : (
            <span className="scene-hud pointer-events-auto bg-black/60 cursor-pointer" onClick={onReset}>
              Click scene to start · ESC then &quot;Back&quot; to upload another
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
