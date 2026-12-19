/**
 * Shared types for the PhotoScene backend, per the fixed API contract in
 * STS.md ("API contract" section). The public response shapes must match
 * STS.md exactly — do not add or rename fields without flagging to both sides.
 */

export type SceneState = "processing" | "ready" | "error";

/** Response shape of GET /api/scenes/:id (STS.md — exact). */
export interface SceneResponse {
  sceneId: string;
  status: SceneState;
  imageUrl: string | null;
  depthMapUrl: string | null;
  error: string | null;
}

/** Response shape of POST /api/scenes (STS.md — exact). */
export interface SceneCreateResponse {
  sceneId: string;
  status: "processing";
}

/**
 * Internal persisted record (data/scenes.json). A superset of SceneResponse:
 * adds on-disk file names and timestamps that must NOT leak into the API.
 */
export interface SceneRecord {
  sceneId: string;
  status: SceneState;
  imageUrl: string | null;
  depthMapUrl: string | null;
  error: string | null;
  /** Basename of the stored original image inside storage/<sceneId>/. */
  originalFile: string;
  /** Basename of the stored depth map inside storage/<sceneId>/, once "ready". */
  depthFile: string | null;
  /** ISO-8601 timestamps. */
  createdAt: string;
  updatedAt: string;
}

/** Shape of the data/scenes.json file. */
export interface ScenesDb {
  scenes: Record<string, SceneRecord>;
}

/** Projects an internal record onto the exact STS.md public response shape. */
export function toSceneResponse(rec: SceneRecord): SceneResponse {
  return {
    sceneId: rec.sceneId,
    status: rec.status,
    imageUrl: rec.imageUrl,
    depthMapUrl: rec.depthMapUrl,
    error: rec.error,
  };
}