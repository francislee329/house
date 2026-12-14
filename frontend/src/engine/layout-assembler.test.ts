import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aabbOverlap } from "./collision";
import { KAIHUI_1E_ROOMS, KAIHUI_1E_WRAPPED } from "./fixtures/kaihui-1e";
import { assembleLayout, layoutHasErrors } from "./layout-assembler";
import { extractRooms, normalizeRooms } from "./normalize-rooms";

describe("normalizeRooms", () => {
  it("unwraps { rooms: [] } payloads from the database", () => {
    const rooms = extractRooms(KAIHUI_1E_WRAPPED);
    assert.equal(rooms.length, 6);
  });

  it("parses JSON strings and infers types from Chinese names", () => {
    const rooms = normalizeRooms(JSON.stringify([{ name: "客廳", width_mm: "2700", length_mm: 5250 }]));
    assert.equal(rooms[0].type, "living_dining");
    assert.equal(rooms[0].width_mm, 2700);
    assert.equal(rooms[0].missing_dimensions, false);
  });

  it("flags missing dimensions instead of crashing", () => {
    const rooms = normalizeRooms([{ name: "睡房", type: "bedroom", position: "center" }]);
    assert.equal(rooms[0].missing_dimensions, true);
  });
});

describe("assembleLayout — 嘉匯 1/E", () => {
  const layout = assembleLayout({ rooms: KAIHUI_1E_ROOMS, overall_orientation: "S" });

  it("places every room including the balcony", () => {
    assert.equal(layout.rooms.length, 6);
    assert.deepEqual(
      layout.rooms.map((r) => r.name).sort(),
      ["主人房", "客飯廳", "睡房", "浴室", "廚房", "露台"].sort()
    );
  });

  it("puts living on the exterior band and wet rooms on the corridor band", () => {
    const living = layout.rooms.find((r) => r.type === "living_dining")!;
    const bath = layout.rooms.find((r) => r.type === "bathroom")!;
    const kitchen = layout.rooms.find((r) => r.type === "kitchen")!;
    const balcony = layout.rooms.find((r) => r.type === "balcony")!;
    assert.equal(living.y, 0);
    assert.ok(bath.y > living.y);
    assert.ok(kitchen.y > living.y);
    assert.ok(balcony.y < living.y);
  });

  it("does not overlap indoor rooms", () => {
    const indoor = layout.rooms.filter((r) => r.type !== "balcony");
    for (let i = 0; i < indoor.length; i++) {
      for (let j = i + 1; j < indoor.length; j++) {
        assert.equal(
          aabbOverlap(indoor[i], indoor[j]),
          false,
          `${indoor[i].name} overlaps ${indoor[j].name}`
        );
      }
    }
    assert.equal(layoutHasErrors(layout), false);
  });

  it("marks a south window on the living room bottom edge", () => {
    const living = layout.rooms.find((r) => r.type === "living_dining")!;
    const window = layout.openings.find((o) => o.kind === "window" && o.roomId === living.id);
    assert.ok(window);
    assert.equal(window!.y1, living.y);
    assert.equal(window!.y2, living.y);
  });

  it("places the entrance on the corridor (top) edge", () => {
    const entrance = layout.openings.find((o) => o.kind === "entrance");
    assert.ok(entrance);
    assert.equal(entrance!.y1, layout.bounds.y + layout.bounds.h);
  });

  it("orients facade rooms with the long side along X", () => {
    const living = layout.rooms.find((r) => r.type === "living_dining")!;
    assert.equal(living.w, 5775);
    assert.equal(living.h, 2700);
  });
});

describe("assembleLayout — conflict data", () => {
  it("handles two rooms both labeled 'bottom' without overlap", () => {
    const rooms = [
      { name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 },
      { name: "主人房", position: "bottom", width_mm: 3000, length_mm: 2500 },
    ];
    const layout = assembleLayout({ rooms });
    const r0 = layout.rooms.find((r) => r.name === "客飯廳")!;
    const r1 = layout.rooms.find((r) => r.name === "主人房")!;
    assert.ok(r0, "客飯廳 placed");
    assert.ok(r1, "主人房 placed");
    assert.equal(aabbOverlap(r0, r1), false, "no overlap between two bottom rooms");
  });

  it("handles missing dimensions gracefully with placeholder", () => {
    const rooms = [{ name: "客飯廳", position: "bottom", width_mm: null, length_mm: null }];
    const layout = assembleLayout({ rooms });
    assert.equal(layout.rooms.length, 1);
    const dimDiag = layout.diagnostics.find((d) => d.code === "missing_dimensions");
    assert.ok(dimDiag, "missing_dimensions diagnostic emitted");
  });

  it("handles negative dimensions as invalid", () => {
    const rooms = [{ name: "客飯廳", position: "bottom", width_mm: -1000, length_mm: 3000 }];
    const layout = assembleLayout({ rooms });
    // negative dims become null → missing_dimensions
    const dimDiag = layout.diagnostics.find((d) => d.code === "missing_dimensions");
    assert.ok(dimDiag, "negative dims treated as missing");
  });

  it("handles string dimensions ('2700') correctly", () => {
    const rooms = [{ name: "睡房", position: "center", width_mm: "2050", length_mm: "2400" }];
    const layout = assembleLayout({ rooms });
    const bedroom = layout.rooms.find((r) => r.name === "睡房")!;
    assert.ok(bedroom);
    assert.equal(bedroom.w, 2050);
    assert.equal(bedroom.h, 2400);
  });

  it("handles rooms with no position defaults to center band", () => {
    const rooms = [
      { name: "客飯廳", width_mm: 5000, length_mm: 3000 },
      { name: "睡房", width_mm: 3000, length_mm: 2500 },
    ];
    const layout = assembleLayout({ rooms });
    assert.equal(layout.rooms.length, 2);
    assert.equal(layoutHasErrors(layout), false);
  });

  it("handles wrapped { rooms: [...] } payload", () => {
    const payload = { rooms: [{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }] };
    const layout = assembleLayout({ rooms: payload });
    assert.equal(layout.rooms.length, 1);
  });

  it("handles JSON string payload", () => {
    const payload = JSON.stringify([{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }]);
    const layout = assembleLayout({ rooms: payload });
    assert.equal(layout.rooms.length, 1);
  });

  it("handles all rooms with same position (all mid)", () => {
    const rooms = [
      { name: "客飯廳", position: "mid", width_mm: 5000, length_mm: 3000 },
      { name: "主人房", position: "mid", width_mm: 3000, length_mm: 2500 },
      { name: "睡房", position: "mid", width_mm: 2500, length_mm: 2000 },
    ];
    const layout = assembleLayout({ rooms });
    assert.equal(layout.rooms.length, 3);
    const indoor = layout.rooms.filter((r) => r.type !== "balcony");
    for (let i = 0; i < indoor.length; i++) {
      for (let j = i + 1; j < indoor.length; j++) {
        assert.equal(aabbOverlap(indoor[i], indoor[j]), false, `no overlap: ${indoor[i].name} vs ${indoor[j].name}`);
      }
    }
  });
});

describe("assembleLayout — empty / bad data", () => {
  it("returns an empty diagnostic instead of throwing", () => {
    const layout = assembleLayout({ rooms: null });
    assert.equal(layout.rooms.length, 0);
    assert.equal(layout.diagnostics[0].code, "empty");
  });
});
