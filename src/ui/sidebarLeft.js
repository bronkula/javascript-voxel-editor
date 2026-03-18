import { getState, updateState } from "../state/editorState.js";
import { TOOL_DEFINITIONS } from "../tools/toolConfig.js";
import { createSvgIcon } from "../utils/dom.js";

const iconsByToolId = {
  draw: drawIcon,
  erase: eraseIcon,
  line: lineIcon,
  square: squareIcon,
  circle: circleIcon,
  fill: fillIcon,
  cube: cubeIcon,
  sphere: sphereIcon,
};

const tools = TOOL_DEFINITIONS.map((tool) => ({
  ...tool,
  icon: iconsByToolId[tool.id],
})).filter((tool) => typeof tool.icon === "function");

export function createLeftSidebar() {
  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar sidebar-left";

  const title = document.createElement("h2");
  title.className = "panel-title";
  title.textContent = "Tools";
  sidebar.appendChild(title);

  const toolList = document.createElement("div");
  toolList.className = "tool-list";

  for (const tool of tools) {
    const button = document.createElement("button");
    button.className = "tool-button";
    button.dataset.tool = tool.id;
    button.type = "button";
    button.title = tool.label;
    button.setAttribute("aria-label", tool.label);
    button.appendChild(tool.icon());
    button.addEventListener("click", () => {
      updateState({ activeTool: tool.id });
      syncToolSelection(toolList);
    });
    toolList.appendChild(button);
  }

  sidebar.appendChild(toolList);
  syncToolSelection(toolList);

  return sidebar;
}

function syncToolSelection(toolList) {
  const { activeTool } = getState();
  for (const button of toolList.querySelectorAll(".tool-button")) {
    button.classList.toggle("is-active", button.dataset.tool === activeTool);
  }
}

function iconBase() {
  return createSvgIcon("tool-icon");
}

function drawIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M2 11.5 11.4 2.1l2.5 2.5L4.5 14H2v-2.5zm10.6-10L14.5 3 13 4.5l-1.9-1.9L12.6 1.5z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function eraseIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M7.2 2.2 14 9l-4.3 4.3H4.9L2 10.4 7.2 2.2zm1.2 1.8-3.8 5 2 2h2.4l3-3-3.6-4z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function lineIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2 12h2v2H2v-2zm10-10h2v2h-2V2zM4.7 11.3l6.6-6.6 1 1-6.6 6.6-1-1z");
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function squareIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2.5 2.5h11v11h-11v-11zm2 2v7h7v-7h-7z");
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function circleIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M8 2.1a5.9 5.9 0 1 1 0 11.8A5.9 5.9 0 0 1 8 2.1zm0 2A3.9 3.9 0 1 0 8 12a3.9 3.9 0 0 0 0-7.8z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function fillIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M8 2 2.5 7.5 8 13l5.5-5.5L8 2zm0 2.1 3.4 3.4L8 10.9 4.6 7.5 8 4.1zM2 14h12v1H2v-1z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function cubeIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M2.5 4.2 8 1l5.5 3.2v7.6L8 15l-5.5-3.2V4.2zm1.5.9v5.8L8 13.2l4-2.3V5.1L8 2.8 4 5.1z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

function sphereIcon() {
  const svg = iconBase();
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M8 1.8a6.2 6.2 0 1 1 0 12.4 6.2 6.2 0 0 1 0-12.4zm0 2A4.2 4.2 0 1 0 8 12a4.2 4.2 0 0 0 0-8.2zm0 0c1.5 1.1 2.3 2.6 2.3 4.1S9.5 10.9 8 12c-1.5-1.1-2.3-2.6-2.3-4.1S6.5 4.9 8 3.8z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}
