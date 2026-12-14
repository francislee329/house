import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleLayout } from "./layout-assembler";
import { buildScene, getSceneBoundingBox, getSceneCenter } from "./scene-builder";
import { KAIHUI_1E_ROOMS } from "./fixtures/kaihui-1e";

describe("buildScene — 嘉匯 1/E", () => {
  const layout = assembleLayout({ rooms: KAIHUI_1E_ROOMS, overall_orientation: "S" });
  const scene = buildScene(layout);

  it("creates a group with all room floors", () => {
    assert.ok(scene.group);
    assert.equal(scene.roomMeshes.size, 6);
  });

  it("creates a wall mesh", () => {
    assert.ok(scene.wallMesh);
    assert.ok(scene.wallMesh.geometry);
  });

  it("creates opening meshes for windows and doors", () => {
    assert.ok(scene.openingMeshes.length > 0);
    const windowMeshes = scene.openingMeshes.filter((m) => m.name.includes("window"));
    assert.ok(windowMeshes.length > 0, "should have window meshes");
  });

  it("positions floors in mm-to-meters converted coordinates", () => {
    const living = scene.roomMeshes.get(layout.rooms.find((r) => r.type === "living_dining")!.id)!;
    assert.ok(living);
    const pos = living.position;
    // Living room at x=0, y=0 in mm → should be near origin in meters
    assert.ok(Math.abs(pos.x) < 10, `living x should be near origin, got ${pos.x}`);
  });
});

describe("getSceneCenter", () => {
  it("returns center point of layout", () => {
    const layout = assembleLayout({ rooms: KAIHUI_1E_ROOMS, overall_orientation: "S" });
    const center = getSceneCenter(layout);
    assert.ok(center.x > 0);
    assert.ok(center.y > 0);
    assert.ok(center.z > 0);
  });
});

describe("getSceneBoundingBox", () => {
  it("returns valid bounding box", () => {
    const layout = assembleLayout({ rooms: KAIHUI_1E_ROOMS, overall_orientation: "S" });
    const box = getSceneBoundingBox(layout);
    assert.ok(box.min.x < box.max.x);
    assert.ok(box.min.y < box.max.y);
    assert.ok(box.min.z < box.max.z);
  });
});
