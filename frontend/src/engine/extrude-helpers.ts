/**
 * Extrusion helpers — build Three.js shapes from polygon data.
 *
 * Each polygon arrives as { outer: [[x,y],...], holes: [[[x,y],...],...] }
 * where x,y are in canvas pixels (image space, Y-down).
 */

import * as THREE from "three";

const MM_TO_M = 1 / 1000;

/** Build a THREE.Shape from outer ring + holes. */
export function buildShape(
  outer: [number, number][],
  holes: [number, number][][] = [],
  scale: number,
  cx: number,
  cy: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  outer.forEach(([x, y], i) => {
    const sx = (x - cx) * scale;
    const sy = (y - cy) * scale;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  });
  shape.closePath();

  for (const hole of holes) {
    const path = new THREE.Path();
    hole.forEach(([x, y], i) => {
      const sx = (x - cx) * scale;
      const sy = (y - cy) * scale;
      if (i === 0) path.moveTo(sx, sy);
      else path.lineTo(sx, sy);
    });
    path.closePath();
    shape.holes.push(path);
  }

  return shape;
}

/** Build an extruded mesh from a polygon. */
export function buildExtrudedMesh(
  polygon: { outer: [number, number][]; holes: [number, number][][] },
  scale: number,
  cx: number,
  cy: number,
  depth: number,
  material: THREE.Material,
  withEdges = false,
): THREE.Mesh {
  const shape = buildShape(polygon.outer, polygon.holes, scale, cx, cy);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 4,
  });
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Local Z (extrusion axis) becomes world Y (up).
  mesh.rotation.x = -Math.PI / 2;

  if (withEdges) {
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x1a1a1a,
      transparent: true,
      opacity: 0.78,
    });
    const edges = new THREE.EdgesGeometry(geom, 14);
    mesh.add(new THREE.LineSegments(edges, edgeMat));
  }

  return mesh;
}

/** Compute bounding box over all polygon rings. */
export function polygonsBBox(
  polygons: Record<string, { outer: [number, number][] }[]>,
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;

  for (const polys of Object.values(polygons)) {
    for (const p of polys) {
      for (const [x, y] of p.outer) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  return { minX, minY, maxX, maxY };
}

/** Compute centroid of a polygon's outer ring. */
export function polygonCentroid(
  poly: { outer: [number, number][] },
): [number, number] {
  let sx = 0, sy = 0;
  for (const [x, y] of poly.outer) {
    sx += x;
    sy += y;
  }
  const n = poly.outer.length;
  return [sx / n, sy / n];
}
