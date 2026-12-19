"use client";

/**
 * Main page: upload form -> scene creation (POST /api/scenes) -> polling
 * (GET /api/scenes/:id) -> SceneViewer when ready.
 */

import { useState, useCallback, useEffect, useRef } from "react";
import type { SceneResponse, SceneState } from "@/lib/types";
import { UploadForm } from "@/components/UploadForm";
import { SceneStatus } from "@/components/SceneStatus";
import { SceneViewer } from "@/components/SceneViewer";

export default function Home() {
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [status, setStatus] = useState<SceneState | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [depthMapUrl, setDepthMapUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const handleUploadStart = useCallback((id: string) => {
    setSceneId(id);
    setStatus("processing");
    setImageUrl(null);
    setDepthMapUrl(null);
    setErrorMsg(null);
  }, []);

  /**
   * Dev-only QA bypass (workflow/tasks/photoscene-integration-001):
   * `?sceneId=<id>` on load skips the upload step and jumps straight into
   * the existing poll -> viewer flow for that scene (handleUploadStart just
   * seeds sceneId + "processing", which the polling effect below consumes).
   * The param is read from window.location inside a client-only effect —
   * no useSearchParams, so no Suspense boundary / prerender impact under
   * cacheComponents (see node_modules/next/dist/docs/messages/
   * blocking-prerender-client-hook.md). Without the param this is a no-op
   * and the normal upload path is untouched. Invalid ids degrade through
   * the existing polling error path (404 -> "error" status UI).
   */
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("sceneId");
    if (id) handleUploadStart(id);
  }, [handleUploadStart]);

  // Poll GET /api/scenes/:id per STS.md contract.
  // Stops on "ready" or "error". Uses a 1-second interval.
  useEffect(() => {
    if (!sceneId || status !== "processing") return;

    pollingRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/scenes/${sceneId}`);
        if (!res.ok) throw new Error(`Polling failed: ${res.status}`);
        const data = (await res.json()) as SceneResponse;
        setStatus(data.status);
        if (data.imageUrl) setImageUrl(data.imageUrl);
        if (data.depthMapUrl) setDepthMapUrl(data.depthMapUrl);
        if (data.error && !errorMsg) setErrorMsg(data.error);
        if (data.status !== "processing") {
          clearInterval(pollingRef.current!);
          pollingRef.current = null;
        }
      } catch {
        setStatus("error");
        setErrorMsg("Failed to poll scene status. The backend may be unreachable.");
        clearInterval(pollingRef.current!);
        pollingRef.current = null;
      }
    }, 1000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [sceneId, status]);

  // Reset all state
  const resetState = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setSceneId(null);
    setStatus(null);
    setImageUrl(null);
    setDepthMapUrl(null);
    setErrorMsg(null);
  }, []);

  return (
    <main className="h-full">
      {status === null ? (
        <UploadForm onUploadStart={handleUploadStart} />
      ) : status === "ready" && imageUrl && depthMapUrl ? (
        <SceneViewer
          imageUrl={imageUrl}
          depthMapUrl={depthMapUrl}
          onReset={resetState}
        />
      ) : (
        <div className="flex min-h-[60vh] items-center justify-center">
          <SceneStatus status={status} message={errorMsg ?? undefined} />
        </div>
      )}
    </main>
  );
}
