import "./styles.css";
import { createLeftSidebar } from "./ui/sidebarLeft.js";
import { createRightSidebar } from "./ui/sidebarRight.js";
import { createViewport } from "./editor/viewport.js";
import { subscribe } from "./state/editorState.js";

const app = document.querySelector("#app");

const shell = document.createElement("div");
shell.className = "editor-shell";

const topbar = document.createElement("header");
topbar.className = "topbar";
topbar.innerHTML = `
  <div class="brand">Voxel Forge</div>
  <div class="topbar-actions">
    <button class="ghost-button" type="button">New</button>
    <button class="ghost-button" type="button">Save</button>
    <button class="ghost-button" type="button">Export</button>
  </div>
`;

const workspace = document.createElement("main");
workspace.className = "workspace";
workspace.style.setProperty("--left-sidebar-width", "220px");
workspace.style.setProperty("--right-sidebar-width", "290px");

const leftSidebar = createLeftSidebar();
const rightSidebar = createRightSidebar();
const viewportWrap = document.createElement("section");
viewportWrap.className = "viewport-wrap";

const leftResizeHandle = document.createElement("div");
leftResizeHandle.className = "resize-handle resize-handle-left";
leftResizeHandle.setAttribute("role", "separator");
leftResizeHandle.setAttribute("aria-orientation", "vertical");
leftResizeHandle.setAttribute("aria-label", "Resize left sidebar");

const rightResizeHandle = document.createElement("div");
rightResizeHandle.className = "resize-handle resize-handle-right";
rightResizeHandle.setAttribute("role", "separator");
rightResizeHandle.setAttribute("aria-orientation", "vertical");
rightResizeHandle.setAttribute("aria-label", "Resize right sidebar");

workspace.append(
  leftSidebar,
  leftResizeHandle,
  viewportWrap,
  rightResizeHandle,
  rightSidebar,
);
shell.append(topbar, workspace);
app.appendChild(shell);

createViewport(viewportWrap);
enableSidebarResizer({
  handle: leftResizeHandle,
  workspace,
  cssVar: "--left-sidebar-width",
  startFrom: "left",
  min: 160,
  max: 420,
});
enableSidebarResizer({
  handle: rightResizeHandle,
  workspace,
  cssVar: "--right-sidebar-width",
  startFrom: "right",
  min: 220,
  max: 520,
});

subscribe(() => {
  window.dispatchEvent(new CustomEvent("editor-state-changed"));
});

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
