"use client";

import { useRef, useState, useMemo } from "react";
import * as THREE from "three";
import { useDesignStore, type PlacedFurniture } from "@/stores/design-store";

const MM_TO_M = 1 / 1000;

interface FurnitureItemProps {
  item: PlacedFurniture;
  onSelect: (id: string) => void;
}

function Sofa({ w, h, d, color, isSelected, hovered }: {
  w: number; h: number; d: number; color: string;
  isSelected: boolean; hovered: boolean;
}) {
  const seatH = h * 0.35;
  const backH = h * 0.65;
  const armW = w * 0.12;
  const cushionGap = 0.02;

  return (
    <group>
      {/* Base/seat */}
      <mesh position={[0, seatH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, seatH, d]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, seatH + backH / 2, -d / 2 + 0.04]} castShadow>
        <boxGeometry args={[w, backH, 0.08]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      {/* Left arm */}
      <mesh position={[-w / 2 + armW / 2, seatH + backH * 0.4, 0]} castShadow>
        <boxGeometry args={[armW, backH * 0.8, d * 0.85]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      {/* Right arm */}
      <mesh position={[w / 2 - armW / 2, seatH + backH * 0.4, 0]} castShadow>
        <boxGeometry args={[armW, backH * 0.8, d * 0.85]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      {/* Cushion line (visual detail) */}
      <mesh position={[0, seatH + 0.005, 0]}>
        <boxGeometry args={[w - armW * 2 - cushionGap, 0.01, d - 0.1]} />
        <meshStandardMaterial color={new THREE.Color(color).offsetHSL(0, 0, 0.05)} roughness={0.9} />
      </mesh>
      {/* Legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (w / 2 - 0.03), -0.02, sz * (d / 2 - 0.03)]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.04, 8]} />
          <meshStandardMaterial color="#333" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Bed({ w, h, d, color, isSelected, hovered }: {
  w: number; h: number; d: number; color: string;
  isSelected: boolean; hovered: boolean;
}) {
  const frameH = h * 0.3;
  const mattressH = h * 0.25;
  const headboardH = h * 0.7;

  return (
    <group>
      {/* Frame */}
      <mesh position={[0, frameH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, frameH, d]} />
        <meshStandardMaterial color="#8B7355" roughness={0.7} />
      </mesh>
      {/* Mattress */}
      <mesh position={[0, frameH + mattressH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.04, mattressH, d - 0.04]} />
        <meshStandardMaterial color="#F5F5DC" roughness={0.9} />
      </mesh>
      {/* Headboard */}
      <mesh position={[0, frameH + headboardH / 2, -d / 2 + 0.03]} castShadow>
        <boxGeometry args={[w, headboardH, 0.06]} />
        <meshStandardMaterial color="#6B4423" roughness={0.6} />
      </mesh>
      {/* Pillow left */}
      <mesh position={[-w * 0.2, frameH + mattressH + 0.04, -d * 0.3]} castShadow>
        <boxGeometry args={[w * 0.3, 0.08, 0.25]} />
        <meshStandardMaterial color="#FFF8DC" roughness={0.95} />
      </mesh>
      {/* Pillow right */}
      <mesh position={[w * 0.2, frameH + mattressH + 0.04, -d * 0.3]} castShadow>
        <boxGeometry args={[w * 0.3, 0.08, 0.25]} />
        <meshStandardMaterial color="#FFF8DC" roughness={0.95} />
      </mesh>
    </group>
  );
}

function Table({ w, h, d, color, isSelected, hovered }: {
  w: number; h: number; d: number; color: string;
  isSelected: boolean; hovered: boolean;
}) {
  const topH = h * 0.08;
  const legH = h - topH;

  return (
    <group>
      {/* Tabletop */}
      <mesh position={[0, h - topH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, topH, d]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.1} />
      </mesh>
      {/* Legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (w / 2 - 0.04), legH / 2, sz * (d / 2 - 0.04)]} castShadow>
          <boxGeometry args={[0.04, legH, 0.04]} />
          <meshStandardMaterial color="#333" metalness={0.7} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function Chair({ w, h, d, color, isSelected, hovered }: {
  w: number; h: number; d: number; color: string;
  isSelected: boolean; hovered: boolean;
}) {
  const seatH = h * 0.45;
  const backH = h * 0.55;

  return (
    <group>
      {/* Seat */}
      <mesh position={[0, seatH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, seatH * 0.3, d]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, seatH + backH / 2, -d / 2 + 0.02]} castShadow>
        <boxGeometry args={[w * 0.9, backH, 0.03]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {/* Legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (w / 2 - 0.03), seatH * 0.35 / 2, sz * (d / 2 - 0.03)]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, seatH * 0.35, 8]} />
          <meshStandardMaterial color="#333" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Cabinet({ w, h, d, color, isSelected, hovered }: {
  w: number; h: number; d: number; color: string;
  isSelected: boolean; hovered: boolean;
}) {
  return (
    <group>
      {/* Main body */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      {/* Door lines (visual detail) */}
      <mesh position={[0, h * 0.5, d / 2 + 0.002]}>
        <boxGeometry args={[w - 0.02, h - 0.04, 0.004]} />
        <meshStandardMaterial color={new THREE.Color(color).offsetHSL(0, 0, -0.1)} roughness={0.6} />
      </mesh>
      {/* Handle */}
      <mesh position={[w * 0.35, h * 0.5, d / 2 + 0.01]}>
        <boxGeometry args={[0.02, 0.08, 0.02]} />
        <meshStandardMaterial color="#888" metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
  );
}

function GenericFurniture({ w, h, d, color, isSelected, hovered }: {
  w: number; h: number; d: number; color: string;
  isSelected: boolean; hovered: boolean;
}) {
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          color={isSelected ? "#ff6b6b" : hovered ? "#ff9999" : color}
          transparent={isSelected}
          opacity={isSelected ? 0.8 : 1}
          roughness={0.7}
        />
      </mesh>
    </group>
  );
}

export default function FurnitureItem3D({ item, onSelect }: FurnitureItemProps) {
  const meshRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const selectedId = useDesignStore((s) => s.selectedId);
  const updateItem = useDesignStore((s) => s.updateItem);
  const isSelected = selectedId === item.id;

  const { width, depth, height, color, category } = item.def;

  // Convert mm to meters
  const w = width * MM_TO_M;
  const d = depth * MM_TO_M;
  const h = height * MM_TO_M;

  // Position (center of furniture)
  const x = item.x * MM_TO_M + w / 2;
  const z = item.y * MM_TO_M + d / 2;

  const handlePointerDown = (e: any) => {
    e.stopPropagation();
    onSelect(item.id);
  };

  const handlePointerMove = (e: any) => {
    if (!meshRef.current) return;
    const point = e.point;
    updateItem(item.id, {
      x: Math.round((point.x - w / 2) / 0.1) * 100,
      y: Math.round((point.z - d / 2) / 0.1) * 100,
    });
  };

  const FurnitureComponent = useMemo(() => {
    if (category === "sofa") return Sofa;
    if (category === "bed") return Bed;
    if (category === "table") return Table;
    if (category === "chair") return Chair;
    if (category === "wardrobe") return Cabinet;
    return GenericFurniture;
  }, [category, item.def.id]);

  return (
    <group
      ref={meshRef}
      position={[x, 0, z]}
      rotation={[0, item.rotation, 0]}
      onPointerDown={handlePointerDown}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      onPointerMove={isSelected ? handlePointerMove : undefined}
    >
      <FurnitureComponent
        w={w}
        h={h}
        d={d}
        color={isSelected ? "#ff6b6b" : hovered ? "#ff9999" : color}
        isSelected={isSelected}
        hovered={hovered}
      />
    </group>
  );
}
