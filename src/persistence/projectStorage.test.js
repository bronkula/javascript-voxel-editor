import { beforeEach, describe, expect, test } from "vitest";
import { loadProjectSnapshot, saveProjectSnapshot } from "./projectStorage.js";

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }

  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }

  setItem(key, value) {
    this.map.set(key, String(value));
  }

  removeItem(key) {
    this.map.delete(key);
  }

  clear() {
    this.map.clear();
  }
}

describe("projectStorage", () => {
  beforeEach(() => {
    globalThis.localStorage = new MemoryStorage();
  });

  test("persists and restores tool/view mode settings", () => {
    const state = {
      activeTool: "erase",
      activeLayerId: "layer-1",
      activeSwatch: "#abcdef",
      transformMode: "translate",
      voxelRenderModes: {
        solidFill: false,
        meshOutline: true,
      },
      axisIndicatorVisible: false,
      planeLock: "z",
      toolSettings: {
        draw: { drawSize: 2 },
      },
      layerIdCounter: 2,
      layers: [
        {
          id: "layer-1",
          name: "Layer 1",
          visibility: "visible",
          locked: false,
          visible: true,
        },
      ],
    };

    saveProjectSnapshot(state, []);
    const snapshot = loadProjectSnapshot();

    expect(snapshot.statePatch.activeTool).toBe("erase");
    expect(snapshot.statePatch.transformMode).toBe("translate");
    expect(snapshot.statePatch.planeLock).toBe("z");
    expect(snapshot.statePatch.voxelRenderModes).toEqual({
      solidFill: false,
      meshOutline: true,
    });
    expect(snapshot.statePatch.axisIndicatorVisible).toBe(false);
  });
});
