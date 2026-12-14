import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { autoFurnish } from "./auto-furnisher";
import { assembleLayout } from "./layout-assembler";
import { KAIHUI_1E_ROOMS } from "./fixtures/kaihui-1e";

describe("autoFurnish", () => {
  const layout = assembleLayout({ rooms: KAIHUI_1E_ROOMS, overall_orientation: "S" });
  const result = autoFurnish(layout);

  it("places furniture in rooms with rules", () => {
    assert.ok(result.length > 0, "should place at least some furniture");
  });

  it("places a bed in master bedroom", () => {
    const masterBed = layout.rooms.find((r) => r.type === "master_bedroom");
    if (masterBed) {
      const bed = result.find((r) => r.roomId === masterBed.id && r.def.category === "bed");
      assert.ok(bed, "should place a bed in master bedroom");
    }
  });

  it("places sofa in living room", () => {
    const living = layout.rooms.find((r) => r.type === "living_dining");
    if (living) {
      const sofa = result.find((r) => r.roomId === living.id && r.def.category === "sofa");
      assert.ok(sofa, "should place a sofa in living room");
    }
  });

  it("does not place furniture in kitchen or bathroom", () => {
    const kitchen = layout.rooms.find((r) => r.type === "kitchen");
    const bathroom = layout.rooms.find((r) => r.type === "bathroom");

    if (kitchen) {
      const kitchenFurniture = result.filter((r) => r.roomId === kitchen.id);
      assert.equal(kitchenFurniture.length, 0, "should not place furniture in kitchen");
    }

    if (bathroom) {
      const bathroomFurniture = result.filter((r) => r.roomId === bathroom.id);
      assert.equal(bathroomFurniture.length, 0, "should not place furniture in bathroom");
    }
  });

  it("places furniture within room bounds", () => {
    for (const item of result) {
      const room = layout.rooms.find((r) => r.id === item.roomId);
      if (room) {
        assert.ok(
          item.x >= room.x && item.x + item.def.width <= room.x + room.w,
          `${item.def.name_zh} x=${item.x} should be within room ${room.name} bounds`
        );
        assert.ok(
          item.y >= room.y && item.y + item.def.depth <= room.y + room.h,
          `${item.def.name_zh} y=${item.y} should be within room ${room.name} bounds`
        );
      }
    }
  });
});
