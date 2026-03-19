import { getState, subscribe, updateState } from "../state/editorState.js";
import { TOOL_DEFINITIONS } from "../tools/toolConfig.js";
import { createPathIcon } from "../utils/dom.js";

const TOOL_ICON_PATHS = {
  draw: "M2 11.5 11.4 2.1l2.5 2.5L4.5 14H2v-2.5zm10.6-10L14.5 3 13 4.5l-1.9-1.9L12.6 1.5z",
  erase:
    "M7.2 2.2 14 9l-4.3 4.3H4.9L2 10.4 7.2 2.2zm1.2 1.8-3.8 5 2 2h2.4l3-3-3.6-4z",
  line: "M2 12h2v2H2v-2zm10-10h2v2h-2V2zM4.7 11.3l6.6-6.6 1 1-6.6 6.6-1-1z",
  square: "M2.5 2.5h11v11h-11v-11zm2 2v7h7v-7h-7z",
  circle:
    "M8 2.1a5.9 5.9 0 1 1 0 11.8A5.9 5.9 0 0 1 8 2.1zm0 2A3.9 3.9 0 1 0 8 12a3.9 3.9 0 0 0 0-7.8z",
  fill: "M8 2 2.5 7.5 8 13l5.5-5.5L8 2zm0 2.1 3.4 3.4L8 10.9 4.6 7.5 8 4.1zM2 14h12v1H2v-1z",
  cube: "M2.5 4.2 8 1l5.5 3.2v7.6L8 15l-5.5-3.2V4.2zm1.5.9v5.8L8 13.2l4-2.3V5.1L8 2.8 4 5.1z",
  sphere:
    "M8 1.8a6.2 6.2 0 1 1 0 12.4 6.2 6.2 0 0 1 0-12.4zm0 2A4.2 4.2 0 1 0 8 12a4.2 4.2 0 0 0 0-8.2zm0 0c1.5 1.1 2.3 2.6 2.3 4.1S9.5 10.9 8 12c-1.5-1.1-2.3-2.6-2.3-4.1S6.5 4.9 8 3.8z",
  selectDraw:
    "M2 11.5 11.4 2.1l2.5 2.5L4.5 14H2v-2.5zm6.2-5.8 5.6 0v5.6h-1.4V7.1H8.2V5.7z",
  selectLine:
    "M2 12h2v2H2v-2zm10-10h2v2h-2V2zM4.7 11.3l6.6-6.6 1 1-6.6 6.6-1-1zM9 9.8h5v1.2H9V9.8z",
  selectShape:
    "M2.5 2.5h11v11h-11v-11zm2 2v7h7v-7h-7zm6.4-1.2h3.1v3.1h-1.2V4.5h-1.9V3.3z",
};

const iconsByToolId = {
  draw: pathToolIcon("draw"),
  erase: pathToolIcon("erase"),
  line: pathToolIcon("line"),
  square: pathToolIcon("square"),
  circle: pathToolIcon("circle"),
  fill: pathToolIcon("fill"),
  cube: pathToolIcon("cube"),
  sphere: pathToolIcon("sphere"),
  selectDraw: pathToolIcon("selectDraw"),
  selectLine: pathToolIcon("selectLine"),
  selectShape: pathToolIcon("selectShape"),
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

  const sectionOrder = [
    { id: "build", label: "Build Tools" },
    { id: "select", label: "Selection Tools" },
  ];

  const toolList = document.createElement("div");
  toolList.className = "tool-list";

  for (const section of sectionOrder) {
    const sectionTools = tools.filter((tool) => tool.section === section.id);
    if (sectionTools.length === 0) {
      continue;
    }

    const sectionWrap = document.createElement("div");
    sectionWrap.className = "tool-section";

    const sectionTitle = document.createElement("p");
    sectionTitle.className = "tool-section-title";
    sectionTitle.textContent = section.label;
    sectionWrap.appendChild(sectionTitle);

    const sectionList = document.createElement("div");
    sectionList.className = "tool-section-list";

    for (const tool of sectionTools) {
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
      sectionList.appendChild(button);
    }

    sectionWrap.appendChild(sectionList);
    toolList.appendChild(sectionWrap);
  }

  sidebar.appendChild(toolList);
  syncToolSelection(toolList);
  subscribe(() => syncToolSelection(toolList));

  return sidebar;
}

function syncToolSelection(toolList) {
  const { activeTool } = getState();
  for (const button of toolList.querySelectorAll(".tool-button")) {
    button.classList.toggle("is-active", button.dataset.tool === activeTool);
  }
}

function pathToolIcon(toolId) {
  return () => createPathIcon("tool-icon", TOOL_ICON_PATHS[toolId]);
}
