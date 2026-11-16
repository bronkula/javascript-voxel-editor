import { getState, updateState, subscribe } from "../state/editorState.js";
import { createPathIcon, createTextIcon } from "../utils/dom.js";

const MODE_ICON_PATHS = {
    rotate: "M8 2.2a5.8 5.8 0 1 0 5.56 7.46h-1.7a4.2 4.2 0 1 1-1.48-4.6L8.7 6.74h5.1V1.65l-1.6 1.6A5.75 5.75 0 0 0 8 2.2z",
    translate:
        "M7.25 1.5h1.5v2.1H11v1.5H8.75v2.15H7.25V5.1H5V3.6h2.25V1.5zM2 8.25h12v1.5H2v-1.5zm5.25 2.15h1.5v2.1H11V14H8.75v-1.5H7.25V14H5v-1.5h2.25v-2.1z",
    scale: "M2 6.2V2h4.2v1.5H4.55v1.65H2zm9.8-2.7V2H16v4.2h-1.5V3.5h-2.7zM4.55 12.5H6.2V14H2v-4.2h2.55v2.7zm9.95-2.7H16V14h-4.2v-1.5h2.7v-2.7zM6.5 6.5h3v3h-3v-3z",
    home: "M8 2l5.2 4.4v7.1h-3.2V10H6v3.5H2.8V6.4L8 2zm0 1.9L4.3 7v5h1.2V8.5h5V12h1.2V7L8 3.9z",
    autoPlane:
        "M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8zm0 1.6a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2zm-.8 1.9h1.6v2h2v1.6h-2v2H7.2v-2h-2V7.3h2v-2z",
    solidFill:
        "M8 2.2 12.8 4.8 8 7.4 3.2 4.8 8 2.2ZM12.8 4.8v5.6L8 13V7.4l4.8-2.6ZM3.2 4.8v5.6L8 13V7.4L3.2 4.8ZM8 7.4 12.8 4.8 12.8 10.4 8 13Z",
    meshOutline:
        "M8 2.2 12.8 4.8 8 7.4 3.2 4.8 8 2.2ZM12.8 4.8v5.6L8 13 3.2 10.4V4.8ZM8 7.4V13ZM5.6 6.1v5.6M10.4 6.1v5.6M3.2 7.6 8 10.2 12.8 7.6",
    axisIndicator:
        "M8 2.2v11.6M2.2 8h11.6M8 8l3.2-3.2M8 8l-2.8 2.8M8 8l2 2M8 8l-2-2",
    flyMode:
        "M8 3.5C4.4 3.5 1.8 6.2 1 8c.8 1.8 3.4 4.5 7 4.5s6.2-2.7 7-4.5c-.8-1.8-3.4-4.5-7-4.5zm0 1.5c2.5 0 4.4 1.7 5.3 3-.9 1.3-2.8 3-5.3 3S3.6 9.3 2.7 8C3.6 6.7 5.5 5 8 5zm0 1a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
};

const modes = [
    { id: "rotate", label: "Rotate", icon: rotateIcon },
    { id: "translate", label: "Translate", icon: translateIcon },
    { id: "scale", label: "Scale", icon: scaleIcon },
];

const planeLocks = [
    { id: "auto", label: "Auto Plane", icon: autoPlaneIcon },
    { id: "x", label: "Lock X Plane", icon: () => axisIcon("X") },
    { id: "y", label: "Lock Y Plane", icon: () => axisIcon("Y") },
    { id: "z", label: "Lock Z Plane", icon: () => axisIcon("Z") },
];

const voxelRenderModes = [
    { id: "solidFill", label: "Solid Fill", icon: solidFillIcon },
    { id: "meshOutline", label: "Mesh Outline", icon: meshOutlineIcon },
];

