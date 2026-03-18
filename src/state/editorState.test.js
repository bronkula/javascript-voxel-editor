import { describe, expect, test, vi } from "vitest";
import {
  addLayer,
  getState,
  removeLayer,
  setActiveLayer,
  subscribe,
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

  test("addLayer assigns stable IDs and activates new layer", () => {
    const beforeCounter = getState().layerIdCounter;
    const id = addLayer();

    expect(id).toBe(`layer-${beforeCounter}`);
    expect(getState().activeLayerId).toBe(id);
    expect(getState().layers.some((layer) => layer.id === id)).toBe(true);
  });

  test("toggleLayerVisibility and removeLayer operate by layer id", () => {
    const first = getState().layers[0];
    const beforeVisible = first.visible;

    toggleLayerVisibility(first.id);
    const toggled = getState().layers.find((layer) => layer.id === first.id);
    expect(toggled.visible).toBe(!beforeVisible);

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
});
