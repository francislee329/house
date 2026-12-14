"use client";

interface CameraPresetsProps {
  onPresetChange: (preset: string) => void;
}

const PRESETS = [
  { id: "corner", label: "角落視角" },
  { id: "top", label: "俯視" },
  { id: "front", label: "正面" },
  { id: "side", label: "側面" },
  { id: "walk", label: " walkthrough" },
];

export default function CameraPresets({ onPresetChange }: CameraPresetsProps) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-xs text-gray-500">視角：</span>
      {PRESETS.map((preset) => (
        <button
          key={preset.id}
          onClick={() => onPresetChange(preset.id)}
          className={`text-xs px-2 py-1 rounded ${
            preset.id === "walk"
              ? "bg-emerald-500/80 text-white hover:bg-emerald-500"
              : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
          }`}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}
