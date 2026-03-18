import { describe, expect, test, vi } from "vitest";
import { getState, subscribe, updateState } from "./editorState.js";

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

    updateState({ activeLayer: "Layer 1" });
    expect(listener).toHaveBeenCalled();

    listener.mockClear();
    off();
    updateState({ activeLayer: "Layer 1" });
    expect(listener).not.toHaveBeenCalled();
  });
});
