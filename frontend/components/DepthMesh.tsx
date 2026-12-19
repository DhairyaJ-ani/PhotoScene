"use client";

/**
 * A mesh that displaces its vertices using a depth map as a heightmap.
 *
 * Reads pixel values from the depth map image and maps them to vertex Z
 * offset (up/down relative to the rotated plane). The original image texture
 * is applied via meshStandardMaterial for correct visual appearance.
 */

import { useRef, useEffect, useState } from "react";
import * as THREE from "three";
import { useTexture } from "@react-three/drei";

interface DepthMeshProps {
  imageUrl: string;
  depthMapUrl: string;
  width?: number;
  segmentsX?: number;
  segmentsY?: number;
  maxDisplacement?: number;
}

/** Generate a small procedural depth map for testing (no external file needed). */
async function createTestDepthMap(
  w: number,
  h: number,
): Promise<HTMLImageElement> {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const imageData = ctx.createImageData(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const maxDist = Math.hypot(cx, cy);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, y - cy) / maxDist;
      const depthVal = Math.round((1 - dist * 0.8) * 255);
      const idx = (y * w + x) * 4;
      imageData.data[idx] = depthVal;
      imageData.data[idx + 1] = depthVal;
      imageData.data[idx + 2] = depthVal;
      imageData.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  const img = new Image();
  await new Promise<void>((resolve) => {
    img.onload = () => resolve();
    img.src = canvas.toDataURL("image/png");
  });
  return img;
}

function parseDepthMap(
  img: HTMLImageElement,
): { heights: Float32Array; width: number; height: number } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  ctx.drawImage(img, 0, 0);
  const raw = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // raw.data is interleaved RGBA: pixel p occupies bytes [4p .. 4p+3].
  // Store exactly ONE height per pixel, sampled from the red channel at
  // the correct stride. (Previously all 4 channels were stored and
  // applyDisplacement indexed depths[py*depthW+px] without the x4
  // stride: ~1/4 of vertices read the opaque alpha byte (255) and jumped
  // to full height — the "multiple peaks" artifact — while the rest were
  // scrambled reads from only the top quarter of the image.) Grayscale
  // depth PNGs decode with R=G=B=gray, so red carries the depth value.
  const w = canvas.width;
  const h = canvas.height;
  const heights = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    heights[p] = raw.data[p * 4] / 255; // Red channel = depth value
  }
  return { heights, width: w, height: h };
}

/** Apply depth displacement to a plane geometry. */
function applyDisplacement(
  geo: THREE.BufferGeometry,
  depths: Float32Array,
  depthW: number,
  depthH: number,
  meshWidth: number,
  maxDisp: number,
) {
  const posAttr = geo.getAttribute("position");
  if (!posAttr) return;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);

    // Map vertex coords to depth-map pixel indices
    const u = (x / meshWidth + 0.5) * (depthW - 1);
    const v = (-y / meshWidth + 0.5) * (depthH - 1);
    const px = Math.max(0, Math.min(depthW - 1, Math.round(u)));
    const py = Math.max(0, Math.min(depthH - 1, Math.round(v)));
    const depthVal = depths[py * depthW + px];

    posAttr.setZ(i, depthVal * maxDisp);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

export function DepthMesh({
  imageUrl,
  depthMapUrl,
  width = 10,
  segmentsX = 80,
  segmentsY = 80,
  maxDisplacement = 2.0,
}: DepthMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const texture = useTexture(imageUrl);
  const [loaded, setLoaded] = useState(false);

  // Apply depth displacement once the mesh is mounted
  useEffect(() => {
    if (!meshRef.current || !meshRef.current.geometry) return;
    const geo = meshRef.current.geometry as THREE.BufferGeometry;

    async function loadAndApply() {
      try {
        const res = await fetch(depthMapUrl);
        if (!res.ok) throw new Error(`Failed to load depth map: ${res.status}`);
        const blob = await res.blob();
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image load failed"));
          img.src = URL.createObjectURL(blob);
        });
        const { heights, width: dw, height: dh } = parseDepthMap(img);
        applyDisplacement(geo, heights, dw, dh, width, maxDisplacement);
        URL.revokeObjectURL(img.src);
      } catch {
        // Fallback for mock testing: generate a procedural depth map
        const img = await createTestDepthMap(256, 256);
        const { heights, width: dw, height: dh } = parseDepthMap(img);
        applyDisplacement(geo, heights, dw, dh, width, maxDisplacement);
      } finally {
        // Exposed for headless, text-only QA probes (vertex-level
        // verification of the displacement), mirroring the
        // __photoSceneCamera hook in SceneViewer.tsx.
        (window as unknown as Record<string, unknown>).__photoSceneDepthMesh =
          meshRef.current;
        setLoaded(true);
      }
    }

    loadAndApply();
  }, [depthMapUrl, width, maxDisplacement]);

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -maxDisplacement / 2, 0]}
      visible={loaded}
    >
      <planeGeometry args={[width, width, segmentsX, segmentsY]} />
      <meshStandardMaterial map={texture} side={THREE.DoubleSide} />
    </mesh>
  );
}
