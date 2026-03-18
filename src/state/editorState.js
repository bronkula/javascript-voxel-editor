const listeners = new Set();

const state = {
  activeTool: "draw",
  activeLayer: "Layer 1",
  activeSwatch: "#f4c95d",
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
