import { appendSvgPath, createSvgIcon } from "../../utils/dom.js";

export function createLayersPanel({
  getState,
  getActiveLayer,
  subscribe,
  addLayer,
  setActiveLayer,
  removeLayer,
  toggleLayerVisibility,
  toggleLayerLock,
  clearLayer,
}) {
  const container = document.createElement("div");
  container.className = "panel-card layers-panel";

  const layerMenu = createLayerMenu();
  layerMenu.mount();

  const header = document.createElement("div");
  header.className = "layers-header";

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "layer-add-button";
  addButton.textContent = "+ Layer";
  addButton.addEventListener("click", () => addLayer());

  header.appendChild(addButton);
  container.appendChild(header);

  const list = document.createElement("div");
  list.className = "layer-list";
  container.appendChild(list);

  const render = () => {
    list.textContent = "";
    const state = getState();
    const activeLayer = getActiveLayer();
    for (const layer of state.layers) {
      list.appendChild(
        createLayerRow({
          layer,
          state,
          activeLayer,
          setActiveLayer,
          toggleLayerVisibility,
          layerMenu,
          onOpenLayerMenu: (buttonElement, layerId) => {
            const targetLayer = state.layers.find((item) => item.id === layerId);
            layerMenu.open({
              anchor: buttonElement,
              isLocked: Boolean(targetLayer?.locked),
              onClear: () => clearLayer(layerId),
              onDelete: () => removeLayer(layerId),
              onToggleLock: () => toggleLayerLock(layerId),
            });
          },
        }),
      );
    }
  };

  render();
  subscribe(render);

  return container;
}

function createLayerRow({
  layer,
  state,
  activeLayer,
  setActiveLayer,
  toggleLayerVisibility,
  layerMenu,
  onOpenLayerMenu,
}) {
  const row = document.createElement("div");
  row.className = "layer-row";
  if (activeLayer && activeLayer.id === layer.id) {
    row.classList.add("is-active");
  }

  const top = document.createElement("div");
  top.className = "layer-row-top";

  const name = document.createElement("button");
  name.type = "button";
  name.className = "layer-name-button";
  name.textContent = layer.name;
  name.addEventListener("click", () => setActiveLayer(layer.id));

  const actions = document.createElement("div");
  actions.className = "layer-actions";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "layer-mini-button layer-visibility-button";
  const visibility = getLayerVisibility(layer);
  const label = visibilityLabel(visibility);
  toggle.title = `${label} (click to cycle)`;
  toggle.setAttribute("aria-label", `${label} (click to cycle)`);
  toggle.appendChild(createVisibilityIcon(visibility));
  toggle.addEventListener("click", () => toggleLayerVisibility(layer.id));

  const menu = document.createElement("button");
  menu.type = "button";
  menu.className = "layer-mini-button layer-menu-button";
  menu.textContent = "...";
  menu.title = "Layer Actions";
  menu.setAttribute("aria-label", "Layer Actions");
  let shouldToggleClose = false;
  menu.addEventListener("pointerdown", () => {
    shouldToggleClose = layerMenu.isOpenFor(menu);
  });
  menu.addEventListener("click", (event) => {
    event.stopPropagation();
    if (shouldToggleClose) {
      layerMenu.close();
      shouldToggleClose = false;
      return;
    }

    shouldToggleClose = false;
    onOpenLayerMenu(menu, layer.id);
  });

  actions.append(toggle, menu);
  top.append(name, actions);

  const palette = createLayerPalette(state.layerColorCounts[layer.id] ?? {});

  row.appendChild(top);
  if (palette) {
    row.appendChild(palette);
  }
  return row;
}

function createLayerMenu() {
  const menu = document.createElement("div");
  menu.className = "layer-menu-popover";
  menu.setAttribute("popover", "auto");
  menu.style.position = "fixed";

  const clearButton = document.createElement("button");
  clearButton.type = "button";
  clearButton.className = "layer-menu-item";
  clearButton.textContent = "Clear Layer";

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "layer-menu-item layer-menu-item-danger";
  deleteButton.textContent = "Delete Layer";

  const lockButton = document.createElement("button");
  lockButton.type = "button";
  lockButton.className = "layer-menu-item";
  renderLockButton(lockButton, false);

  menu.append(lockButton, clearButton, deleteButton);

  let activeAnchor = null;

  const dismiss = () => {
    if (menu.matches(":popover-open")) {
      menu.hidePopover();
    }
  };

  const onWindowResize = () => {
    if (menu.matches(":popover-open")) {
      dismiss();
    }
  };

  const onBeforeToggle = (event) => {
    if (event.newState === "closed") {
      if (activeAnchor) {
        activeAnchor.classList.remove("is-open");
        activeAnchor = null;
      }
      clearButton.onclick = null;
      deleteButton.onclick = null;
      lockButton.onclick = null;
    }
  };

  menu.addEventListener("beforetoggle", onBeforeToggle);
  window.addEventListener("resize", onWindowResize);
  window.addEventListener("scroll", onWindowResize, true);

  const open = ({ anchor, isLocked, onClear, onDelete, onToggleLock }) => {
    if (menu.matches(":popover-open") && activeAnchor === anchor) {
      dismiss();
      return;
    }

    if (menu.matches(":popover-open")) {
      dismiss();
    }

    clearButton.onclick = () => {
      onClear();
      dismiss();
    };

    deleteButton.onclick = () => {
      onDelete();
      dismiss();
    };

    renderLockButton(lockButton, isLocked);
    lockButton.onclick = () => {
      onToggleLock();
      dismiss();
    };

    activeAnchor = anchor;
    activeAnchor.classList.add("is-open");
    menu.showPopover();
    positionMenu(menu, anchor);
  };

  const dispose = () => {
    menu.remove();
    menu.removeEventListener("beforetoggle", onBeforeToggle);
    window.removeEventListener("resize", onWindowResize);
    window.removeEventListener("scroll", onWindowResize, true);
  };

  return {
    open,
    close: dismiss,
    isOpenFor: (anchor) => menu.matches(":popover-open") && activeAnchor === anchor,
    mount: () => {
      document.body.append(menu);
    },
    dispose,
  };
}

