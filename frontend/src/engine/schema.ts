import { z } from "zod";

const RoomTypeSchema = z.enum([
  "living_dining",
  "master_bedroom",
  "bedroom",
  "kitchen",
  "bathroom",
  "balcony",
  "unknown",
]);

const PositionSchema = z.string().regex(
  /^(top|bottom|left|right|center|top_left|top_right|bottom_left|bottom_right|mid)$/,
  "Invalid position value"
);

export const RoomDetailSchema = z.object({
  name: z.string().min(1, "Room name required"),
  type: z.string().optional(),
  position: z.string().optional(),
  has_window: z.boolean().optional(),
  window_side: z.string().nullable().optional(),
  window_facing: z.string().nullable().optional(),
  width_mm: z.union([z.number(), z.string(), z.null()]).optional(),
  length_mm: z.union([z.number(), z.string(), z.null()]).optional(),
  area_sqft: z.union([z.number(), z.string(), z.null()]).optional(),
});

export const RoomDetailsSchema = z.union([
  z.array(RoomDetailSchema),
  z.object({ rooms: z.array(RoomDetailSchema) }),
]);

export type ValidatedRoomDetail = z.infer<typeof RoomDetailSchema>;

/**
 * Validate and normalize room_details payload.
 * Returns validated rooms or throws with specific error messages.
 */
export function validateRoomDetails(raw: unknown): ValidatedRoomDetail[] {
  const result = RoomDetailsSchema.safeParse(raw);

  if (!result.success) {
    const issues = result.error.issues.map((i) => {
      const path = i.path.join(".");
      return `${path}: ${i.message}`;
    });
    throw new Error(`Invalid room_details: ${issues.join("; ")}`);
  }

  return Array.isArray(result.data) ? result.data : result.data.rooms;
}

/**
 * Validate a single room detail with detailed error reporting.
 */
export function validateSingleRoom(room: unknown): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const result = RoomDetailSchema.safeParse(room);
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${issue.path.join(".")}: ${issue.message}`);
    }
  } else {
    const data = result.data;

    // Check for common issues
    if (!data.name || data.name.trim() === "") {
      warnings.push("Empty room name");
    }

    if (data.width_mm !== undefined && data.width_mm !== null) {
      const w = typeof data.width_mm === "string" ? Number(data.width_mm) : data.width_mm;
      if (isNaN(w) || w <= 0) {
        warnings.push(`Invalid width_mm: ${data.width_mm}`);
      }
    }

    if (data.length_mm !== undefined && data.length_mm !== null) {
      const l = typeof data.length_mm === "string" ? Number(data.length_mm) : data.length_mm;
      if (isNaN(l) || l <= 0) {
        warnings.push(`Invalid length_mm: ${data.length_mm}`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
