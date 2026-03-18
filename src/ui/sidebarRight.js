import { getState, updateState } from "../state/editorState.js";

const swatches = [
  "#c7b07a",
  "#b88a57",
  "#9f744a",
  "#7f5a3a",
  "#6c4f35",
  "#5b4330",
  "#8c6a4a",
  "#a27d5c",
  "#8a8b62",
  "#6f7a55",
  "#596648",
  "#4d5740",
  "#7d6f5f",
  "#695e52",
  "#5a5148",
  "#473f39",
];

export function createRightSidebar() {
  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar sidebar-right";

  sidebar.appendChild(createSectionTitle("Layers"));
  sidebar.appendChild(createLayersPanel());

  sidebar.appendChild(createSectionTitle("Properties"));
  sidebar.appendChild(createPropertiesPanel());

  sidebar.appendChild(createSectionTitle("Color / Material"));
  sidebar.appendChild(createPalettePanel());

  return sidebar;
}

function createSectionTitle(text) {
  const title = document.createElement("h2");
  title.className = "panel-title";
  title.textContent = text;
  return title;
}

function createLayersPanel() {
  const container = document.createElement("div");
  container.className = "panel-card";

  const layerButton = document.createElement("button");
  layerButton.type = "button";
  layerButton.className = "layer-button is-active";
  layerButton.textContent = "Layer 1";
  layerButton.addEventListener("click", () =>
    updateState({ activeLayer: "Layer 1" }),
  );

  container.appendChild(layerButton);
  return container;
}

function createPropertiesPanel() {
  const container = document.createElement("div");
  container.className = "panel-card properties";

  const rows = [
    ["Mode", () => getState().transformMode],
    ["Tool", () => getState().activeTool],
    ["Layer", () => getState().activeLayer],
  ];

  for (const [label, value] of rows) {
    const row = document.createElement("div");
    row.className = "property-row";

    const key = document.createElement("span");
    key.textContent = label;

    const val = document.createElement("strong");
    val.dataset.property = label.toLowerCase();
    val.textContent = value();

    row.appendChild(key);
    row.appendChild(val);
    container.appendChild(row);
  }

  const sync = () => {
    container.querySelector('[data-property="mode"]').textContent =
      getState().transformMode;
    container.querySelector('[data-property="tool"]').textContent =
      getState().activeTool;
    container.querySelector('[data-property="layer"]').textContent =
      getState().activeLayer;
  };

  sync();
  window.addEventListener("editor-state-changed", sync);

  return container;
}

function createPalettePanel() {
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
      syncPaletteSelection(container);
    });
    container.appendChild(button);
  }

  syncPaletteSelection(container);
  return container;
}

function syncPaletteSelection(container) {
  const { activeSwatch } = getState();
  for (const button of container.querySelectorAll(".swatch")) {
    button.classList.toggle(
      "is-active",
      button.dataset.swatch === activeSwatch,
    );
  }
}
