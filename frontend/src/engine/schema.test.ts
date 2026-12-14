import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateRoomDetails, validateSingleRoom } from "./schema";

describe("validateRoomDetails", () => {
  it("validates a clean array of rooms", () => {
    const rooms = [
      { name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 },
      { name: "睡房", position: "top", width_mm: 3000, length_mm: 2500 },
    ];
    const result = validateRoomDetails(rooms);
    assert.equal(result.length, 2);
    assert.equal(result[0].name, "客飯廳");
  });

  it("validates wrapped { rooms: [...] } payload", () => {
    const payload = {
      rooms: [{ name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 }],
    };
    const result = validateRoomDetails(payload);
    assert.equal(result.length, 1);
  });

  it("throws on invalid data", () => {
    assert.throws(() => {
      validateRoomDetails({ invalid: "data" });
    }, /Invalid room_details/);
  });

  it("throws on empty name", () => {
    assert.throws(() => {
      validateRoomDetails([{ name: "" }]);
    }, /Invalid room_details/);
  });

  it("accepts string dimensions", () => {
    const rooms = [{ name: "睡房", width_mm: "2700", length_mm: "3000" }];
    const result = validateRoomDetails(rooms);
    assert.equal(result.length, 1);
  });

  it("accepts null dimensions", () => {
    const rooms = [{ name: "睡房", width_mm: null, length_mm: null }];
    const result = validateRoomDetails(rooms);
    assert.equal(result.length, 1);
  });
});

describe("validateSingleRoom", () => {
  it("returns valid for a good room", () => {
    const room = { name: "客飯廳", position: "bottom", width_mm: 5000, length_mm: 3000 };
    const result = validateSingleRoom(room);
    assert.equal(result.valid, true);
    assert.equal(result.errors.length, 0);
  });

  it("returns errors for empty name", () => {
    const room = { name: "", position: "bottom" };
    const result = validateSingleRoom(room);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("name")));
  });

  it("returns warnings for invalid dimensions", () => {
    const room = { name: "客飯廳", width_mm: -1000 };
    const result = validateSingleRoom(room);
    assert.equal(result.valid, true);
    assert.ok(result.warnings.some((w) => w.includes("Invalid width_mm")));
  });

  it("returns errors for missing name", () => {
    const room = { position: "bottom" };
    const result = validateSingleRoom(room);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("name")));
  });
});
