import * as THREE from "three";
import {
    batchStateUpdates,
    getLayerVisibilityState,
    isLayerInteractable,
    recordVoxelPlaced,
    recordVoxelRemoved,
    subscribe,
} from "../../state/editorState.js";
import {
    clampInteger,
    signWithFallback,
    sortedRange,
} from "../../utils/number.js";
import {
    getToolSetting,
    isConstructionTool,
    isSelectionConstructionTool,
    isSelectionTool,
    isShapeTool,
    TOOL_DEFAULTS,
    TOOL_LIMITS,
} from "../../tools/toolConfig.js";
import { buildGreedyMesh } from "./greedyMesh.js";

const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const AXIS_X = new THREE.Vector3(1, 0, 0);

export function createVoxelWorld({
    scene,
    camera,
    domElement,
    gridHalf,
    getState,
    setBaseGridVisible = () => {},
}) {
    const voxelGeometry = new THREE.BoxGeometry(1, 1, 1);
    const voxelEdgeGeometry = new THREE.EdgesGeometry(voxelGeometry);
    // Per-voxel meshes are kept for raycasting and outlines; solids render via merged meshes.
    const voxelPickMaterial = new THREE.MeshBasicMaterial({ visible: false });
    const voxelEdgeMaterial = new THREE.LineBasicMaterial({
        color: 0xe6edf7,
        transparent: true,
        opacity: 0.7,
        depthTest: true,
        depthWrite: false,
    });
    const hoverMarker = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
            color: 0xc7b07a,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
            side: THREE.DoubleSide,
        }),
    );
    hoverMarker.visible = false;
    scene.add(hoverMarker);

    const voxelRoot = new THREE.Group();
    scene.add(voxelRoot);

    const linePreviewRoot = new THREE.Group();
    scene.add(linePreviewRoot);

    const drawPreviewRoot = new THREE.Group();
    scene.add(drawPreviewRoot);

    const selectionPreviewRoot = new THREE.Group();
    scene.add(selectionPreviewRoot);

    const linePreviewMaterial = new THREE.MeshBasicMaterial({
        color: 0xc7b07a,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
    });

    const selectionOverlayMaterial = new THREE.MeshBasicMaterial({
        color: 0xf4c95d,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
    });

    const drawPreviewMaterialByLayerColor = new Map();

    const interactionPlane = new THREE.GridHelper(
        gridHalf * 2,
        gridHalf * 2,
        0xe1c37d,
        0xc8a86b,
    );
    interactionPlane.visible = false;
    setGridOpacity(interactionPlane.material, 0.18);
    scene.add(interactionPlane);

    const layerGroups = new Map();
    const voxelByKey = new Map();
    const materialByLayerColor = new Map();
    const selectedCentersByKey = new Map();
    const stagedDrawByKey = new Map();
    const dirtyRenderLayerIds = new Set();
    let renderRebuildScheduled = false;
    let isDisposed = false;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const gridPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    const lockedPlane = new THREE.Plane();

    const dragDraw = {
        isDrawing: false,
        mode: null,
        historyBatchActive: false,
        pointerId: null,
        normal: null,
        anchor: null,
        startCell: null,
        lastCell: null,
        layerId: null,
        swatch: null,
    };

    const lineTool = {
        isActive: false,
        toolId: null,
        normal: null,
        anchor: null,
        startCell: null,
        endCell: null,
        previewCenters: [],
    };

    let lastActiveSwatch = getState().activeSwatch;

    const unsubscribe = subscribe(() => {
        syncLayerGroupsFromState();
        syncSelectionOverlay();

        const state = getState();
        if (state.activeSwatch !== lastActiveSwatch) {
            lastActiveSwatch = state.activeSwatch;
            if (selectedCentersByKey.size > 0) {
                recolorSelection(state.activeSwatch);
            }
        }

        if (!lineTool.isActive) {
            return;
        }

        linePreviewMaterial.color.set(state.activeSwatch);
        if (
            state.activeTool !== lineTool.toolId ||
            (!isConstructionTool(state.activeTool) &&
                !isSelectionConstructionTool(state.activeTool))
        ) {
            cancelShapeTool();
        }
    });
    syncLayerGroupsFromState();

    function onPointerMove(event) {
        if (lineTool.isActive) {
            const currentCell = pickCellOnPlane(
                event,
                lineTool.normal,
                lineTool.anchor,
            );
            if (!currentCell) {
                return;
            }

            hoverMarker.visible = true;
            hoverMarker.material.color.set(getState().activeSwatch);
            hoverMarker.position.copy(
                currentCell
                    .clone()
                    .add(lineTool.normal.clone().multiplyScalar(0.01)),
            );
            hoverMarker.quaternion.setFromUnitVectors(AXIS_Z, lineTool.normal);

            updateShapePreview(
                lineTool.toolId,
                lineTool.startCell,
                currentCell,
                lineTool.normal,
            );
            return;
        }

        if (dragDraw.isDrawing) {
            const currentCell = pickCellOnPlane(
                event,
                dragDraw.normal,
                dragDraw.anchor,
            );
            if (!currentCell) {
                return;
            }

            hoverMarker.visible = true;
            hoverMarker.material.color.set(getState().activeSwatch);
            hoverMarker.position.copy(
                currentCell
                    .clone()
                    .add(dragDraw.normal.clone().multiplyScalar(0.01)),
            );
            hoverMarker.quaternion.setFromUnitVectors(AXIS_Z, dragDraw.normal);

            if (event.shiftKey) {
                if (dragDraw.mode === "erase") {
                    eraseBrushLine(
                        dragDraw.startCell,
                        currentCell,
                        dragDraw.normal,
                    );
                } else if (dragDraw.mode === "selectDraw") {
                    selectBrushLine(
                        dragDraw.startCell,
                        currentCell,
                        dragDraw.normal,
                    );
                } else {
                    stageDrawBrushLine(
                        dragDraw.startCell,
                        currentCell,
                        dragDraw.normal,
                        dragDraw.layerId,
                        dragDraw.swatch,
                    );
                }
            } else {
                if (dragDraw.mode === "erase") {
                    eraseBrushLine(
                        dragDraw.lastCell,
                        currentCell,
                        dragDraw.normal,
                    );
                } else if (dragDraw.mode === "selectDraw") {
                    selectBrushLine(
                        dragDraw.lastCell,
                        currentCell,
                        dragDraw.normal,
                    );
                } else {
                    stageDrawBrushLine(
                        dragDraw.lastCell,
                        currentCell,
                        dragDraw.normal,
                        dragDraw.layerId,
                        dragDraw.swatch,
                    );
                }
                dragDraw.lastCell = currentCell;
            }
            return;
        }

        const placement =
            getState().activeTool === "erase"
                ? pickErasePlacement(event)
                : pickPlacementAuto(event);
        if (!placement) {
            hoverMarker.visible = false;
            return;
        }

        hoverMarker.visible = true;
        hoverMarker.material.color.set(getState().activeSwatch);
        hoverMarker.position.copy(placement.highlightCenter);
        hoverMarker.quaternion.setFromUnitVectors(AXIS_Z, placement.normal);
    }

    function onPointerLeave() {
        hoverMarker.visible = false;
    }

    function onPointerDown(event) {
        const { activeTool, activeSwatch } = getState();
        const planeLockNormal = planeLockToNormal(getState().planeLock, camera);
        if (!pickVoxelHit(event)) {
            clearSelection();
        }

        const activeLayer = getState().layers.find(
            (layer) => layer.id === getState().activeLayerId,
        );
        if (!isLayerInteractable(activeLayer)) {
            return;
        }

        if (
            isConstructionTool(activeTool) ||
            isSelectionConstructionTool(activeTool)
        ) {
            if (lineTool.isActive && lineTool.toolId !== activeTool) {
                cancelShapeTool();
            }

            if (!lineTool.isActive) {
                const placement = pickPlacementAuto(event);
                if (!placement) {
                    return;
                }

                lineTool.isActive = true;
                lineTool.toolId = activeTool;
                lineTool.normal = (planeLockNormal ?? placement.normal).clone();
                lineTool.anchor = placement.placePosition.clone();
                if (!isSelectionTool(activeTool)) {
                    showInteractionPlane(lineTool.normal, lineTool.anchor);
                }
                lineTool.startCell = placement.placePosition.clone();
                lineTool.endCell = placement.placePosition.clone();
                linePreviewMaterial.color.set(activeSwatch);
                updateShapePreview(
                    activeTool,
                    lineTool.startCell,
                    lineTool.startCell,
                    lineTool.normal,
                );

                hoverMarker.visible = true;
                hoverMarker.material.color.set(activeSwatch);
                hoverMarker.position
                    .copy(placement.placePosition)
                    .add(lineTool.normal.clone().multiplyScalar(0.01));
                hoverMarker.quaternion.setFromUnitVectors(
                    AXIS_Z,
                    lineTool.normal,
                );
                return;
            }

            const endCell =
                pickCellOnPlane(event, lineTool.normal, lineTool.anchor) ??
                lineTool.endCell;
            if (!endCell) {
                cancelShapeTool();
                return;
            }

            updateShapePreview(
                lineTool.toolId,
                lineTool.startCell,
                endCell,
                lineTool.normal,
            );
            commitShapePreview();
            return;
        }

        if (
            activeTool !== "draw" &&
            activeTool !== "erase" &&
            activeTool !== "selectDraw"
        ) {
            return;
        }

        const placement =
            activeTool === "erase"
                ? pickErasePlacement(event)
                : activeTool === "selectDraw"
                  ? pickSelectionPlacement(event)
                  : pickPlacementAuto(event);
        if (!placement) {
            return;
        }

        if (activeTool === "draw" || activeTool === "erase") {
            beginDrawHistoryBatch();
        }

        if (activeTool === "erase") {
            eraseDrawBrush(placement.placePosition, placement.normal);
        } else if (activeTool === "selectDraw") {
            selectDrawBrush(placement.placePosition, placement.normal);
        } else {
            stageDrawBrush(
                placement.placePosition,
                placement.normal,
                getToolSettings("draw").drawSize,
                getState().activeLayerId,
                getState().activeSwatch,
            );
        }

        dragDraw.isDrawing = true;
        dragDraw.mode = activeTool;
        dragDraw.pointerId = event.pointerId;
        dragDraw.normal = (
            activeTool === "draw" && planeLockNormal
                ? planeLockNormal
                : placement.normal
        ).clone();
        dragDraw.anchor = placement.placePosition.clone();
        if (activeTool !== "selectDraw") {
            showInteractionPlane(dragDraw.normal, dragDraw.anchor);
        }
        dragDraw.startCell = placement.placePosition.clone();
        dragDraw.lastCell = placement.placePosition.clone();
        dragDraw.layerId = getState().activeLayerId;
        dragDraw.swatch = getState().activeSwatch;

        if (domElement.setPointerCapture) {
            domElement.setPointerCapture(event.pointerId);
        }
    }

    function onPointerUp(event) {
        endDragDrawing();
    }

    function endDragDrawing() {
        if (!dragDraw.isDrawing) {
            return;
        }

        if (
            domElement.hasPointerCapture &&
            dragDraw.pointerId != null &&
            domElement.hasPointerCapture(dragDraw.pointerId)
        ) {
            domElement.releasePointerCapture(dragDraw.pointerId);
        }

        if (dragDraw.mode === "draw") {
            commitStagedDraw();
        }
        endDrawHistoryBatch();

        dragDraw.isDrawing = false;
        dragDraw.mode = null;
        dragDraw.historyBatchActive = false;
        dragDraw.pointerId = null;
        dragDraw.normal = null;
        dragDraw.anchor = null;
        dragDraw.startCell = null;
        dragDraw.lastCell = null;
        dragDraw.layerId = null;
        dragDraw.swatch = null;
        hideInteractionPlane();
    }

    function cancelPointerInteractions() {
        endDragDrawing();
    }

    function beginDrawHistoryBatch() {
        if (dragDraw.historyBatchActive) {
            return;
        }

        dragDraw.historyBatchActive = true;
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("history-batch-start"));
        }
    }

    function endDrawHistoryBatch() {
        if (!dragDraw.historyBatchActive) {
            return;
        }

        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("history-batch-end"));
        }
    }

    function handleEscape() {
        let changed = false;

        if (dragDraw.isDrawing) {
            endDragDrawing();
            changed = true;
        }

        if (lineTool.isActive) {
            cancelShapeTool();
            changed = true;
        }

        if (selectedCentersByKey.size > 0) {
            clearSelection();
            changed = true;
        }

        hoverMarker.visible = false;
        return changed;
    }

    function pickPlacement(event) {
        const planeLockNormal = planeLockToNormal(getState().planeLock, camera);
        if (planeLockNormal) {
            const basePlacement = pickPlacementAuto(event);
            if (!basePlacement) {
                return null;
            }

            return pickPlacementOnPlane(
                event,
                planeLockNormal,
                basePlacement.placePosition,
            );
        }

        return pickPlacementAuto(event);
    }

    function pickPlacementAuto(event) {
        const rect = domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);

        const state = getState();
        const voxelHits = raycaster.intersectObjects(voxelRoot.children, true);
        const hit = findFirstInteractableVoxelHit(voxelHits, state.layers);
        if (hit) {
            const normal = snapNormal(
                hit.face.normal
                    .clone()
                    .transformDirection(hit.object.matrixWorld),
            );

            const baseCenter = snapCenter(hit.object.position.clone());
            const highlightCenter = baseCenter
                .clone()
                .add(normal.clone().multiplyScalar(0.51));
            const placePosition = snapCenter(baseCenter.clone().add(normal));

            if (!isInsideBounds(placePosition, gridHalf)) {
                return null;
            }

            return {
                normal,
                highlightCenter,
                placePosition,
            };
        }

        const hasGridHit = raycaster.ray.intersectPlane(gridPlane, hitPoint);
        if (!hasGridHit) {
            return null;
        }

        const snappedX = Math.floor(hitPoint.x) + 0.5;
        const snappedZ = Math.floor(hitPoint.z) + 0.5;
        const placePosition = new THREE.Vector3(snappedX, 0.5, snappedZ);
        if (!isInsideBounds(placePosition, gridHalf)) {
            return null;
        }

        return {
            normal: AXIS_Y.clone(),
            highlightCenter: new THREE.Vector3(snappedX, 0.01, snappedZ),
            placePosition,
        };
    }

    function pickSelectionPlacement(event) {
        const rect = domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);

        const hit = pickVoxelHit(event);
        if (!hit) {
            return null;
        }

        const normal = snapNormal(
            hit.face.normal.clone().transformDirection(hit.object.matrixWorld),
        );
        const baseCenter = snapCenter(hit.object.position.clone());
        if (!isInsideBounds(baseCenter, gridHalf)) {
            return null;
        }

        return {
            normal,
            highlightCenter: baseCenter
                .clone()
                .add(normal.clone().multiplyScalar(0.51)),
            placePosition: baseCenter,
        };
    }

    function pickVoxelHit(event) {
        const rect = domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);
        const state = getState();
        const voxelHits = raycaster.intersectObjects(voxelRoot.children, true);
        return findFirstInteractableVoxelHit(voxelHits, state.layers);
    }

    function pickPlacementOnPlane(event, normal, anchor) {
        const snapped = pickCellOnPlane(event, normal, anchor);
        if (!snapped) {
            return null;
        }

        return {
            normal: normal.clone(),
            highlightCenter: snapped
                .clone()
                .add(normal.clone().multiplyScalar(0.01)),
            placePosition: snapped,
        };
    }

    function pickErasePlacement(event) {
        const rect = domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);

        const state = getState();
        const voxelHits = raycaster.intersectObjects(voxelRoot.children, true);
        const hit = findFirstInteractableVoxelHit(voxelHits, state.layers);
        if (!hit) {
            return null;
        }

        const normal = snapNormal(
            hit.face.normal.clone().transformDirection(hit.object.matrixWorld),
        );
        const placePosition = snapCenter(hit.object.position.clone());

        if (!isInsideBounds(placePosition, gridHalf)) {
            return null;
        }

        return {
            normal,
            highlightCenter: placePosition
                .clone()
                .add(normal.clone().multiplyScalar(0.51)),
            placePosition,
        };
    }

    function placeVoxel(centerPosition, { replaceExisting = false } = {}) {
        const snappedCenter = snapCenter(centerPosition.clone());
        if (!isInsideBounds(snappedCenter, gridHalf)) {
            return false;
        }

        const { activeLayerId, activeSwatch } = getState();
        const activeLayer = getState().layers.find(
            (layer) => layer.id === activeLayerId,
        );
        if (!isLayerInteractable(activeLayer)) {
            return false;
        }

        return upsertVoxel({
            layerId: activeLayerId,
            swatch: activeSwatch,
            center: snappedCenter,
            replaceExisting,
            recordChanges: true,
        });
    }

    function upsertVoxel({
        layerId,
        swatch,
        center,
        replaceExisting = false,
        recordChanges = false,
    }) {
        const key = toVoxelKey(layerId, center);
        const existingVoxel = voxelByKey.get(key);
        if (existingVoxel) {
            if (!replaceExisting) {
                return false;
            }

            const existingSwatch = existingVoxel.userData?.swatch;
            if (existingSwatch === swatch) {
                return true;
            }

            existingVoxel.parent?.remove(existingVoxel);
            voxelByKey.delete(key);
            markLayerRenderDirty(layerId);
            if (recordChanges && existingSwatch) {
                recordVoxelRemoved(layerId, existingSwatch);
            }
        }

        let layerGroup = layerGroups.get(layerId);
        if (!layerGroup) {
            layerGroup = new THREE.Group();
            layerGroups.set(layerId, layerGroup);
            voxelRoot.add(layerGroup);
        }

        const voxel = new THREE.Mesh(voxelGeometry, voxelPickMaterial);
        voxel.position.copy(center);
        voxel.userData.layerId = layerId;
        voxel.userData.swatch = swatch;
        const outline = new THREE.LineSegments(
            voxelEdgeGeometry,
            voxelEdgeMaterial,
        );
        outline.userData.isVoxelOutline = true;
        outline.renderOrder = 3;
        outline.visible = getVoxelRenderModes().meshOutline;
        voxel.add(outline);
        layerGroup.add(voxel);
        voxelByKey.set(key, voxel);
        markLayerRenderDirty(layerId);
        if (recordChanges) {
            recordVoxelPlaced(layerId, swatch);
        }
        return true;
    }

    function removeVoxel(centerPosition) {
        const snappedCenter = snapCenter(centerPosition.clone());
        if (!isInsideBounds(snappedCenter, gridHalf)) {
            return false;
        }

        const { activeLayerId } = getState();
        const activeLayer = getState().layers.find(
            (layer) => layer.id === activeLayerId,
        );
        if (!isLayerInteractable(activeLayer)) {
            return false;
        }

        const key = toVoxelKey(activeLayerId, snappedCenter);
        const voxel = voxelByKey.get(key);
        if (!voxel) {
            return false;
        }

        const swatch = voxel.userData?.swatch;
        voxel.parent?.remove(voxel);
        voxelByKey.delete(key);
        markLayerRenderDirty(activeLayerId);
        if (swatch) {
            recordVoxelRemoved(activeLayerId, swatch);
        }
        return true;
    }

    function clearLayerVoxels(layerId) {
        let removedCount = 0;
        for (const [key, voxel] of [...voxelByKey.entries()]) {
            if (voxel.userData.layerId !== layerId) {
                continue;
            }

            voxel.parent?.remove(voxel);
            voxelByKey.delete(key);
            removedCount += 1;
        }

        markLayerRenderDirty(layerId);
        return removedCount;
    }

    function clearAllVoxels() {
        for (const voxel of voxelByKey.values()) {
            voxel.parent?.remove(voxel);
            markLayerRenderDirty(voxel.userData.layerId);
        }
        voxelByKey.clear();
    }

    function exportVoxelEntries() {
        const entries = [];
        for (const voxel of voxelByKey.values()) {
            const index = centerToIndex(voxel.position);
            entries.push({
                layerId: voxel.userData.layerId,
                swatch: voxel.userData.swatch,
                x: index.x,
                y: index.y,
                z: index.z,
            });
        }
        return entries;
    }

    function importVoxelEntries(entries) {
        clearAllVoxels();

        for (const entry of entries ?? []) {
            if (!entry || typeof entry !== "object") {
                continue;
            }

            if (
                typeof entry.layerId !== "string" ||
                typeof entry.swatch !== "string" ||
                !Number.isFinite(entry.x) ||
                !Number.isFinite(entry.y) ||
                !Number.isFinite(entry.z)
            ) {
                continue;
            }

            const center = indexToCenter({
                x: entry.x,
                y: entry.y,
                z: entry.z,
            });

            if (!isInsideBounds(center, gridHalf)) {
                continue;
            }

            upsertVoxel({
                layerId: entry.layerId,
                swatch: entry.swatch,
                center,
                replaceExisting: true,
                recordChanges: false,
            });
        }

        syncLayerGroupsFromState();
    }

    function getLayerColorCountsSnapshot() {
        const counts = {};
        for (const layer of getState().layers) {
            counts[layer.id] = {};
        }

        for (const voxel of voxelByKey.values()) {
            const layerId = voxel.userData.layerId;
            const swatch = voxel.userData.swatch;
            if (!counts[layerId]) {
                counts[layerId] = {};
            }
            counts[layerId][swatch] = (counts[layerId][swatch] ?? 0) + 1;
        }

        return counts;
    }

    function pickCellOnPlane(event, normal, anchor) {
        if (!normal || !anchor) {
            return null;
        }

        const rect = domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);
        // Intersect on the voxel face plane (not voxel-center plane) so drag
        // thresholds line up with visible grid square extents under perspective.
        const planePoint = anchor
            .clone()
            .sub(normal.clone().multiplyScalar(0.5));
        lockedPlane.setFromNormalAndCoplanarPoint(normal, planePoint);

        const hit = raycaster.ray.intersectPlane(lockedPlane, hitPoint);
        if (!hit) {
            return null;
        }

        const snapped = snapPointToPlaneGrid(hitPoint.clone(), normal, anchor);
        if (!isInsideBounds(snapped, gridHalf)) {
            return null;
        }

        return snapped;
    }

    function snapPointToPlaneGrid(point, normal, anchor) {
        const snapped = point.clone();
        if (Math.abs(normal.x) > 0.5) {
            snapped.x = anchor.x;
            snapped.y = Math.round(snapped.y - 0.5) + 0.5;
            snapped.z = Math.round(snapped.z - 0.5) + 0.5;
            return snapped;
        }

        if (Math.abs(normal.y) > 0.5) {
            snapped.y = anchor.y;
            snapped.x = Math.round(snapped.x - 0.5) + 0.5;
            snapped.z = Math.round(snapped.z - 0.5) + 0.5;
            return snapped;
        }

        snapped.z = anchor.z;
        snapped.x = Math.round(snapped.x - 0.5) + 0.5;
        snapped.y = Math.round(snapped.y - 0.5) + 0.5;
        return snapped;
    }

    function getShapeCenters(toolId, startCenter, endCenter, normal) {
        const settings = getToolSettings(toolId);

        if (toolId === "selectLine") {
            return getLineCentersWithWidth(
                startCenter,
                endCenter,
                normal,
                settings.lineWidth,
            );
        }

        if (toolId === "selectShape") {
            return getSquareCenters(startCenter, endCenter, normal, settings);
        }

        if (toolId === "line") {
            return getLineCentersWithWidth(
                startCenter,
                endCenter,
                normal,
                settings.lineWidth,
            );
        }

        if (toolId === "square") {
            return getSquareCenters(startCenter, endCenter, normal, settings);
        }

        if (toolId === "circle") {
            return getCircleCenters(startCenter, endCenter, normal, settings);
        }

        if (toolId === "cube") {
            return getCubeCenters(startCenter, endCenter, normal, settings);
        }

        if (toolId === "sphere") {
            return getSphereCenters(startCenter, endCenter, normal, settings);
        }

        return [];
    }

    function getLineCenters(fromCenter, toCenter) {
        const from = centerToIndex(fromCenter);
        const to = centerToIndex(toCenter);
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dz = to.z - from.z;
        const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));

        if (steps === 0) {
            return [fromCenter.clone()];
        }

        const centers = [];
        const seen = new Set();

        for (let i = 0; i <= steps; i += 1) {
            const t = i / steps;
            const x = Math.round(from.x + dx * t);
            const y = Math.round(from.y + dy * t);
            const z = Math.round(from.z + dz * t);
            const key = `${x}:${y}:${z}`;
            if (seen.has(key)) {
                continue;
            }

            seen.add(key);
            centers.push(indexToCenter({ x, y, z }));
        }

        return centers;
    }

    function getLineCentersWithWidth(fromCenter, toCenter, normal, width) {
        const baseCenters = getLineCenters(fromCenter, toCenter);
        const [minOffset, maxOffset] = getOffsetRange(width);
        const axes = getAxesForNormal(normal);
        const expanded = [];
        const seen = new Set();

        for (const center of baseCenters) {
            const index = centerToIndex(center);
            for (let a = minOffset; a <= maxOffset; a += 1) {
                for (let b = minOffset; b <= maxOffset; b += 1) {
                    const point = { ...index };
                    setAxisValue(
                        point,
                        axes.axisA,
                        getAxisValue(index, axes.axisA) + a,
                    );
                    setAxisValue(
                        point,
                        axes.axisB,
                        getAxisValue(index, axes.axisB) + b,
                    );
                    const key = `${point.x}:${point.y}:${point.z}`;
                    if (seen.has(key)) {
                        continue;
                    }
                    seen.add(key);
                    expanded.push(indexToCenter(point));
                }
            }
        }

        return expanded;
    }

    function getSquareCenters(startCenter, endCenter, normal, settings) {
        const start = centerToIndex(startCenter);
        const end = centerToIndex(endCenter);
        const axes = getAxesForNormal(normal);

        const deltaA =
            getAxisValue(end, axes.axisA) - getAxisValue(start, axes.axisA);
        const deltaB =
            getAxisValue(end, axes.axisB) - getAxisValue(start, axes.axisB);
        const bounds = getPlanarBounds(start, deltaA, deltaB, axes, settings);

        const centers = [];
        const normalValue = getAxisValue(start, axes.normalAxis);
        for (let a = bounds.minA; a <= bounds.maxA; a += 1) {
            for (let b = bounds.minB; b <= bounds.maxB; b += 1) {
                const onEdge =
                    a === bounds.minA ||
                    a === bounds.maxA ||
                    b === bounds.minB ||
                    b === bounds.maxB;
                if (!settings.shapeFilled && !onEdge) {
                    continue;
                }

                const index = { ...start };
                setAxisValue(index, axes.axisA, a);
                setAxisValue(index, axes.axisB, b);
                setAxisValue(index, axes.normalAxis, normalValue);
                centers.push(indexToCenter(index));
            }
        }

        return centers;
    }

    function getCircleCenters(startCenter, endCenter, normal, settings) {
        const startIndex = centerToIndex(startCenter);
        const endIndex = centerToIndex(endCenter);
        const axes = getAxesForNormal(normal);

        const deltaA =
            getAxisValue(endIndex, axes.axisA) -
            getAxisValue(startIndex, axes.axisA);
        const deltaB =
            getAxisValue(endIndex, axes.axisB) -
            getAxisValue(startIndex, axes.axisB);

        const ellipse = getEllipseSpec(
            startIndex,
            deltaA,
            deltaB,
            axes,
            settings,
        );

        if (ellipse.radiusA <= 0 && ellipse.radiusB <= 0) {
            return [startCenter.clone()];
        }

        const centers = [];
        const normalValue = getAxisValue(startIndex, axes.normalAxis);
        const minA = Math.floor(ellipse.centerA - ellipse.radiusA);
        const maxA = Math.ceil(ellipse.centerA + ellipse.radiusA);
        const minB = Math.floor(ellipse.centerB - ellipse.radiusB);
        const maxB = Math.ceil(ellipse.centerB + ellipse.radiusB);

        for (let a = minA; a <= maxA; a += 1) {
            for (let b = minB; b <= maxB; b += 1) {
                const outerValue = ellipseDistance(
                    a,
                    b,
                    ellipse.centerA,
                    ellipse.centerB,
                    ellipse.radiusA,
                    ellipse.radiusB,
                );
                if (outerValue > 1) {
                    continue;
                }

                if (!settings.shapeFilled) {
                    const innerValue = ellipseDistance(
                        a,
                        b,
                        ellipse.centerA,
                        ellipse.centerB,
                        Math.max(ellipse.radiusA - 1, 0.001),
                        Math.max(ellipse.radiusB - 1, 0.001),
                    );
                    if (innerValue <= 1) {
                        continue;
                    }
                }

                const index = { ...startIndex };
                setAxisValue(index, axes.axisA, a);
                setAxisValue(index, axes.axisB, b);
                setAxisValue(index, axes.normalAxis, normalValue);
                centers.push(indexToCenter(index));
            }
        }

        return centers;
    }

    function getCubeCenters(startCenter, endCenter, normal, settings) {
        const start = centerToIndex(startCenter);
        const end = centerToIndex(endCenter);
        const axes = getAxesForNormal(normal);

        const deltaA =
            getAxisValue(end, axes.axisA) - getAxisValue(start, axes.axisA);
        const deltaB =
            getAxisValue(end, axes.axisB) - getAxisValue(start, axes.axisB);
        const bounds = getPlanarBounds(start, deltaA, deltaB, axes, settings);
        const sizeA = bounds.maxA - bounds.minA + 1;
        const sizeB = bounds.maxB - bounds.minB + 1;
        const depth = settings.shapeLockAspect
            ? Math.max(sizeA, sizeB)
            : Math.max(1, sizeB);

        const normalStart = getAxisValue(start, axes.normalAxis);
        const stepNormal =
            Math.sign(getAxisValue(normal, axes.normalAxis)) || 1;
        const normalBounds = settings.shapeOriginCenter
            ? {
                  minN: normalStart - Math.floor((depth - 1) / 2),
                  maxN: normalStart + Math.ceil((depth - 1) / 2),
              }
            : depthBoundsFromStart(normalStart, depth, stepNormal);

        const centers = [];
        for (let a = bounds.minA; a <= bounds.maxA; a += 1) {
            for (let b = bounds.minB; b <= bounds.maxB; b += 1) {
                for (
                    let n = normalBounds.minN;
                    n <= normalBounds.maxN;
                    n += 1
                ) {
                    const onShell =
                        a === bounds.minA ||
                        a === bounds.maxA ||
                        b === bounds.minB ||
                        b === bounds.maxB ||
                        n === normalBounds.minN ||
                        n === normalBounds.maxN;
                    if (!settings.shapeFilled && !onShell) {
                        continue;
                    }

                    const index = { ...start };
                    setAxisValue(index, axes.axisA, a);
                    setAxisValue(index, axes.axisB, b);
                    setAxisValue(index, axes.normalAxis, n);
                    centers.push(indexToCenter(index));
                }
            }
        }

        return centers;
    }

    function getSphereCenters(startCenter, endCenter, normal, settings) {
        const startIndex = centerToIndex(startCenter);
        const endIndex = centerToIndex(endCenter);
        const axes = getAxesForNormal(normal);

        const deltaA =
            getAxisValue(endIndex, axes.axisA) -
            getAxisValue(startIndex, axes.axisA);
        const deltaB =
            getAxisValue(endIndex, axes.axisB) -
            getAxisValue(startIndex, axes.axisB);

        const ellipse = getEllipseSpec(
            startIndex,
            deltaA,
            deltaB,
            axes,
            settings,
        );
        const radiusN = settings.shapeLockAspect
            ? Math.max(ellipse.radiusA, ellipse.radiusB)
            : Math.max(1, ellipse.radiusB);

        if (ellipse.radiusA <= 0 && ellipse.radiusB <= 0 && radiusN <= 0) {
            return [startCenter.clone()];
        }

        const centerN = settings.shapeOriginCenter
            ? getAxisValue(startIndex, axes.normalAxis)
            : getAxisValue(startIndex, axes.normalAxis) +
              (Math.sign(getAxisValue(normal, axes.normalAxis)) || 1) * radiusN;

        const centers = [];
        const minA = Math.floor(ellipse.centerA - ellipse.radiusA);
        const maxA = Math.ceil(ellipse.centerA + ellipse.radiusA);
        const minB = Math.floor(ellipse.centerB - ellipse.radiusB);
        const maxB = Math.ceil(ellipse.centerB + ellipse.radiusB);
        const minN = Math.floor(centerN - radiusN);
        const maxN = Math.ceil(centerN + radiusN);

        for (let a = minA; a <= maxA; a += 1) {
            for (let b = minB; b <= maxB; b += 1) {
                for (let n = minN; n <= maxN; n += 1) {
                    const outerValue =
                        ellipseDistance(
                            a,
                            b,
                            ellipse.centerA,
                            ellipse.centerB,
                            ellipse.radiusA,
                            ellipse.radiusB,
                        ) +
                        ((n - centerN) * (n - centerN)) /
                            Math.max(radiusN * radiusN, 0.001);
                    if (outerValue > 1) {
                        continue;
                    }

                    if (!settings.shapeFilled) {
                        const innerValue =
                            ellipseDistance(
                                a,
                                b,
                                ellipse.centerA,
                                ellipse.centerB,
                                Math.max(ellipse.radiusA - 1, 0.001),
                                Math.max(ellipse.radiusB - 1, 0.001),
                            ) +
                            ((n - centerN) * (n - centerN)) /
                                Math.max((radiusN - 1) * (radiusN - 1), 0.001);
                        if (innerValue <= 1) {
                            continue;
                        }
                    }

                    const index = { ...startIndex };
                    setAxisValue(index, axes.axisA, a);
                    setAxisValue(index, axes.axisB, b);
                    setAxisValue(index, axes.normalAxis, n);
                    centers.push(indexToCenter(index));
                }
            }
        }

        return centers;
    }

    function updateShapePreview(toolId, startCenter, endCenter, normal) {
        lineTool.endCell = endCenter.clone();
        const centers = getShapeCenters(toolId, startCenter, endCenter, normal);
        lineTool.previewCenters = centers;

        linePreviewRoot.clear();
        for (const center of centers) {
            const previewVoxel = new THREE.Mesh(
                voxelGeometry,
                linePreviewMaterial,
            );
            previewVoxel.position.copy(center);
            linePreviewRoot.add(previewVoxel);
        }
    }

    function drawBrushLine(fromCenter, toCenter, normal) {
        const settings = getToolSettings("draw");
        const centers = getLineCenters(fromCenter, toCenter);
        for (const center of centers) {
            placeDrawBrush(center, normal, settings.drawSize);
        }
    }

    function stageDrawBrushLine(fromCenter, toCenter, normal, layerId, swatch) {
        const settings = getToolSettings("draw");
        const centers = getLineCenters(fromCenter, toCenter);
        for (const center of centers) {
            stageDrawBrush(center, normal, settings.drawSize, layerId, swatch);
        }
    }

    function eraseBrushLine(fromCenter, toCenter, normal) {
        const settings = getToolSettings("erase");
        const centers = getLineCenters(fromCenter, toCenter);
        for (const center of centers) {
            eraseDrawBrush(center, normal, settings.drawSize);
        }
    }

    function selectBrushLine(fromCenter, toCenter, normal) {
        const settings = getToolSettings("selectDraw");
        const centers = getLineCenters(fromCenter, toCenter);
        for (const center of centers) {
            selectDrawBrush(center, normal, settings.drawSize);
        }
    }

    function placeDrawBrush(
        center,
        normal,
        size = getToolSettings("draw").drawSize,
    ) {
        const axes = getAxesForNormal(normal);
        const index = centerToIndex(center);
        const [minOffset, maxOffset] = getOffsetRange(size);

        for (let a = minOffset; a <= maxOffset; a += 1) {
            for (let b = minOffset; b <= maxOffset; b += 1) {
                const point = { ...index };
                setAxisValue(
                    point,
                    axes.axisA,
                    getAxisValue(index, axes.axisA) + a,
                );
                setAxisValue(
                    point,
                    axes.axisB,
                    getAxisValue(index, axes.axisB) + b,
                );
                placeVoxel(indexToCenter(point));
            }
        }
    }

    function stageDrawBrush(center, normal, size, layerId, swatch) {
        const axes = getAxesForNormal(normal);
        const index = centerToIndex(center);
        const [minOffset, maxOffset] = getOffsetRange(size);

        for (let a = minOffset; a <= maxOffset; a += 1) {
            for (let b = minOffset; b <= maxOffset; b += 1) {
                const point = { ...index };
                setAxisValue(
                    point,
                    axes.axisA,
                    getAxisValue(index, axes.axisA) + a,
                );
                setAxisValue(
                    point,
                    axes.axisB,
                    getAxisValue(index, axes.axisB) + b,
                );
                const voxelCenter = indexToCenter(point);
                if (!isInsideBounds(voxelCenter, gridHalf)) {
                    continue;
                }

                const key = toVoxelKey(layerId, voxelCenter);
                if (stagedDrawByKey.has(key)) {
                    continue;
                }

                stagedDrawByKey.set(key, {
                    layerId,
                    swatch,
                    center: voxelCenter.clone(),
                });

                const previewVoxel = new THREE.Mesh(
                    voxelGeometry,
                    getOrCreateDrawPreviewMaterial(layerId, swatch),
                );
                previewVoxel.position.copy(voxelCenter);
                previewVoxel.userData.stagedKey = key;
                drawPreviewRoot.add(previewVoxel);
            }
        }
    }

    function commitStagedDraw() {
        if (stagedDrawByKey.size === 0) {
            clearStagedDraw();
            return;
        }

        batchStateUpdates(() => {
            for (const staged of stagedDrawByKey.values()) {
                upsertVoxel({
                    layerId: staged.layerId,
                    swatch: staged.swatch,
                    center: staged.center,
                    replaceExisting: false,
                    recordChanges: true,
                });
            }
        });

        clearStagedDraw();
        syncLayerGroupsFromState();
    }

    function clearStagedDraw() {
        stagedDrawByKey.clear();
        drawPreviewRoot.clear();
    }

    function eraseDrawBrush(
        center,
        normal,
        size = getToolSettings("erase").drawSize,
    ) {
        const axes = getAxesForNormal(normal);
        const index = centerToIndex(center);
        const [minOffset, maxOffset] = getOffsetRange(size);

        batchStateUpdates(() => {
            for (let a = minOffset; a <= maxOffset; a += 1) {
                for (let b = minOffset; b <= maxOffset; b += 1) {
                    const point = { ...index };
                    setAxisValue(
                        point,
                        axes.axisA,
                        getAxisValue(index, axes.axisA) + a,
                    );
                    setAxisValue(
                        point,
                        axes.axisB,
                        getAxisValue(index, axes.axisB) + b,
                    );
                    removeVoxel(indexToCenter(point));
                }
            }
        });
    }

    function selectDrawBrush(
        center,
        normal,
        size = getToolSettings("selectDraw").drawSize,
    ) {
        const axes = getAxesForNormal(normal);
        const index = centerToIndex(center);
        const [minOffset, maxOffset] = getOffsetRange(size);

        for (let a = minOffset; a <= maxOffset; a += 1) {
            for (let b = minOffset; b <= maxOffset; b += 1) {
                const point = { ...index };
                setAxisValue(
                    point,
                    axes.axisA,
                    getAxisValue(index, axes.axisA) + a,
                );
                setAxisValue(
                    point,
                    axes.axisB,
                    getAxisValue(index, axes.axisB) + b,
                );
                addSelectionAtCenter(indexToCenter(point));
            }
        }
    }

    function addSelectionAtCenter(centerPosition) {
        const snappedCenter = snapCenter(centerPosition.clone());
        if (!isInsideBounds(snappedCenter, gridHalf)) {
            return false;
        }

        const voxel = findSelectableVoxelAtCenter(snappedCenter);
        if (!voxel) {
            return false;
        }

        const key = toVoxelKey(voxel.userData.layerId, snappedCenter);

        if (!selectedCentersByKey.has(key)) {
            selectedCentersByKey.set(key, voxel.position.clone());
            syncSelectionOverlay();
        }
        return true;
    }

    function findSelectableVoxelAtCenter(centerPosition) {
        const state = getState();

        const activeLayer = state.layers.find(
            (layer) => layer.id === state.activeLayerId,
        );
        if (activeLayer && isLayerInteractable(activeLayer)) {
            const activeKey = toVoxelKey(activeLayer.id, centerPosition);
            const activeVoxel = voxelByKey.get(activeKey);
            if (activeVoxel) {
                return activeVoxel;
            }
        }

        for (const layer of state.layers) {
            if (
                layer.id === state.activeLayerId ||
                !isLayerInteractable(layer)
            ) {
                continue;
            }

            const key = toVoxelKey(layer.id, centerPosition);
            const voxel = voxelByKey.get(key);
            if (voxel) {
                return voxel;
            }
        }

        return null;
    }

    function syncSelectionOverlay() {
        selectionPreviewRoot.clear();

        for (const [key, center] of selectedCentersByKey.entries()) {
            if (!voxelByKey.has(key)) {
                selectedCentersByKey.delete(key);
                continue;
            }

            const marker = new THREE.Mesh(
                voxelGeometry,
                selectionOverlayMaterial,
            );
            marker.position.copy(center);
            selectionPreviewRoot.add(marker);
        }
    }

    function clearSelection() {
        if (selectedCentersByKey.size === 0) {
            return;
        }

        selectedCentersByKey.clear();
        syncSelectionOverlay();
    }

    function recolorSelection(swatch) {
        const entries = [...selectedCentersByKey.entries()];
        if (entries.length === 0) {
            return;
        }

        batchStateUpdates(() => {
            for (const [key] of entries) {
                const voxel = voxelByKey.get(key);
                if (!voxel) {
                    selectedCentersByKey.delete(key);
                    continue;
                }

                const layerId = voxel.userData.layerId;
                const currentSwatch = voxel.userData.swatch;
                if (currentSwatch === swatch) {
                    continue;
                }

                voxel.userData.swatch = swatch;
                markLayerRenderDirty(layerId);
                recordVoxelRemoved(layerId, currentSwatch);
                recordVoxelPlaced(layerId, swatch);
            }
        });

        syncLayerGroupsFromState();
        syncSelectionOverlay();
    }

    function getOrCreateMaterial(layerId, swatch) {
        const materialKey = `${layerId}:${swatch}`;
        let material = materialByLayerColor.get(materialKey);
        if (!material) {
            material = new THREE.MeshStandardMaterial({
                color: new THREE.Color(swatch),
                roughness: 0.84,
                metalness: 0.05,
            });
            materialByLayerColor.set(materialKey, material);
        }

        return material;
    }

    function getOrCreateDrawPreviewMaterial(layerId, swatch) {
        const materialKey = `${layerId}:${swatch}`;
        let material = drawPreviewMaterialByLayerColor.get(materialKey);
        if (!material) {
            material = new THREE.MeshStandardMaterial({
                color: new THREE.Color(swatch),
                roughness: 0.84,
                metalness: 0.05,
            });
            drawPreviewMaterialByLayerColor.set(materialKey, material);
        }

        return material;
    }

    function getVoxelRenderModes() {
        const state = getState();
        return {
            solidFill: state.voxelRenderModes?.solidFill !== false,
            meshOutline: Boolean(state.voxelRenderModes?.meshOutline),
        };
    }

    function getToolSettings(toolId) {
        const state = getState();
        return {
            drawSize: clampInteger(
                getToolSetting(
                    state.toolSettings,
                    toolId,
                    "drawSize",
                    TOOL_DEFAULTS.drawSize,
                ),
                TOOL_LIMITS.drawSize.min,
                TOOL_LIMITS.drawSize.max,
            ),
            lineWidth: clampInteger(
                getToolSetting(
                    state.toolSettings,
                    toolId,
                    "lineWidth",
                    TOOL_DEFAULTS.lineWidth,
                ),
                TOOL_LIMITS.lineWidth.min,
                TOOL_LIMITS.lineWidth.max,
            ),
            shapeFilled: Boolean(
                getToolSetting(
                    state.toolSettings,
                    toolId,
                    "shapeFilled",
                    TOOL_DEFAULTS.shapeFilled,
                ),
            ),
            shapeLockAspect: Boolean(
                getToolSetting(
                    state.toolSettings,
                    toolId,
                    "shapeLockAspect",
                    TOOL_DEFAULTS.shapeLockAspect,
                ),
            ),
            shapeOriginCenter: Boolean(
                getToolSetting(
                    state.toolSettings,
                    toolId,
                    "shapeOriginCenter",
                    TOOL_DEFAULTS.shapeOriginCenter,
                ),
            ),
            shapeErase: Boolean(
                getToolSetting(
                    state.toolSettings,
                    toolId,
                    "shapeErase",
                    TOOL_DEFAULTS.shapeErase,
                ),
            ),
        };
    }

    function commitShapePreview() {
        const settings = getToolSettings(lineTool.toolId);
        const shouldErase = isShapeTool(lineTool.toolId) && settings.shapeErase;
        const shouldReplace = isShapeTool(lineTool.toolId) && !shouldErase;
        const shouldSelect = isSelectionConstructionTool(lineTool.toolId);

        batchStateUpdates(() => {
            for (const center of lineTool.previewCenters) {
                if (shouldSelect) {
                    addSelectionAtCenter(center);
                } else if (shouldErase) {
                    removeVoxel(center);
                } else {
                    placeVoxel(center, { replaceExisting: shouldReplace });
                }
            }
        });
        cancelShapeTool();
    }

    function cancelShapeTool() {
        lineTool.isActive = false;
        lineTool.toolId = null;
        lineTool.normal = null;
        lineTool.anchor = null;
        lineTool.startCell = null;
        lineTool.endCell = null;
        lineTool.previewCenters = [];
        linePreviewRoot.clear();
        hideInteractionPlane();
    }

    function showInteractionPlane(normal, anchor) {
        if (!normal || !anchor) {
            hideInteractionPlane();
            return;
        }

        if (isBasePlaneInteraction(normal, anchor)) {
            hideInteractionPlane();
            return;
        }

        // Place the visual helper on the same voxel face plane used for drag picking.
        const facePlaneAnchor = anchor
            .clone()
            .sub(normal.clone().multiplyScalar(0.5));
        const cameraSide = camera.position
            .clone()
            .sub(facePlaneAnchor)
            .dot(normal);
        const backDirection = cameraSide >= 0 ? -1 : 1;
        const planeAxes = getPlaneAxes(normal);

        interactionPlane.visible = true;
        interactionPlane.quaternion.setFromUnitVectors(AXIS_Y, normal);
        interactionPlane.position
            .copy(facePlaneAnchor)
            .add(planeAxes.axisA.clone().multiplyScalar(-0.5))
            .add(planeAxes.axisB.clone().multiplyScalar(-0.5))
            .add(normal.clone().multiplyScalar(0.02 * backDirection));
        setBaseGridVisible(false);
    }

    function hideInteractionPlane() {
        interactionPlane.visible = false;
        setBaseGridVisible(true);
    }

    function syncLayerGroupsFromState() {
        const state = getState();
        const allowedIds = new Set(state.layers.map((layer) => layer.id));

        for (const [layerId, group] of layerGroups.entries()) {
            if (!allowedIds.has(layerId)) {
                for (const [key, mesh] of voxelByKey.entries()) {
                    if (mesh.userData.layerId === layerId) {
                        voxelByKey.delete(key);
                    }
                }
                voxelRoot.remove(group);
                disposeRenderMeshes(group);
                layerGroups.delete(layerId);
                dirtyRenderLayerIds.delete(layerId);
            }
        }

        for (const layer of state.layers) {
            const group = layerGroups.get(layer.id);
            if (group) {
                applyLayerVisibilityToGroup(
                    group,
                    layer,
                    getVoxelRenderModes(),
                );
            }
        }
    }

    function markLayerRenderDirty(layerId) {
        dirtyRenderLayerIds.add(layerId);
        if (renderRebuildScheduled) {
            return;
        }

        renderRebuildScheduled = true;
        queueMicrotask(flushRenderRebuilds);
    }

    function flushRenderRebuilds() {
        renderRebuildScheduled = false;
        if (isDisposed) {
            return;
        }

        const layerIds = [...dirtyRenderLayerIds];
        dirtyRenderLayerIds.clear();
        for (const layerId of layerIds) {
            rebuildLayerRenderMeshes(layerId);
        }
    }

    function rebuildLayerRenderMeshes(layerId) {
        const group = layerGroups.get(layerId);
        if (!group) {
            return;
        }

        disposeRenderMeshes(group);

        const cellsBySwatch = new Map();
        for (const voxel of group.children) {
            if (voxel.userData.layerId !== layerId) {
                continue;
            }

            let cells = cellsBySwatch.get(voxel.userData.swatch);
            if (!cells) {
                cells = [];
                cellsBySwatch.set(voxel.userData.swatch, cells);
            }
            cells.push(centerToIndex(voxel.position));
        }

        for (const [swatch, cells] of cellsBySwatch) {
            const { positions, normals, indices } = buildGreedyMesh(cells);
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute(
                "position",
                new THREE.BufferAttribute(positions, 3),
            );
            geometry.setAttribute(
                "normal",
                new THREE.BufferAttribute(normals, 3),
            );
            geometry.setIndex(new THREE.BufferAttribute(indices, 1));
            geometry.computeBoundingSphere();

            const mesh = new THREE.Mesh(
                geometry,
                getOrCreateMaterial(layerId, swatch),
            );
            mesh.userData.isVoxelRender = true;
            mesh.raycast = () => {};
            group.add(mesh);
        }

        const layer = getState().layers.find((item) => item.id === layerId);
        applyLayerVisibilityToGroup(group, layer, getVoxelRenderModes());
    }

    function disposeRenderMeshes(group) {
        for (const child of [...group.children]) {
            if (child.userData.isVoxelRender) {
                group.remove(child);
                child.geometry.dispose();
            }
        }
    }

    return {
        onPointerMove,
        onPointerLeave,
        onPointerDown,
        onPointerUp,
        cancelPointerInteractions,
        handleEscape,
        clearLayerVoxels,
        exportVoxelEntries,
        importVoxelEntries,
        getLayerColorCountsSnapshot,
        dispose: () => {
            isDisposed = true;
            cancelShapeTool();
            clearStagedDraw();
            endDrawHistoryBatch();
            unsubscribe();
            setBaseGridVisible(true);
            hoverMarker.geometry.dispose();
            hoverMarker.material.dispose();
            voxelEdgeGeometry.dispose();
            voxelEdgeMaterial.dispose();
            voxelGeometry.dispose();
            voxelPickMaterial.dispose();
            layerGroups.forEach((group) => disposeRenderMeshes(group));
            linePreviewMaterial.dispose();
            if (Array.isArray(interactionPlane.material)) {
                interactionPlane.material.forEach((material) =>
                    material.dispose(),
                );
            } else {
                interactionPlane.material.dispose();
            }
            interactionPlane.geometry.dispose();
            materialByLayerColor.forEach((material) => material.dispose());
            drawPreviewMaterialByLayerColor.forEach((material) =>
                material.dispose(),
            );
        },
    };
}

