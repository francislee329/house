"use client";

interface DeveloperInfo {
  rating: string;
  label: string;
  name_zh: string;
  description: string;
  pros: string[];
  cons: string[];
}

interface Props {
  developer: string;
  info?: DeveloperInfo;
  showDescription?: boolean;
}

const RATING_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  S: { bg: "bg-amber-500/15", text: "text-amber-400", border: "border-amber-500/20" },
  A: { bg: "bg-emerald-500/15", text: "text-emerald-400", border: "border-emerald-500/20" },
  B: { bg: "bg-slate-500/15", text: "text-slate-400", border: "border-slate-500/20" },
  C: { bg: "bg-white/[0.04]", text: "text-white/50", border: "border-white/[0.06]" },
};

export default function DeveloperBadge({ developer, info, showDescription = false }: Props) {
  if (!info) return <span className="text-white/50">{developer}</span>;

  const style = RATING_STYLES[info.rating] || RATING_STYLES.B;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className={`inline-flex items-center px-2 py-0.5 text-xs font-bold rounded-lg border ${style.bg} ${style.text} ${style.border}`}>
          {info.rating}
        </span>
        <span className="font-medium text-white/70">{info.name_zh}</span>
        <span className="text-xs text-white/50">({developer})</span>
      </div>
      {showDescription && (
        <div className="text-sm text-white/50 space-y-1 ml-1">
          <p>{info.description}</p>
          {info.pros.length > 0 && (
            <p className="text-emerald-400/70">
              {info.pros.join(" · ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function DeveloperRatingLegend() {
  const ratings = [
    { rating: "S", label: "第一梯隊", desc: "頂級品質、抗跌力最強" },
    { rating: "A", label: "第二梯隊", desc: "設計感強、品質中上" },
    { rating: "B", label: "第三梯隊", desc: "性價比高、手工因盤而異" },
  ];

  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {ratings.map((r) => {
        const style = RATING_STYLES[r.rating];
        return (
          <span key={r.rating} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${style.bg} ${style.text} ${style.border}`}>
            <span className="font-bold">{r.rating}</span>
            <span>{r.label}</span>
          </span>
        );
      })}
    </div>
  );
}
