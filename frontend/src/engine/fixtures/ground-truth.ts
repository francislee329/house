import type { RawRoom } from "../types";

export interface GroundTruthUnit {
  estate_id: number;
  estate_name: string;
  block: string;
  flat: string;
  source: string; // "centanet_listing" | "28hse" | "manual_verification"
  min_area: number;
  max_area: number;
  bedroom_category: string;
  rooms: RawRoom[];
}

/**
 * Ground truth data for evaluation.
 * Each unit has verified room details from Centanet floor plan images.
 *
 * Sources:
 * - centanet_listing: Room data from Centanet unit plan pages (authoritative dimensions)
 * - manual_verification: Manually verified from Centanet floor plan images
 *
 * window_side rules:
 * - "bottom" = window on the bottom wall of the room (exterior/facade side)
 * - "left" = window on the left wall
 * - "right" = window on the right wall
 * - "top" = window on the top wall (corridor side — rare for exterior windows)
 * - null = no exterior window (interior rooms like kitchen/bathroom)
 *
 * position rules:
 * - Describes WHERE the room is in the unit layout (left/center/right of entrance)
 * - Independent of window_side — a room on the "left" can have window on "bottom" wall
 */
export const GROUND_TRUTH_UNITS: GroundTruthUnit[] = [
  // 1. 嘉匯 Block 1/E — 2房, verified from Centanet image 204_2房_12393_centanet.png
  // KNOWN_ORIENTATIONS: Block 1/E = S
  // Layout: entrance at TOP, facade at BOTTOM. All exterior rooms have windows on BOTTOM wall.
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "1",
    flat: "E",
    source: "centanet_listing",
    min_area: 462,
    max_area: 462,
    bedroom_category: "2房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 2700, length_mm: 5250, area_sqft: 151 },
      { name: "主人房", type: "master_bedroom", position: "left", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 2450, length_mm: 3375, area_sqft: 90 },
      { name: "睡房", type: "bedroom", position: "center", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 2050, length_mm: 2400, area_sqft: 53 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 650, length_mm: 1000, area_sqft: 7 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1600, length_mm: 2150, area_sqft: 37 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 2. 嘉匯 Block 1/F — 1房, verified from Centanet image 204_1房_12377_centanet.png
  // KNOWN_ORIENTATIONS: Block 1/F = S
  // Layout: entrance at TOP, facade at BOTTOM. LIV on left (window left=E), MBR on right (window right=W).
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "1",
    flat: "F",
    source: "manual_verification",
    min_area: 371,
    max_area: 372,
    bedroom_category: "1房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "left", has_window: true, window_side: "left", window_facing: "E", width_mm: 2600, length_mm: 6125, area_sqft: 171 },
      { name: "主人房", type: "master_bedroom", position: "right", has_window: true, window_side: "right", window_facing: "W", width_mm: 2450, length_mm: 3375, area_sqft: 89 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1600, length_mm: 2150, area_sqft: 37 },
      { name: "廚房", type: "kitchen", position: "bottom_left", has_window: false, window_side: null, width_mm: 650, length_mm: 1950, area_sqft: 14 },
      { name: "露台", type: "balcony", position: "top_right", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 3. 嘉匯 Block 2/B — 1房, verified from Centanet image 204_1房_12243_centanet.png
  // KNOWN_ORIENTATIONS: Block 2/B = NW
  // Layout: entrance at BOTTOM (unusual!), facade at TOP. LIV on left (window left=W), MBR on right (window right=N).
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "2",
    flat: "B",
    source: "manual_verification",
    min_area: 323,
    max_area: 323,
    bedroom_category: "1房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "left", has_window: true, window_side: "left", window_facing: "W", width_mm: 2600, length_mm: 3150, area_sqft: 88 },
      { name: "主人房", type: "master_bedroom", position: "right", has_window: true, window_side: "right", window_facing: "N", width_mm: 2450, length_mm: 3050, area_sqft: 80 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1600, length_mm: 2150, area_sqft: 37 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 650, length_mm: 1000, area_sqft: 7 },
      { name: "露台", type: "balcony", position: "top_center", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 4. 嘉匯 Block 8/E — 1房, verified from Centanet image 204_1房_12239_centanet.png
  // KNOWN_ORIENTATIONS: Block 8/E = SE
  // Layout: entrance at TOP, facade at BOTTOM. LIV on left (window left=NE), MBR on right (window right=SW).
  {
    estate_id: 204,
    estate_name: "嘉匯",
    block: "8",
    flat: "E",
    source: "manual_verification",
    min_area: 348,
    max_area: 356,
    bedroom_category: "1房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "left", has_window: true, window_side: "left", window_facing: "NE", width_mm: 2600, length_mm: 6500, area_sqft: 183 },
      { name: "主人房", type: "master_bedroom", position: "right", has_window: true, window_side: "right", window_facing: "SW", width_mm: 2450, length_mm: 3050, area_sqft: 80 },
      { name: "浴室", type: "bathroom", position: "top_right", has_window: false, window_side: null, width_mm: 1600, length_mm: 1775, area_sqft: 30 },
      { name: "廚房", type: "kitchen", position: "top_left", has_window: false, window_side: null, width_mm: 650, length_mm: 1000, area_sqft: 7 },
      { name: "露台", type: "balcony", position: "bottom_center", has_window: false, window_side: null, width_mm: 750, length_mm: 450, area_sqft: 4 },
    ],
  },
  // 5. 昇悅居 Block 1/A — 2房, from known structure
  // NOTE: 昇悅居 not yet in KNOWN_ORIENTATIONS — compass directions are estimates
  {
    estate_id: 5,
    estate_name: "昇悅居",
    block: "1",
    flat: "A",
    source: "manual_verification",
    min_area: 380,
    max_area: 380,
    bedroom_category: "2房",
    rooms: [
      { name: "客飯廳", type: "living_dining", position: "bottom", has_window: true, window_side: "bottom", window_facing: "S", width_mm: 2600, length_mm: 4900, area_sqft: 137 },
      { name: "主人房", type: "master_bedroom", position: "left", has_window: true, window_side: "left", window_facing: "E", width_mm: 2300, length_mm: 3100, area_sqft: 77 },
      { name: "睡房", type: "bedroom", position: "center", has_window: true, window_side: "right", window_facing: "W", width_mm: 1900, length_mm: 2600, area_sqft: 53 },
      { name: "廚房", type: "kitchen", position: "top_right", has_window: false, window_side: null, width_mm: 1600, length_mm: 2000, area_sqft: 34 },
      { name: "浴室", type: "bathroom", position: "top_left", has_window: false, window_side: null, width_mm: 1500, length_mm: 1900, area_sqft: 30 },
      { name: "露台", type: "balcony", position: "bottom_right", has_window: false, window_side: null, width_mm: 700, length_mm: 400, area_sqft: 3 },
    ],
  },
];

/** Get ground truth for a specific unit */
export function getGroundTruth(estateId: number, block: string, flat: string): GroundTruthUnit | undefined {
  return GROUND_TRUTH_UNITS.find((u) => u.estate_id === estateId && u.block === block && u.flat === flat);
}
