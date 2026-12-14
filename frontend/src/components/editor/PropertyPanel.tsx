"use client";

import { useLayoutStore } from "@/stores/layout-store";
import type { RoomType } from "@/engine/types";

const ROOM_TYPES: { value: RoomType; label: string }[] = [
  { value: "living_dining", label: "客飯廳" },
  { value: "master_bedroom", label: "主人房" },
  { value: "bedroom", label: "睡房" },
  { value: "kitchen", label: "廚房" },
  { value: "bathroom", label: "浴室" },
  { value: "balcony", label: "露台" },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-xs font-medium text-gray-500 mb-1">
      {children}
    </label>
  );
}

function NumberInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <SectionLabel>{label}</SectionLabel>
      <input
        type="number"
        value={Math.round(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
    </div>
  );
}

function TextInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <SectionLabel>{label}</SectionLabel>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
    </div>
  );
}

function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="mt-3 w-full bg-red-500 text-white text-sm font-medium py-1.5 rounded hover:bg-red-600 transition-colors"
    >
      刪除
    </button>
  );
}

function RoomProperties() {
  const selectedRoomId = useLayoutStore((s) => s.selectedRoomId);
  const rooms = useLayoutStore((s) => s.rooms);
  const updateRoom = useLayoutStore((s) => s.updateRoom);
  const deleteRoom = useLayoutStore((s) => s.deleteRoom);

  const room = rooms.find((r) => r.id === selectedRoomId);
  if (!room) return null;

  const areaSqft = ((room.w * room.h) / 1_000_000) * 10.7639;

  return (
    <>
      <div className="space-y-3">
        <TextInput
          label="名稱"
          value={room.name}
          onChange={(v) => updateRoom(room.id, { name: v })}
        />

        <div>
          <SectionLabel>類型</SectionLabel>
          <select
            value={room.type}
            onChange={(e) =>
              updateRoom(room.id, { type: e.target.value as RoomType })
            }
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {ROOM_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <NumberInput
            label="X (mm)"
            value={room.x}
            onChange={(v) => updateRoom(room.id, { x: v })}
          />
          <NumberInput
            label="Y (mm)"
            value={room.y}
            onChange={(v) => updateRoom(room.id, { y: v })}
          />
          <NumberInput
            label="寬度 (mm)"
            value={room.w}
            onChange={(v) => updateRoom(room.id, { w: v })}
          />
          <NumberInput
            label="高度 (mm)"
            value={room.h}
            onChange={(v) => updateRoom(room.id, { h: v })}
          />
        </div>

        <div>
          <SectionLabel>面積</SectionLabel>
          <p className="text-sm text-gray-700 border border-gray-200 rounded px-2 py-1 bg-gray-50">
            {areaSqft.toFixed(1)} sqft
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="has-window"
            checked={room.has_window}
            onChange={(e) =>
              updateRoom(room.id, { has_window: e.target.checked })
            }
            className="rounded"
          />
          <label htmlFor="has-window" className="text-sm text-gray-700">
            有窗戶
          </label>
        </div>
      </div>

      <DeleteButton onClick={() => deleteRoom(room.id)} />
    </>
  );
}

function SymbolProperties() {
  const selectedSymbolId = useLayoutStore((s) => s.selectedSymbolId);
  const placedSymbols = useLayoutStore((s) => s.placedSymbols);
  const updateSymbol = useLayoutStore((s) => s.updateSymbol);
  const removeSymbol = useLayoutStore((s) => s.removeSymbol);

  const symbol = placedSymbols.find((s) => s.id === selectedSymbolId);
  if (!symbol) return null;

  return (
    <>
      <div className="space-y-3">
        <div>
          <SectionLabel>符號</SectionLabel>
          <p className="text-sm text-gray-700 border border-gray-200 rounded px-2 py-1 bg-gray-50">
            {symbol.symbolId}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <NumberInput
            label="X (mm)"
            value={symbol.x}
            onChange={(v) => updateSymbol(symbol.id, { x: v })}
          />
          <NumberInput
            label="Y (mm)"
            value={symbol.y}
            onChange={(v) => updateSymbol(symbol.id, { y: v })}
          />
        </div>

        <div>
          <SectionLabel>旋轉</SectionLabel>
          <select
            value={symbol.rotation}
            onChange={(e) =>
              updateSymbol(symbol.id, { rotation: Number(e.target.value) })
            }
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value={0}>0°</option>
            <option value={90}>90°</option>
            <option value={180}>180°</option>
            <option value={270}>270°</option>
          </select>
        </div>
      </div>

      <DeleteButton onClick={() => removeSymbol(symbol.id)} />
    </>
  );
}

function AnnotationProperties() {
  const selectedAnnotationId = useLayoutStore((s) => s.selectedAnnotationId);
  const annotations = useLayoutStore((s) => s.annotations);
  const updateAnnotation = useLayoutStore((s) => s.updateAnnotation);
  const removeAnnotation = useLayoutStore((s) => s.removeAnnotation);

  const annotation = annotations.find((a) => a.id === selectedAnnotationId);
  if (!annotation) return null;

  return (
    <>
      <div className="space-y-3">
        <TextInput
          label="文字"
          value={annotation.text}
          onChange={(v) => updateAnnotation(annotation.id, { text: v })}
        />

        <NumberInput
          label="字體大小"
          value={annotation.fontSize ?? 14}
          onChange={(v) => updateAnnotation(annotation.id, { fontSize: v })}
        />
      </div>

      <DeleteButton onClick={() => removeAnnotation(annotation.id)} />
    </>
  );
}

export default function PropertyPanel() {
  const selectedRoomId = useLayoutStore((s) => s.selectedRoomId);
  const selectedSymbolId = useLayoutStore((s) => s.selectedSymbolId);
  const selectedAnnotationId = useLayoutStore((s) => s.selectedAnnotationId);

  const hasSelection =
    selectedRoomId !== null ||
    selectedSymbolId !== null ||
    selectedAnnotationId !== null;

  return (
    <div className="w-64 bg-white border-l border-gray-200 p-4 overflow-y-auto">
      <h2 className="text-sm font-semibold text-gray-800 mb-3 border-b border-gray-100 pb-2">
        屬性
      </h2>

      {!hasSelection && (
        <p className="text-sm text-gray-400 mt-8 text-center">
          選取一個項目以編輯屬性
        </p>
      )}

      {selectedRoomId && <RoomProperties />}
      {selectedSymbolId && <SymbolProperties />}
      {selectedAnnotationId && <AnnotationProperties />}
    </div>
  );
}
