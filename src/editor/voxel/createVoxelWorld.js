import * as THREE from "three";
import { recordVoxelPlaced, subscribe } from "../../state/editorState.js";

const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const AXIS_X = new THREE.Vector3(1, 0, 0);

export function createVoxelWorld({ scene, camera, domElement, gridHalf, getState }) {
  const voxelGeometry = new THREE.BoxGeometry(1, 1, 1);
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

  const linePreviewMaterial = new THREE.MeshBasicMaterial({
    color: 0xc7b07a,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  const layerGroups = new Map();
  const voxelByKey = new Map();
  const materialByColor = new Map();

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const gridPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const lockedPlane = new THREE.Plane();

  const dragDraw = {
    isDrawing: false,
    pointerId: null,
    normal: null,
    anchor: null,
    startCell: null,
    lastCell: null,
  };

  const lineTool = {
    isActive: false,
    normal: null,
    anchor: null,
    startCell: null,
    endCell: null,
    previewCenters: [],
  };

  const unsubscribe = subscribe(() => {
    syncLayerGroupsFromState();
    if (!lineTool.isActive) {
      return;
    }

    const state = getState();
    linePreviewMaterial.color.set(state.activeSwatch);
    if (state.activeTool !== "line") {
      cancelLineTool();
    }
  });
  syncLayerGroupsFromState();

  function onPointerMove(event) {
    if (lineTool.isActive) {
      const currentCell = pickCellOnPlane(event, lineTool.normal, lineTool.anchor);
      if (!currentCell) {
        return;
      }

      hoverMarker.visible = true;
      hoverMarker.material.color.set(getState().activeSwatch);
      hoverMarker.position.copy(currentCell.clone().add(lineTool.normal.clone().multiplyScalar(0.01)));
      hoverMarker.quaternion.setFromUnitVectors(AXIS_Z, lineTool.normal);

      updateLinePreview(lineTool.startCell, currentCell);
      return;
    }

    if (dragDraw.isDrawing) {
      const currentCell = pickCellOnPlane(event, dragDraw.normal, dragDraw.anchor);
      if (!currentCell) {
        return;
      }

      hoverMarker.visible = true;
      hoverMarker.material.color.set(getState().activeSwatch);
      hoverMarker.position.copy(currentCell.clone().add(dragDraw.normal.clone().multiplyScalar(0.01)));
      hoverMarker.quaternion.setFromUnitVectors(AXIS_Z, dragDraw.normal);

      if (event.shiftKey) {
        drawLine(dragDraw.startCell, currentCell);
      } else {
        drawLine(dragDraw.lastCell, currentCell);
        dragDraw.lastCell = currentCell;
      }
      return;
    }

    const placement = pickPlacement(event);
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
    if (activeTool === "line") {
      if (!lineTool.isActive) {
        const placement = pickPlacement(event);
        if (!placement) {
          return;
        }

        lineTool.isActive = true;
        lineTool.normal = placement.normal.clone();
        lineTool.anchor = placement.placePosition.clone();
        lineTool.startCell = placement.placePosition.clone();
        lineTool.endCell = placement.placePosition.clone();
        linePreviewMaterial.color.set(activeSwatch);
        updateLinePreview(lineTool.startCell, lineTool.startCell);

        hoverMarker.visible = true;
        hoverMarker.material.color.set(activeSwatch);
        hoverMarker.position
          .copy(placement.placePosition)
          .add(lineTool.normal.clone().multiplyScalar(0.01));
        hoverMarker.quaternion.setFromUnitVectors(AXIS_Z, lineTool.normal);
        return;
      }

      const endCell =
        pickCellOnPlane(event, lineTool.normal, lineTool.anchor) ?? lineTool.endCell;
      if (!endCell) {
        cancelLineTool();
        return;
      }

      updateLinePreview(lineTool.startCell, endCell);
      commitLinePreview();
      return;
    }

    if (activeTool !== "draw") {
      return;
    }

    const placement = pickPlacement(event);
    if (!placement) {
      return;
    }

    placeVoxel(placement.placePosition);

    dragDraw.isDrawing = true;
    dragDraw.pointerId = event.pointerId;
    dragDraw.normal = placement.normal.clone();
    dragDraw.anchor = placement.placePosition.clone();
    dragDraw.startCell = placement.placePosition.clone();
    dragDraw.lastCell = placement.placePosition.clone();

    if (domElement.setPointerCapture) {
      domElement.setPointerCapture(event.pointerId);
    }
  }

  function onPointerUp(event) {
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

    dragDraw.isDrawing = false;
    dragDraw.pointerId = null;
    dragDraw.normal = null;
    dragDraw.anchor = null;
    dragDraw.startCell = null;
    dragDraw.lastCell = null;
  }

  function pickPlacement(event) {
    const planeLockNormal = planeLockToNormal(getState().planeLock);
    if (planeLockNormal) {
      const basePlacement = pickPlacementAuto(event);
      if (!basePlacement) {
        return null;
      }

      return pickPlacementOnPlane(event, planeLockNormal, basePlacement.placePosition);
    }

    return pickPlacementAuto(event);
  }

  function pickPlacementAuto(event) {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const voxelHits = raycaster.intersectObjects(voxelRoot.children, true);
    if (voxelHits.length > 0) {
      const hit = voxelHits[0];
      const normal = snapNormal(
        hit.face.normal.clone().transformDirection(hit.object.matrixWorld),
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

  function pickPlacementOnPlane(event, normal, anchor) {
    const snapped = pickCellOnPlane(event, normal, anchor);
    if (!snapped) {
      return null;
    }

    return {
      normal: normal.clone(),
      highlightCenter: snapped.clone().add(normal.clone().multiplyScalar(0.01)),
      placePosition: snapped,
    };
  }

  function placeVoxel(centerPosition) {
    const snappedCenter = snapCenter(centerPosition.clone());
    if (!isInsideBounds(snappedCenter, gridHalf) || snappedCenter.y < 0.5) {
      return;
    }

    const { activeLayerId, activeSwatch } = getState();
    const key = toVoxelKey(activeLayerId, snappedCenter);
    if (voxelByKey.has(key)) {
      return;
    }

    let layerGroup = layerGroups.get(activeLayerId);
    if (!layerGroup) {
      layerGroup = new THREE.Group();
      layerGroups.set(activeLayerId, layerGroup);
      voxelRoot.add(layerGroup);
    }

    const layerMeta = getState().layers.find((layer) => layer.id === activeLayerId);
    layerGroup.visible = layerMeta ? layerMeta.visible : true;

    let material = materialByColor.get(activeSwatch);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(activeSwatch),
        roughness: 0.84,
        metalness: 0.05,
      });
      materialByColor.set(activeSwatch, material);
    }

    const voxel = new THREE.Mesh(voxelGeometry, material);
    voxel.position.copy(snappedCenter);
    voxel.userData.layerId = activeLayerId;
    layerGroup.add(voxel);
    voxelByKey.set(key, voxel);
    recordVoxelPlaced(activeLayerId, activeSwatch);
  }

  function pickCellOnPlane(event, normal, anchor) {
    if (!normal || !anchor) {
      return null;
    }

    const rect = domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    lockedPlane.setFromNormalAndCoplanarPoint(normal, anchor);

    const hit = raycaster.ray.intersectPlane(lockedPlane, hitPoint);
    if (!hit) {
      return null;
    }

    const snapped = snapPointToPlaneGrid(hitPoint.clone(), normal, anchor);
    if (!isInsideBounds(snapped, gridHalf) || snapped.y < 0.5) {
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

  function drawLine(fromCenter, toCenter) {
    const centers = getLineCenters(fromCenter, toCenter);
    for (const center of centers) {
      placeVoxel(center);
    }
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

  function updateLinePreview(startCenter, endCenter) {
    lineTool.endCell = endCenter.clone();
    const centers = getLineCenters(startCenter, endCenter);
    lineTool.previewCenters = centers;

    linePreviewRoot.clear();
    for (const center of centers) {
      const previewVoxel = new THREE.Mesh(voxelGeometry, linePreviewMaterial);
      previewVoxel.position.copy(center);
      linePreviewRoot.add(previewVoxel);
    }
  }

  function commitLinePreview() {
    for (const center of lineTool.previewCenters) {
      placeVoxel(center);
    }
    cancelLineTool();
  }

  function cancelLineTool() {
    lineTool.isActive = false;
    lineTool.normal = null;
    lineTool.anchor = null;
    lineTool.startCell = null;
    lineTool.endCell = null;
    lineTool.previewCenters = [];
    linePreviewRoot.clear();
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
        layerGroups.delete(layerId);
      }
    }

    for (const layer of state.layers) {
      const group = layerGroups.get(layer.id);
      if (group) {
        group.visible = layer.visible;
      }
    }
  }

  return {
    onPointerMove,
    onPointerLeave,
    onPointerDown,
    onPointerUp,
    dispose: () => {
      cancelLineTool();
      unsubscribe();
      hoverMarker.geometry.dispose();
      hoverMarker.material.dispose();
      voxelGeometry.dispose();
      linePreviewMaterial.dispose();
      materialByColor.forEach((material) => material.dispose());
    },
  };
}

function planeLockToNormal(planeLock) {
  if (planeLock === "x") {
    return AXIS_X.clone();
  }

  if (planeLock === "y") {
    return AXIS_Y.clone();
  }

  if (planeLock === "z") {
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
