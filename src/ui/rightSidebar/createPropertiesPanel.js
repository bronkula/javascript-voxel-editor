import { clampInteger } from "../../utils/number.js";
import { isShapeTool, TOOL_LIMITS } from "../../tools/toolConfig.js";

export function createPropertiesPanel({ getState, updateState, subscribe }) {
  const container = document.createElement("div");
  container.className = "panel-card properties";

  const rowsRoot = document.createElement("div");
  rowsRoot.className = "properties-meta";
  container.appendChild(rowsRoot);

  const controlsRoot = document.createElement("div");
  controlsRoot.className = "properties-controls";
  container.appendChild(controlsRoot);

  const sync = () => {
    const state = getState();
    rowsRoot.innerHTML = "";
    controlsRoot.innerHTML = "";

    rowsRoot.appendChild(createMetaRow("Mode", state.transformMode));
    rowsRoot.appendChild(createMetaRow("Tool", state.activeTool));
    rowsRoot.appendChild(createMetaRow("Layer", getActiveLayerName(state)));

    if (state.activeTool === "draw") {
      controlsRoot.appendChild(
        createNumberControl({
          label: "Draw Size",
          value: state.drawSize,
          min: TOOL_LIMITS.drawSize.min,
          max: TOOL_LIMITS.drawSize.max,
          onInput: (next) => updateState({ drawSize: next }),
        }),
      );
    }

    if (state.activeTool === "line") {
      controlsRoot.appendChild(
        createNumberControl({
          label: "Line Width",
          value: state.lineWidth,
          min: TOOL_LIMITS.lineWidth.min,
          max: TOOL_LIMITS.lineWidth.max,
          onInput: (next) => updateState({ lineWidth: next }),
        }),
      );
    }

    if (isShapeTool(state.activeTool)) {
      controlsRoot.appendChild(
        createToggleControl({
          label: "Filled",
          checked: state.shapeFilled,
          onInput: (checked) => updateState({ shapeFilled: checked }),
        }),
      );
      controlsRoot.appendChild(
        createToggleControl({
          label: "Locked Aspect Ratio",
          checked: state.shapeLockAspect,
          onInput: (checked) => updateState({ shapeLockAspect: checked }),
        }),
      );
      controlsRoot.appendChild(
        createToggleControl({
          label: "Origin At Center",
          checked: state.shapeOriginCenter,
          onInput: (checked) => updateState({ shapeOriginCenter: checked }),
        }),
      );
    }

    if (!controlsRoot.hasChildNodes()) {
      const hint = document.createElement("p");
      hint.className = "properties-hint";
      hint.textContent = "No tool-specific settings.";
      controlsRoot.appendChild(hint);
    }
  };

  sync();
  subscribe(sync);

  return container;
}

function createMetaRow(label, value) {
  const row = document.createElement("div");
  row.className = "property-row";

  const key = document.createElement("span");
  key.textContent = label;

  const val = document.createElement("strong");
  val.textContent = value;

  row.appendChild(key);
  row.appendChild(val);
  return row;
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
    const clamped = clampInteger(next, min, max);
    slider.value = String(clamped);
    number.value = String(clamped);
    onInput(clamped);
  };

  slider.addEventListener("input", () => {
    const next = Number(slider.value);
    number.value = slider.value;
    onInput(next);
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

function getActiveLayerName(state) {
  const active = state.layers.find((layer) => layer.id === state.activeLayerId);
  return active ? active.name : "None";
}
