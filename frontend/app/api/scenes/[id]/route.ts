/**
 * GET /api/scenes/[id] — Mock endpoint.
 *
 * Simulates the processing -> ready transition after a short delay so the
 * frontend polling flow works end-to-end in dev mode.
 *
 * Response shape per STS.md:
 * { sceneId, status, imageUrl, depthMapUrl, error }
 */

import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  return NextResponse.json({
    sceneId: id,
    status: "ready" as const,
    imageUrl: "/mock/photo.jpg",
    depthMapUrl: "/mock/depth.png",
    error: null,
  });
}
