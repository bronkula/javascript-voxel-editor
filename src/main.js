import "./styles.css";
import { createLeftSidebar } from "./ui/sidebarLeft.js";
import { createRightSidebar } from "./ui/sidebarRight.js";
import { createViewport } from "./editor/viewport.js";
import { getState, subscribe, updateState } from "./state/editorState.js";
import { createExportRequirementsModal } from "./ui/exportRequirementsModal.js";
import {
  loadProjectSnapshot,
  saveProjectSnapshot,
} from "./persistence/projectStorage.js";

const app = document.querySelector("#app");

const shell = document.createElement("div");
shell.className = "editor-shell";

const topbar = document.createElement("header");
topbar.className = "topbar";
topbar.innerHTML = `
  <div class="brand">Voxel Forge</div>
  <div class="topbar-actions">
    <button class="ghost-button" type="button" data-action="new">New</button>
    <button class="ghost-button" type="button" data-action="save">Save</button>
    <button class="ghost-button" type="button" data-action="export">Export</button>
  </div>
`;

const workspace = document.createElement("main");
workspace.className = "workspace";
workspace.style.setProperty("--left-sidebar-width", "72px");
workspace.style.setProperty("--right-sidebar-width", "290px");

const leftSidebar = createLeftSidebar();
let viewportApi = null;
let isRestoringProject = false;
const rightSidebar = createRightSidebar({
  onClearLayer: (layerId) => {
    if (!viewportApi) {
      return;
    }

    viewportApi.clearLayerVoxels(layerId);
    updateState({
      layerColorCounts: viewportApi.getLayerColorCountsSnapshot(),
    });
  },
});
const viewportWrap = document.createElement("section");
viewportWrap.className = "viewport-wrap";

const rightResizeHandle = document.createElement("div");
rightResizeHandle.className = "resize-handle resize-handle-right";
rightResizeHandle.setAttribute("role", "separator");
rightResizeHandle.setAttribute("aria-orientation", "vertical");
rightResizeHandle.setAttribute("aria-label", "Resize right sidebar");

workspace.append(
  leftSidebar,
  viewportWrap,
  rightResizeHandle,
  rightSidebar,
);
shell.append(topbar, workspace);
app.appendChild(shell);

const exportModal = createExportRequirementsModal({ getState });
app.appendChild(exportModal.element);

const exportButton = topbar.querySelector('[data-action="export"]');
if (exportButton) {
  exportButton.addEventListener("click", () => {
    exportModal.open();
  });
}

viewportApi = createViewport(viewportWrap);
restoreProjectFromStorage();

enableSidebarResizer({
  handle: rightResizeHandle,
  workspace,
  cssVar: "--right-sidebar-width",
  startFrom: "right",
  min: 220,
  max: 520,
});

subscribe(() => {
  if (!isRestoringProject && viewportApi) {
    saveProjectSnapshot(getState(), viewportApi.exportVoxelEntries());
  }

  window.dispatchEvent(new CustomEvent("editor-state-changed"));
});

function restoreProjectFromStorage() {
  if (!viewportApi) {
    return;
  }

  const snapshot = loadProjectSnapshot();
  if (!snapshot) {
    return;
  }

  isRestoringProject = true;
  updateState(snapshot.statePatch);
  viewportApi.importVoxelEntries(snapshot.voxels);
  updateState({
    layerColorCounts: viewportApi.getLayerColorCountsSnapshot(),
  });
  isRestoringProject = false;
}

function enableSidebarResizer({
  handle,
  workspace,
  cssVar,
  startFrom,
  min,
  max,
}) {
  const onPointerDown = (event) => {
    if (event.button !== 0) {
      return;
    }

    const initial = readPixels(workspace, cssVar);
    const startX = event.clientX;

    handle.classList.add("is-dragging");
    document.body.classList.add("is-resizing-layout");
    if (handle.setPointerCapture) {
      handle.setPointerCapture(event.pointerId);
    }

    const onPointerMove = (moveEvent) => {
      const delta = moveEvent.clientX - startX;
      const signedDelta = startFrom === "left" ? delta : -delta;
      const next = Math.max(min, Math.min(max, initial + signedDelta));
      workspace.style.setProperty(cssVar, `${Math.round(next)}px`);
    };

    const onPointerUp = (upEvent) => {
      handle.classList.remove("is-dragging");
      document.body.classList.remove("is-resizing-layout");
      if (
        handle.hasPointerCapture &&
        handle.hasPointerCapture(event.pointerId)
      ) {
        handle.releasePointerCapture(event.pointerId);
      }

      handle.removeEventListener("pointermove", onPointerMove);
      handle.removeEventListener("pointerup", onPointerUp);
      handle.removeEventListener("pointercancel", onPointerUp);
    };

    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerUp);
  };

  handle.addEventListener("pointerdown", onPointerDown);
}

function readPixels(element, cssVar) {
  const raw = getComputedStyle(element).getPropertyValue(cssVar).trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}
