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

const leftSidebar = createLeftSidebar();
const rightSidebar = createRightSidebar();
const viewportWrap = document.createElement("section");
viewportWrap.className = "viewport-wrap";

workspace.append(leftSidebar, viewportWrap, rightSidebar);
shell.append(topbar, workspace);
app.appendChild(shell);

createViewport(viewportWrap);

subscribe(() => {
  window.dispatchEvent(new CustomEvent("editor-state-changed"));
});
