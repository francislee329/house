"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api, Estate, Transaction, RoomGroup, FloorPlan } from "@/lib/api";
import EstateTrendChart from "@/components/EstateTrendChart";
import CommunityFeedback from "@/components/CommunityFeedback";
import DeveloperBadge, { DeveloperRatingLegend } from "@/components/DeveloperBadge";
import SchoolNetBadge from "@/components/SchoolNetBadge";
import { formatPrice, formatPricePerSqft } from "@/lib/utils";

export default function EstateDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const [estate, setEstate] = useState<Estate | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [roomData, setRoomData] = useState<Record<string, RoomGroup> | null>(null);
  const [floorPlans, setFloorPlans] = useState<FloorPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const e = await api.getEstate(id);
        setEstate(e);

        if (e.is_group && e.members) {
          const allTxns: Transaction[] = [];
          for (const member of e.members) {
            const t = await api.getTransactions(member.id, 200);
            allTxns.push(...t.transactions.map(tx => ({ ...tx, estate_name: member.name })));
          }
          setTransactions(allTxns.sort((a, b) => b.date.localeCompare(a.date)));
        } else {
          const t = await api.getTransactions(id, 200);
          setTransactions(t.transactions);
        }

        const r = await api.getTransactionsByRoomEstate(id);
        setRoomData(r.rooms);

        try {
          const fp = await api.getFloorPlans(id);
          setFloorPlans(fp.floor_plans);
        } catch {
          // Floor plans may not exist for all estates
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  if (loading) return <div className="text-center py-16 text-white/50">載入中...</div>;
  if (!estate) return <div className="text-center py-16 text-white/50">找不到屋苑</div>;

  if (estate.is_group && estate.members) {
    return <GroupEstateDetail estate={estate} members={estate.members} transactions={transactions} roomData={roomData} />;
  }

  return <SingleEstateDetail estate={estate} transactions={transactions} roomData={roomData} floorPlans={floorPlans} />;
}

function GlassCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`glass rounded-2xl p-6 glow-hover ${className}`}>
      {children}
    </div>
  );
}

function SectionTitle({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-lg font-semibold text-white/85">{children}</h2>
      {sub && <p className="text-xs text-white/50 mt-0.5">{sub}</p>}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="glass rounded-xl p-4 glow-hover">
      <p className="text-[11px] text-white/50 uppercase tracking-wider">{label}</p>
      <p className={`text-xl font-bold mt-1 ${color}`}>{value}</p>
    </div>
  );
}

function GroupEstateDetail({ estate, members, transactions, roomData }: { estate: Estate; members: Estate[]; transactions: Transaction[]; roomData: Record<string, RoomGroup> | null }) {
  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <Link href="/" className="text-xs text-white/50 hover:text-white/60 transition">← 返回屋苑</Link>
        <h1 className="text-3xl font-bold mt-2 text-white/90">{estate.name}</h1>
        <p className="text-sm text-white/50">{estate.name_en} · {estate.district}</p>
      </div>

      <GlassCard>
        <SchoolNetBadge net={estate.school_net} info={estate.school_net_info} />
      </GlassCard>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="平均呎價" value={formatPricePerSqft(estate.avg_price_per_sqft)} color="text-slate-300" />
        <StatCard label="追蹤屋苑" value={`${members.length} 個`} color="text-stone-400" />
        <StatCard label="總單位" value={estate.total_units.toLocaleString()} color="text-cyan-400" />
        <StatCard label="屋齡" value={`${estate.building_age_years}年`} color="text-white/60" />
      </div>

      <GlassCard>
        <SectionTitle>屋苑比較（近3個月）</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] text-white/50 uppercase tracking-wider border-b border-white/[0.04]">
                <th className="py-2 px-3 text-left">屋苑</th>
                <th className="py-2 px-3 text-right">平均呎價</th>
                <th className="py-2 px-3 text-right">最低</th>
                <th className="py-2 px-3 text-right">最高</th>
                <th className="py-2 px-3 text-right">放盤</th>
                <th className="py-2 px-3 text-right">成交</th>
                <th className="py-2 px-3 text-left">地鐵</th>
                <th className="py-2 px-3 text-left">發展商</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition">
                  <td className="py-3 px-3">
                    <Link href={`/estate/${m.id}`} className="font-medium text-white/80 hover:text-slate-300 transition">
                      {m.name}
                    </Link>
                    <p className="text-xs text-white/45">{m.name_en}</p>
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-300">{formatPricePerSqft(m.avg_price_per_sqft)}</td>
                  <td className="py-3 px-3 text-right text-white/60">{formatPricePerSqft(m.price_range?.min || 0)}</td>
                  <td className="py-3 px-3 text-right text-white/60">{formatPricePerSqft(m.price_range?.max || 0)}</td>
                  <td className="py-3 px-3 text-right text-white/50">{m.listing_count || 0}</td>
                  <td className="py-3 px-3 text-right text-white/50">{m.transaction_count_30d || 0}</td>
                  <td className="py-3 px-3 text-sm text-white/50">{m.nearest_mtr} <span className="text-white/45">({m.mtr_walk_minutes}分鐘)</span></td>
                  <td className="py-3 px-3 text-sm">
                    <DeveloperBadge developer={m.developer} info={m.developer_info} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {estate.price_history && estate.price_history.length > 0 && (
        <GlassCard>
          <SectionTitle>歷史呎價走勢（合併）</SectionTitle>
          <EstateTrendChart estateId={0} data={estate.price_history} height={350} />
        </GlassCard>
      )}

      {roomData && <RentalYieldCard roomData={roomData} />}

      {estate.pros && estate.cons && estate.user_complaints && estate.risk_factors && (
        <GlassCard>
          <SectionTitle sub="綜合分析 — 尋視點、LIHKG、香港討論區、胡說樓市">屋苑評價</SectionTitle>
          <CommunityFeedback
            pros={estate.pros}
            cons={estate.cons}
            userComplaints={estate.user_complaints}
            riskFactors={estate.risk_factors}
          />
        </GlassCard>
      )}

      <GlassCard>
        <SectionTitle>近期成交（全部屋苑）</SectionTitle>
        <TransactionTable transactions={transactions} showEstate />
      </GlassCard>
    </div>
  );
}

