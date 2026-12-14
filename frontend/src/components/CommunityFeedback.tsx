"use client";

interface RiskFactors {
  maintenance_cost: string;
  noise_level: string;
  pest_risk: string;
  elevator_reliability: string;
  resale_difficulty: string;
}

interface Props {
  pros: string[];
  cons: string[];
  userComplaints: string[];
  riskFactors: RiskFactors;
}

const RISK_LABELS: Record<string, string> = {
  maintenance_cost: "維修成本",
  noise_level: "噪音程度",
  pest_risk: "蟲鼠風險",
  elevator_reliability: "電梯可靠性",
  resale_difficulty: "轉售難度",
};

const RISK_INVERTED = new Set(["elevator_reliability"]);

function getRiskColor(key: string, value: string): string {
  const isInverted = RISK_INVERTED.has(key);
  if (isInverted) {
    return value === "high" ? "text-emerald-400" : value === "medium" ? "text-amber-400" : "text-red-400";
  }
  return value === "low" ? "text-emerald-400" : value === "medium" ? "text-amber-400" : "text-red-400";
}

function getRiskBg(key: string, value: string): string {
  const isInverted = RISK_INVERTED.has(key);
  if (isInverted) {
    return value === "high" ? "bg-emerald-500/10 border-emerald-500/20" : value === "medium" ? "bg-amber-500/10 border-amber-500/20" : "bg-red-500/10 border-red-500/20";
  }
  return value === "low" ? "bg-emerald-500/10 border-emerald-500/20" : value === "medium" ? "bg-amber-500/10 border-amber-500/20" : "bg-red-500/10 border-red-500/20";
}

const RISK_TEXT: Record<string, string> = {
  low: "低",
  medium: "中",
  high: "高",
};

export default function CommunityFeedback({ pros, cons, userComplaints, riskFactors }: Props) {
  return (
    <div className="space-y-5">
      {/* 優缺點 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03] p-4">
          <h3 className="font-semibold text-emerald-400 mb-3 text-sm">優點</h3>
          <ul className="space-y-2">
            {pros.map((p, i) => (
              <li key={i} className="text-sm text-white/60 flex items-start gap-2">
                <span className="text-emerald-400 mt-0.5">+</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.03] p-4">
          <h3 className="font-semibold text-red-400 mb-3 text-sm">缺點</h3>
          <ul className="space-y-2">
            {cons.map((c, i) => (
              <li key={i} className="text-sm text-white/60 flex items-start gap-2">
                <span className="text-red-400 mt-0.5">-</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 用家投訴 */}
      <div className="rounded-xl border border-white/[0.06] p-4">
        <h3 className="font-semibold mb-1 text-sm text-white/70">用家真實反映</h3>
        <p className="text-[11px] text-white/45 mb-3">綜合 LIHKG 連登、香港討論區、親子王國等討論</p>
        <div className="flex flex-wrap gap-2">
          {userComplaints.map((c, i) => (
            <span key={i} className="px-3 py-1.5 text-xs rounded-full bg-white/[0.04] text-white/60 border border-white/[0.04]">
              {c}
            </span>
          ))}
        </div>
      </div>

      {/* 風險評估 */}
      <div className="rounded-xl border border-white/[0.06] p-4">
        <h3 className="font-semibold mb-3 text-sm text-white/70">風險評估</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(riskFactors).map(([key, value]) => (
            <div key={key} className={`rounded-xl border p-3 text-center ${getRiskBg(key, value)}`}>
              <p className="text-[11px] text-white/50 mb-1">{RISK_LABELS[key]}</p>
              <p className={`font-bold text-sm ${getRiskColor(key, value)}`}>{RISK_TEXT[value]}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
