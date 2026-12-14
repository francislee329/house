"use client";

import React from "react";

interface CadDimensionProps {
  /** Start point (mm) */
  x1: number;
  y1: number;
  /** End point (mm) */
  x2: number;
  y2: number;
  /** Distance from wall (mm) */
  offset?: number;
  /** Label override (auto-computed if omitted) */
  label?: string;
  /** Text height (mm) */
  textHeight?: number;
  /** Whether this is flipped */
  flipped?: boolean;
}

const ARROW_SIZE = 150;
const EXTENSION_GAP = 80;
const EXTENSION_OVERSHOOT = 120;
const TEXT_OFFSET = 100;

/**
 * CAD-style dimension line with extension lines and arrowheads.
 *
 * Renders:
 * - Two extension lines (perpendicular to dimension line)
 * - Dimension line with solid arrowheads at both ends
 * - Centered text label (mm)
 */
const CadDimension: React.FC<CadDimensionProps> = ({
  x1, y1, x2, y2,
  offset = 0,
  label,
  textHeight = 250,
  flipped = false,
}) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;

  // Unit vectors
  const ux = dx / len;
  const uy = dy / len;

  // Perpendicular (pointing away from wall)
  const px = flipped ? uy : -uy;
  const py = flipped ? -ux : ux;

  // Offset points (dimension line position)
  const ox1 = x1 + px * offset;
  const oy1 = y1 + py * offset;
  const ox2 = x2 + px * offset;
  const oy2 = y2 + py * offset;

  // Extension line start points (wall surface + gap)
  const ex1 = x1 + px * (EXTENSION_GAP);
  const ey1 = y1 + py * (EXTENSION_GAP);
  const ex2 = x2 + px * (EXTENSION_GAP);
  const ey2 = y2 + py * (EXTENSION_GAP);

  // Extension line end points (dimension line + overshoot)
  const es1 = x1 + px * (offset + EXTENSION_OVERSHOOT);
  const es1y = y1 + py * (offset + EXTENSION_OVERSHOOT);
  const es2 = x2 + px * (offset + EXTENSION_OVERSHOOT);
  const es2y = y2 + py * (offset + EXTENSION_OVERSHOOT);

  // Arrowhead points
  const arrowAngle = Math.atan2(dy, dx);

  function makeArrowHead(ax: number, ay: number, angle: number, size: number): string {
    const a1 = angle + Math.PI * 0.85;
    const a2 = angle - Math.PI * 0.85;
    const p1x = ax + Math.cos(a1) * size;
    const p1y = ay + Math.sin(a1) * size;
    const p2x = ax + Math.cos(a2) * size;
    const p2y = ay + Math.sin(a2) * size;
    return `M ${p1x} ${p1y} L ${ax} ${ay} L ${p2x} ${p2y} Z`;
  }

  // Text position (center of dimension line)
  const textX = (ox1 + ox2) / 2;
  const textY = (oy1 + oy2) / 2;

  // Auto-compute label from distance
  const computedLabel = label ?? `${Math.round(len)}`;

  // Text rotation to align with dimension line
  const textAngle = Math.atan2(dy, dx);
  const angleDeg = (textAngle * 180) / Math.PI;
  // Keep text readable (not upside down)
  const readableAngle = angleDeg > 90 || angleDeg < -90 ? angleDeg + 180 : angleDeg;

  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Extension lines */}
      <line
        x1={ex1} y1={ey1} x2={es1} y2={es1y}
        stroke="#374151" strokeWidth={15} />
      <line
        x1={ex2} y1={ey2} x2={es2} y2={es2y}
        stroke="#374151" strokeWidth={15} />

      {/* Dimension line */}
      <line
        x1={ox1} y1={oy1} x2={ox2} y2={oy2}
        stroke="#374151" strokeWidth={15} />

      {/* Arrowheads */}
      <path
        d={makeArrowHead(ox1, oy1, arrowAngle, ARROW_SIZE)}
        fill="#374151" />
      <path
        d={makeArrowHead(ox2, oy2, arrowAngle + Math.PI, ARROW_SIZE)}
        fill="#374151" />

      {/* Text label */}
      <text
        x={textX}
        y={textY - TEXT_OFFSET}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#374151"
        fontSize={textHeight}
        transform={`rotate(${readableAngle}, ${textX}, ${textY - TEXT_OFFSET})`}
      >
        {computedLabel}
      </text>
    </g>
  );
};

export default CadDimension;