function applyLayerVisibilityToGroup(group, layer, voxelRenderModes = {}) {
    const visibility = getLayerVisibilityState(layer);
    const opacity = layerOpacity(visibility);
    const showSolid = voxelRenderModes.solidFill !== false;
    const showOutline = Boolean(voxelRenderModes.meshOutline);

    group.visible = visibility !== "hidden";
    for (const child of group.children) {
        if (child.userData.isVoxelRender) {
            child.visible = showSolid;
            child.material.transparent = opacity < 1;
            child.material.opacity = opacity;
            child.material.depthWrite = opacity >= 1;
            child.material.needsUpdate = true;
            continue;
        }

        for (const outline of child.children) {
            if (outline.userData?.isVoxelOutline) {
                outline.visible = showOutline;
            }
        }
    }
}

function layerOpacity(visibility) {
    if (visibility === "ghost") {
        return 0.5;
    }

    return 1;
}

function setGridOpacity(material, opacity) {
    if (Array.isArray(material)) {
        for (const current of material) {
            current.transparent = true;
            current.opacity = opacity;
            current.depthWrite = false;
        }
        return;
    }

    material.transparent = true;
    material.opacity = opacity;
    material.depthWrite = false;
}

function findFirstInteractableVoxelHit(hits, layers) {
    for (const hit of hits) {
        const layerId = hit.object?.userData?.layerId;
        if (!layerId) {
            continue;
        }

        if (isHitLayerInteractable(layerId, layers)) {
            return hit;
        }
    }

    return null;
}

