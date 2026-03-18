export function createLayersPanel(updateState) {
  const container = document.createElement("div");
  container.className = "panel-card";

  const layerButton = document.createElement("button");
  layerButton.type = "button";
  layerButton.className = "layer-button is-active";
  layerButton.textContent = "Layer 1";
  layerButton.addEventListener("click", () => updateState({ activeLayer: "Layer 1" }));

  container.appendChild(layerButton);
  return container;
}
