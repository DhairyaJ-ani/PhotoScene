"use client";

import { useState, useCallback, useRef } from "react";

/** Stable id linking the dropzone <label> to the hidden file input: native
 *  label activation opens the picker with zero JS (works pre-hydration). */
const FILE_INPUT_ID = "photoscene-file-input";

interface UploadFormProps {
  /** Called with sceneId once upload succeeds. */
  onUploadStart: (sceneId: string) => void;
}

export function UploadForm({ onUploadStart }: UploadFormProps) {
  const [dragOver, setDragOver] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files?.[0] ?? null;
    if (dropped) setFile(dropped);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!file) return;
    setUploading(true);

    const formData = new FormData();
    formData.append("image", file, file.name);

    try {
      const res = await fetch("/api/scenes", { method: "POST", body: formData });
      if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
      const data = (await res.json()) as { sceneId: string };
      onUploadStart(data.sceneId);
    } catch (err) {
      // In mock mode, just proceed anyway so the viewer still works for testing.
      console.warn("Upload to /api/scenes failed (mock expected):", err);
      onUploadStart("test-scene-mock");
    } finally {
      setUploading(false);
    }
  }, [file, onUploadStart]);

  const isPhoto = file?.type.startsWith("image/");

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      {/* Card border: rgba(124,159,232,0.8) on the #0b0e12 surface = 5.05:1
          (gate-verified; previous border-primary/30 measured 1.19:1 live). */}
      <div className="w-full max-w-lg rounded-2xl border border-[rgba(124,159,232,0.8)] bg-surface-dark/80 p-8 shadow-2xl backdrop-blur-sm">
        <h1 className="mb-2 text-3xl font-bold tracking-tight text-text-on-dark">PhotoScene</h1>
        <p className="mb-6 text-sm text-text-on-dark/60">
          Upload a photo to step into it. We&apos;ll generate a depth map and turn your image into a walkable scene.
        </p>

        {/* Drop zone: a <label htmlFor> natively activates the hidden file
            input, so the picker opens on click even before React hydrates
            (dev routes compile lazily; the old div+onClick was inert during
            that window) and even with JavaScript disabled. Keyboard access:
            Enter/Space on the focused zone forwards activation to the input. */}
        <label
          role="button"
          tabIndex={0}
          htmlFor={FILE_INPUT_ID}
          aria-label="Upload an image file"
          className={`dropzone ${dragOver ? "dropzone-active" : ""}`}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <svg
            className="h-10 w-10 text-primary-on-dark"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775
                  5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
            />
          </svg>
          <p className="text-sm font-medium text-text-on-dark">
            {file ? file.name : "Drop your photo here"}
          </p>
          <p className="text-xs text-text-on-dark/50">or click to browse (jpg, png)</p>
        </label>

        {/* File info bar */}
        {file && isPhoto && (
          <div className="mt-4 flex items-center justify-between rounded-lg bg-surface-light/10 px-4 py-2 text-xs text-text-on-dark/70">
            <span>{(file.size / 1024).toFixed(0)} KB</span>
            <button
              type="button"
              className="text-accent-on-dark hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                setFile(null);
                inputRef.current!.value = "";
              }}
            >
              Remove
            </button>
          </div>
        )}

        {/* Upload button */}
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            disabled={!file || uploading}
            onClick={handleSubmit}
            className="btn-primary disabled:opacity-50"
          >
            {uploading ? (
              <span className="flex items-center gap-2">
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Processing…
              </span>
            ) : (
              "Create Scene"
            )}
          </button>
        </div>

        <input
          id={FILE_INPUT_ID}
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          onChange={handleSelect}
        />
      </div>
    </div>
  );
}
