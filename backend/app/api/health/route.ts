import { config } from "@/lib/config";


/**
 * GET /api/health — liveness probe. Used as AC3 evidence that the backend
 * process is still running and serving after an ai-service-unreachable
 * failure, and as a ready-check when starting the server for tests.
 */
export async function GET(): Promise<Response> {
  return Response.json({
    status: "ok",
    aiServiceUrl: config.aiServiceUrl,
    time: new Date().toISOString(),
  });
}