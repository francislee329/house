import * as THREE from "three";

export type StyleMode = "realistic" | "clean";

interface StyleConfig {
  ambientIntensity: number;
  directionalIntensity: number;
  shadowEnabled: boolean;
  materialType: "standard" | "basic";
  fogEnabled: boolean;
  gridVisible: boolean;
}

const STYLES: Record<StyleMode, StyleConfig> = {
  realistic: {
    ambientIntensity: 0.4,
    directionalIntensity: 0.8,
    shadowEnabled: true,
    materialType: "standard",
    fogEnabled: false,
    gridVisible: true,
  },
  clean: {
    ambientIntensity: 0.8,
    directionalIntensity: 0.3,
    shadowEnabled: false,
    materialType: "basic",
    fogEnabled: false,
    gridVisible: true,
  },
};

export function getStyleConfig(mode: StyleMode): StyleConfig {
  return STYLES[mode];
}

export function applyStyle(
  mode: StyleMode,
  scene: THREE.Scene,
  lights: { ambient: THREE.AmbientLight; directional: THREE.DirectionalLight }
) {
  const config = STYLES[mode];

  // Update lights
  lights.ambient.intensity = config.ambientIntensity;
  lights.directional.intensity = config.directionalIntensity;
  lights.directional.castShadow = config.shadowEnabled;

  // Update scene fog
  if (config.fogEnabled) {
    scene.fog = new THREE.Fog(0x1a1a2e, 10, 50);
  } else {
    scene.fog = null;
  }
}
