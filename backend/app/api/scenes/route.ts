import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { inferDepthMap } from "@/lib/aiservice";
import { config } from "@/lib/config";
import { createScene, getScene, updateScene } from "@/lib/store";
import type { SceneCreateResponse, SceneRecord } from "@/lib/types";


/**
 * POST /api/scenes — STS.md: multipart/form-data with an image file field;
 * responds 201 { sceneId, status: "processing" } immediately.
 *
 * The original image is persisted to storage/<sceneId>/ first, then the
 * scene record is created, then the ai-service inference runs as a detached
 * background task (NOT awaited — STS.md/NFR4 require poll-based status,
 * never a blocking request; first inference includes model lazy-load).
 */

const ACCEPTED_TYPES: Readonly<Record<string, { ext: string }>> = {
  "image/jpeg": { ext: "jpg" },
  "image/png": { ext: "png" },
};

function badRequest(message: string): Response {
  return Response.json({ error: message }, { status: 400 });
}

export async function POST(request: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return badRequest("expected multipart/form-data with an image file field");
  }

  // Accept the first file field regardless of field name (STS.md does not fix one).
  let file: File | null = null;
  for (const value of form.values()) {
    if (value instanceof File) {
      file = value;
      break;
    }
  }
  if (!file) {
    return badRequest("no file field found; send the image as multipart/form-data");
  }

  const accepted = ACCEPTED_TYPES[file.type];
  if (!accepted) {
    return badRequest(
      `unsupported image type "${file.type || "unknown"}"; upload a JPEG or PNG`,
    );
  }
  if (file.size === 0) {
    return badRequest("uploaded file is empty");
  }
  if (file.size > config.maxUploadBytes) {
    return badRequest(
      `image too large: ${file.size} bytes (limit ${config.maxUploadBytes} bytes)`,
    );
  }

  const sceneId = randomUUID();
  const dir = path.join(config.storageDir, sceneId);
  const originalFile = `original.${accepted.ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  // Persist the original BEFORE creating the record: a record implies its file exists.
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, originalFile), bytes);

  const now = new Date().toISOString();
  const record: SceneRecord = {
    sceneId,
    status: "processing",
    imageUrl: null,
    depthMapUrl: null,
    error: null,
    originalFile,
    depthFile: null,
    createdAt: now,
    updatedAt: now,
  };
  await createScene(record);

  // Detached background task — response does not wait for ai-service.
  void processScene(sceneId).catch((err: unknown) => {
    // processScene handles its own failures; this is a last-resort guard
    // so the rejection can never surface as an unhandled rejection.
    console.error(`[scenes] unhandled background failure for ${sceneId}:`, err);
  });

  const body: SceneCreateResponse = { sceneId, status: "processing" };
  return Response.json(body, { status: 201 });
}

/**
 * Background job: processing -> ready | error.
 * On success: depth map (PNG) is written to storage/<sceneId>/depth.png and
 * both URLs are populated. On any failure (unreachable, timeout, non-200,
 * non-image): status "error" with a human-readable message. Never throws.
 */
async function processScene(sceneId: string): Promise<void> {
  try {
    const rec = await getScene(sceneId);
    if (!rec) return; // record removed underneath us — nothing to update

    const ext = path.extname(rec.originalFile).slice(1); // "jpg" | "png"
    const contentType = ext === "png" ? "image/png" : "image/jpeg";
    const original = await readFile(path.join(config.storageDir, sceneId, rec.originalFile));

    const png = await inferDepthMap(original, rec.originalFile, contentType);
    await writeFile(path.join(config.storageDir, sceneId, "depth.png"), png);

    await updateScene(sceneId, {
      status: "ready",
      imageUrl: `/api/files/${sceneId}/${rec.originalFile}`,
      depthMapUrl: `/api/files/${sceneId}/depth.png`,
      depthFile: "depth.png",
      error: null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[scenes] inference failed for ${sceneId}: ${message}`);
    try {
      await updateScene(sceneId, { status: "error", error: message });
    } catch (persistErr) {
      console.error(`[scenes] could not persist error status for ${sceneId}:`, persistErr);
    }
  }
}