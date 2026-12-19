/**
 * POST /api/scenes — Mock endpoint.
 *
 * Accepts a multipart image upload, returns a deterministic scene ID
 * with "processing" status. The real backend will do this; the frontend
 * polls for the transition to "ready" on its own.
 */

import { NextResponse } from "next/server";

export async function POST() {
  // Deterministic mock ID so polling can work without a server.
  const sceneId = "test-scene-" + Date.now();

  return NextResponse.json(
    { sceneId, status: "processing" as const },
    { status: 201 },
  );
}
