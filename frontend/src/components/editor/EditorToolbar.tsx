"use client";

import { useLayoutStore } from "@/stores/layout-store";
import type { EditorTool } from "@/engine/types";

interface ToolDef {
  tool: EditorTool;
  icon: string;
  label: string;
  key: string;
}

const TOOLS: ToolDef[] = [
  { tool: "select", icon: "+", label: "選取", key: "S" },
  { tool: "wall", icon: "┼", label: "牆體", key: "W" },
  { tool: "room", icon: "▢", label: "房間", key: "R" },
  { tool: "door", icon: "⊢", label: "門", key: "D" },
  { tool: "window", icon: "□", label: "窗", key: "N" },
  { tool: "stair", icon: "上调", label: "樓梯", key: "" },
  { tool: "pillar", icon: "▪", label: "柱", key: "" },
  { tool: "label", icon: "T", label: "標籤", key: "L" },
  { tool: "text", icon: "A", label: "文字", key: "T" },
  { tool: "dimension", icon: "↔", label: "尺寸", key: "" },
  { tool: "measure", icon: ">>", label: "量尺", key: "M" },
];

const BUILD_TOOLS = TOOLS.slice(0, 7);
const ANNOTATE_TOOLS = TOOLS.slice(7, 10);
const MEASURE_TOOLS = TOOLS.slice(10, 11);

function ToolButton({
  def,
  active,
  onClick,
}: {
  def: ToolDef;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={`${def.label}${def.key ? ` (${def.key})` : ""}`}
      className={`relative flex flex-col items-center justify-center w-10 h-10 rounded transition-colors ${
        active
          ? "bg-blue-500 text-white"
          : "text-gray-700 hover:bg-gray-100"
      }`}
    >
      <span className="text-base leading-none">{def.icon}</span>
      <span className="text-[10px] leading-tight mt-0.5">{def.label}</span>
      {def.key && (
        <span
          className={`absolute top-0.5 right-0.5 text-[10px] leading-none px-0.5 rounded ${
            active ? "text-blue-100" : "text-gray-400"
          }`}
        >
          {def.key}
        </span>
      )}
    </button>
  );
}

function CategoryHeader({ label }: { label: string }) {
  return (
    <div className="text-[11px] text-gray-400 text-center px-1 pt-2 pb-1">
      {label}
    </div>
  );
}

function Divider() {
  return <div className="border-t border-gray-200 mx-2 my-1" />;
}

export default function EditorToolbar() {
  const tool = useLayoutStore((s) => s.tool);
  const setTool = useLayoutStore((s) => s.setTool);
  const gridSnap = useLayoutStore((s) => s.gridSnap);
  const showMeasurements = useLayoutStore((s) => s.showMeasurements);
  const toggleGrid = useLayoutStore((s) => s.toggleGrid);
  const toggleMeasurements = useLayoutStore((s) => s.toggleMeasurements);

  return (
    <aside className="flex flex-col items-center w-14 h-full bg-white border-r border-gray-200 py-1 overflow-y-auto">
      <CategoryHeader label="建構" />
      {BUILD_TOOLS.map((def) => (
        <ToolButton
          key={def.tool}
          def={def}
          active={tool === def.tool}
          onClick={() => setTool(def.tool)}
        />
      ))}

      <Divider />

      <CategoryHeader label="標註" />
      {ANNOTATE_TOOLS.map((def) => (
        <ToolButton
          key={def.tool}
          def={def}
          active={tool === def.tool}
          onClick={() => setTool(def.tool)}
        />
      ))}

      <Divider />

      <CategoryHeader label="測量" />
      {MEASURE_TOOLS.map((def) => (
        <ToolButton
          key={def.tool}
          def={def}
          active={tool === def.tool}
          onClick={() => setTool(def.tool)}
        />
      ))}

      <div className="flex-1" />

      <Divider />

      <button
        onClick={toggleGrid}
        title="網格吸附"
        className={`flex flex-col items-center justify-center w-10 h-10 rounded transition-colors ${
          gridSnap ? "bg-blue-500 text-white" : "text-gray-700 hover:bg-gray-100"
        }`}
      >
        <span className="text-base leading-none">▦</span>
        <span className="text-[10px] leading-tight mt-0.5">網格</span>
      </button>

      <button
        onClick={toggleMeasurements}
        title="顯示尺寸"
        className={`flex flex-col items-center justify-center w-10 h-10 rounded transition-colors ${
          showMeasurements
            ? "bg-blue-500 text-white"
            : "text-gray-700 hover:bg-gray-100"
        }`}
      >
        <span className="text-base leading-none">#</span>
        <span className="text-[10px] leading-tight mt-0.5">尺寸</span>
      </button>
    </aside>
  );
}
