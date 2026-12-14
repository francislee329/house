"use client";

import Link from "next/link";
import { Estate } from "@/lib/api";
import { formatPricePerSqft } from "@/lib/utils";

interface Props {
  estate: Estate;
}

const accents: Record<number, { gradient: string; glow: string }> = {
  1: { gradient: "from-blue-500 to-cyan-400", glow: "shadow-blue-500/10" },
  2: { gradient: "from-stone-600 to-amber-600", glow: "shadow-stone-700/10" },
  3: { gradient: "from-emerald-500 to-teal-400", glow: "shadow-emerald-500/10" },
  4: { gradient: "from-amber-500 to-orange-400", glow: "shadow-amber-500/10" },
  100: { gradient: "from-red-500 to-rose-400", glow: "shadow-red-500/10" },
  200: { gradient: "from-slate-600 to-stone-500", glow: "shadow-slate-700/10" },
  230: { gradient: "from-amber-600 to-yellow-500", glow: "shadow-amber-700/10" },
  231: { gradient: "from-cyan-600 to-teal-400", glow: "shadow-cyan-700/10" },
  300: { gradient: "from-sky-500 to-blue-400", glow: "shadow-sky-500/10" },
  400: { gradient: "from-teal-500 to-emerald-400", glow: "shadow-teal-500/10" },
};

export default function EstateCard({ estate }: Props) {
  const a = accents[estate.id] || { gradient: "from-zinc-500 to-zinc-400", glow: "shadow-zinc-500/10" };

  return (
    <Link href={`/estate/${estate.id}`}>
      <div className={`glass rounded-2xl p-5 glow-hover cursor-pointer group relative overflow-hidden`}>
        {/* Top accent line */}
        <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${a.gradient} opacity-60 group-hover:opacity-100 transition`} />

        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-lg font-semibold text-white/90 group-hover:text-white transition">{estate.name}</h3>
              {estate.is_group && (
                <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-slate-500/15 text-slate-300 border border-slate-500/20">
                  {estate.members?.length || estate.member_estates?.length || 0} 屋苑
                </span>
              )}
            </div>
            <p className="text-xs text-white/50 mt-0.5">{estate.name_en}</p>
          </div>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <p className="text-[11px] text-white/50 uppercase tracking-wider">地區</p>
            <p className="text-white/70 mt-0.5">{estate.district}</p>
          </div>
          <div>
            <p className="text-[11px] text-white/50 uppercase tracking-wider">地鐵</p>
            <p className="text-white/70 mt-0.5">{estate.nearest_mtr} <span className="text-white/50">{estate.mtr_walk_minutes}分鐘</span></p>
          </div>
          <div>
            <p className="text-[11px] text-white/50 uppercase tracking-wider">平均呎價</p>
            <p className="font-semibold text-slate-300 mt-0.5">{formatPricePerSqft(estate.avg_price_per_sqft)}</p>
          </div>
          <div>
            <p className="text-[11px] text-white/50 uppercase tracking-wider">{estate.is_group ? "屋苑數" : "30日成交"}</p>
            <p className="text-white/70 mt-0.5">{estate.is_group ? `${estate.members?.length || estate.member_estates?.length || 0} 個` : `${estate.transaction_count_30d || 0} 宗`}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-white/[0.04] flex items-center justify-between text-xs text-white/45">
          <span>校網 {estate.school_net}</span>
          <span className="text-white/40 group-hover:text-slate-300 transition">查看詳情 →</span>
        </div>
      </div>
    </Link>
  );
}
