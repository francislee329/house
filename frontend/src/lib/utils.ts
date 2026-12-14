export function formatPrice(price: number): string {
  if (price >= 100000000) {
    return `$${(price / 10000000).toFixed(1)}億`;
  }
  if (price >= 10000) {
    return `$${(price / 10000).toFixed(0)}萬`;
  }
  return `$${price.toLocaleString()}`;
}

export function formatPricePerSqft(psf: number): string {
  return `$${psf.toLocaleString()}`;
}

export function scoreColor(score: number): string {
  if (score >= 80) return "text-emerald-400";
  if (score >= 60) return "text-amber-400";
  return "text-red-400";
}

export function scoreBg(score: number): string {
  if (score >= 80) return "bg-emerald-500/20 border-emerald-500/30";
  if (score >= 60) return "bg-amber-500/20 border-amber-500/30";
  return "bg-red-500/20 border-red-500/30";
}

export function scoreLabel(score: number): string {
  if (score >= 80) return "筍盤";
  if (score >= 60) return "合理";
  return "偏貴";
}

const DIRECTION_LABELS: Record<string, string> = {
  N: "北", S: "南", E: "東", W: "西",
  NE: "東北", NW: "西北", SE: "東南", SW: "西南",
};

export function formatDirection(dir: string): string {
  if (!dir || dir === "unknown") return "未知";
  return DIRECTION_LABELS[dir] || dir;
}

export function formatRoomWindows(rooms: string[] | { name: string; window_facing: string }[]): string {
  if (!rooms || rooms.length === 0) return "";
  if (typeof rooms[0] === "string") return "";
  const items = rooms as { name: string; window_facing: string }[];
  return items
    .filter(r => r.window_facing && r.window_facing !== "unknown")
    .map(r => `${r.name} ${formatDirection(r.window_facing)}`)
    .join("、");
}
