"use client";

interface School {
  name: string;
  type: "官立" | "津貼" | "直資";
}

interface SchoolNetInfo {
  name_zh: string;
  district: string;
  description: string;
  top_schools: (string | School)[];
}

interface Props {
  net: string;
  info?: SchoolNetInfo;
}

const TYPE_COLORS: Record<string, string> = {
  "官立": "bg-slate-500/15 text-slate-400 border-slate-500/20",
  "津貼": "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  "直資": "bg-amber-500/15 text-amber-400 border-amber-500/20",
};

function getSchoolName(school: string | School): string {
  return typeof school === "string" ? school : school.name;
}

function getSchoolType(school: string | School): string | null {
  return typeof school === "string" ? null : school.type;
}

export default function SchoolNetBadge({ net, info }: Props) {
  if (!info || !info.district) {
    return <span className="text-white/60">校網 {net}</span>;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="px-2 py-0.5 text-xs font-bold rounded-lg bg-stone-500/15 text-stone-400 border border-stone-500/20">
          {net}校網
        </span>
        <span className="font-medium text-white/80">{info.name_zh}</span>
        <span className="text-xs text-white/50">({info.district})</span>
      </div>
      <div className="text-sm text-white/60 space-y-1 ml-1">
        <p>{info.description}</p>
        {info.top_schools.length > 0 && (
          <div>
            <p className="text-[11px] text-white/50 uppercase tracking-wider mb-1">熱門學校</p>
            <div className="flex flex-wrap gap-1.5">
              {info.top_schools.map((school, i) => {
                const name = getSchoolName(school);
                const type = getSchoolType(school);
                return (
                  <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-lg bg-white/[0.04] text-white/50 border border-white/[0.04]">
                    {type && (
                      <span className={`px-1 py-0 text-[10px] rounded border ${TYPE_COLORS[type] || "bg-white/[0.04] text-white/50 border-white/[0.06]"}`}>
                        {type}
                      </span>
                    )}
                    {name}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
