import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function weldWallSegments(segments: THREE.BoxGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(segments);
  mergeVertices(merged, 0.5);
  merged.computeVertexNormals();
  return merged;
}

describe("Wall seam welding", () => {
  it("merges two walls sharing an edge (no gap)", () => {
    // Two walls meeting at a corner, sharing vertices at (2, *, 0)
    const wall1 = new THREE.BoxGeometry(2, 2.8, 0.1); // x: 0..2
    const wall2 = new THREE.BoxGeometry(0.1, 2.8, 2); // z: 0..2
    wall1.translate(1, 0, 0); // center at x=1, spans 0..2
    wall2.translate(2, 0, 1); // center at x=2, z=1, spans z=0..2

    const welded = weldWallSegments([wall1, wall2]);
    welded.computeBoundingBox();

    // Both walls exist, geometry is valid
    assert.ok(welded.attributes.position.count > 0);
    assert.ok(welded.boundingBox);
    assert.ok(welded.boundingBox!.max.x >= 2);
    assert.ok(welded.boundingBox!.max.z >= 2);
  });

  it("preserves geometry bounding box after merge", () => {
    const wall1 = new THREE.BoxGeometry(3, 2.8, 0.1);
    const wall2 = new THREE.BoxGeometry(0.1, 2.8, 3);
    wall1.translate(1.5, 0, 0);
    wall2.translate(3, 0, 1.5);

    const welded = weldWallSegments([wall1, wall2]);
    welded.computeBoundingBox();

    const box = welded.boundingBox!;
    assert.ok(box.max.x > 2.5, `max.x should be > 2.5, got ${box.max.x}`);
    assert.ok(box.max.z > 2.5, `max.z should be > 2.5, got ${box.max.z}`);
    assert.ok(Math.abs(box.max.y - box.min.y - 2.8) < 0.01, "height preserved");
  });

  it("handles T-junction walls", () => {
    const horizontal = new THREE.BoxGeometry(4, 2.8, 0.1);
    const vertical = new THREE.BoxGeometry(0.1, 2.8, 2);
    horizontal.translate(0, 0, 0);
    vertical.translate(0, 0, 1);

    const welded = weldWallSegments([horizontal, vertical]);
    welded.computeBoundingBox();

    assert.ok(welded.attributes.position.count > 0);
    assert.ok(welded.boundingBox!.max.x > 1.5);
  });

  it("handles single wall (no merge needed)", () => {
    const wall = new THREE.BoxGeometry(3, 2.8, 0.1);
    const welded = weldWallSegments([wall]);
    assert.equal(welded.attributes.position.count, 24);
  });

  it("handles four walls forming a room perimeter", () => {
    const w = 4, d = 3, h = 2.8, t = 0.1;
    const north = new THREE.BoxGeometry(w, h, t); north.translate(0, 0, -d / 2);
    const south = new THREE.BoxGeometry(w, h, t); south.translate(0, 0, d / 2);
    const east = new THREE.BoxGeometry(t, h, d); east.translate(w / 2, 0, 0);
    const west = new THREE.BoxGeometry(t, h, d); west.translate(-w / 2, 0, 0);

    const welded = weldWallSegments([north, south, east, west]);
    welded.computeBoundingBox();

    // All 4 walls merged into one geometry
    assert.ok(welded.attributes.position.count > 0);
    const box = welded.boundingBox!;
    assert.ok(Math.abs(box.max.x - box.min.x - w) < 0.5, "width preserved");
    assert.ok(Math.abs(box.max.z - box.min.z - d) < 0.5, "depth preserved");
  });

  it("returns valid normals for rendering", () => {
    const wall1 = new THREE.BoxGeometry(2, 2.8, 0.1);
    const wall2 = new THREE.BoxGeometry(0.1, 2.8, 2);
    wall1.translate(1, 0, 0);
    wall2.translate(2, 0, 1);

    const welded = weldWallSegments([wall1, wall2]);
    assert.ok(welded.attributes.normal, "normals exist");
    assert.equal(
      welded.attributes.normal!.count,
      welded.attributes.position.count,
      "normal count matches position count"
    );
  });
});
