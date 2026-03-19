const STORAGE_KEY = "voxel-forge-project-v1";

export function saveProjectSnapshot(state, voxels) {
  const layerIds = state.layers.map((layer) => layer.id);
  const layerIndexById = new Map(layerIds.map((id, index) => [id, index]));

  const swatches = [];
  const swatchIndex = new Map();

  const encodedVoxels = [];
  for (const voxel of voxels) {
    const layerIndex = layerIndexById.get(voxel.layerId);
    if (layerIndex == null) {
      continue;
    }

    let colorIndex = swatchIndex.get(voxel.swatch);
    if (colorIndex == null) {
      colorIndex = swatches.length;
      swatches.push(voxel.swatch);
      swatchIndex.set(voxel.swatch, colorIndex);
    }

    encodedVoxels.push([layerIndex, voxel.x, voxel.y, voxel.z, colorIndex]);
  }

  const payload = {
    v: 1,
    s: {
      a: state.activeTool,
      l: state.activeLayerId,
      c: state.activeSwatch,
      m: state.transformMode,
      r: normalizeVoxelRenderModes(state.voxelRenderModes),
      i: normalizeAxisIndicatorVisible(state.axisIndicatorVisible),
      p: state.planeLock,
      t: state.toolSettings,
      n: state.layerIdCounter,
      y: state.layers.map((layer) => [
        layer.id,
        layer.name,
        normalizeLayerVisibility(layer),
        Boolean(layer.locked),
      ]),
    },
    c: swatches,
    x: encodedVoxels,
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function loadProjectSnapshot() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!payload || payload.v !== 1 || !payload.s || !Array.isArray(payload.s.y)) {
    return null;
  }

  const layers = payload.s.y
    .map((entry) => {
      if (!Array.isArray(entry) || entry.length < 2) {
        return null;
      }

      const id = String(entry[0]);
      const name = String(entry[1]);
      const visibility = normalizeVisibility(entry[2]);
      const locked = Boolean(entry[3]);
      return {
        id,
        name,
        visibility,
        locked,
        visible: visibility !== "hidden",
      };
    })
    .filter(Boolean);

  if (layers.length === 0) {
    return null;
  }

  const layerIds = layers.map((layer) => layer.id);
  const swatches = Array.isArray(payload.c) ? payload.c.map(String) : [];

  const voxels = [];
  for (const entry of Array.isArray(payload.x) ? payload.x : []) {
    if (!Array.isArray(entry) || entry.length < 5) {
      continue;
    }

    const layerIndex = Number(entry[0]);
    const x = Number(entry[1]);
    const y = Number(entry[2]);
    const z = Number(entry[3]);
    const colorIndex = Number(entry[4]);

    if (!Number.isInteger(layerIndex) || !Number.isInteger(colorIndex)) {
      continue;
    }

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      layerIndex < 0 ||
      layerIndex >= layerIds.length ||
      colorIndex < 0 ||
      colorIndex >= swatches.length
    ) {
      continue;
    }

    voxels.push({
      layerId: layerIds[layerIndex],
      x,
      y,
      z,
      swatch: swatches[colorIndex],
    });
  }

  return {
    statePatch: {
      activeTool: payload.s.a,
      activeLayerId: payload.s.l,
      activeSwatch: payload.s.c,
      transformMode: payload.s.m,
      voxelRenderModes: normalizeVoxelRenderModes(payload.s.r),
      axisIndicatorVisible: normalizeAxisIndicatorVisible(payload.s.i),
      planeLock: payload.s.p,
      toolSettings: payload.s.t,
      layerIdCounter: Number(payload.s.n) || layers.length + 1,
      layers,
    },
    voxels,
  };
}

function normalizeLayerVisibility(layer) {
  return normalizeVisibility(layer.visibility ?? (layer.visible === false ? "hidden" : "visible"));
}

function normalizeVisibility(value) {
  if (value === "ghost") {
    return "ghost";
  }

  if (value === "hidden") {
    return "hidden";
  }

  return "visible";
}

function normalizeVoxelRenderModes(value) {
  return {
    solidFill: value?.solidFill !== false,
    meshOutline: Boolean(value?.meshOutline),
  };
}

function normalizeAxisIndicatorVisible(value) {
  return value !== false;
}
