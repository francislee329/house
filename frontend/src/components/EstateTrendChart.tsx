"use client";

import { useState, useEffect, useMemo } from "react";
import { Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ComposedChart, Line } from "recharts";
import { api, PriceHistoryPoint } from "@/lib/api";

interface Props {
  estateId: number;
  data: PriceHistoryPoint[];
  height?: number;
}

const PERIODS = [
  { key: "3m", label: "3個月" },
  { key: "6m", label: "6個月" },
  { key: "1y", label: "1年" },
  { key: "3y", label: "3年" },
  { key: "all", label: "全部" },
];

const MONTH_LABELS: Record<string, string> = {
  "01": "1月", "02": "2月", "03": "3月", "04": "4月",
  "05": "5月", "06": "6月", "07": "7月", "08": "8月",
  "09": "9月", "10": "10月", "11": "11月", "12": "12月",
};

function fmtMonth(m: string) {
  const [y, mo] = m.split("-");
  return `${y.slice(2)}年${MONTH_LABELS[mo] || mo}`;
}

export default function EstateTrendChart({ estateId, data: initialData, height = 350 }: Props) {
  const [period, setPeriod] = useState("3y");
  const [data, setData] = useState<PriceHistoryPoint[]>(initialData);
  const [showRooms, setShowRooms] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (estateId === 0) {
      setData(initialData);
      return;
    }
    setLoading(true);
    const p = period === "3m" ? "3m" : period;
    Promise.all([
      api.getChartData(estateId, p),
      api.getChartDataByRoom(estateId, p).catch(() => null),
    ])
      .then(([chartRes, roomRes]) => {
        const chartData = chartRes.data;
        const hasRoom = chartData.length > 0 && chartData[0].avg_psf_2房 != null;
        if (hasRoom) {
          setData(chartData);
        } else if (roomRes) {
          const roomMap: Record<string, Record<string, number | null>> = {};
          for (const key of ["avg_psf_1房", "avg_psf_2房", "avg_psf_3房"] as const) {
            roomMap[key] = {};
            for (const pt of roomRes.data) {
              roomMap[key][pt.month] = (pt as Record<string, unknown>)[key] as number | null;
            }
          }
          setData(chartData.map((d) => ({
            ...d,
            avg_psf_1房: roomMap.avg_psf_1房?.[d.month] ?? null,
            avg_psf_2房: roomMap.avg_psf_2房?.[d.month] ?? null,
            avg_psf_3房: roomMap.avg_psf_3房?.[d.month] ?? null,
          })));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [estateId, period]);

  const chartData = useMemo(() => {
    const roomFilled = { r1: [] as (number | null)[], r2: [] as (number | null)[], r3: [] as (number | null)[] };
    let last1: number | null = null, last2: number | null = null, last3: number | null = null;
    for (const d of data) {
      const v1 = (d as unknown as Record<string, unknown>)["avg_psf_1房"] as number | null ?? null;
      const v2 = (d as unknown as Record<string, unknown>)["avg_psf_2房"] as number | null ?? null;
      const v3 = (d as unknown as Record<string, unknown>)["avg_psf_3房"] as number | null ?? null;
      if (v1 != null) last1 = v1;
      if (v2 != null) last2 = v2;
      if (v3 != null) last3 = v3;
      roomFilled.r1.push(last1);
      roomFilled.r2.push(last2);
      roomFilled.r3.push(last3);
    }
    return data.map((d, i) => ({
      ...d,
      label: fmtMonth(d.month),
      r1: roomFilled.r1[i],
      r2: roomFilled.r2[i],
      r3: roomFilled.r3[i],
    }));
  }, [data]);

  const allPrices = data.map((d) => d.avg_price_per_sqft);
  for (const d of chartData) {
    for (const key of ["r1", "r2", "r3"] as const) {
      if (d[key] != null) allPrices.push(d[key]!);
    }
  }
  const minP = allPrices.length ? Math.min(...allPrices) : 0;
  const maxP = allPrices.length ? Math.max(...allPrices) : 0;
  const padding = (maxP - minP) * 0.15 || 1000;
  const yMin = Math.floor((minP - padding) / 1000) * 1000;
  const yMax = Math.ceil((maxP + padding) / 1000) * 1000;

  const maxVol = data.length ? Math.max(...data.map((d) => d.volume)) : 1;

  const last3 = data.slice(-3);

  return (
    <div className="space-y-4">
      {estateId !== 0 && (
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className={`px-3 py-1 text-xs rounded-full transition ${
                  period === p.key
                    ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                    : "text-white/60 hover:text-white/60 border border-white/[0.06]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowRooms(!showRooms)}
            className={`px-3 py-1 text-xs rounded-full transition ${
              showRooms
                ? "bg-stone-500/20 text-stone-400 border border-stone-500/30"
                : "text-white/60 hover:text-white/60 border border-white/[0.06]"
            }`}
          >
            按房型
          </button>
        </div>
      )}

      {showRooms && (
        <div className="flex gap-5 flex-wrap">
          {last3.map((d) => {
            const [y, mo] = d.month.split("-");
            const label = `${y.slice(2)}年${MONTH_LABELS[mo] || mo}`;
            const row = chartData.find((c) => c.month === d.month) as Record<string, unknown> | undefined;
            const rooms = [
              { key: "r1", label: "1房", color: "#f97316" },
              { key: "r2", label: "2房", color: "#22c55e" },
              { key: "r3", label: "3房", color: "#a855f7" },
            ];
            return (
              <div key={d.month} className="space-y-1.5">
                <span className="text-xs text-white/50">{label}</span>
                {rooms.map(({ key, label: rl, color }) => {
                  const val = row?.[key] as number | null;
                  return (
                    <div key={key} className="flex items-baseline gap-2">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
                      <span className="text-[11px] text-white/50">{rl}</span>
                      {val != null ? (
                        <span className="text-sm font-semibold text-white/70">${val.toLocaleString()}</span>
                      ) : (
                        <span className="text-xs text-white/60">—</span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {loading && <p className="text-xs text-white/50">載入中...</p>}

      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 5, right: 20, left: 5, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
              interval={Math.max(0, Math.floor(chartData.length / 6))}
              angle={-45}
              textAnchor="end"
              height={45}
            />
            <YAxis
              yAxisId="price"
              tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[yMin, yMax]}
              tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
              width={55}
            />
            <YAxis
              yAxisId="volume"
              orientation="right"
              tick={false}
              axisLine={false}
              domain={[0, maxVol * 1.2]}
              width={0}
            />
            <Tooltip
              contentStyle={{
                background: "rgba(24,24,27,0.95)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: "10px",
                fontSize: "13px",
                padding: "10px 14px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
              }}
              labelStyle={{ color: "rgba(255,255,255,0.7)", fontWeight: "bold", marginBottom: 4 }}
              formatter={(value: number, name: string) => {
                if (name === "volume") return [`${value}宗`, "成交量"];
                const labels: Record<string, string> = { avg_price_per_sqft: "整體", r1: "1房", r2: "2房", r3: "3房" };
                return [`$${value.toLocaleString()}/呎`, labels[name] || name];
              }}
            />
            <Bar
              yAxisId="volume"
              dataKey="volume"
              fill="rgba(100,116,139,0.15)"
              radius={[2, 2, 0, 0]}
              maxBarSize={16}
            />
            <Line
              yAxisId="price"
              type="monotone"
              dataKey="avg_price_per_sqft"
              stroke="#3b82f6"
              strokeWidth={2.5}
              dot={{ r: 2, fill: "#3b82f6", strokeWidth: 0 }}
              activeDot={{ r: 5, fill: "#3b82f6", stroke: "#18181b", strokeWidth: 2 }}
              name="avg_price_per_sqft"
            />
            <Line
              yAxisId="price"
              type="monotone"
              dataKey="r1"
              stroke="#f97316"
              strokeWidth={showRooms ? 1.5 : 0}
              strokeDasharray="4 3"
              dot={false}
              name="r1"
            />
            <Line
              yAxisId="price"
              type="monotone"
              dataKey="r2"
              stroke="#22c55e"
              strokeWidth={showRooms ? 1.5 : 0}
              strokeDasharray="4 3"
              dot={false}
              name="r2"
            />
            <Line
              yAxisId="price"
              type="monotone"
              dataKey="r3"
              stroke="#a855f7"
              strokeWidth={showRooms ? 1.5 : 0}
              strokeDasharray="4 3"
              dot={false}
              name="r3"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
