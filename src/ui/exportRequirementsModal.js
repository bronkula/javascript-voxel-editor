export function createExportRequirementsModal({ getState }) {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.hidden = true;

  const dialog = document.createElement("section");
  dialog.className = "modal-dialog export-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "export-dialog-title");

  const header = document.createElement("header");
  header.className = "modal-header";

  const title = document.createElement("h2");
  title.id = "export-dialog-title";
  title.className = "modal-title";
  title.textContent = "Voxel Requirements";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "modal-close";
  closeButton.setAttribute("aria-label", "Close export dialog");
  closeButton.textContent = "Close";

  header.append(title, closeButton);

  const content = document.createElement("div");
  content.className = "modal-content";

  dialog.append(header, content);
  backdrop.appendChild(dialog);

  const close = () => {
    backdrop.hidden = true;
    backdrop.classList.remove("is-open");
    document.body.classList.remove("is-modal-open");
  };

  const onBackdropClick = (event) => {
    if (event.target === backdrop) {
      close();
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && !backdrop.hidden) {
      close();
    }
  };

  closeButton.addEventListener("click", close);
  backdrop.addEventListener("click", onBackdropClick);
  window.addEventListener("keydown", onKeyDown);

  const open = () => {
    renderRequirements(content, getState());
    backdrop.hidden = false;
    backdrop.classList.add("is-open");
    document.body.classList.add("is-modal-open");
  };

  return {
    element: backdrop,
    open,
    close,
    dispose: () => {
      closeButton.removeEventListener("click", close);
      backdrop.removeEventListener("click", onBackdropClick);
      window.removeEventListener("keydown", onKeyDown);
    },
  };
}

function renderRequirements(container, state) {
  container.innerHTML = "";

  const colorTotals = aggregateColorTotals(state.layerColorCounts);
  const totalVoxels = colorTotals.reduce((sum, item) => sum + item.count, 0);

  const summary = document.createElement("div");
  summary.className = "export-summary";
  summary.innerHTML = `
    <p><strong>Total Voxels:</strong> ${formatNumber(totalVoxels)}</p>
    <p><strong>Unique Colors:</strong> ${formatNumber(colorTotals.length)}</p>
  `;

  const byColor = document.createElement("section");
  byColor.className = "export-section";

  const byColorTitle = document.createElement("h3");
  byColorTitle.className = "export-section-title";
  byColorTitle.textContent = "By Color";
  byColor.appendChild(byColorTitle);

  if (colorTotals.length === 0) {
    byColor.appendChild(createEmptyMessage("No voxels in scene."));
  } else {
    const colorList = document.createElement("ul");
    colorList.className = "export-list";

    for (const entry of colorTotals) {
      const item = document.createElement("li");
      item.className = "export-list-item";
      item.innerHTML = `
        <span class="export-color-chip" style="--chip-color: ${entry.swatch}"></span>
        <span class="export-list-label">${entry.swatch.toUpperCase()}</span>
        <strong class="export-list-value">${formatNumber(entry.count)}</strong>
      `;
      colorList.appendChild(item);
    }

    byColor.appendChild(colorList);
  }

  const byLayer = document.createElement("section");
  byLayer.className = "export-section";

  const byLayerTitle = document.createElement("h3");
  byLayerTitle.className = "export-section-title";
  byLayerTitle.textContent = "By Layer";
  byLayer.appendChild(byLayerTitle);

  const layerRows = state.layers
    .map((layer) => ({
      id: layer.id,
      name: layer.name,
      count: sumLayer(state.layerColorCounts[layer.id] ?? {}),
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  if (layerRows.length === 0) {
    byLayer.appendChild(createEmptyMessage("No placed voxels in any layer."));
  } else {
    const layerList = document.createElement("ul");
    layerList.className = "export-list";

    for (const row of layerRows) {
      const item = document.createElement("li");
      item.className = "export-list-item";
      item.innerHTML = `
        <span class="export-list-label">${escapeHtml(row.name)}</span>
        <strong class="export-list-value">${formatNumber(row.count)}</strong>
      `;
      layerList.appendChild(item);
    }

    byLayer.appendChild(layerList);
  }

  container.append(summary, byColor, byLayer);
}

function aggregateColorTotals(layerColorCounts) {
  const totals = new Map();

  for (const layerCounts of Object.values(layerColorCounts ?? {})) {
    for (const [swatch, count] of Object.entries(layerCounts ?? {})) {
      if (!Number.isFinite(count) || count <= 0) {
        continue;
      }
      totals.set(swatch, (totals.get(swatch) ?? 0) + count);
    }
  }

  return [...totals.entries()]
    .map(([swatch, count]) => ({ swatch, count }))
    .sort((a, b) => b.count - a.count);
}

function sumLayer(layerCounts) {
  return Object.values(layerCounts).reduce((sum, count) => {
    if (!Number.isFinite(count) || count <= 0) {
      return sum;
    }
    return sum + count;
  }, 0);
}

function createEmptyMessage(text) {
  const empty = document.createElement("p");
  empty.className = "export-empty";
  empty.textContent = text;
  return empty;
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(value);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
