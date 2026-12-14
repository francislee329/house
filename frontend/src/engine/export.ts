/**
 * Export utilities — SVG, DXF, GLTF/GLB, and PNG.
 */
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

/**
 * Export an SVG element as a file download.
 */
export function exportSvg(svgElement: SVGSVGElement, filename: string): void {
  const serializer = new XMLSerializer();
  let svgString = serializer.serializeToString(svgElement);

  // Add XML declaration and CAD-friendly attributes
  svgString = svgString.replace(
    "<svg",
    '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"'
  );

  const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export SVG as DXF format (AutoCAD compatible).
 * This generates a simplified DXF with line entities.
 */
export function exportDxf(svgElement: SVGSVGElement, filename: string): void {
  const lines: string[] = [];

  // DXF header
  lines.push("0", "SECTION", "2", "HEADER");
  lines.push("0", "ENDSEC");
  lines.push("0", "SECTION", "2", "ENTITIES");

  // Extract all path and line elements from the SVG
  const elements = svgElement.querySelectorAll("line, path, rect");

  for (const el of elements) {
    const tag = el.tagName.toLowerCase();

    if (tag === "line") {
      const x1 = parseFloat(el.getAttribute("x1") || "0");
      const y1 = parseFloat(el.getAttribute("y1") || "0");
      const x2 = parseFloat(el.getAttribute("x2") || "0");
      const y2 = parseFloat(el.getAttribute("y2") || "0");

      // Convert mm to meters for DXF (unit: meters)
      const scale = 0.001;

      lines.push("0", "LINE");
      lines.push("8", "0"); // layer
      lines.push("10", (x1 * scale).toFixed(6)); // x1
      lines.push("20", (y1 * scale).toFixed(6)); // y1
      lines.push("30", "0.0"); // z1
      lines.push("11", (x2 * scale).toFixed(6)); // x2
      lines.push("21", (y2 * scale).toFixed(6)); // y2
      lines.push("31", "0.0"); // z2
    }
  }

  // DXF footer
  lines.push("0", "ENDSEC");
  lines.push("0", "EOF");

  const dxfString = lines.join("\n");
  const blob = new Blob([dxfString], { type: "application/dxf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export a Three.js group as GLTF/GLB binary.
 */
export function exportGltf(
  group: THREE.Group,
  filename: string,
  binary = true,
): void {
  const exporter = new GLTFExporter();
  exporter.parse(
    group,
    (result) => {
      const blob = binary
        ? new Blob([result as ArrayBuffer], { type: "model/gltf-binary" })
        : new Blob([JSON.stringify(result)], { type: "model/gltf+json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    (error) => {
      console.error("GLTF export failed:", error);
    },
    { binary },
  );
}

/**
 * Export a Three.js canvas as PNG screenshot.
 */
export function exportPng(
  canvas: HTMLCanvasElement,
  filename: string,
): void {
  const dataUrl = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
