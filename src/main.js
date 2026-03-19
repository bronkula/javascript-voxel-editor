import "./styles.css";
import { createLeftSidebar } from "./ui/sidebarLeft.js";
import { createRightSidebar } from "./ui/sidebarRight.js";
import { createViewport } from "./editor/viewport.js";
import { getState, subscribe, updateState } from "./state/editorState.js";
import { createHistoryStack } from "./state/historyStack.js";
import { createExportRequirementsModal } from "./ui/exportRequirementsModal.js";
import {
  loadProjectSnapshot,
  saveProjectSnapshot,
} from "./persistence/projectStorage.js";

const HISTORY_LIMIT = 100;

const app = document.querySelector("#app");

const shell = document.createElement("div");
shell.className = "editor-shell";

const topbar = document.createElement("header");
topbar.className = "topbar";
topbar.innerHTML = `
  <div class="topbar-left">
    <button class="ghost-button topbar-icon-button" type="button" data-action="undo" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)">
      <svg class="topbar-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M6.9 2.3 2.4 6.8l4.5 4.5 1.1-1.1-2.6-2.6h4.3a3.7 3.7 0 1 1 0 7.4H6.8v-1.6h2.9a2.1 2.1 0 1 0 0-4.2H5.4L8 6.7 6.9 5.6 4.8 7.7 3.5 6.4l3.4-3.4-1-0.7z" fill="currentColor"/>
      </svg>
    </button>
    <button class="ghost-button topbar-icon-button" type="button" data-action="redo" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z / Ctrl+Y)">
      <svg class="topbar-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M9.1 2.3 8 3l3.4 3.4-1.3 1.3-2.1-2.1 2.6 2.6H6.3a2.1 2.1 0 1 0 0 4.2h2.9V15H6.3a3.7 3.7 0 1 1 0-7.4h4.3L8 10.2l1.1 1.1 4.5-4.5-4.5-4.5z" fill="currentColor"/>
      </svg>
    </button>
  </div>
  <div class="brand">Voxel Forge</div>
  <div class="topbar-actions">
    <span class="autosave-status" data-role="autosave-status">Not saved yet</span>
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
let isApplyingHistory = false;
let isHistoryBatching = false;
let historyBatchDirty = false;
const history = createHistoryStack({ limit: HISTORY_LIMIT });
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

const autosaveStatus = topbar.querySelector('[data-role="autosave-status"]');
setAutosaveStatus("Not saved yet");

const undoButton = topbar.querySelector('[data-action="undo"]');
const redoButton = topbar.querySelector('[data-action="redo"]');

const exportButton = topbar.querySelector('[data-action="export"]');
if (exportButton) {
  exportButton.addEventListener("click", () => {
    exportModal.open();
  });
}

const saveButton = topbar.querySelector('[data-action="save"]');
if (saveButton) {
  saveButton.addEventListener("click", () => {
    persistProject("Saved manually");
  });
}

if (undoButton) {
  undoButton.addEventListener("click", () => {
    performUndo();
  });
}

if (redoButton) {
  redoButton.addEventListener("click", () => {
    performRedo();
  });
}

window.addEventListener("keydown", handleHistoryKeydown);
window.addEventListener("history-batch-start", handleHistoryBatchStart);
window.addEventListener("history-batch-end", handleHistoryBatchEnd);

viewportApi = createViewport(viewportWrap);
restoreProjectFromStorage();
initializeHistory();

enableSidebarResizer({
  handle: rightResizeHandle,
  workspace,
  cssVar: "--right-sidebar-width",
  startFrom: "right",
  min: 220,
  max: 520,
});

subscribe(() => {
  if (!isRestoringProject && !isApplyingHistory && viewportApi) {
    if (isHistoryBatching) {
      historyBatchDirty = true;
      return;
    }

    pushHistorySnapshot();
    persistProject("Autosaved");
  }

  window.dispatchEvent(new CustomEvent("editor-state-changed"));
});

function restoreProjectFromStorage() {
  if (!viewportApi) {
    return;
  }

  const snapshot = loadProjectSnapshot();
  if (!snapshot) {
    setAutosaveStatus("No saved project");
    return;
  }

  isRestoringProject = true;
  updateState(snapshot.statePatch);
  viewportApi.importVoxelEntries(snapshot.voxels);
  updateState({
    layerColorCounts: viewportApi.getLayerColorCountsSnapshot(),
  });
  isRestoringProject = false;
  setAutosaveStatus("Loaded saved project");
}

function persistProject(prefix) {
  if (!viewportApi) {
    return;
  }

  saveProjectSnapshot(getState(), viewportApi.exportVoxelEntries());
  setAutosaveStatus(`${prefix} ${new Date().toLocaleTimeString()}`);
}

function initializeHistory() {
  history.reset(createHistorySnapshot());
  updateHistoryButtons();
}

function createHistorySnapshot() {
  if (!viewportApi) {
    return null;
  }

  return {
    statePatch: createUndoableStateSnapshot(getState()),
    voxels: viewportApi.exportVoxelEntries(),
  };
}

function createUndoableStateSnapshot(state) {
  const snapshot = structuredClone(state);

  // View/tool mode settings should persist, but should not create undo entries.
  delete snapshot.activeTool;
  delete snapshot.transformMode;
  delete snapshot.planeLock;
  delete snapshot.voxelRenderModes;
  delete snapshot.axisIndicatorVisible;

  return snapshot;
}

function pushHistorySnapshot() {
  const snapshot = createHistorySnapshot();
  if (!snapshot) {
    return;
  }

  history.push(snapshot);
  updateHistoryButtons();
}

function applyHistorySnapshot(snapshot, label) {
  if (!snapshot || !viewportApi) {
    return;
  }

  isApplyingHistory = true;
  updateState(snapshot.statePatch);
  viewportApi.importVoxelEntries(snapshot.voxels);
  updateState({
    layerColorCounts: viewportApi.getLayerColorCountsSnapshot(),
  });
  isApplyingHistory = false;

  updateHistoryButtons();
  persistProject(label);
}

function performUndo() {
  const snapshot = history.undo();
  applyHistorySnapshot(snapshot, "Undo");
}

function performRedo() {
  const snapshot = history.redo();
  applyHistorySnapshot(snapshot, "Redo");
}

function updateHistoryButtons() {
  const canUndo = history.canUndo();
  const canRedo = history.canRedo();

  if (undoButton) {
    undoButton.disabled = !canUndo;
  }

  if (redoButton) {
    redoButton.disabled = !canRedo;
  }
}

function handleHistoryKeydown(event) {
  if (event.defaultPrevented || isEditableTarget(event.target)) {
    return;
  }

  const key = event.key.toLowerCase();
  const hasPrimaryModifier = event.ctrlKey || event.metaKey;
  if (!hasPrimaryModifier) {
    return;
  }

  const isUndoShortcut = key === "z" && !event.shiftKey;
  const isRedoShortcut =
    (key === "z" && event.shiftKey) ||
    (key === "y" && event.ctrlKey && !event.shiftKey);

  if (isUndoShortcut) {
    event.preventDefault();
    performUndo();
    return;
  }

  if (isRedoShortcut) {
    event.preventDefault();
    performRedo();
  }
}

function handleHistoryBatchStart() {
  isHistoryBatching = true;
  historyBatchDirty = false;
}

function handleHistoryBatchEnd() {
  if (!isHistoryBatching) {
    return;
  }

  isHistoryBatching = false;
  if (!historyBatchDirty || isRestoringProject || isApplyingHistory || !viewportApi) {
    historyBatchDirty = false;
    return;
  }

  historyBatchDirty = false;
  pushHistorySnapshot();
  persistProject("Autosaved");
}

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function setAutosaveStatus(text) {
  if (!autosaveStatus) {
    return;
  }

  autosaveStatus.textContent = text;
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