export function createViewportOverlayControls({
    onResetHome,
    onToggleFlyMode,
}) {
    const container = document.createElement("div");
    container.className = "viewport-overlay-controls";

    const row = document.createElement("div");
    row.className = "mode-row";

    for (const mode of modes) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mode-button";
        button.dataset.mode = mode.id;
        button.title = mode.label;
        button.setAttribute("aria-label", mode.label);
        button.appendChild(mode.icon());
        button.addEventListener("click", () =>
            updateState({ transformMode: mode.id }),
        );
        row.appendChild(button);
    }

    const homeButton = document.createElement("button");
    homeButton.type = "button";
    homeButton.className = "mode-button home-button";
    homeButton.title = "Reset View";
    homeButton.setAttribute("aria-label", "Reset View");
    homeButton.appendChild(homeIcon());
    homeButton.addEventListener("click", () => {
        if (typeof onResetHome === "function") {
            onResetHome();
        }
    });

    row.appendChild(homeButton);
    container.appendChild(row);

    const planeRow = document.createElement("div");
    planeRow.className = "plane-lock-row";

    for (const planeLock of planeLocks) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mode-button plane-lock-button";
        button.dataset.planeLock = planeLock.id;
        button.title = planeLock.label;
        button.setAttribute("aria-label", planeLock.label);
        button.appendChild(planeLock.icon());
        button.addEventListener("click", () => {
            const current = getState().planeLock;
            updateState({
                planeLock: current === planeLock.id ? null : planeLock.id,
            });
        });
        planeRow.appendChild(button);
    }

    container.appendChild(planeRow);

    const voxelModeRow = document.createElement("div");
    voxelModeRow.className = "voxel-mode-row";

    for (const mode of voxelRenderModes) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mode-button voxel-mode-button";
        button.dataset.voxelMode = mode.id;
        button.title = mode.label;
        button.setAttribute("aria-label", mode.label);
        button.setAttribute("aria-pressed", "false");
        button.appendChild(mode.icon());
        button.addEventListener("click", () => {
            const currentValue = Boolean(
                getState().voxelRenderModes?.[mode.id],
            );
            updateState({
                voxelRenderModes: {
                    ...(getState().voxelRenderModes ?? {}),
                    [mode.id]: !currentValue,
                },
            });
        });
        voxelModeRow.appendChild(button);
    }

    const flyButton = document.createElement("button");
    flyButton.type = "button";
    flyButton.className = "mode-button voxel-mode-button";
    flyButton.dataset.action = "fly-mode";
    flyButton.title = "First Person Fly Mode";
    flyButton.setAttribute("aria-label", "First Person Fly Mode");
    flyButton.setAttribute("aria-pressed", "false");
    flyButton.appendChild(createPathIcon("mode-icon", MODE_ICON_PATHS.flyMode));
    flyButton.addEventListener("click", () => {
        if (typeof onToggleFlyMode === "function") {
            onToggleFlyMode();
        }
    });
    voxelModeRow.appendChild(flyButton);

    const axisButton = document.createElement("button");
    axisButton.type = "button";
    axisButton.className = "mode-button voxel-mode-button axis-toggle-button";
    axisButton.dataset.viewToggle = "axisIndicatorVisible";
    axisButton.title = "Toggle Axis Indicator";
    axisButton.setAttribute("aria-label", "Toggle Axis Indicator");
    axisButton.setAttribute("aria-pressed", "true");
    axisButton.appendChild(axisIndicatorIcon());
    axisButton.addEventListener("click", () => {
        const currentValue = getState().axisIndicatorVisible !== false;
        updateState({ axisIndicatorVisible: !currentValue });
    });
    voxelModeRow.appendChild(axisButton);

    container.appendChild(voxelModeRow);

    const sync = () => {
        const {
            transformMode,
            planeLock,
            voxelRenderModes: stateVoxelRenderModes,
            axisIndicatorVisible,
        } = getState();
        for (const button of container.querySelectorAll(
            ".mode-button[data-mode]",
        )) {
            button.classList.toggle(
                "is-active",
                button.dataset.mode === transformMode,
            );
        }

        for (const button of container.querySelectorAll(".plane-lock-button")) {
            button.classList.toggle(
                "is-active",
                button.dataset.planeLock === planeLock,
            );
        }

        for (const button of container.querySelectorAll(".voxel-mode-button")) {
            const modeId = button.dataset.voxelMode;
            if (!modeId) {
                continue;
            }

            const isActive = Boolean(stateVoxelRenderModes?.[modeId]);
            button.classList.toggle("is-active", isActive);
            button.setAttribute("aria-pressed", isActive ? "true" : "false");
        }

        for (const button of container.querySelectorAll(
            ".axis-toggle-button",
        )) {
            const isActive = axisIndicatorVisible !== false;
            button.classList.toggle("is-active", isActive);
            button.setAttribute("aria-pressed", isActive ? "true" : "false");
        }
    };

    sync();
    subscribe(sync);
    return container;
}

function rotateIcon() {
    return createPathIcon("mode-icon", MODE_ICON_PATHS.rotate);
}

function translateIcon() {
    return createPathIcon("mode-icon", MODE_ICON_PATHS.translate);
}

function scaleIcon() {
    return createPathIcon("mode-icon", MODE_ICON_PATHS.scale);
}

function homeIcon() {
    return createPathIcon("mode-icon", MODE_ICON_PATHS.home);
}

function autoPlaneIcon() {
    return createPathIcon("mode-icon", MODE_ICON_PATHS.autoPlane);
}

function solidFillIcon() {
    return createPathIcon("mode-icon", MODE_ICON_PATHS.solidFill, "0 0 16 16", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 1.2,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
    });
}

function meshOutlineIcon() {
    return createPathIcon(
        "mode-icon",
        MODE_ICON_PATHS.meshOutline,
        "0 0 16 16",
        {
            fill: "none",
            stroke: "currentColor",
            "stroke-width": 1.1,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
        },
    );
}

function axisIndicatorIcon() {
    return createPathIcon(
        "mode-icon",
        MODE_ICON_PATHS.axisIndicator,
        "0 0 16 16",
        {
            fill: "none",
            stroke: "currentColor",
            "stroke-width": 1.2,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
        },
    );
}

function axisIcon(axis) {
    return createTextIcon("mode-icon", axis, "0 0 16 16", {
        x: 8,
        y: 11,
        "text-anchor": "middle",
        "font-size": 9,
        "font-weight": 700,
        fill: "currentColor",
    });
}
