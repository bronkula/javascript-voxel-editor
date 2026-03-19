import { describe, expect, test } from "vitest";
import { createHistoryStack } from "./historyStack.js";

describe("historyStack", () => {
  test("push, undo, and redo traverse snapshots", () => {
    const history = createHistoryStack();

    history.push({ id: 1 });
    history.push({ id: 2 });
    history.push({ id: 3 });

    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
    expect(history.current()).toEqual({ id: 3 });

    expect(history.undo()).toEqual({ id: 2 });
    expect(history.undo()).toEqual({ id: 1 });
    expect(history.undo()).toBeNull();

    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);

    expect(history.redo()).toEqual({ id: 2 });
    expect(history.redo()).toEqual({ id: 3 });
    expect(history.redo()).toBeNull();
  });

  test("push after undo drops redo branch", () => {
    const history = createHistoryStack();

    history.push({ id: 1 });
    history.push({ id: 2 });
    history.push({ id: 3 });

    history.undo();
    expect(history.current()).toEqual({ id: 2 });

    history.push({ id: 4 });
    expect(history.current()).toEqual({ id: 4 });
    expect(history.canRedo()).toBe(false);
    expect(history.redo()).toBeNull();
  });

  test("duplicate snapshots are ignored by hash", () => {
    const history = createHistoryStack();

    expect(history.push({ id: 1 })).toBe(true);
    expect(history.push({ id: 1 })).toBe(false);
    expect(history.size()).toBe(1);
  });

  test("limit keeps most recent snapshots", () => {
    const history = createHistoryStack({ limit: 3 });

    history.push({ id: 1 });
    history.push({ id: 2 });
    history.push({ id: 3 });
    history.push({ id: 4 });

    expect(history.size()).toBe(3);
    expect(history.current()).toEqual({ id: 4 });

    expect(history.undo()).toEqual({ id: 3 });
    expect(history.undo()).toEqual({ id: 2 });
    expect(history.undo()).toBeNull();
  });

  test("reset clears and can initialize with snapshot", () => {
    const history = createHistoryStack();

    history.push({ id: 1 });
    history.push({ id: 2 });
    history.reset({ id: 10 });

    expect(history.size()).toBe(1);
    expect(history.current()).toEqual({ id: 10 });
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
  });
});
