import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Merge multiple wall BoxGeometry segments into a single BufferGeometry.
 * Overlapping vertices at seams (corners, T-junctions) are merged
 * to prevent visual gaps and lighting artifacts.
 *
 * @param segments - Array of BoxGeometry wall segments (already positioned)
 * @param tolerance - Vertex merge tolerance in world units (default 0.5mm)
 * @returns Merged BufferGeometry with computed normals
 */
export function weldWallSegments(
  segments: THREE.BoxGeometry[],
  tolerance = 0.5
): THREE.BufferGeometry {
  if (segments.length === 0) {
    return new THREE.BufferGeometry();
  }
  if (segments.length === 1) {
    const geo = segments[0].clone();
    geo.computeVertexNormals();
    return geo;
  }

  const merged = mergeGeometries(segments);
  mergeVertices(merged, tolerance);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Convert wall segments from layout (mm) to Three.js geometry (meters).
 * Each WallSegment becomes a BoxGeometry positioned in world space.
 */
export function createWallGeometry(
  x1: number, y1: number, x2: number, y2: number,
  height = 2.8,
  thickness = 0.1
): THREE.BoxGeometry {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);

  if (length < 0.001) {
    return new THREE.BoxGeometry(thickness, height, thickness);
  }

  const geometry = new THREE.BoxGeometry(length / 1000, height, thickness);
  const cx = ((x1 + x2) / 2) / 1000;
  const cy = height / 2;
  const cz = ((y1 + y2) / 2) / 1000;

  geometry.translate(cx, cy, cz);

  // Rotate to align with wall direction
  const angle = Math.atan2(dy, dx);
  geometry.rotateY(-angle);

  return geometry;
}
