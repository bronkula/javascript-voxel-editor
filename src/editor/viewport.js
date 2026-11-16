import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createViewCubeGizmo } from "./viewCubeGizmo.js";
import { createViewportOverlayControls } from "../ui/viewportOverlayControls.js";
import { getState, subscribe } from "../state/editorState.js";
import { createVoxelWorld } from "./voxel/createVoxelWorld.js";
import { createFlyControls } from "./flyControls.js";

const FOLLOW_LOCKED_PLANE_GRID = false;

export function createViewport(container) {
    const gridSize = 80;
    const gridHalf = gridSize / 2;
    const GRID_VIEW_BIAS = 0.0015;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x15191f);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
        50,
        container.clientWidth / container.clientHeight,
        0.1,
        500,
    );
    camera.position.set(18, 14, 18);
    const homePosition = camera.position.clone();
    const homeTarget = new THREE.Vector3(0, 0, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.copy(homeTarget);
    controls.enableRotate = true;
    controls.enablePan = true;
    controls.enableZoom = false;
    controls.mouseButtons = {
        LEFT: null,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.ROTATE,
    };
    // Touch input stays reserved for editing tools.
    controls.touches = { ONE: null, TWO: null };

    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(14, 20, 8);
    scene.add(ambient, sun);

    const grid = new THREE.GridHelper(gridSize, gridSize, 0x2c3e50, 0x2a2f38);
    grid.renderOrder = 1;
    scene.add(grid);

    const gridBasePosition = new THREE.Vector3();
    const gridNormal = new THREE.Vector3();
    const gridBias = new THREE.Vector3();
    const cameraToGrid = new THREE.Vector3();

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(gridSize, gridSize),
        new THREE.MeshStandardMaterial({
            color: 0x181d25,
            roughness: 0.95,
            metalness: 0.05,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
        }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    scene.add(ground);

    const unsubscribeState = subscribe(() => {
        syncBasePlaneOrientation(getState().planeLock, grid, ground);
        gridBasePosition.copy(grid.position);
        axis.visible = getState().axisIndicatorVisible !== false;
    });
    syncBasePlaneOrientation(getState().planeLock, grid, ground);
    gridBasePosition.copy(grid.position);

    const axis = new THREE.AxesHelper(1.5);
    axis.position.set(0, 0.02, 0);
    axis.renderOrder = 1000;
    axis.material.depthTest = false;
    axis.material.depthWrite = false;
    axis.visible = getState().axisIndicatorVisible !== false;
    scene.add(axis);

    const viewCube = createViewCubeGizmo({
        camera,
        controls,
        size: 108,
        getMode: () => getState().transformMode,
        getPlaneLock: () => getState().planeLock,
    });
    const overlay = document.createElement("div");
    overlay.className = "viewport-overlay";
    overlay.appendChild(viewCube.element);
    const overlayControls = createViewportOverlayControls({
        onResetHome: () => {
            flyControls.disable();
            animateCameraTo(camera, controls, homePosition, homeTarget);
        },
        onToggleFlyMode: () => flyControls.toggle(),
    });
    overlay.appendChild(overlayControls);
    container.appendChild(overlay);

    const flyHint = document.createElement("div");
    flyHint.className = "fly-mode-hint";
    flyHint.hidden = true;
    flyHint.textContent =
        "WASD move · Mouse look · Space up · Ctrl down · Esc exit";
    container.appendChild(flyHint);

    let orbitDistanceBeforeFly = camera.position.distanceTo(controls.target);
    const flyControls = createFlyControls({
        camera,
        domElement: renderer.domElement,
        onEnabledChange: (isFlying) => {
            if (isFlying) {
                orbitDistanceBeforeFly = camera.position.distanceTo(
                    controls.target,
                );
                controls.enabled = false;
                voxelWorld.cancelPointerInteractions();
                voxelWorld.onPointerLeave();
            } else {
                const forward = new THREE.Vector3();
                camera.getWorldDirection(forward);
                controls.target
                    .copy(camera.position)
                    .addScaledVector(forward, orbitDistanceBeforeFly);
                controls.enabled = true;
            }

            flyHint.hidden = !isFlying;
            const flyButton = overlayControls.querySelector(
                '[data-action="fly-mode"]',
            );
            flyButton?.classList.toggle("is-active", isFlying);
            flyButton?.setAttribute("aria-pressed", String(isFlying));
        },
    });

    const voxelWorld = createVoxelWorld({
        scene,
        camera,
        domElement: renderer.domElement,
        gridHalf,
        getState,
        setBaseGridVisible: (isVisible) => {
            grid.visible = isVisible;
        },
    });

    const onPointerMove = (event) => {
        if (flyControls.isEnabled()) {
            return;
        }
        voxelWorld.onPointerMove(event);
    };
    const onPointerLeave = () => voxelWorld.onPointerLeave();
    // Blocks middle-click autoscroll so the drag can pan.
    const onMouseDown = (event) => {
        if (event.button === 1) {
            event.preventDefault();
        }
    };
    const onPointerDown = (event) => {
        if (event.button !== 0 || flyControls.isEnabled()) {
            return;
        }
        voxelWorld.onPointerDown(event);
    };
    const onPointerUp = (event) => voxelWorld.onPointerUp(event);
    const onGlobalRelease = (event) => {
        voxelWorld.cancelPointerInteractions();
        viewCube.releasePointerFromWindow(event);
    };
    const onGlobalCancel = () => {
        voxelWorld.cancelPointerInteractions();
        viewCube.cancelPointerDrag();
    };
    const onWindowKeyDown = (event) => {
        if (event.key !== "Escape") {
            return;
        }

        if (voxelWorld.handleEscape()) {
            event.preventDefault();
        }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("mousedown", onMouseDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("pointerup", onGlobalRelease, true);
    window.addEventListener("pointercancel", onGlobalCancel, true);
    window.addEventListener("mouseup", onGlobalRelease, true);
    window.addEventListener("blur", onGlobalCancel);
    window.addEventListener("keydown", onWindowKeyDown);

    const onResize = () => {
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (!width || !height) {
            return;
        }

        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let lastFrameTime = performance.now();
    const animate = (now = performance.now()) => {
        // Cap the step so returning to a background tab doesn't teleport the camera.
        const deltaSeconds = Math.min((now - lastFrameTime) / 1000, 0.1);
        lastFrameTime = now;

        if (flyControls.isEnabled()) {
            flyControls.update(deltaSeconds);
        } else {
            controls.update();
        }

        // Keep the base grid just behind voxel edges from the current camera side.
        // This avoids coplanar depth flicker above and below the build plane.
        gridNormal.set(0, 1, 0).applyQuaternion(grid.quaternion).normalize();
        cameraToGrid.copy(camera.position).sub(gridBasePosition);
        const side = cameraToGrid.dot(gridNormal);
        const biasDirection = side >= 0 ? -1 : 1;
        grid.position
            .copy(gridBasePosition)
            .add(
                gridBias
                    .copy(gridNormal)
                    .multiplyScalar(GRID_VIEW_BIAS * biasDirection),
            );

        renderer.render(scene, camera);
        viewCube.render();
        requestAnimationFrame(animate);
    };

    animate();

    return {
        clearLayerVoxels: (layerId) => voxelWorld.clearLayerVoxels(layerId),
        exportVoxelEntries: () => voxelWorld.exportVoxelEntries(),
        importVoxelEntries: (entries) => voxelWorld.importVoxelEntries(entries),
        getLayerColorCountsSnapshot: () =>
            voxelWorld.getLayerColorCountsSnapshot(),
        dispose: () => {
            renderer.domElement.removeEventListener(
                "pointermove",
                onPointerMove,
            );
            renderer.domElement.removeEventListener(
                "pointerleave",
                onPointerLeave,
            );
            renderer.domElement.removeEventListener(
                "pointerdown",
                onPointerDown,
            );
            renderer.domElement.removeEventListener("mousedown", onMouseDown);
            renderer.domElement.removeEventListener("pointerup", onPointerUp);
            renderer.domElement.removeEventListener(
                "pointercancel",
                onPointerUp,
            );
            window.removeEventListener("pointerup", onGlobalRelease, true);
            window.removeEventListener("pointercancel", onGlobalCancel, true);
            window.removeEventListener("mouseup", onGlobalRelease, true);
            window.removeEventListener("blur", onGlobalCancel);
            window.removeEventListener("keydown", onWindowKeyDown);
            unsubscribeState();
            resizeObserver.disconnect();
            flyControls.dispose();
            controls.dispose();
            viewCube.dispose();
            voxelWorld.dispose();
            renderer.dispose();
        },
    };
}

function syncBasePlaneOrientation(planeLock, grid, ground) {
    if (!FOLLOW_LOCKED_PLANE_GRID) {
        setPlaneOrientation(grid, ground, "y");
        return;
    }

    if (planeLock === "x" || planeLock === "y" || planeLock === "z") {
        setPlaneOrientation(grid, ground, planeLock);
        return;
    }

    setPlaneOrientation(grid, ground, "y");
}

function setPlaneOrientation(grid, ground, normalAxis) {
    grid.rotation.set(0, 0, 0);
    grid.position.set(0, 0, 0);
    ground.rotation.set(0, 0, 0);
    ground.position.set(0, 0, 0);

    if (normalAxis === "y") {
        grid.rotation.set(0, 0, 0);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.02;
        return;
    }

    if (normalAxis === "x") {
        // YZ plane
        grid.rotation.z = Math.PI / 2;
        ground.rotation.y = Math.PI / 2;
        ground.position.x = -0.02;
        return;
    }

    // XY plane (normal Z)
    grid.rotation.x = Math.PI / 2;
    ground.position.z = -0.02;
}

function animateCameraTo(camera, controls, destination, target) {
    const startPosition = camera.position.clone();
    const startTarget = controls.target.clone();
    const duration = 260;
    const start = performance.now();

    const step = (now) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / duration);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        camera.position.lerpVectors(startPosition, destination, ease);
        controls.target.lerpVectors(startTarget, target, ease);
        controls.update();

        if (t < 1) {
            requestAnimationFrame(step);
        }
    };

    requestAnimationFrame(step);
}
