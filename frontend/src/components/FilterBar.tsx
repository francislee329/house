"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Estate } from "@/lib/api";

interface Props {
  estates: Estate[];
}

export default function FilterBar({ estates }: Props) {
  const router = useRouter();
  const [filters, setFilters] = useState({
    estate_id: "",
    min_price: "",
    max_price: "",
    min_area: "",
    bedrooms: "",
  });

  const applyFilters = () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    router.push(`/listings?${params.toString()}`);
  };

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <label className="text-[11px] text-white/50 uppercase tracking-wider">屋苑</label>
        <select
          value={filters.estate_id}
          onChange={(e) => setFilters({ ...filters, estate_id: e.target.value })}
          className="bg-white/[0.04] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white/70 focus:outline-none focus:border-slate-500/40 transition"
        >
          <option value="">全部</option>
          {estates.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[11px] text-white/50 uppercase tracking-wider">最低價</label>
        <input
          type="number"
          placeholder="不限"
          value={filters.min_price}
          onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
          className="bg-white/[0.04] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white/70 w-28 focus:outline-none focus:border-slate-500/40 transition placeholder:text-white/40"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[11px] text-white/50 uppercase tracking-wider">最高價</label>
        <input
          type="number"
          placeholder="不限"
          value={filters.max_price}
          onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
          className="bg-white/[0.04] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white/70 w-28 focus:outline-none focus:border-slate-500/40 transition placeholder:text-white/40"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[11px] text-white/50 uppercase tracking-wider">最低面積(呎)</label>
        <input
          type="number"
          placeholder="不限"
          value={filters.min_area}
          onChange={(e) => setFilters({ ...filters, min_area: e.target.value })}
          className="bg-white/[0.04] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white/70 w-24 focus:outline-none focus:border-slate-500/40 transition placeholder:text-white/40"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[11px] text-white/50 uppercase tracking-wider">房間</label>
        <select
          value={filters.bedrooms}
          onChange={(e) => setFilters({ ...filters, bedrooms: e.target.value })}
          className="bg-white/[0.04] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white/70 focus:outline-none focus:border-slate-500/40 transition"
        >
          <option value="">全部</option>
          <option value="1">1房</option>
          <option value="2">2房</option>
          <option value="3">3房</option>
        </select>
      </div>
      <button
        onClick={applyFilters}
        className="bg-slate-700 hover:bg-slate-600 text-white px-5 py-2 rounded-lg text-sm font-medium transition shadow-lg shadow-slate-700/20"
      >
        搜尋
      </button>
    </div>
  );
}
