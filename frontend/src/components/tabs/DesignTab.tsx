"use client";

import dynamic from "next/dynamic";

const DesignPage = dynamic(() => import("@/app/3d-design/page"), {
  ssr: false,
  loading: () => (
    <div className="h-96 bg-white/5 rounded-xl flex items-center justify-center text-white/50">
      載入 3D 設計中...
    </div>
  ),
});

export default function DesignTab() {
  return <DesignPage />;
}
