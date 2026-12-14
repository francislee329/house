"use client";

import { useState, useEffect } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { api, PropertyIndexPoint, PropertyIndexLatest } from "@/lib/api";

const REGION_LABELS: Record<string, string> = {
  overall: "整體",
  hong_kong: "港島",
  kowloon: "九龍",
  nt_east: "新界東",
  nt_west: "新界西",
};

const REGION_COLORS: Record<string, string> = {
  overall: "#3b82f6",
  hong_kong: "#10b981",
  kowloon: "#f59e0b",
  nt_east: "#ef4444",
  nt_west: "#8b5cf6",
};

const UNIT_SIZE_LABELS: Record<string, string> = {
  all: "整體",
  large: "大型單位",
  medium_small: "中小型單位",
};

interface Props {
  height?: number;
}

export default function PropertyIndexChart({ height = 350 }: Props) {
  const [data, setData] = useState<PropertyIndexPoint[]>([]);
  const [latest, setLatest] = useState<PropertyIndexLatest>({});
  const [indexType, setIndexType] = useState<"CCL" | "CCI">("CCL");
  const [view, setView] = useState<"region" | "unit_size">("region");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.getPropertyIndex({ index_type: indexType, months: 24 }),
      api.getPropertyIndexLatest(),
    ])
      .then(([idx, lat]) => {
        setData(idx);
        setLatest(lat);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [indexType]);

  const regions = view === "region"
    ? ["overall", "hong_kong", "kowloon", "nt_east", "nt_west"]
    : ["all", "large", "medium_small"];

  const labels = view === "region" ? REGION_LABELS : UNIT_SIZE_LABELS;
  const colors = view === "region"
    ? REGION_COLORS
    : { all: "#3b82f6", large: "#10b981", medium_small: "#f59e0b" };

  // Group data by region/unit_size and compute tight y-axis domain
  const chartData = data.reduce((acc, point) => {
    const key = point.region === "overall" && point.unit_size === "all"
      ? "overall"
      : point.region !== "overall" ? point.region : point.unit_size;
    
    const existing = acc.find((d) => d.date === point.date);
    if (existing) {
      existing[key] = point.value;
    } else {
      acc.push({ date: point.date, [key]: point.value });
    }
    return acc;
  }, [] as Record<string, string | number>[]);

  // Compute tight y-axis domain from actual data values
  const allValues = chartData.flatMap((d) =>
    regions.filter((r) => d[r] !== undefined).map((r) => d[r] as number)
  );
  const dataMin = Math.min(...allValues);
  const dataMax = Math.max(...allValues);
  const padding = (dataMax - dataMin) * 0.15 || 5;
  const yMin = Math.floor((dataMin - padding) * 10) / 10;
  const yMax = Math.ceil((dataMax + padding) * 10) / 10;

  const formatDate = (date: string) => {
    const [y, m, d] = date.split("-");
    return `${y.slice(2)}/${m}`;
  };

  const latestData = indexType === "CCL" ? latest.CCL : latest.CCI;

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-bold text-white">
            {indexType === "CCL" ? "中原城市領先指數 (CCL)" : "中原城市指數 (CCI)"}
          </h3>
          {latestData && (
            <div className="flex items-center gap-3 mt-1">
              <span className="text-2xl font-bold text-white">{latestData.value.toFixed(2)}</span>
              {latestData.change_week_pct !== null && (
                <span className={`text-sm font-medium ${latestData.change_week_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {latestData.change_week_pct >= 0 ? "+" : ""}{latestData.change_week_pct.toFixed(2)}%
                </span>
              )}
              {latestData.change_month_pct !== null && (
                <span className={`text-xs ${latestData.change_month_pct >= 0 ? "text-emerald-400/70" : "text-red-400/70"}`}>
                  月變幅: {latestData.change_month_pct >= 0 ? "+" : ""}{latestData.change_month_pct.toFixed(2)}%
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setIndexType("CCL")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              indexType === "CCL" ? "bg-blue-600 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            CCL
          </button>
          <button
            onClick={() => setIndexType("CCI")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              indexType === "CCI" ? "bg-blue-600 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            CCI
          </button>
          <div className="w-px bg-zinc-700 mx-1" />
          <button
            onClick={() => setView("region")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              view === "region" ? "bg-zinc-700 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            按地區
          </button>
          <button
            onClick={() => setView("unit_size")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              view === "unit_size" ? "bg-zinc-700 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            按單位
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center" style={{ height }}>
          <div className="text-zinc-500">載入中...</div>
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex items-center justify-center" style={{ height }}>
          <div className="text-zinc-500">暫無數據 — 請先執行 seed</div>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fill: "#a1a1aa", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "#3f3f46" }}
              tickFormatter={formatDate}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fill: "#a1a1aa", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "#3f3f46" }}
              width={55}
              domain={[yMin, yMax]}
              tickCount={6}
            />
            <Tooltip
              contentStyle={{
                background: "#18181b",
                border: "1px solid #3f3f46",
                borderRadius: "10px",
                fontSize: "13px",
                padding: "10px 14px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
              }}
              labelStyle={{ color: "#e4e4e7", fontWeight: "bold", marginBottom: 6 }}
              formatter={(value: number, name: string) => [
                value.toFixed(2),
                labels[name] || name,
              ]}
            />
            <Legend
              formatter={(value) => labels[value] || value}
              wrapperStyle={{ fontSize: "12px", color: "#a1a1aa" }}
            />
            {regions.map((region) => (
              <Line
                key={region}
                type="monotone"
                dataKey={region}
                stroke={colors[region]}
                strokeWidth={region === "overall" ? 2.5 : 1.5}
                dot={false}
                activeDot={{ r: 5, stroke: "#18181b", strokeWidth: 2 }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
