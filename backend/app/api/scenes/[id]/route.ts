import { getScene } from "@/lib/store";
import { toSceneResponse } from "@/lib/types";


/**
 * GET /api/scenes/:id — STS.md: returns the current scene record with the
 * exact shape { sceneId, status, imageUrl, depthMapUrl, error }.
 * Unknown ids get 404 (STS.md does not define this case; 404 is the honest
 * answer and cannot be confused with a scene status).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  const rec = await getScene(id);
  if (!rec) {
    return Response.json({ error: `scene "${id}" not found` }, { status: 404 });
  }
  return Response.json(toSceneResponse(rec));
}