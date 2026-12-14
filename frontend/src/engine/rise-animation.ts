/**
 * Rise animation — walls grow from flat footprint to full height.
 *
 * Each mesh starts at scale.z = 0.001 and animates to 1.0 with
 * cubic-out easing. Staggered delays create a wave effect.
 */

import * as THREE from "three";

export interface RiseAnimation {
  mesh: THREE.Mesh;
  start: number;
  delay: number;
  duration: number;
}

export const RISE_DURATION_MS = 900;
export const STAGGER_MS = 28;

/** Create an animation list from meshes, sorted by spatial centrality. */
export function createRiseAnimations(
  meshes: THREE.Mesh[],
  center: { x: number; y: number },
  startTime: number,
): RiseAnimation[] {
  // Sort by distance to center (closest first = rises first)
  const sorted = [...meshes].sort((a, b) => {
    const aDist = Math.hypot(a.position.x - center.x, a.position.z - center.y);
    const bDist = Math.hypot(b.position.x - center.x, b.position.z - center.y);
    return aDist - bDist;
  });

  return sorted.map((mesh, i) => ({
    mesh,
    start: startTime,
    delay: i * STAGGER_MS,
    duration: RISE_DURATION_MS,
  }));
}

/** Tick all animations. Call once per frame. */
export function tickRiseAnimations(animations: RiseAnimation[]): void {
  const now = performance.now();
  for (const a of animations) {
    const t = Math.min(1, Math.max(0, (now - a.start - a.delay) / a.duration));
    const eased = 1 - Math.pow(1 - t, 3); // cubic-out
    // Keep tiny epsilon to avoid degenerate geometry
    a.mesh.scale.z = Math.max(0.001, eased);
  }
}

/** Check if all animations are complete. */
export function animationsComplete(animations: RiseAnimation[]): boolean {
  const now = performance.now();
  return animations.every(
    (a) => now - a.start - a.delay >= a.duration,
  );
}
