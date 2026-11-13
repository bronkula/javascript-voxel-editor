import { clampInteger } from "../utils/number.js";
import {
    TOOL_DEFAULTS,
    TOOL_LIMITS,
    TOOL_SETTINGS_DEFAULTS,
} from "../tools/toolConfig.js";

const listeners = new Set();

const initialLayer = {
    id: "layer-1",
    name: "Layer 1",
    visibility: "visible",
    locked: false,
    visible: true,
};

const state = {
    activeTool: TOOL_DEFAULTS.activeTool,
    activeLayerId: initialLayer.id,
    activeSwatch: "#8f4b43",
    transformMode: "rotate",
    voxelRenderModes: {
        solidFill: true,
        meshOutline: false,
    },
    axisIndicatorVisible: true,
    toolSettings: structuredClone(TOOL_SETTINGS_DEFAULTS),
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
        const layer = state.layers.find(
            (item) => item.name === patch.activeLayer,
        );
        patch.activeLayerId = layer ? layer.id : state.activeLayerId;
    }

    if (patch.activeLayer != null) {
        delete patch.activeLayer;
    }

    const activeToolPatch = {};

    if (patch.drawSize != null) {
        activeToolPatch.drawSize = clampInteger(
            patch.drawSize,
            TOOL_LIMITS.drawSize.min,
            TOOL_LIMITS.drawSize.max,
        );
        delete patch.drawSize;
    }

    if (patch.lineWidth != null) {
        activeToolPatch.lineWidth = clampInteger(
            patch.lineWidth,
            TOOL_LIMITS.lineWidth.min,
            TOOL_LIMITS.lineWidth.max,
        );
        delete patch.lineWidth;
    }

    if (patch.shapeFilled != null) {
        activeToolPatch.shapeFilled = Boolean(patch.shapeFilled);
        delete patch.shapeFilled;
    }

    if (patch.shapeLockAspect != null) {
        activeToolPatch.shapeLockAspect = Boolean(patch.shapeLockAspect);
        delete patch.shapeLockAspect;
    }

    if (patch.shapeOriginCenter != null) {
        activeToolPatch.shapeOriginCenter = Boolean(patch.shapeOriginCenter);
        delete patch.shapeOriginCenter;
    }

    if (patch.shapeErase != null) {
        activeToolPatch.shapeErase = Boolean(patch.shapeErase);
        delete patch.shapeErase;
    }

    if (Object.keys(activeToolPatch).length > 0) {
        patch.toolSettings = {
            ...state.toolSettings,
            [state.activeTool]: {
                ...(state.toolSettings[state.activeTool] ?? {}),
                ...activeToolPatch,
            },
        };
    }

    if (patch.toolSettings != null) {
        patch.toolSettings = sanitizeToolSettings(patch.toolSettings);
    }

    if (patch.voxelRenderModes != null) {
        patch.voxelRenderModes = sanitizeVoxelRenderModes(
            patch.voxelRenderModes,
        );
    }

    if (Object.hasOwn(patch, "axisIndicatorVisible")) {
        patch.axisIndicatorVisible = normalizeAxisIndicatorVisible(
            patch.axisIndicatorVisible,
        );
    }

    if (Object.hasOwn(patch, "transformMode")) {
        patch.transformMode = normalizeTransformMode(patch.transformMode);
    }

    if (Object.hasOwn(patch, "planeLock")) {
        patch.planeLock = normalizePlaneLock(patch.planeLock);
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
        {
            id: layerId,
            name: layerName,
            visibility: "visible",
            locked: false,
            visible: true,
        },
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
    state.layers = state.layers.map((layer) => {
        if (layer.id !== layerId) {
            return layer;
        }

        const currentVisibility = getLayerVisibilityState(layer);

        const nextVisibility = nextLayerVisibility(currentVisibility);
        return {
            ...layer,
            visibility: nextVisibility,
            visible: nextVisibility !== "hidden",
        };
    });
    emit();
}

