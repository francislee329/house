"use client";

import { useState } from "react";

const TABS = [
  { id: "overview", label: "屋苑總覽" },
  { id: "market", label: "市場概覽" },
  { id: "3d-design", label: "3D 平面設計" },
  { id: "segment", label: "3D 分割" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function DashboardTabs({
  overview,
  market,
  design,
  segment,
}: {
  overview: React.ReactNode;
  market: React.ReactNode;
  design: React.ReactNode;
  segment: React.ReactNode;
}) {
  const [active, setActive] = useState<TabId>("overview");

  return (
    <div className="space-y-6">
      {/* Tab bar */}
      <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.06] w-fit">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActive(tab.id)}
            className={`px-5 py-2.5 text-sm font-medium rounded-lg transition-all ${
              active === tab.id
                ? "bg-white/10 text-white shadow-sm"
                : "text-white/60 hover:text-white/60 hover:bg-white/[0.04]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div>
        {active === "overview" && overview}
        {active === "market" && market}
        {active === "3d-design" && design}
        {active === "segment" && segment}
      </div>
    </div>
  );
}
