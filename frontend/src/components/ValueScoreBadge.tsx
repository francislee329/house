"use client";

import { scoreColor, scoreBg, scoreLabel, formatPrice, formatPricePerSqft, formatDirection, formatRoomWindows } from "@/lib/utils";

interface Props {
  score: number;
  showLabel?: boolean;
}

export function ValueScoreBadge({ score, showLabel = true }: Props) {
  const color = score >= 80 ? "text-emerald-400" : score >= 60 ? "text-amber-400" : "text-red-400";
  const bg = score >= 80 ? "bg-emerald-500/10 border-emerald-500/20" : score >= 60 ? "bg-amber-500/10 border-amber-500/20" : "bg-red-500/10 border-red-500/20";

  return (
    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-sm font-bold ${bg}`}>
      <span className={color}>{score.toFixed(1)}</span>
      {showLabel && <span className="text-xs text-white/50">{scoreLabel(score)}</span>}
    </div>
  );
}

interface BreakdownProps {
  breakdown: {
    price_vs_historical: number;
    price_vs_peers: number;
    rental_yield: number;
    location: number;
    building_condition: number;
    risk_penalty: number;
  };
}

export function ScoreBreakdownChart({ breakdown }: BreakdownProps) {
  const items = [
    { label: "低於歷史價", value: breakdown.price_vs_historical, color: "bg-slate-600" },
    { label: "低於同區", value: breakdown.price_vs_peers, color: "bg-stone-500" },
    { label: "回報率", value: breakdown.rental_yield, color: "bg-emerald-500" },
    { label: "地段", value: breakdown.location, color: "bg-amber-500" },
    { label: "樓齡", value: breakdown.building_condition, color: "bg-cyan-500" },
    { label: "風險", value: breakdown.risk_penalty, color: "bg-rose-500" },
  ];

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-3 text-sm">
          <span className="w-20 text-white/50 shrink-0">{item.label}</span>
          <div className="flex-1 h-1.5 bg-white/[0.04] rounded-full overflow-hidden">
            <div className={`h-full ${item.color} rounded-full transition-all`} style={{ width: `${item.value}%` }} />
          </div>
          <span className="w-10 text-right text-white/50">{item.value.toFixed(0)}</span>
        </div>
      ))}
    </div>
  );
}

interface ListingRowProps {
  listing: {
    id: number;
    estate_name?: string;
    phase: string;
    block: string;
    floor: string;
    flat: string;
    rooms: string;
    area_sqft: number;
    price: number;
    price_per_sqft: number;
    value_score: number;
    source?: string;
    listed_date?: string;
    overall_orientation?: string;
    room_windows?: string[] | { name: string; window_facing: string }[];
  };
  showEstate?: boolean;
  rank?: number;
  selected?: boolean;
  onSelect?: (id: number) => void;
}

export function ListingRow({ listing, showEstate = false, rank, selected, onSelect }: ListingRowProps) {
  const orientation = formatDirection(listing.overall_orientation || "unknown");
  const roomWindows = formatRoomWindows(listing.room_windows || []);

  return (
    <tr className={`border-b border-white/[0.03] hover:bg-white/[0.02] transition ${selected ? "bg-slate-500/[0.06]" : ""}`}>
      {rank !== undefined && (
        <td className="py-3 px-4 text-center">
          <span className={`text-sm font-bold ${rank <= 3 ? "text-amber-400" : "text-white/50"}`}>
            #{rank}
          </span>
        </td>
      )}
      {onSelect && (
        <td className="py-3 px-3">
          <div
            className={`w-4 h-4 rounded border-2 flex items-center justify-center cursor-pointer transition ${selected ? "bg-slate-600 border-slate-500" : "border-white/20"}`}
            onClick={() => onSelect(listing.id)}
          >
            {selected && (
              <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            )}
          </div>
        </td>
      )}
      <td className="py-3 px-4">
        {showEstate && listing.estate_name && (
          <span className="text-xs text-white/50 block">{listing.estate_name}</span>
        )}
        <span className="text-sm text-white/60">{listing.phase} {listing.block}</span>
      </td>
      <td className="py-3 px-4 text-sm text-white/50">{listing.floor} {listing.flat}室</td>
      <td className="py-3 px-4 text-sm text-white/50">{listing.rooms}</td>
      <td className="py-3 px-4 text-sm text-right text-white/60">{listing.area_sqft} 呎</td>
      <td className="py-3 px-4 text-sm text-right font-medium text-white/80">{formatPrice(listing.price)}</td>
      <td className="py-3 px-4 text-sm text-right text-white/55">{formatPricePerSqft(listing.price_per_sqft)}/呎</td>
      <td className="py-3 px-4">
        <div className="flex flex-col items-center gap-0.5">
          <span className={`text-xs font-medium ${
            listing.overall_orientation && listing.overall_orientation !== "unknown"
              ? "text-sky-400"
              : "text-white/50"
          }`}>
            {orientation}
          </span>
          {roomWindows && (
            <span className="text-[10px] text-white/50 max-w-[120px] truncate" title={roomWindows}>
              {roomWindows}
            </span>
          )}
        </div>
      </td>
      <td className="py-3 px-4 text-center">
        <ValueScoreBadge score={listing.value_score} showLabel={false} />
      </td>
    </tr>
  );
}
