export function createLayersPanel({
  getState,
  subscribe,
  addLayer,
  setActiveLayer,
  removeLayer,
  toggleLayerVisibility,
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
    for (const layer of state.layers) {
      list.appendChild(
        createLayerRow({
          layer,
          state,
          setActiveLayer,
          removeLayer,
          toggleLayerVisibility,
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
  setActiveLayer,
  removeLayer,
  toggleLayerVisibility,
}) {
  const row = document.createElement("div");
  row.className = "layer-row";
  if (state.activeLayer === layer.name) {
    row.classList.add("is-active");
  }

  const top = document.createElement("div");
  top.className = "layer-row-top";

  const name = document.createElement("button");
  name.type = "button";
  name.className = "layer-name-button";
  name.textContent = layer.name;
  name.addEventListener("click", () => setActiveLayer(layer.name));

  const actions = document.createElement("div");
  actions.className = "layer-actions";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "layer-mini-button";
  toggle.textContent = layer.visible ? "Hide" : "Show";
  toggle.title = layer.visible ? "Hide Layer" : "Show Layer";
  toggle.addEventListener("click", () => toggleLayerVisibility(layer.name));

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "layer-mini-button layer-remove-button";
  remove.textContent = "-";
  remove.title = "Remove Layer";
  remove.addEventListener("click", () => removeLayer(layer.name));

  actions.append(toggle, remove);
  top.append(name, actions);

  const palette = createLayerPalette(state.layerColorCounts[layer.name] ?? {});

  row.append(top, palette);
  return row;
}

function createLayerPalette(colorCounts) {
  const total = Object.values(colorCounts).reduce((sum, count) => sum + count, 0);
  const palette = document.createElement("div");
  palette.className = "layer-palette-summary";

  if (total === 0) {
    const empty = document.createElement("span");
    empty.className = "layer-empty-text";
    empty.textContent = "No voxels";
    palette.appendChild(empty);
    return palette;
  }

  for (const [color, count] of Object.entries(colorCounts)) {
    if (count <= 0) {
      continue;
    }

    const chip = document.createElement("span");
    chip.className = "layer-palette-chip";
    chip.style.setProperty("--chip-color", color);
    chip.style.flexGrow = Math.max(1, count);
    chip.title = `${color}: ${count}`;
    palette.appendChild(chip);
  }

  return palette;
}
