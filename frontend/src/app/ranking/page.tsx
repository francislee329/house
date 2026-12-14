"use client";

import { useEffect, useState } from "react";
import { api, RankedListing } from "@/lib/api";
import { ValueScoreBadge, ScoreBreakdownChart } from "@/components/ValueScoreBadge";
import { formatPrice, formatPricePerSqft, formatDirection, formatRoomWindows } from "@/lib/utils";

export default function RankingPage() {
  const [ranked, setRanked] = useState<RankedListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    api.getRanking({ limit: 30 })
      .then((r) => setRanked(r.ranked))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-white/90">筍盤排名</h1>
        <p className="text-white/50 text-sm">按價值評分排序，最佳投資/自住選擇</p>
      </div>

      {loading ? (
        <div className="text-center py-16 text-white/50">載入中...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div className="bg-white/[0.03] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-[11px] text-white/50 uppercase tracking-wider border-b border-white/[0.04]">
                      <th className="py-3 px-4 text-center">#</th>
                      <th className="py-3 px-4 text-left">位置</th>
                      <th className="py-3 px-4 text-left">間隔</th>
                      <th className="py-3 px-4 text-right">實用面積</th>
                      <th className="py-3 px-4 text-right">售價</th>
                      <th className="py-3 px-4 text-right">呎價</th>
                      <th className="py-3 px-4 text-center">朝向</th>
                      <th className="py-3 px-4 text-center">評分</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((r, i) => (
                      <tr
                        key={r.listing_id}
                        className={`border-b border-white/[0.03] hover:bg-white/[0.02] cursor-pointer transition ${selected === r.listing_id ? "bg-slate-500/[0.06]" : ""}`}
                        onClick={() => setSelected(selected === r.listing_id ? null : r.listing_id)}
                      >
                        <td className="py-3 px-4 text-center">
                          <span className={`text-sm font-bold ${i < 3 ? "text-amber-400" : "text-white/50"}`}>#{i + 1}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-xs text-white/50 block">{r.estate_name}</span>
                          <span className="text-sm text-white/70">{r.address}</span>
                        </td>
                        <td className="py-3 px-4 text-sm text-white/50">{r.rooms}</td>
                        <td className="py-3 px-4 text-sm text-right text-white/60">{r.area_sqft} 呎</td>
                        <td className="py-3 px-4 text-sm text-right font-medium text-white/80">{formatPrice(r.price)}</td>
                        <td className="py-3 px-4 text-sm text-right text-white/55">{formatPricePerSqft(r.price_per_sqft)}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col items-center gap-0.5">
                            <span className={`text-xs font-medium ${
                              r.overall_orientation && r.overall_orientation !== "unknown"
                                ? "text-sky-400"
                                : "text-white/45"
                            }`}>
                              {formatDirection(r.overall_orientation || "unknown")}
                            </span>
                            {r.room_windows && r.room_windows.length > 0 && (
                              <span className="text-[10px] text-white/50 max-w-[120px] truncate" title={formatRoomWindows(r.room_windows)}>
                                {formatRoomWindows(r.room_windows)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center"><ValueScoreBadge score={r.value_score} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="lg:col-span-1">
            {selected ? (
              <div className="glass rounded-2xl p-6 glow-hover sticky top-20">
                <h3 className="font-semibold text-white/80 mb-4">評分明細</h3>
                {(() => {
                  const item = ranked.find((r) => r.listing_id === selected);
                  if (!item) return null;
                  return (
                    <>
                      <div className="mb-4">
                        <p className="text-xs text-white/50">{item.estate_name}</p>
                        <p className="font-medium text-white/80">{item.address}</p>
                        <p className="text-sm text-white/60">{item.rooms} · {item.area_sqft}呎 · {formatPrice(item.price)}</p>
                        {item.overall_orientation && item.overall_orientation !== "unknown" && (
                          <p className="text-sm text-sky-400 mt-1">朝向：{formatDirection(item.overall_orientation)}</p>
                        )}
                        {item.room_windows && item.room_windows.length > 0 && (
                          <p className="text-xs text-white/60 mt-1">{formatRoomWindows(item.room_windows)}</p>
                        )}
                      </div>
                      <ScoreBreakdownChart breakdown={item.score_breakdown} />
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="bg-white/[0.03] rounded-xl p-6 text-center text-white/50 text-sm">
                點擊排名行查看評分明細
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
