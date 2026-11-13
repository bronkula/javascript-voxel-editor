import { describe, expect, test, vi } from "vitest";
import {
    addLayer,
    batchStateUpdates,
    getState,
    isLayerInteractable,
    recordVoxelPlaced,
    recordVoxelRemoved,
    removeLayer,
    setActiveLayer,
    subscribe,
    toggleLayerLock,
    toggleLayerVisibility,
    updateState,
} from "./editorState.js";

describe("editorState", () => {
    test("updateState applies patches", () => {
        const original = { ...getState() };
        updateState({ activeTool: "erase", transformMode: "scale" });

        expect(getState().activeTool).toBe("erase");
        expect(getState().transformMode).toBe("scale");

        updateState(original);
    });

    test("subscribe receives updates and can unsubscribe", () => {
        const listener = vi.fn();
        const off = subscribe(listener);

        const firstLayer = getState().layers[0];
        updateState({ activeLayer: firstLayer.name });
        expect(listener).toHaveBeenCalled();

        listener.mockClear();
        off();
        updateState({ activeLayer: firstLayer.name });
        expect(listener).not.toHaveBeenCalled();
    });

    test("batchStateUpdates emits once for many voxel changes", () => {
        const listener = vi.fn();
        const off = subscribe(listener);
        const layerId = getState().layers[0].id;

        batchStateUpdates(() => {
            batchStateUpdates(() => {
                recordVoxelPlaced(layerId, "#123456");
                recordVoxelPlaced(layerId, "#123456");
            });
            recordVoxelPlaced(layerId, "#123456");
            expect(listener).not.toHaveBeenCalled();
        });

        expect(listener).toHaveBeenCalledTimes(1);
        expect(getState().layerColorCounts[layerId]["#123456"]).toBe(3);

        off();
        for (let i = 0; i < 3; i += 1) {
            recordVoxelRemoved(layerId, "#123456");
        }
    });

    test("addLayer assigns stable IDs and activates new layer", () => {
        const beforeCounter = getState().layerIdCounter;
        const id = addLayer();

        expect(id).toBe(`layer-${beforeCounter}`);
        expect(getState().activeLayerId).toBe(id);
        expect(getState().layers.some((layer) => layer.id === id)).toBe(true);
    });

    test("toggleLayerVisibility and removeLayer operate by layer id", () => {
        const first = getState().layers[0];
        const beforeVisibility =
            first.visibility ?? (first.visible ? "visible" : "hidden");
        const next = (value) => {
            if (value === "visible") {
                return "ghost";
            }
            if (value === "ghost") {
                return "hidden";
            }
            return "visible";
        };

        toggleLayerVisibility(first.id);
        const step1 = getState().layers.find((layer) => layer.id === first.id);
        expect(step1.visibility).toBe(next(beforeVisibility));
        expect(step1.visible).toBe(step1.visibility !== "hidden");

        toggleLayerVisibility(first.id);
        const step2 = getState().layers.find((layer) => layer.id === first.id);
        expect(step2.visibility).toBe(next(step1.visibility));
        expect(step2.visible).toBe(step2.visibility !== "hidden");

        toggleLayerVisibility(first.id);
        const step3 = getState().layers.find((layer) => layer.id === first.id);
        expect(step3.visibility).toBe(next(step2.visibility));
        expect(step3.visible).toBe(step3.visibility !== "hidden");

        const id = addLayer();
        setActiveLayer(id);
        const removed = removeLayer(id);

        expect(removed).toBe(true);
        expect(getState().layers.some((layer) => layer.id === id)).toBe(false);
    });

    test("tool settings persist per tool independently", () => {
        const snapshot = structuredClone(getState());

        updateState({ activeTool: "square" });
        updateState({ shapeFilled: false });

        updateState({ activeTool: "circle" });
        updateState({ shapeFilled: true });

        expect(getState().toolSettings.square.shapeFilled).toBe(false);
        expect(getState().toolSettings.circle.shapeFilled).toBe(true);

        updateState(snapshot);
    });

    test("layer lock and hidden state both make a layer non-interactable", () => {
        const first = getState().layers[0];

        toggleLayerLock(first.id);
        const lockedLayer = getState().layers.find(
            (layer) => layer.id === first.id,
        );
        expect(lockedLayer.locked).toBe(true);
        expect(isLayerInteractable(lockedLayer)).toBe(false);

        toggleLayerLock(first.id);
        const unlockedLayer = getState().layers.find(
            (layer) => layer.id === first.id,
        );
        expect(unlockedLayer.locked).toBe(false);
        expect(isLayerInteractable(unlockedLayer)).toBe(true);

        toggleLayerVisibility(first.id);
        toggleLayerVisibility(first.id);
        const hiddenLayer = getState().layers.find(
            (layer) => layer.id === first.id,
        );
        expect(hiddenLayer.visibility).toBe("hidden");
        expect(isLayerInteractable(hiddenLayer)).toBe(false);

        toggleLayerVisibility(first.id);
    });

    test("voxel render mode toggles are independent and sanitized", () => {
        const snapshot = structuredClone(getState());

        updateState({
            voxelRenderModes: {
                solidFill: false,
            },
        });
        expect(getState().voxelRenderModes.solidFill).toBe(false);
        expect(getState().voxelRenderModes.meshOutline).toBe(false);

        updateState({
            voxelRenderModes: {
                meshOutline: 1,
            },
        });
        expect(getState().voxelRenderModes.solidFill).toBe(true);
        expect(getState().voxelRenderModes.meshOutline).toBe(true);

        updateState(snapshot);
    });

    test("invalid transform mode falls back to rotate", () => {
        const snapshot = structuredClone(getState());

        updateState({ transformMode: "orbit" });
        expect(getState().transformMode).toBe("rotate");

        updateState({ transformMode: "translate" });
        expect(getState().transformMode).toBe("translate");

        updateState({ transformMode: undefined });
        expect(getState().transformMode).toBe("rotate");

        updateState(snapshot);
    });

    test("plane lock supports auto/axis values and toggled-off null", () => {
        const snapshot = structuredClone(getState());

        updateState({ planeLock: "x" });
        expect(getState().planeLock).toBe("x");

        updateState({ planeLock: "auto" });
        expect(getState().planeLock).toBe("auto");

        updateState({ planeLock: null });
        expect(getState().planeLock).toBeNull();

        updateState({ planeLock: "invalid" });
        expect(getState().planeLock).toBeNull();

        updateState(snapshot);
    });

    test("axis indicator visibility toggles and normalizes", () => {
        const snapshot = structuredClone(getState());

        updateState({ axisIndicatorVisible: false });
        expect(getState().axisIndicatorVisible).toBe(false);

        updateState({ axisIndicatorVisible: undefined });
        expect(getState().axisIndicatorVisible).toBe(true);

        updateState(snapshot);
    });
});