function renderLockButton(button, isLocked) {
  const label = document.createElement("span");
  label.className = "layer-menu-item-label";
  label.textContent = "Lock Layer";

  button.replaceChildren(createLockIcon(isLocked), label);
}

function createLockIcon(isLocked) {
  const svg = createSvgIcon("layer-menu-lock-icon", "0 0 16 16");

  if (isLocked) {
    appendSvgPath(
      svg,
      "M5.5 7V5.6a2.5 2.5 0 0 1 5 0V7H12v7H4V7h1.5zm1.5 0h2V5.6a1 1 0 1 0-2 0V7z",
    );
  } else {
    appendSvgPath(
      svg,
      "M6.5 6V5.4a2.5 2.5 0 1 1 5 0h-1.5a1 1 0 1 0-2 0V6H6.5zM3 7h10v7H3V7z",
    );
  }

  return svg;
}

function positionMenu(menu, anchor) {
  const spacing = 8;
  const viewportPadding = 10;
  const anchorRect = anchor.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();

  let left = anchorRect.right - menuRect.width;
  left = Math.max(
    viewportPadding,
    Math.min(left, window.innerWidth - menuRect.width - viewportPadding),
  );

  let top = anchorRect.bottom + spacing;
  const wouldOverflowBottom = top + menuRect.height > window.innerHeight - viewportPadding;
  if (wouldOverflowBottom) {
    top = anchorRect.top - menuRect.height - spacing;
  }

  top = Math.max(
    viewportPadding,
    Math.min(top, window.innerHeight - menuRect.height - viewportPadding),
  );

  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

function createVisibilityIcon(visibility) {
  const svg = createSvgIcon("layer-visibility-icon", "0 0 24 24");

  if (visibility === "visible") {
    appendSvgPath(
      svg,
      "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zm10 3.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5z",
    );
  } else if (visibility === "ghost") {
    appendSvgPath(
      svg,
      "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zm10 3.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5z",
      { "fill-opacity": "0.45" },
    );
    appendSvgPath(svg, "M3 19 19 3", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-opacity": "0.7",
    });
  } else {
    appendSvgPath(
      svg,
      "M2 12s3.6-6 10-6c2.1 0 3.9.6 5.3 1.5l-1.5 1.5A8.2 8.2 0 0 0 12 8.5c-4 0-6.7 3.5-7.4 4.5.4.7 1.8 2.6 4 3.7l-1.5 1.5C4 16.7 2 12 2 12zm10 3.5a3.4 3.4 0 0 1-2.1-.7l4.9-4.9A3.5 3.5 0 0 1 12 15.5zm8.6 4.1-17-17L5 1l17 17-1.4 1.6z",
    );
  }

  return svg;
}

function getLayerVisibility(layer) {
  if (layer.visibility === "visible" || layer.visibility === "ghost" || layer.visibility === "hidden") {
    return layer.visibility;
  }

  return layer.visible === false ? "hidden" : "visible";
}

function visibilityLabel(visibility) {
  if (visibility === "visible") {
    return "Layer Visible";
  }

  if (visibility === "ghost") {
    return "Layer 50% Opacity";
  }

  return "Layer Hidden";
}

function createLayerPalette(colorCounts) {
  const entries = Object.entries(colorCounts).filter(([, count]) => count > 0);
  if (entries.length === 0) {
    return null;
  }

  const palette = document.createElement("div");
  palette.className = "layer-palette-summary";

  for (const [color, count] of entries) {
    const item = document.createElement("div");
    item.className = "layer-palette-item";
    item.title = `${color}: ${count}`;

    const chip = document.createElement("span");
    chip.className = "layer-palette-chip";
    chip.style.setProperty("--chip-color", color);

    const countBadge = document.createElement("span");
    countBadge.className = "layer-palette-count";
    countBadge.textContent = String(count);

    item.append(chip, countBadge);
    palette.appendChild(item);
  }

  return palette;
}
