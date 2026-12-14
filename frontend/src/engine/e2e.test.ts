import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GROUND_TRUTH_UNITS } from "./fixtures/ground-truth";
import { normalizeRooms } from "./normalize-rooms";
import { assembleLayout, layoutHasErrors } from "./layout-assembler";
import { validateRoomData } from "./heuristic-validator";
import { assessLayoutConfidence } from "./confidence";

describe("e2e — full pipeline per unit", () => {
  for (const unit of GROUND_TRUTH_UNITS) {
    const label = `${unit.estate_name} ${unit.block}/${unit.flat}`;

    it(`${label}: normalize → validate → assemble → confidence`, () => {
      // Step 1: Normalize
      const rooms = normalizeRooms(unit.rooms);
      assert.ok(rooms.length > 0, `${label}: rooms normalized`);

      // Step 2: Heuristic validation
      const heuristic = validateRoomData(rooms);
      assert.ok(heuristic.score >= 70, `${label}: heuristic score ${heuristic.score} < 70`);

      // Step 3: Layout assembly
      const layout = assembleLayout({ rooms: unit.rooms, overall_orientation: unit.rooms[0]?.window_facing ?? null });
      assert.ok(layout.rooms.length > 0, `${label}: layout assembled`);
      assert.equal(layoutHasErrors(layout), false, `${label}: no layout errors`);

      // Step 4: Confidence scoring
      const confidence = assessLayoutConfidence(layout, rooms);
      assert.ok(confidence.score >= 60, `${label}: confidence score ${confidence.score} < 60`);
      assert.equal(confidence.canProceedTo3D, true, `${label}: can proceed to 3D`);
    });
  }
});