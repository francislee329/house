"use client";

import { useEffect, useState } from "react";
import { api, CompareItem, Listing, Estate } from "@/lib/api";
import { ValueScoreBadge } from "@/components/ValueScoreBadge";
import { formatPrice, formatPricePerSqft } from "@/lib/utils";

export default function ComparePage() {
  const [estates, setEstates] = useState<Estate[]>([]);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [compared, setCompared] = useState<CompareItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.getEstates(), api.getListings({ limit: 50 })])
      .then(([e, l]) => { setEstates(e); setAllListings(l.listings); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedIds.length >= 2) {
      api.compare(selectedIds).then((r) => setCompared(r.listings)).catch(console.error);
    } else {
      setCompared([]);
    }
  }, [selectedIds]);

  const toggle = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-white/90">單位比較</h1>
        <p className="text-white/50 text-sm">選擇 2-3 個單位進行比較 — 參考胡說樓市四大考慮</p>
      </div>

      {loading ? (
        <div className="text-center py-16 text-white/50">載入中...</div>
      ) : (
        <>
          <div className="bg-white/[0.03] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-white/50 uppercase tracking-wider border-b border-white/[0.04]">
                    <th className="py-3 px-3 w-10"></th>
                    <th className="py-3 px-3 text-left">位置</th>
                    <th className="py-3 px-3 text-left">間隔</th>
                    <th className="py-3 px-3 text-right">實用面積</th>
                    <th className="py-3 px-3 text-right">售價</th>
                    <th className="py-3 px-3 text-right">呎價</th>
                    <th className="py-3 px-3 text-center">評分</th>
                  </tr>
                </thead>
                <tbody>
                  {allListings.slice(0, 30).map((l) => (
                    <tr
                      key={l.id}
                      className={`border-b border-white/[0.03] hover:bg-white/[0.02] cursor-pointer transition ${selectedIds.includes(l.id) ? "bg-slate-500/[0.06]" : ""}`}
                      onClick={() => toggle(l.id)}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition ${selectedIds.includes(l.id) ? "bg-slate-600 border-slate-500" : "border-white/20"}`}>
                          {selectedIds.includes(l.id) && (
                            <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="text-xs text-white/50 block">{l.estate_name}</span>
                        <span className="text-white/60">{l.phase} {l.block} {l.floor}{l.flat}室</span>
                      </td>
                      <td className="py-2.5 px-3 text-white/50">{l.rooms}</td>
                      <td className="py-2.5 px-3 text-right text-white/60">{l.area_sqft} 呎</td>
                      <td className="py-2.5 px-3 text-right font-medium text-white/80">{formatPrice(l.price)}</td>
                      <td className="py-2.5 px-3 text-right text-white/55">{formatPricePerSqft(l.price_per_sqft)}</td>
                      <td className="py-2.5 px-3 text-center"><ValueScoreBadge score={l.value_score} showLabel={false} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {compared.length >= 2 && (
            <div className="space-y-5">
              {/* 基本資料 */}
              <CompareSection title="基本資料">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-[11px] text-white/50 uppercase tracking-wider border-b border-white/[0.04]">
                        <th className="py-2 px-3 text-left">指標</th>
                        {compared.map((c) => (
                          <th key={c.id} className="py-2 px-3 text-center text-white/60">{c.estate_name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <CompareRow label="售價" values={compared.map((c) => formatPrice(c.price))} />
                      <CompareRow label="實用面積" values={compared.map((c) => `${c.area_sqft} 呎`)} />
                      <CompareRow label="呎價" values={compared.map((c) => formatPricePerSqft(c.price_per_sqft))} />
                      <CompareRow label="間隔" values={compared.map((c) => c.rooms)} />
                      <CompareRow label="樓層" values={compared.map((c) => `${c.floor} ${c.flat}室`)} />
                      <CompareRow label="地鐵步行" values={compared.map((c) => `${c.mtr_walk_minutes}分鐘`)} />
                      <CompareRow label="價值評分" values={compared.map((c) => c.value_score.toFixed(1))} highlight />
                    </tbody>
                  </table>
                </div>
              </CompareSection>

              {/* 現金流分析 */}
              <CompareSection title="現金流分析" sub="參考：胡說樓市「租金回報 vs 按揭利率」">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {compared.map((c) => {
                    const cf = c.cash_flow;
                    return (
                      <div key={c.id} className={`rounded-xl border p-4 ${cf.is_positive_cashflow ? "border-emerald-500/20 bg-emerald-500/[0.03]" : "border-red-500/20 bg-red-500/[0.03]"}`}>
                        <p className="text-sm font-medium text-white/70 mb-3">{c.estate_name}</p>
                        <div className="space-y-2 text-sm">
                          <Row label="月租收入" value={`$${cf.estimated_monthly_rent.toLocaleString()}`} />
                          <Row label="月供支出" value={`-$${cf.monthly_mortgage.toLocaleString()}`} valueColor="text-red-400" />
                          <div className="border-t border-white/[0.04] pt-2">
                            <Row label="淨現金流" value={`${cf.net_monthly_cashflow >= 0 ? "+" : ""}${cf.net_monthly_cashflow.toLocaleString()}/月`} valueColor={cf.net_monthly_cashflow >= 0 ? "text-emerald-400" : "text-red-400"} bold />
                          </div>
                          <Row label="年回報率" value={`${cf.annual_yield_pct}%`} />
                          <Row label="回報/利率" value={`${cf.yield_vs_mortgage}x`} valueColor={cf.yield_vs_mortgage >= 1 ? "text-emerald-400" : "text-red-400"} bold />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CompareSection>

              {/* 壓力測試 */}
              <CompareSection title="壓力測試" sub="參考：胡說樓市「置業前先做壓力測試」— 失業半年能否負擔？">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {compared.map((c) => {
                    const st = c.stress_test;
                    return (
                      <div key={c.id} className={`rounded-xl border p-4 ${st.passes_stress_test ? "border-emerald-500/20 bg-emerald-500/[0.03]" : "border-red-500/20 bg-red-500/[0.03]"}`}>
                        <p className="text-sm font-medium text-white/70 mb-3">{c.estate_name}</p>
                        <div className="space-y-2 text-sm">
                          <Row label="月供" value={`$${st.monthly_mortgage.toLocaleString()}`} />
                          <Row label="失業月份" value={`${st.months_unemployed} 個月`} />
                          <Row label="所需儲蓄" value={`$${st.savings_needed.toLocaleString()}`} valueColor="text-amber-400" bold />
                          <div className="border-t border-white/[0.04] pt-2">
                            <Row label="租金覆蓋" value={st.rent_covers_mortgage ? "能" : "不能"} valueColor={st.rent_covers_mortgage ? "text-emerald-400" : "text-red-400"} />
                          </div>
                          <Row label="壓力測試" value={st.passes_stress_test ? "通過" : "不通過"} valueColor={st.passes_stress_test ? "text-emerald-400" : "text-red-400"} bold />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CompareSection>

              {/* 買樓雜費 */}
              <CompareSection title="買樓雜費" sub="參考：胡說樓市「買樓雜費」— 首期外要預多少？">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-[11px] text-white/50 uppercase tracking-wider border-b border-white/[0.04]">
                        <th className="py-2 px-3 text-left">費用項目</th>
                        {compared.map((c) => (
                          <th key={c.id} className="py-2 px-3 text-center text-white/60">{c.estate_name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <CompareRow label="印花稅 (2.25%)" values={compared.map((c) => `$${c.transaction_costs.stamp_duty.toLocaleString()}`)} />
                      <CompareRow label="經紀佣金 (1%)" values={compared.map((c) => `$${c.transaction_costs.agent_fee.toLocaleString()}`)} />
                      <CompareRow label="律師費" values={compared.map((c) => `$${c.transaction_costs.lawyer_fee.toLocaleString()}`)} />
                      <CompareRow label="總雜費" values={compared.map((c) => `$${c.transaction_costs.total_upfront_cost.toLocaleString()}`)} highlight />
                    </tbody>
                  </table>
                </div>
              </CompareSection>

              {/* 銀行估價 */}
              <CompareSection title="銀行估價" sub="參考：胡說樓市「留意銀行估價」— 估唔足要抬錢">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {compared.map((c) => {
                    const bv = c.bank_valuation;
                    return (
                      <div key={c.id} className="rounded-xl border border-white/[0.06] p-4">
                        <p className="text-sm font-medium text-white/70 mb-3">{c.estate_name}</p>
                        <div className="space-y-2 text-sm">
                          <Row label="估價" value={`$${bv.estimated_value.toLocaleString()}`} />
                          <Row label="最高按揭成數" value={`${bv.lenders_ltv}%`} />
                          <Row label="最高貸款額" value={`$${bv.max_loan.toLocaleString()}`} />
                          <div className="border-t border-white/[0.04] pt-2">
                            <Row label="最低首期" value={`$${bv.min_downpayment.toLocaleString()}`} valueColor="text-amber-400" bold />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CompareSection>

              {/* 投資評分 */}
              <CompareSection title="投資評分">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {compared.map((c) => {
                    const inv = c.investment_score;
                    const scoreColor = inv.score >= 70 ? "text-emerald-400" : inv.score >= 50 ? "text-amber-400" : "text-red-400";
                    return (
                      <div key={c.id} className="rounded-xl border border-white/[0.06] p-4 text-center">
                        <p className="text-sm font-medium text-white/70 mb-2">{c.estate_name}</p>
                        <p className={`text-4xl font-bold ${scoreColor}`}>{inv.score}</p>
                        <p className="text-sm text-white/50 mt-1">{inv.verdict}</p>
                      </div>
                    );
                  })}
                </div>
              </CompareSection>

              {/* 屋苑優缺點 */}
              <CompareSection title="屋苑優缺點" sub="綜合分析 — 尋視點、LIHKG、香港討論區、胡說樓市">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {compared.map((c) => (
                    <div key={c.id} className="rounded-xl border border-white/[0.06] p-4">
                      <p className="text-sm font-medium text-white/70 mb-3">{c.estate_name}</p>
                      <div className="space-y-3 text-sm">
                        {c.estate_pros && c.estate_pros.length > 0 && (
                          <div>
                            <p className="text-emerald-400 font-medium mb-1 text-xs">優點</p>
                            <ul className="space-y-1">
                              {c.estate_pros.slice(0, 3).map((p, i) => (
                                <li key={i} className="text-xs text-white/60 flex items-start gap-1.5">
                                  <span className="text-emerald-400 mt-0.5">+</span>{p}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {c.estate_cons && c.estate_cons.length > 0 && (
                          <div>
                            <p className="text-red-400 font-medium mb-1 text-xs">缺點</p>
                            <ul className="space-y-1">
                              {c.estate_cons.slice(0, 3).map((con, i) => (
                                <li key={i} className="text-xs text-white/60 flex items-start gap-1.5">
                                  <span className="text-red-400 mt-0.5">-</span>{con}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {c.risk_factors && (
                          <div className="pt-2 border-t border-white/[0.04]">
                            <p className="text-[10px] text-white/45 uppercase tracking-wider mb-1.5">風險評估</p>
                            <div className="flex flex-wrap gap-1">
                              {Object.entries(c.risk_factors).map(([key, value]) => {
                                const isInverted = key === 'elevator_reliability';
                                const isGood = isInverted ? value === 'high' : value === 'low';
                                const isBad = isInverted ? value === 'low' : value === 'high';
                                return (
                                  <span key={key} className={`px-1.5 py-0.5 text-[10px] rounded-md ${
                                    isGood ? 'bg-emerald-500/15 text-emerald-400' :
                                    isBad ? 'bg-red-500/15 text-red-400' :
                                    'bg-amber-500/15 text-amber-400'
                                  }`}>
                                    {key === 'maintenance_cost' ? '維修' :
                                     key === 'noise_level' ? '噪音' :
                                     key === 'pest_risk' ? '蟲鼠' :
                                     key === 'elevator_reliability' ? '電梯' : '轉售'}
                                    : {value === 'low' ? '低' : value === 'medium' ? '中' : '高'}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CompareSection>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CompareSection({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="glass rounded-2xl p-6 glow-hover">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-white/85">{title}</h2>
        {sub && <p className="text-xs text-white/50 mt-0.5">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

function CompareRow({ label, values, highlight }: { label: string; values: string[]; highlight?: boolean }) {
  return (
    <tr className="border-b border-white/[0.03]">
      <td className="py-2.5 px-3 text-white/50">{label}</td>
      {values.map((v, i) => (
        <td key={i} className={`py-2.5 px-3 text-center ${highlight ? "font-bold text-slate-300" : "text-white/60"}`}>{v}</td>
      ))}
    </tr>
  );
}

function Row({ label, value, valueColor, bold }: { label: string; value: string; valueColor?: string; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-white/50">{label}</span>
      <span className={`${bold ? "font-semibold" : ""} ${valueColor || "text-white/60"}`}>{value}</span>
    </div>
  );
}