export function toggleLayerLock(layerId) {
    state.layers = state.layers.map((layer) => {
        if (layer.id !== layerId) {
            return layer;
        }

        return {
            ...layer,
            locked: !Boolean(layer.locked),
        };
    });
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

export function recordVoxelRemoved(layerId, swatch) {
    const layerCounts = state.layerColorCounts[layerId] ?? {};
    const current = layerCounts[swatch] ?? 0;
    if (current <= 0) {
        return;
    }

    const nextLayerCounts = { ...layerCounts };
    const nextValue = current - 1;
    if (nextValue === 0) {
        delete nextLayerCounts[swatch];
    } else {
        nextLayerCounts[swatch] = nextValue;
    }

    state.layerColorCounts = {
        ...state.layerColorCounts,
        [layerId]: nextLayerCounts,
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

export function getLayerVisibilityState(layer) {
    if (!layer) {
        return "visible";
    }

    if (
        layer.visibility === "visible" ||
        layer.visibility === "ghost" ||
        layer.visibility === "hidden"
    ) {
        return layer.visibility;
    }

    return layer.visible === false ? "hidden" : "visible";
}

export function isLayerInteractable(layer) {
    if (!layer) {
        return true;
    }

    return (
        getLayerVisibilityState(layer) !== "hidden" && !Boolean(layer.locked)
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

let batchDepth = 0;
let batchPendingEmit = false;

export function batchStateUpdates(fn) {
    batchDepth += 1;
    try {
        return fn();
    } finally {
        batchDepth -= 1;
        if (batchDepth === 0 && batchPendingEmit) {
            batchPendingEmit = false;
            emit();
        }
    }
}

function emit() {
    if (batchDepth > 0) {
        batchPendingEmit = true;
        return;
    }

    listeners.forEach((listener) => listener(state));
}

function nextLayerVisibility(visibility) {
    if (visibility === "visible") {
        return "ghost";
    }

    if (visibility === "ghost") {
        return "hidden";
    }

    return "visible";
}

function sanitizeToolSettings(toolSettings) {
    const next = structuredClone(TOOL_SETTINGS_DEFAULTS);

    for (const [toolId, settings] of Object.entries(toolSettings ?? {})) {
        if (typeof settings !== "object" || settings == null) {
            continue;
        }

        const current = next[toolId] ?? {};
        next[toolId] = { ...current };

        if (settings.drawSize != null) {
            next[toolId].drawSize = clampInteger(
                settings.drawSize,
                TOOL_LIMITS.drawSize.min,
                TOOL_LIMITS.drawSize.max,
            );
        }

        if (settings.lineWidth != null) {
            next[toolId].lineWidth = clampInteger(
                settings.lineWidth,
                TOOL_LIMITS.lineWidth.min,
                TOOL_LIMITS.lineWidth.max,
            );
        }

        if (settings.shapeFilled != null) {
            next[toolId].shapeFilled = Boolean(settings.shapeFilled);
        }

        if (settings.shapeLockAspect != null) {
            next[toolId].shapeLockAspect = Boolean(settings.shapeLockAspect);
        }

        if (settings.shapeOriginCenter != null) {
            next[toolId].shapeOriginCenter = Boolean(
                settings.shapeOriginCenter,
            );
        }

        if (settings.shapeErase != null) {
            next[toolId].shapeErase = Boolean(settings.shapeErase);
        }
    }

    return next;
}

function sanitizeVoxelRenderModes(voxelRenderModes) {
    return {
        solidFill: voxelRenderModes?.solidFill !== false,
        meshOutline: Boolean(voxelRenderModes?.meshOutline),
    };
}

function normalizeTransformMode(value) {
    if (value === "translate" || value === "scale") {
        return value;
    }

    return "rotate";
}

function normalizePlaneLock(value) {
    if (value === "x" || value === "y" || value === "z" || value === "auto") {
        return value;
    }

    return null;
}

function normalizeAxisIndicatorVisible(value) {
    return value !== false;
}
