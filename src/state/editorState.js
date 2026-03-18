const listeners = new Set();

const state = {
  activeTool: "draw",
  activeLayer: "Layer 1",
  activeSwatch: "#c7b07a",
  transformMode: "rotate",
};

export function getState() {
  return state;
}

export function updateState(patch) {
  Object.assign(state, patch);
  listeners.forEach((listener) => listener(state));
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