function isHitLayerInteractable(layerId, layers) {
    const layer = layers.find((item) => item.id === layerId);
    return isLayerInteractable(layer);
}

function getPlaneAxes(normal) {
    if (Math.abs(normal.x) > 0.5) {
        return {
            axisA: new THREE.Vector3(0, 1, 0),
            axisB: new THREE.Vector3(0, 0, 1),
        };
    }

    if (Math.abs(normal.y) > 0.5) {
        return {
            axisA: new THREE.Vector3(1, 0, 0),
            axisB: new THREE.Vector3(0, 0, 1),
        };
    }

    return {
        axisA: new THREE.Vector3(1, 0, 0),
        axisB: new THREE.Vector3(0, 1, 0),
    };
}

function isBasePlaneInteraction(normal, anchor) {
    return Math.abs(normal.y) > 0.5 && Math.abs(anchor.y - 0.5) < 0.001;
}

function planeLockToNormal(planeLock, camera) {
    if (planeLock === "x") {
        return AXIS_X.clone();
    }

    if (planeLock === "y") {
        return AXIS_Y.clone();
    }

    if (planeLock === "z") {
        return AXIS_Z.clone();
    }

    if (planeLock === "auto" && camera) {
        const viewDirection = new THREE.Vector3();
        camera.getWorldDirection(viewDirection);

        const absX = Math.abs(viewDirection.x);
        const absY = Math.abs(viewDirection.y);
        const absZ = Math.abs(viewDirection.z);

        if (absX >= absY && absX >= absZ) {
            return AXIS_X.clone();
        }

        if (absY >= absX && absY >= absZ) {
            return AXIS_Y.clone();
        }

        return AXIS_Z.clone();
    }

    return null;
}

