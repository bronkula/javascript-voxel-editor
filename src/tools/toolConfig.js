export const TOOL_DEFINITIONS = [
  { id: "draw", label: "Draw" },
  { id: "erase", label: "Erase" },
  { id: "line", label: "Line" },
  { id: "square", label: "Square" },
  { id: "circle", label: "Circle" },
  { id: "fill", label: "Fill" },
  { id: "cube", label: "Cube" },
  { id: "sphere", label: "Sphere" },
];

export const SHAPE_TOOL_IDS = ["square", "circle", "cube", "sphere"];
const SHAPE_TOOL_ID_SET = new Set(SHAPE_TOOL_IDS);
export const CONSTRUCTION_TOOL_IDS = ["line", ...SHAPE_TOOL_IDS];
const CONSTRUCTION_TOOL_ID_SET = new Set(CONSTRUCTION_TOOL_IDS);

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
  square: {
    shapeFilled: TOOL_DEFAULTS.shapeFilled,
    shapeLockAspect: TOOL_DEFAULTS.shapeLockAspect,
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

export function getToolSetting(toolSettings, toolId, key, fallback) {
  const value = toolSettings?.[toolId]?.[key];
  return value == null ? fallback : value;
}
