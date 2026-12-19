import { config } from "./config";

/**
 * Client for the ai-service depth-inference endpoint.
 *
 * Backend <-> ai-service contract implemented here (STS.md left the exact
 * format to the implementer; chosen + justified in DECISIONS.md):
 *   POST {AI_SERVICE_URL}/infer
 *     request : multipart/form-data, image bytes in a "file" field
 *     response: 200 with the depth map as PNG binary (content-type image/*)
 *               any other status / content-type is an inference failure.
 * PNG binary was chosen over base64-in-JSON: no ~33% encoding overhead,
 * lossless (depth precision matters for the heightmap), directly writable to
 * disk, and curl-testable with `--output`.
 *
 * All failures throw an Error whose .message is short and human-readable —
 * it is stored verbatim as the scene's "error" field (STS.md).
 */

function describeFailure(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return `ai-service timed out after ${config.inferTimeoutMs} ms`;
    }
    const cause = err.cause as { code?: string } | undefined;
    if (cause?.code) {
      // ECONNREFUSED / ECONNRESET / EHOSTUNREACH / ENOTFOUND / EPIPE ...
      return `ai-service unreachable at ${config.aiServiceUrl} (${cause.code})`;
    }
    return `ai-service call failed: ${err.message}`;
  }
  return `ai-service call failed: ${String(err)}`;
}

/**
 * Sends the original image to the ai-service and returns the depth map as
 * PNG bytes. Never returns on failure — throws Error(message) instead.
 */
export async function inferDepthMap(
  image: Uint8Array,
  filename: string,
  contentType: string,
): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.inferTimeoutMs);
  try {
    const form = new FormData();
    // Copy into a guaranteed-plain ArrayBuffer: TS's BlobPart requires
    // ArrayBufferView<ArrayBuffer>, and a Uint8Array's buffer may be typed
    // ArrayBufferLike (SharedArrayBuffer), which is not assignable.
    const bytes = new ArrayBuffer(image.byteLength);
    new Uint8Array(bytes).set(image);
    form.append("file", new Blob([bytes], { type: contentType }), filename);

    let res: Response;
    try {
      res = await fetch(`${config.aiServiceUrl}/infer`, {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
    } catch (err) {
      // fetch itself failed: connection refused/reset, DNS, timeout (abort), etc.
      throw new Error(describeFailure(err));
    }

    if (!res.ok) {
      throw new Error(
        `ai-service inference failed: HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}`,
      );
    }

    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.startsWith("image/")) {
      throw new Error(
        `ai-service returned a non-image response (content-type: ${ct || "unknown"})`,
      );
    }

    return new Uint8Array(await res.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}