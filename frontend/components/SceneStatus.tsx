"use client";

import { SceneState } from "@/lib/types";

interface SceneStatusProps {
  status: SceneState;
  message?: string;
}

export function SceneStatus({ status, message }: SceneStatusProps) {
  if (status === "processing") {
    return (
      <div className="flex items-center justify-center gap-4 py-12">
        <div className="spinner" />
        <span className="text-lg text-primary-on-dark">Processing scene…</span>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex items-center justify-center gap-3 py-12 status-error">
        <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
        </svg>
        <span className="text-lg">{message ?? "Scene creation failed"}</span>
      </div>
    );
  }

  return null;
}