function centerToIndex(position) {
    return {
        x: Math.round(position.x - 0.5),
        y: Math.round(position.y - 0.5),
        z: Math.round(position.z - 0.5),
    };
}

function indexToCenter(index) {
    return new THREE.Vector3(index.x + 0.5, index.y + 0.5, index.z + 0.5);
}

function toVoxelKey(layer, position) {
    const ix = Math.round(position.x - 0.5);
    const iy = Math.round(position.y - 0.5);
    const iz = Math.round(position.z - 0.5);
    return `${layer}:${ix}:${iy}:${iz}`;
}

function snapCenter(position) {
    position.x = Math.round(position.x - 0.5) + 0.5;
    position.y = Math.round(position.y - 0.5) + 0.5;
    position.z = Math.round(position.z - 0.5) + 0.5;
    return position;
}

function snapNormal(normal) {
    const absX = Math.abs(normal.x);
    const absY = Math.abs(normal.y);
    const absZ = Math.abs(normal.z);

    if (absX >= absY && absX >= absZ) {
        return new THREE.Vector3(Math.sign(normal.x), 0, 0);
    }

    if (absY >= absX && absY >= absZ) {
        return new THREE.Vector3(0, Math.sign(normal.y), 0);
    }

    return new THREE.Vector3(0, 0, Math.sign(normal.z));
}

