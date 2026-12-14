import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KAIHUI_1E_ROOMS } from "./fixtures/kaihui-1e";
import { normalizeRooms } from "./normalize-rooms";
import { validateRoomData } from "./heuristic-validator";

describe("heuristicValidator", () => {
  it("passes for a clean layout (嘉匯 1/E)", () => {
    const rooms = normalizeRooms(KAIHUI_1E_ROOMS);
    const result = validateRoomData(rooms);
    assert.equal(result.violations.length, 0);
    assert.ok(result.score >= 90, `score ${result.score} should be >= 90`);
  });

  it("detects kitchen larger than living room", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 2000, length_mm: 2000 },
      { name: "廚房", type: "kitchen", position: "top_right", width_mm: 4000, length_mm: 4000 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "kitchen_larger_than_living");
    assert.ok(v, "should detect kitchen larger than living");
  });

  it("detects room too small", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 300, length_mm: 300 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "room_too_small");
    assert.ok(v, "should detect room too small");
  });

  it("detects extreme aspect ratio", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 1000, length_mm: 8000 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "extreme_aspect_ratio");
    assert.ok(v, "should detect extreme aspect ratio");
  });

  it("detects living room not on facade", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "top", width_mm: 3000, length_mm: 4000 },
    ]);
    const result = validateRoomData(rooms);
    const v = result.violations.find((v) => v.code === "living_not_on_facade");
    assert.ok(v, "should detect living not on facade");
  });

  it("deducts more for errors than warnings", () => {
    const rooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 300, length_mm: 300 }, // error: too small
      { name: "廚房", type: "kitchen", position: "top_right", width_mm: 4000, length_mm: 4000 }, // error: larger than living
    ]);
    const result = validateRoomData(rooms);
    const errors = result.violations.filter((v) => v.severity === "error");
    assert.ok(errors.length >= 2, "should have at least 2 errors");
    assert.ok(result.score <= 70, `score ${result.score} should be <= 70 with multiple errors`);
  });
});
