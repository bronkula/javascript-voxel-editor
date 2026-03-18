import { appendSvgPath, createSvgIcon } from "../../utils/dom.js";

export function createLayersPanel({
  getState,
  getActiveLayer,
  subscribe,
  addLayer,
  setActiveLayer,
  removeLayer,
  toggleLayerVisibility,
  clearLayer,
}) {
  const container = document.createElement("div");
  container.className = "panel-card layers-panel";

  const header = document.createElement("div");
  header.className = "layers-header";

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "layer-add-button";
  addButton.textContent = "+ Layer";
  addButton.addEventListener("click", () => addLayer());

  header.appendChild(addButton);
  container.appendChild(header);

  const list = document.createElement("div");
  list.className = "layer-list";
  container.appendChild(list);

  const render = () => {
    list.textContent = "";
    const state = getState();
    const activeLayer = getActiveLayer();
    for (const layer of state.layers) {
      list.appendChild(
        createLayerRow({
          layer,
          state,
          activeLayer,
          setActiveLayer,
          removeLayer,
          toggleLayerVisibility,
          clearLayer,
        }),
      );
    }
  };

  render();
  subscribe(render);

  return container;
}

function createLayerRow({
  layer,
  state,
  activeLayer,
  setActiveLayer,
  removeLayer,
  toggleLayerVisibility,
  clearLayer,
}) {
  const row = document.createElement("div");
  row.className = "layer-row";
  if (activeLayer && activeLayer.id === layer.id) {
    row.classList.add("is-active");
  }

  const top = document.createElement("div");
  top.className = "layer-row-top";

  const name = document.createElement("button");
  name.type = "button";
  name.className = "layer-name-button";
  name.textContent = layer.name;
  name.addEventListener("click", () => setActiveLayer(layer.id));

  const actions = document.createElement("div");
  actions.className = "layer-actions";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "layer-mini-button layer-visibility-button";
  const visibility = getLayerVisibility(layer);
  const label = visibilityLabel(visibility);
  toggle.title = `${label} (click to cycle)`;
  toggle.setAttribute("aria-label", `${label} (click to cycle)`);
  toggle.appendChild(createVisibilityIcon(visibility));
  toggle.addEventListener("click", () => toggleLayerVisibility(layer.id));

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "layer-mini-button layer-remove-button";
  remove.textContent = "-";
  remove.title = "Remove Layer";
  remove.addEventListener("click", () => removeLayer(layer.id));

  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "layer-mini-button layer-clear-button";
  clear.textContent = "C";
  clear.title = "Clear Layer Voxels";
  clear.setAttribute("aria-label", "Clear Layer Voxels");
  clear.addEventListener("click", () => clearLayer(layer.id));

  actions.append(toggle, clear, remove);
  top.append(name, actions);

  const palette = createLayerPalette(state.layerColorCounts[layer.id] ?? {});

  row.appendChild(top);
  if (palette) {
    row.appendChild(palette);
  }
  return row;
}

function createVisibilityIcon(visibility) {
  const svg = createSvgIcon("layer-visibility-icon", "0 0 24 24");

  if (visibility === "visible") {
    appendSvgPath(
      svg,
      "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zm10 3.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5z",
    );
  } else if (visibility === "ghost") {
    appendSvgPath(
      svg,
      "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zm10 3.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5z",
      { "fill-opacity": "0.45" },
    );
    appendSvgPath(svg, "M3 19 19 3", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-opacity": "0.7",
    });
  } else {
    appendSvgPath(
      svg,
      "M2 12s3.6-6 10-6c2.1 0 3.9.6 5.3 1.5l-1.5 1.5A8.2 8.2 0 0 0 12 8.5c-4 0-6.7 3.5-7.4 4.5.4.7 1.8 2.6 4 3.7l-1.5 1.5C4 16.7 2 12 2 12zm10 3.5a3.4 3.4 0 0 1-2.1-.7l4.9-4.9A3.5 3.5 0 0 1 12 15.5zm8.6 4.1-17-17L5 1l17 17-1.4 1.6z",
    );
  }

  return svg;
}

function getLayerVisibility(layer) {
  if (layer.visibility === "visible" || layer.visibility === "ghost" || layer.visibility === "hidden") {
    return layer.visibility;
  }

  return layer.visible === false ? "hidden" : "visible";
}

function visibilityLabel(visibility) {
  if (visibility === "visible") {
    return "Layer Visible";
  }

  if (visibility === "ghost") {
    return "Layer 50% Opacity";
  }

  return "Layer Hidden";
}

function createLayerPalette(colorCounts) {
  const entries = Object.entries(colorCounts).filter(([, count]) => count > 0);
  if (entries.length === 0) {
    return null;
  }

  const palette = document.createElement("div");
  palette.className = "layer-palette-summary";

  for (const [color, count] of entries) {
    const item = document.createElement("div");
    item.className = "layer-palette-item";
    item.title = `${color}: ${count}`;

    const chip = document.createElement("span");
    chip.className = "layer-palette-chip";
    chip.style.setProperty("--chip-color", color);

    const countBadge = document.createElement("span");
    countBadge.className = "layer-palette-count";
    countBadge.textContent = String(count);

    item.append(chip, countBadge);
    palette.appendChild(item);
  }

  return palette;
}
