import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assessLayoutConfidence } from "./confidence";
import { assembleLayout } from "./layout-assembler";
import { normalizeRooms } from "./normalize-rooms";
import { KAIHUI_1E_ROOMS } from "./fixtures/kaihui-1e";
import type { UnitLayout } from "./types";

describe("assessLayoutConfidence", () => {
  it("gives 100 for a clean layout", () => {
    const layout = assembleLayout({
      rooms: [
        { name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 },
        { name: "睡房", position: "top", width_mm: 3000, length_mm: 2500 },
      ],
    });
    const result = assessLayoutConfidence(layout);
    assert.equal(result.score, 100);
    assert.equal(result.canProceedTo3D, true);
    assert.equal(result.issues.length, 0);
  });

  it("deducts points for missing dimensions", () => {
    const layout = assembleLayout({
      rooms: [{ name: "客飯廳", position: "bottom", width_mm: null, length_mm: null }],
    });
    const result = assessLayoutConfidence(layout);
    assert.ok(result.score < 100);
    assert.ok(result.issues.some((i) => i.includes("缺少尺寸")));
  });

  it("deducts points for overlaps", () => {
    // Manually create overlapping rooms
    const layout: UnitLayout = {
      rooms: [
        { id: "a", name: "A", type: "bedroom", x: 0, y: 0, w: 3000, h: 2500, window_side: null, window_facing: null, has_window: false, flipped: false, missing_dimensions: false },
        { id: "b", name: "B", type: "bedroom", x: 1000, y: 0, w: 3000, h: 2500, window_side: null, window_facing: null, has_window: false, flipped: false, missing_dimensions: false },
      ],
      walls: [],
      openings: [],
      bounds: { x: 0, y: 0, w: 4000, h: 2500 },
      diagnostics: [],
      entrance: { x: 2000, y: 2500 },
    };
    const result = assessLayoutConfidence(layout);
    assert.ok(result.score < 100);
    assert.ok(result.issues.some((i) => i.includes("重疊")));
  });

  it("blocks 3D when score < 80", () => {
    const layout: UnitLayout = {
      rooms: [
        { id: "a", name: "A", type: "bedroom", x: 0, y: 0, w: 3000, h: 2500, window_side: null, window_facing: null, has_window: false, flipped: false, missing_dimensions: true },
        { id: "b", name: "B", type: "bedroom", x: 1000, y: 0, w: 3000, h: 2500, window_side: null, window_facing: null, has_window: false, flipped: false, missing_dimensions: true },
        { id: "c", name: "C", type: "bedroom", x: 2000, y: 0, w: 3000, h: 2500, window_side: null, window_facing: null, has_window: false, flipped: false, missing_dimensions: true },
      ],
      walls: [],
      openings: [],
      bounds: { x: 0, y: 0, w: 5000, h: 2500 },
      diagnostics: [],
      entrance: { x: 2500, y: 2500 },
    };
    const result = assessLayoutConfidence(layout);
    assert.equal(result.canProceedTo3D, false);
    assert.ok(result.score < 80);
  });

  it("passes for empty layout (no rooms = no issues)", () => {
    const layout: UnitLayout = {
      rooms: [],
      walls: [],
      openings: [],
      bounds: { x: 0, y: 0, w: 0, h: 0 },
      diagnostics: [],
      entrance: { x: 0, y: 0 },
    };
    const result = assessLayoutConfidence(layout);
    assert.equal(result.score, 100);
    assert.equal(result.canProceedTo3D, true);
  });

  it("deducts for heuristic violations when rawRooms provided", () => {
    const layout = assembleLayout({
      rooms: [{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }],
    });
    const rawRooms = normalizeRooms([
      { name: "客飯廳", type: "living_dining", position: "bottom", width_mm: 200, length_mm: 200 }, // too small
    ]);
    const result = assessLayoutConfidence(layout, rawRooms);
    assert.ok(result.score < 100, `score ${result.score} should be < 100 with heuristic violations`);
    assert.ok(result.issues.some((i) => i.includes("sqft")), "should include heuristic issue message");
  });

  it("ignores heuristic checks when rawRooms not provided", () => {
    const layout = assembleLayout({
      rooms: [{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }],
    });
    const result = assessLayoutConfidence(layout);
    // No heuristic violations because rawRooms not provided
    assert.equal(result.score, 100);
  });
});
