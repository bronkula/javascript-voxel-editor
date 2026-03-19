export function createHistoryStack({
  limit = 100,
  hashSnapshot = (snapshot) => JSON.stringify(snapshot),
} = {}) {
  let entries = [];
  let index = -1;
  let lastHash = "";

  function push(snapshot) {
    if (snapshot == null) {
      return false;
    }

    const hash = hashSnapshot(snapshot);
    if (hash === lastHash) {
      return false;
    }

    if (index < entries.length - 1) {
      entries = entries.slice(0, index + 1);
    }

    entries.push(snapshot);
    if (entries.length > limit) {
      const overflow = entries.length - limit;
      entries.splice(0, overflow);
      index = Math.max(0, index - overflow);
    }

    index = entries.length - 1;
    lastHash = hash;
    return true;
  }

  function reset(snapshot = null) {
    entries = [];
    index = -1;
    lastHash = "";

    if (snapshot != null) {
      push(snapshot);
    }
  }

  function canUndo() {
    return index > 0;
  }

  function canRedo() {
    return index >= 0 && index < entries.length - 1;
  }

  function undo() {
    if (!canUndo()) {
      return null;
    }

    index -= 1;
    const snapshot = entries[index];
    lastHash = hashSnapshot(snapshot);
    return snapshot;
  }

  function redo() {
    if (!canRedo()) {
      return null;
    }

    index += 1;
    const snapshot = entries[index];
    lastHash = hashSnapshot(snapshot);
    return snapshot;
  }

  function current() {
    if (index < 0) {
      return null;
    }

    return entries[index];
  }

  function size() {
    return entries.length;
  }

  return {
    push,
    reset,
    canUndo,
    canRedo,
    undo,
    redo,
    current,
    size,
  };
}
