# Software Requirements Specification — PhotoScene

## Purpose
Upload a photo, generate a depth map for it, and explore the photo as a
walkable pseudo-3D parallax scene in the browser (first-person WASD +
mouse look), reusing the camera/movement code pattern from warehouse-3d.

## Scope
In scope:
- Upload a single image (jpg/png).
- Server-side depth estimation via Depth-Anything V2 (Small variant, CPU).
- A 3D viewer that uses the depth map to displace geometry (or layer
  parallax planes) from the original image, walkable via WASD + mouse.
- Job status tracking (depth inference is not instant on first load).
Out of scope (explicitly, do not build):
- User accounts, authentication, multi-user anything.
- Persistent cloud storage — local disk/filesystem storage is sufficient.
- Precise 3D reconstruction / photogrammetry — this is a stylized
  parallax effect, not geometrically accurate 3D.
- Editing/retouching the uploaded photo.
- GPU-accelerated depth inference (see ARCHITECTURE.md — CPU only, by
  deliberate design, do not revisit).

## Functional requirements
FR1. User can upload an image via a simple upload UI.
FR2. On upload, the backend creates a "scene" record and returns an id
     and initial status ("processing").
FR3. The ai-service computes a depth map for the uploaded image using
     Depth-Anything V2 Small, running on CPU.
FR4. The frontend polls scene status until it becomes "ready", then loads
     the original image + depth map into the 3D viewer.
FR5. The 3D viewer displaces a mesh (or uses layered parallax planes)
     based on the depth map, creating a walkable pseudo-3D effect.
FR6. The user can move through the scene with WASD and look around with
     the mouse (pointer-lock), consistent with warehouse-3d's controls.

## Non-functional requirements
NFR1. No authentication, no persistent user accounts.
NFR2. Depth inference runs on CPU only — must not contend with the local
      LLM implementer for GPU VRAM.
NFR3. The ai-service lazy-loads the depth model on first real inference
      request and keeps it cached in memory afterward (not reloaded per
      request, not loaded eagerly at startup).
NFR4. The system must handle the "first request after ai-service startup
      is slower" case gracefully (status polling, not a blocking/timeout
      request).
NFR5. Local storage only — images and depth maps stored on local disk,
      no cloud/object storage dependency.

## Acceptance criteria
AC1. Uploading an image returns a scene id and "processing" status.
AC2. Polling the scene eventually returns "ready" with valid image and
     depth map URLs.
AC3. The 3D viewer loads and renders a walkable scene from that data.
AC4. WASD + mouse look actually moves the camera through the scene.
AC5. Depth inference is confirmed running on CPU (verify via process/
     resource monitoring, not GPU).
AC6. Re-uploading a second image after the first does not reload the
     depth model (confirm via timing — second inference is faster,
     no model-load delay).
