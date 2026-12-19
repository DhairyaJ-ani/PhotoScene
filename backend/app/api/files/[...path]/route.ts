import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";


/**
 * GET /api/files/<sceneId>/<filename> — serves stored originals and depth
 * maps over HTTP so scene imageUrl/depthMapUrl are real fetchable URLs.
 *
 * Files are served through this guarded route handler rather than being
 * written into public/ at runtime: no reliance on public/ runtime-write
 * semantics, and the traversal guard is explicit and testable.
 */

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

function invalid(): Response {
  return Response.json({ error: "invalid file path" }, { status: 400 });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path: segments } = await context.params;

  // Guard 1 (lexical): reject empty/dot segments, NUL bytes, absolute paths.
  if (
    segments.length === 0 ||
    segments.some(
      (s) => s === "" || s === "." || s === ".." || s.includes("\0") || path.isAbsolute(s),
    )
  ) {
    return invalid();
  }

  // Guard 2 (resolved): the final path must stay inside storageDir.
  const root = path.resolve(config.storageDir);
  const full = path.resolve(root, path.join(...segments));
  if (full !== root && !full.startsWith(root + path.sep)) {
    return invalid();
  }

  try {
    const st = await stat(full);
    if (!st.isFile()) {
      return Response.json({ error: "file not found" }, { status: 404 });
    }
    const data = await readFile(full);
    const type = CONTENT_TYPES[path.extname(full).toLowerCase()] ?? "application/octet-stream";
    return new Response(data, {
      headers: {
        "content-type": type,
        "content-length": String(data.byteLength),
        "cache-control": "private, max-age=3600",
      },
    });
  } catch {
    return Response.json({ error: "file not found" }, { status: 404 });
  }
}