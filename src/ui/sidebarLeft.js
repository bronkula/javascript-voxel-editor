import { getState, updateState } from "../state/editorState.js";

const tools = [
  { id: "draw", label: "Draw" },
  { id: "erase", label: "Erase" },
  { id: "line", label: "Line" },
  { id: "fill", label: "Fill" },
  { id: "box", label: "Box" },
];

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
    button.textContent = tool.label;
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
