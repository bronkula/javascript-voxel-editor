import { clampInteger } from "../../utils/number.js";
import {
  getToolSetting,
  isShapeTool,
  isSelectionTool,
  TOOL_DEFAULTS,
  TOOL_LIMITS,
} from "../../tools/toolConfig.js";

export function createPropertiesPanel({ getState, updateState, subscribe }) {
  const container = document.createElement("div");
  container.className = "panel-card properties";

  const controlsRoot = document.createElement("div");
  controlsRoot.className = "properties-controls";
  container.appendChild(controlsRoot);

  const sync = () => {
    const state = getState();
    const activeTool = state.activeTool;
    controlsRoot.innerHTML = "";

    if (activeTool === "draw" || activeTool === "selectDraw") {
      controlsRoot.appendChild(
        createNumberControl({
          label: "Draw Size",
          value: getToolSetting(
            state.toolSettings,
            activeTool,
            "drawSize",
            TOOL_DEFAULTS.drawSize,
          ),
          min: TOOL_LIMITS.drawSize.min,
          max: TOOL_LIMITS.drawSize.max,
          onInput: (next) => updateState({ drawSize: next }),
        }),
      );
    }

    if (activeTool === "line" || activeTool === "selectLine") {
      controlsRoot.appendChild(
        createNumberControl({
          label: "Line Width",
          value: getToolSetting(
            state.toolSettings,
            activeTool,
            "lineWidth",
            TOOL_DEFAULTS.lineWidth,
          ),
          min: TOOL_LIMITS.lineWidth.min,
          max: TOOL_LIMITS.lineWidth.max,
          onInput: (next) => updateState({ lineWidth: next }),
        }),
      );
    }

    if (isShapeTool(activeTool) || activeTool === "selectShape") {
      controlsRoot.appendChild(
        createToggleControl({
          label: "Filled",
          checked: getToolSetting(
            state.toolSettings,
            activeTool,
            "shapeFilled",
            TOOL_DEFAULTS.shapeFilled,
          ),
          onInput: (checked) => updateState({ shapeFilled: checked }),
        }),
      );
      controlsRoot.appendChild(
        createToggleControl({
          label: "Locked Aspect Ratio",
          checked: getToolSetting(
            state.toolSettings,
            activeTool,
            "shapeLockAspect",
            TOOL_DEFAULTS.shapeLockAspect,
          ),
          onInput: (checked) => updateState({ shapeLockAspect: checked }),
        }),
      );
      controlsRoot.appendChild(
        createToggleControl({
          label: "Origin At Center",
          checked: getToolSetting(
            state.toolSettings,
            activeTool,
            "shapeOriginCenter",
            TOOL_DEFAULTS.shapeOriginCenter,
          ),
          onInput: (checked) => updateState({ shapeOriginCenter: checked }),
        }),
      );
      if (!isSelectionTool(activeTool)) {
        controlsRoot.appendChild(
          createToggleControl({
            label: "Erase Shape",
            checked: getToolSetting(
              state.toolSettings,
              activeTool,
              "shapeErase",
              TOOL_DEFAULTS.shapeErase,
            ),
            onInput: (checked) => updateState({ shapeErase: checked }),
          }),
        );
      }
    }

    if (!controlsRoot.hasChildNodes()) {
      const hint = document.createElement("p");
      hint.className = "properties-hint";
      hint.textContent = "No settings for this tool.";
      controlsRoot.appendChild(hint);
    }
  };

  sync();
  subscribe(sync);

  return container;
}

function createNumberControl({ label, value, min, max, onInput }) {
  const row = document.createElement("label");
  row.className = "property-control";

  const text = document.createElement("span");
  text.className = "property-control-label";
  text.textContent = label;

  const inputWrap = document.createElement("div");
  inputWrap.className = "property-control-input-wrap";

  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = String(min);
  slider.max = String(max);
  slider.step = "1";
  slider.value = String(value);

  const number = document.createElement("input");
  number.type = "number";
  number.className = "property-number";
  number.min = String(min);
  number.max = String(max);
  number.step = "1";
  number.value = String(value);

  const syncValue = (next) => {
    const clamped = clampInteger(Number(next), min, max);
    slider.value = String(clamped);
    number.value = String(clamped);
    onInput(clamped);
  };

  slider.addEventListener("input", () => {
    const next = Number(slider.value);
    syncValue(next);
  });

  number.addEventListener("change", () => {
    syncValue(number.value);
  });

  inputWrap.appendChild(slider);
  inputWrap.appendChild(number);

  row.appendChild(text);
  row.appendChild(inputWrap);
  return row;
}

function createToggleControl({ label, checked, onInput }) {
  const row = document.createElement("label");
  row.className = "property-toggle";

  const text = document.createElement("span");
  text.textContent = label;

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => {
    onInput(input.checked);
  });

  row.appendChild(text);
  row.appendChild(input);
  return row;
}
