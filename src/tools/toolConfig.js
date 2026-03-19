export const TOOL_DEFINITIONS = [
  { id: "draw", label: "Draw", section: "build" },
  { id: "erase", label: "Erase", section: "build" },
  { id: "line", label: "Line", section: "build" },
  { id: "square", label: "Rectangle", section: "build" },
  { id: "circle", label: "Circle", section: "build" },
  { id: "fill", label: "Fill", section: "build" },
  { id: "cube", label: "Cube", section: "build" },
  { id: "sphere", label: "Sphere", section: "build" },
  { id: "selectDraw", label: "Draw Select", section: "select" },
  { id: "selectLine", label: "Line Select", section: "select" },
  { id: "selectShape", label: "Shape Select", section: "select" },
];

export const SHAPE_TOOL_IDS = ["square", "circle", "cube", "sphere"];
const SHAPE_TOOL_ID_SET = new Set(SHAPE_TOOL_IDS);
export const CONSTRUCTION_TOOL_IDS = ["line", ...SHAPE_TOOL_IDS];
const CONSTRUCTION_TOOL_ID_SET = new Set(CONSTRUCTION_TOOL_IDS);
export const SELECTION_TOOL_IDS = ["selectDraw", "selectLine", "selectShape"];
const SELECTION_TOOL_ID_SET = new Set(SELECTION_TOOL_IDS);
export const SELECTION_CONSTRUCTION_TOOL_IDS = ["selectLine", "selectShape"];
const SELECTION_CONSTRUCTION_TOOL_ID_SET = new Set(
  SELECTION_CONSTRUCTION_TOOL_IDS,
);

export const TOOL_LIMITS = {
  drawSize: { min: 1, max: 9, default: 1 },
  lineWidth: { min: 1, max: 9, default: 1 },
};

export const TOOL_DEFAULTS = {
  activeTool: "draw",
  drawSize: TOOL_LIMITS.drawSize.default,
  lineWidth: TOOL_LIMITS.lineWidth.default,
  shapeFilled: true,
  shapeLockAspect: true,
  shapeOriginCenter: false,
  shapeErase: false,
};

export const TOOL_SETTINGS_DEFAULTS = {
  draw: {
    drawSize: TOOL_DEFAULTS.drawSize,
  },
  line: {
    lineWidth: TOOL_DEFAULTS.lineWidth,
  },
  selectDraw: {
    drawSize: TOOL_DEFAULTS.drawSize,
  },
  selectLine: {
    lineWidth: TOOL_DEFAULTS.lineWidth,
  },
  selectShape: {
    shapeFilled: TOOL_DEFAULTS.shapeFilled,
    shapeLockAspect: false,
    shapeOriginCenter: TOOL_DEFAULTS.shapeOriginCenter,
    shapeErase: false,
  },
  square: {
    shapeFilled: TOOL_DEFAULTS.shapeFilled,
    shapeLockAspect: false,
    shapeOriginCenter: TOOL_DEFAULTS.shapeOriginCenter,
    shapeErase: TOOL_DEFAULTS.shapeErase,
  },
  circle: {
    shapeFilled: TOOL_DEFAULTS.shapeFilled,
    shapeLockAspect: TOOL_DEFAULTS.shapeLockAspect,
    shapeOriginCenter: TOOL_DEFAULTS.shapeOriginCenter,
    shapeErase: TOOL_DEFAULTS.shapeErase,
  },
  cube: {
    shapeFilled: TOOL_DEFAULTS.shapeFilled,
    shapeLockAspect: TOOL_DEFAULTS.shapeLockAspect,
    shapeOriginCenter: TOOL_DEFAULTS.shapeOriginCenter,
    shapeErase: TOOL_DEFAULTS.shapeErase,
  },
  sphere: {
    shapeFilled: TOOL_DEFAULTS.shapeFilled,
    shapeLockAspect: TOOL_DEFAULTS.shapeLockAspect,
    shapeOriginCenter: TOOL_DEFAULTS.shapeOriginCenter,
    shapeErase: TOOL_DEFAULTS.shapeErase,
  },
};

export function isShapeTool(toolId) {
  return SHAPE_TOOL_ID_SET.has(toolId);
}

export function isConstructionTool(toolId) {
  return CONSTRUCTION_TOOL_ID_SET.has(toolId);
}

export function isSelectionTool(toolId) {
  return SELECTION_TOOL_ID_SET.has(toolId);
}

export function isSelectionConstructionTool(toolId) {
  return SELECTION_CONSTRUCTION_TOOL_ID_SET.has(toolId);
}

export function getToolSetting(toolSettings, toolId, key, fallback) {
  const value = toolSettings?.[toolId]?.[key];
  return value == null ? fallback : value;
}