function isInsideBounds(position, gridHalf) {
    return (
        position.x >= -gridHalf &&
        position.x <= gridHalf &&
        position.z >= -gridHalf &&
        position.z <= gridHalf
    );
}

function getAxesForNormal(normal) {
    if (Math.abs(normal.x) > 0.5) {
        return { normalAxis: "x", axisA: "y", axisB: "z" };
    }

    if (Math.abs(normal.y) > 0.5) {
        return { normalAxis: "y", axisA: "x", axisB: "z" };
    }

    return { normalAxis: "z", axisA: "x", axisB: "y" };
}

function getAxisValue(point, axis) {
    if (axis === "x") {
        return point.x;
    }

    if (axis === "y") {
        return point.y;
    }

    return point.z;
}

function setAxisValue(point, axis, value) {
    if (axis === "x") {
        point.x = value;
        return;
    }

    if (axis === "y") {
        point.y = value;
        return;
    }

    point.z = value;
}

function getOffsetRange(width) {
    const clamped = clampInteger(
        width,
        TOOL_LIMITS.lineWidth.min,
        TOOL_LIMITS.lineWidth.max,
    );
    return [-Math.floor((clamped - 1) / 2), Math.ceil((clamped - 1) / 2)];
}

function getPlanarBounds(start, deltaA, deltaB, axes, settings) {
    const startA = getAxisValue(start, axes.axisA);
    const startB = getAxisValue(start, axes.axisB);

    if (settings.shapeOriginCenter) {
        const halfA = settings.shapeLockAspect
            ? Math.max(Math.abs(deltaA), Math.abs(deltaB))
            : Math.abs(deltaA);
        const halfB = settings.shapeLockAspect
            ? Math.max(Math.abs(deltaA), Math.abs(deltaB))
            : Math.abs(deltaB);
        return {
            minA: startA - halfA,
            maxA: startA + halfA,
            minB: startB - halfB,
            maxB: startB + halfB,
        };
    }

    const endA = settings.shapeLockAspect
        ? startA +
          signWithFallback(deltaA) *
              Math.max(Math.abs(deltaA), Math.abs(deltaB))
        : startA + deltaA;
    const endB = settings.shapeLockAspect
        ? startB +
          signWithFallback(deltaB) *
              Math.max(Math.abs(deltaA), Math.abs(deltaB))
        : startB + deltaB;

    const [minA, maxA] = sortedRange(startA, endA);
    const [minB, maxB] = sortedRange(startB, endB);
    return { minA, maxA, minB, maxB };
}

