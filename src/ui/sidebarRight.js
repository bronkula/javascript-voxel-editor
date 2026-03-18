import {
  addLayer,
  getActiveLayer,
  getState,
  removeLayer,
  setActiveLayer,
  subscribe,
  toggleLayerLock,
  toggleLayerVisibility,
  updateState,
} from "../state/editorState.js";
import { createLayersPanel } from "./rightSidebar/createLayersPanel.js";
import { createPalettePanel } from "./rightSidebar/createPalettePanel.js";
import { createPropertiesPanel } from "./rightSidebar/createPropertiesPanel.js";
import { SWATCHES } from "./rightSidebar/swatches.js";

export function createRightSidebar({ onClearLayer = () => {} } = {}) {
  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar sidebar-right";

  sidebar.appendChild(createSectionTitle("Color / Material"));
  sidebar.appendChild(
    createPalettePanel({
      getState,
      updateState,
      swatches: SWATCHES,
    }),
  );

  sidebar.appendChild(createSectionTitle("Layers"));
  sidebar.appendChild(
    createLayersPanel({
      getState,
      getActiveLayer,
      subscribe,
      addLayer,
      setActiveLayer,
      removeLayer,
      toggleLayerVisibility,
      toggleLayerLock,
      clearLayer: onClearLayer,
    }),
  );

  sidebar.appendChild(createSectionTitle("Properties"));
  sidebar.appendChild(
    createPropertiesPanel({
      getState,
      updateState,
      subscribe,
    }),
  );

  return sidebar;
}

function createSectionTitle(text) {
  const title = document.createElement("h2");
  title.className = "panel-title";
  title.textContent = text;
  return title;
}
