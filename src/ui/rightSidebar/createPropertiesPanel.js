export function createPropertiesPanel(getState) {
  const container = document.createElement("div");
  container.className = "panel-card properties";

  const rows = [
    ["Mode", () => getState().transformMode],
    ["Tool", () => getState().activeTool],
    ["Layer", () => getActiveLayerName(getState())],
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
    container.querySelector('[data-property="mode"]').textContent = getState().transformMode;
    container.querySelector('[data-property="tool"]').textContent = getState().activeTool;
    container.querySelector('[data-property="layer"]').textContent = getActiveLayerName(getState());
  };

  sync();
  window.addEventListener("editor-state-changed", sync);

  return container;
}

function getActiveLayerName(state) {
  const active = state.layers.find((layer) => layer.id === state.activeLayerId);
  return active ? active.name : "None";
}
