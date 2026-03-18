import { getState, updateState, subscribe } from "../state/editorState.js";

const modes = [
  { id: "rotate", label: "Rotate" },
  { id: "translate", label: "Translate" },
  { id: "scale", label: "Scale" },
];

export function createViewportOverlayControls() {
  const container = document.createElement("div");
  container.className = "viewport-overlay-controls";

  for (const mode of modes) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mode-button";
    button.dataset.mode = mode.id;
    button.textContent = mode.label;
    button.addEventListener("click", () =>
      updateState({ transformMode: mode.id }),
    );
    container.appendChild(button);
  }

  const sync = () => {
    const { transformMode } = getState();
    for (const button of container.querySelectorAll(".mode-button")) {
      button.classList.toggle(
        "is-active",
        button.dataset.mode === transformMode,
      );
    }
  };

  sync();
  subscribe(sync);
  return container;
}
