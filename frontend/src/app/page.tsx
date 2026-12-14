import { api, Estate, RoomGroup } from "@/lib/api";
import EstateCard from "@/components/EstateCard";
import RoomTrendChart from "@/components/RoomTrendChart";
import PropertyIndexChart from "@/components/PropertyIndexChart";
import NewPropertiesTable from "@/components/NewPropertiesTable";
import DashboardTabs from "@/components/DashboardTabs";
import DesignTab from "@/components/tabs/DesignTab";
import SegmentTab from "@/components/tabs/SegmentTab";

export const dynamic = "force-dynamic";

export default async function Home() {
  let estates: Estate[] = [];
  let roomData: Record<string, RoomGroup> = {};
  try {
    [estates, roomData] = await Promise.all([
      api.getEstates(),
      api.getTransactionsByRoom(),
    ]);
  } catch {
    return (
      <div className="text-center py-20 text-white/60">
        <div className="inline-flex w-16 h-16 rounded-2xl bg-white/5 border border-white/10 items-center justify-center text-2xl mb-4 text-white/60">
          !
        </div>
        <p className="text-lg font-medium text-white/60">無法連接 API</p>
        <p className="text-sm mt-2 text-white/50">請確認後端已啟動</p>
      </div>
    );
  }

  const memberEstateIds = new Set(
    estates
      .filter((e) => e.is_group)
      .flatMap((e) => e.member_estates || [])
  );
  const displayEstates = estates.filter((e) => !memberEstateIds.has(e.id));

  const totalTxns = displayEstates.reduce((s, e) => s + (e.transaction_count_30d || 0), 0);
  const avgPsf = Math.round(displayEstates.reduce((s, e) => s + e.avg_price_per_sqft, 0) / displayEstates.length);

  const overview = (
    <div className="space-y-10 animate-fade-in">
      {/* Hero */}
      <div className="text-center py-12">
        <h1 className="text-5xl font-bold mb-3">
          <span className="gradient-text">HK</span>{" "}
          <span className="text-white/90">Flat Value Finder</span>
        </h1>
        <p className="text-white/60 text-lg">
          四小龍 · 啟德河東 / 河西 / 跑道區 · 九龍站 · 奧運 — 找出最筍的單位
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="glass rounded-xl p-6 text-center glow-hover">
          <p className="text-3xl font-bold text-slate-300">{totalTxns}</p>
          <p className="text-xs text-white/50 mt-2 uppercase tracking-wider">30日成交</p>
        </div>
        <div className="glass rounded-xl p-6 text-center glow-hover">
          <p className="text-3xl font-bold text-stone-400">${avgPsf.toLocaleString()}</p>
          <p className="text-xs text-white/50 mt-2 uppercase tracking-wider">平均呎價</p>
        </div>
        <div className="glass rounded-xl p-6 text-center glow-hover">
          <p className="text-3xl font-bold text-cyan-400">{displayEstates.length}</p>
          <p className="text-xs text-white/50 mt-2 uppercase tracking-wider">追蹤屋苑</p>
        </div>
      </div>

      {/* Estate Grid */}
      <div>
        <h2 className="text-xl font-semibold text-white/80 mb-5">屋苑總覽</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayEstates.map((estate) => (
            <EstateCard key={estate.id} estate={estate} />
          ))}
        </div>
      </div>

      {/* Chart */}
      <div className="glass rounded-2xl p-6 glow-hover">
        <h2 className="text-lg font-semibold text-white/80 mb-1">最近成交走勢</h2>
        <p className="text-sm text-white/50 mb-5">按間隔分類 — 各類型平均呎價趨勢</p>
        <RoomTrendChart rooms={roomData} />
      </div>
    </div>
  );

  const market = (
    <div className="space-y-8 animate-fade-in">
      <div className="text-center py-8">
        <h1 className="text-4xl font-bold mb-3">
          <span className="gradient-text">市場</span>{" "}
          <span className="text-white/90">概覽</span>
        </h1>
        <p className="text-white/60 text-lg">
          中原樓價指數 · 一手樓資訊 — 掌握最新市場動態
        </p>
      </div>
      <PropertyIndexChart />
      <NewPropertiesTable />
    </div>
  );

  return (
    <DashboardTabs
      overview={overview}
      market={market}
      design={<DesignTab />}
      segment={<SegmentTab />}
    />
  );
}
