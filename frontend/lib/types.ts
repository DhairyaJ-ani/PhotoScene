/** Shared types for the PhotoScene API contract (from STS.md). */

export type SceneState = "processing" | "ready" | "error";

/** Response shape from GET /api/scenes/:id per STS.md. */
export interface SceneResponse {
  sceneId: string;
  status: SceneState;
  imageUrl: string | null;
  depthMapUrl: string | null;
  error: string | null;
}

/** Response shape from POST /api/scenes. */
export interface SceneCreateResponse {
  sceneId: string;
  status: "processing";
}
