"use client";

/**
 * Error boundary for content inside the R3F <Canvas>.
 *
 * Catches render/texture-load errors from the depth mesh (e.g. useTexture
 * rejection when the scene image fails to load) and renders a flat
 * placeholder plane instead of letting the error blank out the whole
 * viewer. The surrounding HUD and controls stay alive.
 */

import { Component, type ReactNode } from "react";

interface SceneErrorBoundaryProps {
  children: ReactNode;
}

interface SceneErrorBoundaryState {
  hasError: boolean;
}

export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    // Visible in the console for debugging; the UI degrades gracefully.
    console.error("SceneErrorBoundary: scene content failed to render:", error);
  }

  render() {
    if (this.state.hasError) {
      // Flat fallback: a dim plane where the terrain would be, so the
      // scene background, lighting and HUD remain visible.
      return (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1, 0]}>
          <planeGeometry args={[10, 10]} />
          <meshBasicMaterial color="#1a2030" />
        </mesh>
      );
    }
    return this.props.children;
  }
}