function getEllipseSpec(startIndex, deltaA, deltaB, axes, settings) {
    const startA = getAxisValue(startIndex, axes.axisA);
    const startB = getAxisValue(startIndex, axes.axisB);

    if (settings.shapeOriginCenter) {
        const radiusA = settings.shapeLockAspect
            ? Math.max(Math.abs(deltaA), Math.abs(deltaB))
            : Math.abs(deltaA);
        const radiusB = settings.shapeLockAspect
            ? Math.max(Math.abs(deltaA), Math.abs(deltaB))
            : Math.abs(deltaB);
        return {
            centerA: startA,
            centerB: startB,
            radiusA,
            radiusB,
        };
    }

    const endA = settings.shapeLockAspect
        ? startA +
          signWithFallback(deltaA) *
              Math.max(Math.abs(deltaA), Math.abs(deltaB))
        : startA + deltaA;
    const endB = settings.shapeLockAspect
        ? startB +
          signWithFallback(deltaB) *
              Math.max(Math.abs(deltaA), Math.abs(deltaB))
        : startB + deltaB;

    return {
        centerA: (startA + endA) / 2,
        centerB: (startB + endB) / 2,
        radiusA: Math.abs(endA - startA) / 2,
        radiusB: Math.abs(endB - startB) / 2,
    };
}

function ellipseDistance(a, b, centerA, centerB, radiusA, radiusB) {
    const safeA = Math.max(radiusA, 0.001);
    const safeB = Math.max(radiusB, 0.001);
    return (
        ((a - centerA) * (a - centerA)) / (safeA * safeA) +
        ((b - centerB) * (b - centerB)) / (safeB * safeB)
    );
}

function depthBoundsFromStart(normalStart, depth, stepNormal) {
    if (stepNormal >= 0) {
        return {
            minN: normalStart,
            maxN: normalStart + depth - 1,
        };
    }

    return {
        minN: normalStart - depth + 1,
        maxN: normalStart,
    };
}
