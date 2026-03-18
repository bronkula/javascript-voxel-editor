import { getState, updateState } from "../state/editorState.js";

const swatches = [
  "#f4c95d",
  "#3f88c5",
  "#e63946",
  "#2a9d8f",
  "#8d99ae",
  "#f77f00",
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
