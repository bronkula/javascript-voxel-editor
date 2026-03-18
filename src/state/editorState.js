import { clampInteger } from "../utils/number.js";
import { TOOL_DEFAULTS, TOOL_LIMITS } from "../tools/toolConfig.js";

const listeners = new Set();

const initialLayer = {
  id: "layer-1",
  name: "Layer 1",
  visible: true,
};

const state = {
  activeTool: TOOL_DEFAULTS.activeTool,
  activeLayerId: initialLayer.id,
  activeSwatch: "#8f4b43",
  transformMode: "rotate",
  drawSize: TOOL_DEFAULTS.drawSize,
  lineWidth: TOOL_DEFAULTS.lineWidth,
  shapeFilled: TOOL_DEFAULTS.shapeFilled,
  shapeLockAspect: TOOL_DEFAULTS.shapeLockAspect,
  shapeOriginCenter: TOOL_DEFAULTS.shapeOriginCenter,
  planeLock: "auto",
  layers: [initialLayer],
  layerColorCounts: {
    [initialLayer.id]: {},
  },
  layerIdCounter: 2,
};

export function getState() {
  return state;
}

export function updateState(patch) {
  if (typeof patch.activeLayer === "string" && patch.activeLayerId == null) {
    const layer = state.layers.find((item) => item.name === patch.activeLayer);
    patch.activeLayerId = layer ? layer.id : state.activeLayerId;
  }

  if (patch.activeLayer != null) {
    delete patch.activeLayer;
  }

  if (patch.drawSize != null) {
    patch.drawSize = clampInteger(
      patch.drawSize,
      TOOL_LIMITS.drawSize.min,
      TOOL_LIMITS.drawSize.max,
    );
  }

  if (patch.lineWidth != null) {
    patch.lineWidth = clampInteger(
      patch.lineWidth,
      TOOL_LIMITS.lineWidth.min,
      TOOL_LIMITS.lineWidth.max,
    );
  }

  if (patch.shapeFilled != null) {
    patch.shapeFilled = Boolean(patch.shapeFilled);
  }

  if (patch.shapeLockAspect != null) {
    patch.shapeLockAspect = Boolean(patch.shapeLockAspect);
  }

  if (patch.shapeOriginCenter != null) {
    patch.shapeOriginCenter = Boolean(patch.shapeOriginCenter);
  }

  Object.assign(state, patch);
  emit();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setActiveLayer(layerId) {
  if (!state.layers.some((layer) => layer.id === layerId)) {
    return;
  }

  state.activeLayerId = layerId;
  emit();
}

export function addLayer() {
  const layerId = `layer-${state.layerIdCounter}`;
  state.layerIdCounter += 1;
  const layerName = nextLayerName(state.layers);
  state.layers = [
    ...state.layers,
    { id: layerId, name: layerName, visible: true },
  ];
  state.layerColorCounts = {
    ...state.layerColorCounts,
    [layerId]: {},
  };
  state.activeLayerId = layerId;
  emit();
  return layerId;
}

export function removeLayer(layerId) {
  if (state.layers.length <= 1) {
    return false;
  }

  if (!state.layers.some((layer) => layer.id === layerId)) {
    return false;
  }

  state.layers = state.layers.filter((layer) => layer.id !== layerId);

  const nextCounts = { ...state.layerColorCounts };
  delete nextCounts[layerId];
  state.layerColorCounts = nextCounts;

  if (state.activeLayerId === layerId) {
    state.activeLayerId = state.layers[0].id;
  }

  emit();
  return true;
}

export function toggleLayerVisibility(layerId) {
  state.layers = state.layers.map((layer) =>
    layer.id === layerId ? { ...layer, visible: !layer.visible } : layer,
  );
  emit();
}

export function recordVoxelPlaced(layerId, swatch) {
  const layerCounts = state.layerColorCounts[layerId] ?? {};
  const current = layerCounts[swatch] ?? 0;

  state.layerColorCounts = {
    ...state.layerColorCounts,
    [layerId]: {
      ...layerCounts,
      [swatch]: current + 1,
    },
  };

  emit();
}

export function getActiveLayer() {
  return (
    state.layers.find((layer) => layer.id === state.activeLayerId) ??
    state.layers[0] ??
    null
  );
}

function nextLayerName(layers) {
  let index = 1;
  const existing = new Set(layers.map((layer) => layer.name));
  while (existing.has(`Layer ${index}`)) {
    index += 1;
  }
  return `Layer ${index}`;
}

function emit() {
  listeners.forEach((listener) => listener(state));
}
