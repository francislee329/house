"use client";

import { useState, useEffect, useCallback } from "react";
import { api, NewProperty, NewPropertyPriceList, NewPropertyTransaction } from "@/lib/api";

const STATUS_COLORS: Record<string, string> = {
  "出售中": "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  "即將發售": "bg-amber-500/15 text-amber-400 border-amber-500/20",
  "已售罄": "bg-zinc-500/15 text-zinc-400 border-zinc-500/20",
};

interface Props {
  height?: number;
}

export default function NewPropertiesTable({ height = 400 }: Props) {
  const [data, setData] = useState<NewProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [priceLists, setPriceLists] = useState<NewPropertyPriceList[]>([]);
  const [transactions, setTransactions] = useState<NewPropertyTransaction[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.getNewProperties()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleExpand = useCallback(async (prop: NewProperty) => {
    if (expandedId === prop.id) {
      setExpandedId(null);
      setPriceLists([]);
      setTransactions([]);
      return;
    }
    setExpandedId(prop.id);
    setLoadingDetails(true);
    try {
      const [pl, tx] = await Promise.all([
        api.getNewPropertyPriceLists(prop.id),
        api.getNewPropertyTransactions(prop.id),
      ]);
      setPriceLists(pl);
      setTransactions(tx);
    } catch {
      setPriceLists([]);
      setTransactions([]);
    } finally {
      setLoadingDetails(false);
    }
  }, [expandedId]);

  const filtered = filter === "all"
    ? data
    : data.filter((p) => p.status === filter);

  const statusCounts = data.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const formatPrice = (price: number | null) => {
    if (!price) return "-";
    if (price >= 100000000) return `$${(price / 100000000).toFixed(1)}億`;
    if (price >= 10000) return `$${(price / 10000).toFixed(0)}萬`;
    return `$${price.toLocaleString()}`;
  };

  const formatDate = (date: string | null) => {
    if (!date) return "-";
    const [y, m, d] = date.split("-");
    return `${y}/${m}/${d}`;
  };

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-bold text-white">一手樓信息</h3>
          <p className="text-xs text-zinc-500 mt-0.5">中原地產新盤資訊 — 點擊查看價單歷史及成交紀錄</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              filter === "all" ? "bg-slate-700 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            全部 ({data.length})
          </button>
          {Object.entries(statusCounts).map(([status, count]) => (
            <button
              key={status}
              onClick={() => setFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filter === status ? "bg-slate-700 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
              }`}
            >
              {status} ({count})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center" style={{ height }}>
          <div className="text-zinc-500">載入中...</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex items-center justify-center" style={{ height }}>
          <div className="text-zinc-500">暫無數據 — 請先執行 seed</div>
        </div>
      ) : (
        <div className="overflow-x-auto" style={{ maxHeight: height }}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="text-left py-2 px-3 text-zinc-500 font-medium w-8"></th>
                <th className="text-left py-2 px-3 text-zinc-500 font-medium">項目名稱</th>
                <th className="text-left py-2 px-3 text-zinc-500 font-medium">地區</th>
                <th className="text-center py-2 px-3 text-zinc-500 font-medium">狀態</th>
                <th className="text-right py-2 px-3 text-zinc-500 font-medium">入場價</th>
                <th className="text-right py-2 px-3 text-zinc-500 font-medium">2房呎價</th>
                <th className="text-center py-2 px-3 text-zinc-500 font-medium">首份價單</th>
                <th className="text-left py-2 px-3 text-zinc-500 font-medium min-w-[200px]">同區二手樓頭3名</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((prop) => (
                <ExpandableRow
                  key={prop.id}
                  prop={prop}
                  expanded={expandedId === prop.id}
                  loadingDetails={loadingDetails && expandedId === prop.id}
                  priceLists={expandedId === prop.id ? priceLists : []}
                  transactions={expandedId === prop.id ? transactions : []}
                  onToggle={handleExpand}
                  formatPrice={formatPrice}
                  formatDate={formatDate}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ExpandableRow({
  prop,
  expanded,
  loadingDetails,
  priceLists,
  transactions,
  onToggle,
  formatPrice,
  formatDate,
}: {
  prop: NewProperty;
  expanded: boolean;
  loadingDetails: boolean;
  priceLists: NewPropertyPriceList[];
  transactions: NewPropertyTransaction[];
  onToggle: (prop: NewProperty) => void;
  formatPrice: (price: number | null) => string;
  formatDate: (date: string | null) => string;
}) {
  return (
    <>
      <tr
        className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors cursor-pointer"
        onClick={() => onToggle(prop)}
      >
        <td className="py-2.5 px-3 text-zinc-500 text-xs">
          {expanded ? "▼" : "▶"}
        </td>
        <td className="py-2.5 px-3">
          <a
            href={prop.property_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-400 hover:text-slate-300 font-medium"
            onClick={(e) => e.stopPropagation()}
          >
            {prop.name}
          </a>
        </td>
        <td className="py-2.5 px-3 text-zinc-300">{prop.district || "-"}</td>
        <td className="py-2.5 px-3 text-center">
          <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border ${STATUS_COLORS[prop.status] || "bg-zinc-500/15 text-zinc-400 border-zinc-500/20"}`}>
            {prop.status}
          </span>
        </td>
        <td className="py-2.5 px-3 text-right font-medium text-amber-400">
          {formatPrice(prop.starting_price)}
        </td>
        <td className="py-2.5 px-3 text-right font-medium text-emerald-400">
          {prop.price_per_sqft_2room ? `$${prop.price_per_sqft_2room.toLocaleString()}/呎` : "-"}
        </td>
        <td className="py-2.5 px-3 text-center text-zinc-400 text-xs">
          {formatDate(prop.first_price_list_date)}
        </td>
        <td className="py-2.5 px-3">
          {prop.peer_estates && prop.peer_estates.length > 0 ? (
            <div className="flex flex-col gap-0.5">
              {prop.peer_estates.map((peer, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="text-zinc-400 truncate max-w-[120px]">{peer.name}</span>
                  <span className="text-white/60 font-medium">${peer.avg_price_per_sqft.toLocaleString()}/呎</span>
                </div>
              ))}
            </div>
          ) : (
            <span className="text-zinc-600 text-xs">-</span>
          )}
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={8} className="p-0">
            <div className="bg-zinc-900 border-b border-zinc-800 px-6 py-4">
              {loadingDetails ? (
                <div className="text-zinc-500 text-sm py-4 text-center">載入中...</div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Price Lists */}
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-300 mb-2 flex items-center gap-2">
                      <span className="text-slate-400">價單歷史</span>
                      <span className="text-xs text-zinc-500">({priceLists.length})</span>
                    </h4>
                    {priceLists.length > 0 ? (
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-zinc-800">
                            <th className="text-left py-1.5 px-2 text-zinc-500 font-medium">日期</th>
                            <th className="text-left py-1.5 px-2 text-zinc-500 font-medium">價單編號</th>
                            <th className="text-left py-1.5 px-2 text-zinc-500 font-medium"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {priceLists.map((pl) => (
                            <tr key={pl.id} className="border-b border-zinc-800/50">
                              <td className="py-1.5 px-2 text-zinc-300">{formatDate(pl.date)}</td>
                              <td className="py-1.5 px-2 text-zinc-300 font-medium">{pl.number}</td>
                              <td className="py-1.5 px-2">
                                {pl.pdf_url ? (
                                  <a
                                    href={pl.pdf_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-slate-400 hover:text-slate-300"
                                  >
                                    [PDF]
                                  </a>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-xs text-zinc-600 py-2">暫無價單紀錄</p>
                    )}
                  </div>

                  {/* Transactions */}
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-300 mb-2 flex items-center gap-2">
                      <span className="text-emerald-400">成交紀錄</span>
                      <span className="text-xs text-zinc-500">({transactions.length})</span>
                    </h4>
                    {transactions.length > 0 ? (
                      <div className="max-h-[250px] overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-zinc-800">
                              <th className="text-left py-1.5 px-2 text-zinc-500 font-medium">日期</th>
                              <th className="text-left py-1.5 px-2 text-zinc-500 font-medium">地址</th>
                              <th className="text-center py-1.5 px-2 text-zinc-500 font-medium">間隔</th>
                              <th className="text-right py-1.5 px-2 text-zinc-500 font-medium">成交價</th>
                              <th className="text-right py-1.5 px-2 text-zinc-500 font-medium">面積</th>
                              <th className="text-right py-1.5 px-2 text-zinc-500 font-medium">呎價</th>
                            </tr>
                          </thead>
                          <tbody>
                            {transactions.map((tx) => (
                              <tr key={tx.id} className="border-b border-zinc-800/50">
                                <td className="py-1.5 px-2 text-zinc-300">{formatDate(tx.sale_date)}</td>
                                <td className="py-1.5 px-2 text-zinc-400 truncate max-w-[140px]">{tx.address}</td>
                                <td className="py-1.5 px-2 text-zinc-300 text-center">{tx.layout}</td>
                                <td className="py-1.5 px-2 text-amber-400 text-right font-medium">{formatPrice(tx.price)}</td>
                                <td className="py-1.5 px-2 text-zinc-400 text-right">{tx.area_sqft}呎</td>
                                <td className="py-1.5 px-2 text-emerald-400 text-right font-medium">${tx.price_per_sqft.toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-600 py-2">暫無成交紀錄</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
