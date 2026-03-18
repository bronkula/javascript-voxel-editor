const listeners = new Set();

const initialLayer = {
  name: "Layer 1",
  visible: true,
};

const state = {
  activeTool: "draw",
  activeLayer: initialLayer.name,
  activeSwatch: "#c7b07a",
  transformMode: "rotate",
  layers: [initialLayer],
  layerColorCounts: {
    [initialLayer.name]: {},
  },
};

export function getState() {
  return state;
}

export function updateState(patch) {
  Object.assign(state, patch);
  emit();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setActiveLayer(layerName) {
  if (!state.layers.some((layer) => layer.name === layerName)) {
    return;
  }

  state.activeLayer = layerName;
  emit();
}

export function addLayer() {
  const layerName = nextLayerName(state.layers);
  state.layers = [...state.layers, { name: layerName, visible: true }];
  state.layerColorCounts = {
    ...state.layerColorCounts,
    [layerName]: {},
  };
  state.activeLayer = layerName;
  emit();
  return layerName;
}

export function removeLayer(layerName) {
  if (state.layers.length <= 1) {
    return false;
  }

  if (!state.layers.some((layer) => layer.name === layerName)) {
    return false;
  }

  state.layers = state.layers.filter((layer) => layer.name !== layerName);

  const nextCounts = { ...state.layerColorCounts };
  delete nextCounts[layerName];
  state.layerColorCounts = nextCounts;

  if (state.activeLayer === layerName) {
    state.activeLayer = state.layers[0].name;
  }

  emit();
  return true;
}

export function toggleLayerVisibility(layerName) {
  state.layers = state.layers.map((layer) =>
    layer.name === layerName ? { ...layer, visible: !layer.visible } : layer,
  );
  emit();
}

export function recordVoxelPlaced(layerName, swatch) {
  const layerCounts = state.layerColorCounts[layerName] ?? {};
  const current = layerCounts[swatch] ?? 0;

  state.layerColorCounts = {
    ...state.layerColorCounts,
    [layerName]: {
      ...layerCounts,
      [swatch]: current + 1,
    },
  };

  emit();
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
