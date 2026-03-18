export function createPalettePanel({ getState, updateState, swatches }) {
  const container = document.createElement("div");
  container.className = "panel-card palette-grid";

  for (const swatch of swatches) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch";
    button.style.setProperty("--swatch", swatch);
    button.dataset.swatch = swatch;
    button.addEventListener("click", () => {
      updateState({ activeSwatch: swatch });
      syncPaletteSelection(container, getState);
    });
    container.appendChild(button);
  }

  syncPaletteSelection(container, getState);
  return container;
}

function syncPaletteSelection(container, getState) {
  const { activeSwatch } = getState();
  for (const button of container.querySelectorAll(".swatch")) {
    button.classList.toggle("is-active", button.dataset.swatch === activeSwatch);
  }
}
