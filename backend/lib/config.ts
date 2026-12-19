import path from "node:path";

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Runtime configuration. Everything is env-overridable; defaults are chosen
 * so the backend runs with zero configuration while the ai-service does not
 * exist yet (calls then fail fast and land in the "error" status path).
 */
export const config = {
  /**
   * Base URL of the ai-service (STS.md: local HTTP, e.g. http://localhost:<port>).
   * Default follows the FastAPI convention (STS.md permits FastAPI or a minimal
   * HTTP server). Trailing slashes are stripped.
   */
  aiServiceUrl: (process.env.AI_SERVICE_URL ?? "http://localhost:8000").replace(/\/+$/, ""),

  /**
   * Timeout for a single /infer call. Guards against a hung connection leaving
   * a scene stuck in "processing" forever (STS.md error handling: a failure
   * must become status "error", never a hang).
   */
  inferTimeoutMs: intFromEnv("INFER_TIMEOUT_MS", 120_000),

  /** Maximum accepted upload size in bytes (default 20 MB). */
  maxUploadBytes: intFromEnv("MAX_UPLOAD_BYTES", 20 * 1024 * 1024),

  /** Directory holding scenes.json (gitignored runtime state). */
  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), "data"),

  /** Directory holding uploaded originals + generated depth maps (gitignored runtime state). */
  storageDir: process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : path.join(process.cwd(), "storage"),
} as const;