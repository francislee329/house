import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aabbOverlap } from "./collision";
import { GROUND_TRUTH_UNITS, getGroundTruth } from "./fixtures/ground-truth";
import { normalizeRooms } from "./normalize-rooms";
import { assembleLayout } from "./layout-assembler";
import { validateRoomData } from "./heuristic-validator";

describe("accuracy — ground truth validation", () => {
  it("has ground truth for 5 units", () => {
    assert.equal(GROUND_TRUTH_UNITS.length, 5);
  });

  it("嘉匯 1/E matches known fixture", () => {
    const gt = getGroundTruth(204, "1", "E");
    assert.ok(gt, "ground truth found for 1/E");
    assert.equal(gt.rooms.length, 6);
    const living = gt.rooms.find((r) => r.type === "living_dining")!;
    assert.equal(living.width_mm, 2700);
    assert.equal(living.length_mm, 5250);
  });

  it("each ground truth unit passes heuristic validation", () => {
    for (const unit of GROUND_TRUTH_UNITS) {
      const rooms = normalizeRooms(unit.rooms);
      const result = validateRoomData(rooms);
      assert.ok(result.score >= 80, `${unit.estate_name} ${unit.block}/${unit.flat}: heuristic score ${result.score} < 80`);
    }
  });

  it("each ground truth unit assembles without overlaps", () => {
    for (const unit of GROUND_TRUTH_UNITS) {
      const layout = assembleLayout({ rooms: unit.rooms });
      const indoor = layout.rooms.filter((r: any) => r.type !== "balcony");
      for (let i = 0; i < indoor.length; i++) {
        for (let j = i + 1; j < indoor.length; j++) {
          assert.equal(
            aabbOverlap(indoor[i], indoor[j]),
            false,
            `${unit.estate_name} ${unit.block}/${unit.flat}: ${indoor[i].name} overlaps ${indoor[j].name}`
          );
        }
      }
    }
  });

  it("dimension accuracy: computed area matches declared area within 20%", () => {
    for (const unit of GROUND_TRUTH_UNITS) {
      for (const room of unit.rooms) {
        if (room.width_mm == null || room.length_mm == null || room.area_sqft == null) continue;
        const w = room.width_mm as number;
        const l = room.length_mm as number;
        const computedSqft = (w * l) / (304.8 * 304.8);
        const declared = room.area_sqft as number;
        const error = Math.abs(computedSqft - declared) / declared;
        assert.ok(
          error < 0.2,
          `${unit.estate_name} ${unit.block}/${unit.flat} ${room.name}: computed ${computedSqft.toFixed(0)} sqft vs declared ${declared} sqft (${(error * 100).toFixed(0)}% error)`
        );
      }
    }
  });
});

describe("accuracy — heuristic detection", () => {
  it("detects impossible kitchen > living room", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 1500, length_mm: 2000 },
      { name: "廚房", type: "kitchen", position: "top_right", width_mm: 3000, length_mm: 3000 },
    ]);
    const result = validateRoomData(rooms);
    assert.ok(result.violations.some((v) => v.code === "kitchen_larger_than_living"));
  });

  it("detects bathroom > bedroom", () => {
    const rooms = normalizeRooms([
      { name: "浴室", type: "bathroom", position: "top_left", width_mm: 3000, length_mm: 3000 },
      { name: "主人房", type: "master_bedroom", position: "left", width_mm: 2000, length_mm: 2000 },
    ]);
    const result = validateRoomData(rooms);
    assert.ok(result.violations.some((v) => v.code === "bathroom_larger_than_bedroom"));
  });

  it("detects room too small (< 2 sqft)", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 200, length_mm: 200 },
    ]);
    const result = validateRoomData(rooms);
    assert.ok(result.violations.some((v) => v.code === "room_too_small"));
  });
});