function SingleEstateDetail({ estate, transactions, roomData, floorPlans }: { estate: Estate; transactions: Transaction[]; roomData: Record<string, RoomGroup> | null; floorPlans: FloorPlan[] }) {
  const facilities: Record<string, string> = {
    swimming_pool: "泳池", gym: "健身室", playground: "遊樂場",
    shopping_centre: "商場", tennis_court: "網球場", garden: "花園",
    sports_centre: "運動中心",
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <Link href="/" className="text-xs text-white/50 hover:text-white/60 transition">← 返回屋苑</Link>
        <h1 className="text-3xl font-bold mt-2 text-white/90">{estate.name}</h1>
        <p className="text-sm text-white/50">{estate.name_en} · {estate.district}</p>
      </div>

      <GlassCard>
        <SchoolNetBadge net={estate.school_net} info={estate.school_net_info} />
      </GlassCard>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="平均呎價" value={formatPricePerSqft(estate.avg_price_per_sqft)} color="text-slate-300" />
        <StatCard label="最低呎價" value={formatPricePerSqft(estate.price_range?.min || 0)} color="text-emerald-400" />
        <StatCard label="最高呎價" value={formatPricePerSqft(estate.price_range?.max || 0)} color="text-amber-400" />
        <StatCard label="30日成交" value={`${estate.transaction_count_30d || 0} 宗`} color="text-stone-400" />
      </div>

      <GlassCard>
        <p className="text-[11px] text-white/50 uppercase tracking-wider mb-2">發展商評級</p>
        <DeveloperRatingLegend />
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <GlassCard>
            <SectionTitle>歷史呎價走勢</SectionTitle>
            {estate.price_history && estate.price_history.length > 0 ? (
          <EstateTrendChart estateId={estate.id} data={estate.price_history} height={350} />
            ) : (
              <p className="text-white/50 text-sm">無歷史數據</p>
            )}
          </GlassCard>
        </div>

        <div className="space-y-5">
          <GlassCard>
            <SectionTitle>基本資料</SectionTitle>
            <div className="space-y-3 text-sm">
              <Row label="最近地鐵" value={`${estate.nearest_mtr} (${estate.mtr_walk_minutes}分鐘)`} />
              <Row label="總單位" value={estate.total_units.toLocaleString()} />
              <Row label="屋齡" value={`${estate.building_age_years}年`} />
              <div className="flex justify-between items-start">
                <span className="text-white/50">發展商</span>
                <DeveloperBadge developer={estate.developer} info={estate.developer_info} showDescription />
              </div>
              <div className="flex justify-between items-start">
                <span className="text-white/50">校網</span>
                <SchoolNetBadge net={estate.school_net} info={estate.school_net_info} />
              </div>
              <Row label="期數" value={`${estate.phases}期`} />
            </div>
          </GlassCard>

          <GlassCard>
            <SectionTitle>設施</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {estate.facilities.map((f) => (
                <span key={f} className="px-2.5 py-1 text-xs rounded-lg bg-white/[0.04] text-white/50 border border-white/[0.04]">
                  {facilities[f] || f}
                </span>
              ))}
            </div>
          </GlassCard>

          <GlassCard>
            <SectionTitle>間隔</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {estate.unit_layouts.map((l) => (
                <span key={l} className="px-2.5 py-1 text-xs rounded-lg bg-white/[0.04] text-white/50 border border-white/[0.04]">{l}</span>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>

      {roomData && <RentalYieldCard roomData={roomData} />}

      {floorPlans.length > 0 && <FloorPlanCard floorPlans={floorPlans} />}

      {estate.pros && estate.cons && estate.user_complaints && estate.risk_factors && (
        <GlassCard>
          <SectionTitle sub="綜合分析 — 尋視點、LIHKG、香港討論區、胡說樓市">屋苑評價</SectionTitle>
          <CommunityFeedback
            pros={estate.pros}
            cons={estate.cons}
            userComplaints={estate.user_complaints}
            riskFactors={estate.risk_factors}
          />
        </GlassCard>
      )}

      <GlassCard>
        <SectionTitle>近期成交</SectionTitle>
        <TransactionTable transactions={transactions} />
      </GlassCard>
    </div>
  );
}

function TransactionTable({ transactions, showEstate = false }: { transactions: Transaction[]; showEstate?: boolean }) {
  if (transactions.length === 0) {
    return <p className="text-white/50 text-sm">無成交紀錄</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[11px] text-white/50 uppercase tracking-wider border-b border-white/[0.04]">
            <th className="py-2 px-3 text-left">日期</th>
            {showEstate && <th className="py-2 px-3 text-left">屋苑</th>}
            <th className="py-2 px-3 text-left">位置</th>
            <th className="py-2 px-3 text-left">間隔</th>
            <th className="py-2 px-3 text-right">實用面積</th>
            <th className="py-2 px-3 text-right">售價</th>
            <th className="py-2 px-3 text-right">呎價</th>
          </tr>
        </thead>
        <tbody>
          {transactions.slice(0, 30).map((t, i) => (
            <tr key={i} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition">
              <td className="py-2.5 px-3 text-white/60">{t.date}</td>
              {showEstate && <td className="py-2.5 px-3 text-white/60">{(t as any).estate_name}</td>}
              <td className="py-2.5 px-3 text-white/60">{t.phase} {t.block} {t.floor}{t.flat}室</td>
              <td className="py-2.5 px-3 text-white/50">{t.rooms}</td>
              <td className="py-2.5 px-3 text-right text-white/60">{t.area_sqft} 呎</td>
              <td className="py-2.5 px-3 text-right font-medium text-white/80">{formatPrice(t.price)}</td>
              <td className="py-2.5 px-3 text-right text-white/55">{formatPricePerSqft(t.price_per_sqft)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RentalYieldCard({ roomData }: { roomData: Record<string, RoomGroup> }) {
  const MORTGAGE_RATE = 3.5;
  const entries = Object.entries(roomData).filter(([, g]) => g.count > 0);
  if (entries.length === 0) return null;

  const avgRatio = entries.reduce((sum, [, g]) => sum + g.yield_to_mortgage_ratio, 0) / entries.length;
  const isGood = avgRatio >= 1;

  return (
    <div className={`glass rounded-2xl p-6 glow-hover border ${isGood ? "border-emerald-500/20" : "border-red-500/20"}`}>
      <SectionTitle>投資回報分析</SectionTitle>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {entries.map(([roomType, group]) => {
          const ratio = group.yield_to_mortgage_ratio;
          const good = ratio >= 1;
          return (
            <div key={roomType} className="rounded-xl border p-4 text-center" style={{
              borderColor: good ? "rgba(52, 211, 153, 0.2)" : "rgba(248, 113, 113, 0.2)",
              background: good ? "rgba(52, 211, 153, 0.05)" : "rgba(248, 113, 113, 0.05)",
            }}>
              <p className="text-xs text-white/50">{roomType}</p>
              <p className="text-2xl font-bold mt-1" style={{ color: good ? "#34d399" : "#f87171" }}>
                {ratio}x
              </p>
              <div className="mt-2 text-[11px] text-white/50 space-y-0.5">
                <p>回報: <span className="text-white/50">{group.rental_yield_pct}%</span></p>
                <p>按揭: <span className="text-white/50">{MORTGAGE_RATE}%</span></p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-white/50">
        平均回報/利率比: <span className="font-semibold" style={{ color: isGood ? "#34d399" : "#f87171" }}>{avgRatio.toFixed(2)}x</span>
        {isGood ? " — 回報高於按揭，值得考慮" : " — 回報低於按揭，投資需謹慎"}
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-white/50">{label}</span>
      <span className="text-white/70 font-medium">{value}</span>
    </div>
  );
}

function FloorPlanCard({ floorPlans }: { floorPlans: FloorPlan[] }) {
  const [expandedBlock, setExpandedBlock] = useState<string | null>(null);
  const [unitModal, setUnitModal] = useState<{ block: string; flat: string; fp: FloorPlan } | null>(null);

  const compassColors: Record<string, string> = {
    "北": "text-blue-400", "南": "text-red-400", "東": "text-amber-400", "西": "text-stone-400",
    "東北": "text-blue-300", "東南": "text-orange-400", "西北": "text-slate-300", "西南": "text-pink-400",
    "N": "text-blue-400", "S": "text-red-400", "E": "text-amber-400", "W": "text-stone-400",
    "NE": "text-blue-300", "SE": "text-orange-400", "NW": "text-slate-300", "SW": "text-pink-400",
  };
  const compassEmoji: Record<string, string> = {
    "北": "⬇", "南": "⬆", "東": "➡", "西": "⬅",
    "東北": "↘", "東南": "↗", "西北": "↙", "西南": "↖",
    "N": "⬇", "S": "⬆", "E": "➡", "W": "⬅",
    "NE": "↘", "SE": "↗", "NW": "↙", "SW": "↖",
  };
  const catColor: Record<string, string> = {
    "1房": "text-emerald-400", "2房": "text-blue-400", "3房": "text-amber-400",
    "4房": "text-red-400", "4房(特色)": "text-red-400",
  };
  const catBg: Record<string, string> = {
    "1房": "border-emerald-500/20 bg-emerald-500/5", "2房": "border-blue-500/20 bg-blue-500/5",
    "3房": "border-amber-500/20 bg-amber-500/5", "4房": "border-red-500/20 bg-red-500/5",
    "4房(特色)": "border-red-500/20 bg-red-500/5",
  };

  const blockPlans = floorPlans.filter((fp) => fp.block !== "centanet");
  const centanetPlans = floorPlans.filter((fp) => fp.block === "centanet");

  // Normalize category: merge 開放式/1房 → 1房, 4房(特色) → 4房
  const normalizeCat = (raw: string): string => {
    if (raw.includes("1房") || raw.includes("開放式")) return "1房";
    if (raw.includes("2房")) return "2房";
    if (raw.includes("3房")) return "3房";
    if (raw.includes("4房")) return "4房";
    return raw;
  };

  // Count floor plan types per normalized category
  const planTypeCounts: Record<string, number> = {};
  const planTypeAreas: Record<string, { min: number; max: number }> = {};
  blockPlans.forEach((fp) => {
    const raw = fp.bedroom_category || "?";
    const cat = normalizeCat(raw);
    planTypeCounts[cat] = (planTypeCounts[cat] || 0) + 1;
    if (fp.min_area && fp.max_area) {
      if (!planTypeAreas[cat]) planTypeAreas[cat] = { min: fp.min_area, max: fp.max_area };
      else {
        planTypeAreas[cat].min = Math.min(planTypeAreas[cat].min, fp.min_area);
        planTypeAreas[cat].max = Math.max(planTypeAreas[cat].max, fp.max_area);
      }
    }
  });

  // Calculate actual unit counts
  // Each block has unit types A-H (8 types per block)
  // High-rise (1,2,8,9): 34 floors → 272 units/block → 1088 total
  // Low-rise (3,5,6,7): 6 floors → 48 units/block → 192 total
  // Total theoretical: 1280, actual: 900 → not all types on every floor
  // Distribute proportionally by floor plan type count
  const TOTAL_UNITS = 900;
  const totalTypes = Object.values(planTypeCounts).reduce((a, b) => a + b, 0);
  const catOrder = ["1房", "2房", "3房", "4房"];
  const catStats = catOrder.filter((c) => planTypeCounts[c]).map((cat) => {
    const types = planTypeCounts[cat];
    const rawCount = (types / totalTypes) * TOTAL_UNITS;
    const units = Math.round(rawCount);
    return {
      cat,
      count: units,
      minArea: planTypeAreas[cat]?.min || null,
      maxArea: planTypeAreas[cat]?.max || null,
    };
  });
  // Adjust rounding to hit exactly TOTAL_UNITS
  const diff = TOTAL_UNITS - catStats.reduce((s, c) => s + c.count, 0);
  if (diff !== 0) {
    const adjustCat = diff > 0 ? catOrder.filter(c => catStats.find(s => s.cat === c))[0] : catOrder.filter(c => catStats.find(s => s.cat === c)).reverse()[0];
    const idx = catStats.findIndex(s => s.cat === adjustCat);
    if (idx >= 0) catStats[idx].count += diff;
  }

  const imageUrl = (fp: FloorPlan): string | undefined => {
    if (!fp.image_url) return undefined;
    return `http://localhost:8000${fp.image_url}`;
  };

  const blocks = [...new Set(blockPlans.map((fp) => fp.block))].sort();

  return (
    <GlassCard>
      <SectionTitle sub={`高座(1/2/8/9) 34層 · 低座(3/5/6/7) 6層 · 共 900 個單位 · 已分析 ${floorPlans.length} 張平面圖`}>單位類型與平面圖</SectionTitle>

      {/* Bedroom category stat cards — one row */}
      <div className="grid grid-cols-4 gap-3 mb-6">
        {catStats.map(({ cat, count, minArea, maxArea }) => (
          <div key={cat} className={`rounded-xl border p-4 ${catBg[cat] || "border-white/10 bg-white/[0.02]"}`}>
            <p className="text-[11px] text-white/50 uppercase tracking-wider">{cat}</p>
            <p className={`text-2xl font-bold mt-1 ${catColor[cat] || "text-white/60"}`}>{count}</p>
            {minArea && maxArea && (
              <p className="text-[10px] text-white/50 mt-1">{minArea}-{maxArea} sqft</p>
            )}
          </div>
        ))}
      </div>

      {/* Block list — collapsed by default */}
      <div className="mb-6">
        <h3 className="text-sm font-medium text-white/50 mb-3">各座單位分佈</h3>
        <div className="space-y-2">
          {blocks.map((block) => {
            const plans = blockPlans.filter((fp) => fp.block === block);
            const isExpanded = expandedBlock === block;
            // Get the building-level image (shared by all units in block)
            const buildingImage = plans.find((p) => p.image_url);
            return (
              <div key={block} className="rounded-xl border border-white/[0.06] bg-white/[0.02] overflow-hidden">
                {/* Block header — clickable to expand */}
                <button
                  className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.03] transition"
                  onClick={() => setExpandedBlock(isExpanded ? null : block)}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-white/70">{block}座</span>
                    <span className="text-xs text-white/50">{plans.length} 單位</span>
                  </div>
                  <svg
                    className={`w-4 h-4 text-white/50 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                    fill="none" viewBox="0 0 24 24" stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="border-t border-white/[0.04] p-4">
                    {/* Building-level floor plan image */}
                    {buildingImage && imageUrl(buildingImage) && (
                      <div className="mb-4 rounded-lg overflow-hidden border border-white/[0.06]">
                        <img
                          src={imageUrl(buildingImage)}
                          alt={`${block}座平面圖`}
                          className="w-full max-h-80 object-contain bg-black/20"
                          loading="lazy"
                        />
                      </div>
                    )}

                    {/* Unit grid */}
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                      {["A", "B", "C", "D", "E", "F", "G", "H"].map((label) => {
                        const fp = plans.find((p) => p.flat === label);
                        if (!fp) return (
                          <div key={label} className="rounded-lg bg-white/[0.02] p-2 text-center text-white/50 text-xs">
                            {label}
                          </div>
                        );
                        const firstRoom = fp.rooms[0];
                        const roomName = typeof firstRoom === 'string' ? firstRoom : (firstRoom as any)?.name || "?";
                        const cat = normalizeCat(fp.bedroom_category || roomName);
                        // Extract room windows from rooms data
                        const roomWindows = fp.rooms
                          .filter((r): r is { name: string; window_facing: string } => typeof r === 'object' && r !== null && 'window_facing' in r);
                        return (
                          <button
                            key={label}
                            className={`rounded-lg border p-2 text-center hover:bg-white/[0.06] transition cursor-pointer text-left ${catBg[cat] || "border-white/10"}`}
                            onClick={() => setUnitModal({ block, flat: label, fp })}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-medium text-white/70">{label}</span>
                              <span className={`text-[10px] ${catColor[cat] || "text-white/60"}`}>{cat}</span>
                            </div>
                            {fp.min_area && fp.max_area && (
                              <p className="text-[11px] text-white/50 mb-1">{fp.min_area}-{fp.max_area}</p>
                            )}
                            {roomWindows.length > 0 ? (
                              <div className="space-y-0.5">
                                {roomWindows.slice(0, 4).map((r, i) => {
                                  const fc = r.window_facing;
                                  const shortName = r.name.length > 3 ? r.name.slice(0, 3) : r.name;
                                  return (
                                    <div key={i} className="flex items-center gap-0.5 justify-center">
                                      <span className="text-[11px] text-white/50 truncate max-w-[40px]">{shortName}</span>
                                      {fc && fc !== "unknown" && (
                                        <span className={`text-[11px] ${compassColors[fc] || "text-white/50"}`}>{compassEmoji[fc]}</span>
                                      )}
                                    </div>
                                  );
                                })}
                                {roomWindows.length > 4 && (
                                  <span className="text-[11px] text-white/50">+{roomWindows.length - 4}</span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-white/50">—</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Unit detail modal */}
      {unitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setUnitModal(null)}
        >
          <div
            className="relative max-w-6xl w-full max-h-[95vh] overflow-y-auto bg-[#1e293b] rounded-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="sticky top-3 float-right mr-3 z-10 w-8 h-8 flex items-center justify-center rounded-full bg-black/50 text-white/60 hover:text-white transition"
              onClick={() => setUnitModal(null)}
            >
              ✕
            </button>

            {/* Floor plan image — large */}
            {(() => {
              const matchedCt = unitModal.fp.matched_centanet_type;
              const matchedFp = matchedCt ? centanetPlans.find((c) => c.flat === matchedCt) : null;
              const imgSrc = matchedFp ? imageUrl(matchedFp) : undefined;
              if (!imgSrc) return null;
              return (
                <div className="p-5 pb-0">
                  <div className="rounded-xl overflow-hidden border border-white/[0.06] bg-black/20">
                    <img
                      src={imgSrc}
                      alt={`${unitModal.block}座 ${unitModal.flat} 平面圖`}
                      className="w-full max-h-[100vh] object-contain"
                    />
                  </div>
                </div>
              );
            })()}

            {/* Modal header */}
            <div className="p-5">
              <div className="flex items-center gap-3 mb-1">
                <h3 className="text-lg font-semibold text-white/85">{unitModal.block}座 {unitModal.flat}室</h3>
                {(() => {
                  const raw = unitModal.fp.bedroom_category || (typeof unitModal.fp.rooms[0] === 'string' ? unitModal.fp.rooms[0] : (unitModal.fp.rooms[0] as any)?.name) || "";
                  const ncat = normalizeCat(raw);
                  return (
                    <span className={`text-sm ${catColor[ncat] || "text-white/50"}`}>{ncat}</span>
                  );
                })()}
                {unitModal.fp.min_area && unitModal.fp.max_area && (
                  <span className="text-sm text-white/50">{unitModal.fp.min_area}-{unitModal.fp.max_area} sqft</span>
                )}
                <span className={`text-sm ${compassColors[unitModal.fp.compass_direction] || "text-white/60"}`}>
                  {compassEmoji[unitModal.fp.compass_direction]} {unitModal.fp.compass_direction}
                </span>
              </div>

              {/* Per-room window directions */}
              {unitModal.fp.rooms.length > 0 && (() => {
                const roomWindows = unitModal.fp.rooms.filter(
                  (r): r is { name: string; window_facing: string } => typeof r === 'object' && r !== null && 'window_facing' in r
                );
                if (roomWindows.length === 0) return null;
                return (
                  <div className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                    <p className="text-[10px] text-white/50 uppercase tracking-wider mb-2">各房窗口朝向</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5">
                      {roomWindows.map((r, i) => {
                        const fc = r.window_facing;
                        return (
                          <div key={i} className="flex items-center justify-between">
                            <span className="text-xs text-white/50">{r.name}</span>
                            {fc && fc !== "unknown" ? (
                              <span className={`text-xs font-medium ${compassColors[fc] || "text-white/50"}`}>
                                {compassEmoji[fc]} {fc}
                              </span>
                            ) : (
                              <span className="text-xs text-white/45">—</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </GlassCard>
  );
}
