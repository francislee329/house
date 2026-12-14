"use client";

import dynamic from "next/dynamic";

const SegmentPage = dynamic(() => import("@/app/segment-viewer/page"), {
  ssr: false,
  loading: () => (
    <div className="h-96 bg-white/5 rounded-xl flex items-center justify-center text-white/50">
      載入 3D 分割中...
    </div>
  ),
});

export default function SegmentTab() {
  return <SegmentPage />;
}
