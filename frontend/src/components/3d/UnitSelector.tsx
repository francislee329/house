"use client";

import { extractRooms } from "@/engine/normalize-rooms";
import { FloorPlan } from "@/lib/api";

export default function UnitSelector({
  plans,
  selectedId,
  onChange,
  loading,
}: {
  plans: FloorPlan[];
  selectedId: number | null;
  onChange: (id: number) => void;
  loading?: boolean;
}) {
  const usable = plans.filter((p) => p.room_details);
  const selected = usable.find((p) => p.id === selectedId);

  return (
    <div className="flex flex-wrap gap-3 items-end">
      <label className="flex flex-col gap-1 text-xs text-white/50">
        單位
        <select
          className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white min-w-56"
          value={selectedId ?? ""}
          disabled={loading || usable.length === 0}
          onChange={(e) => onChange(Number(e.target.value))}
        >
          {usable.length === 0 && <option value="">沒有 room_details</option>}
          {usable.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.block}/{plan.flat} · {plan.overall_orientation || "?"} ·{" "}
              {extractRooms(plan.room_details).length} 房
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <p className="text-xs text-white/50 pb-2">
          {selected.bedroom_category || "單位"} · 坐向 {selected.overall_orientation || "unknown"}
        </p>
      )}
    </div>
  );
}
