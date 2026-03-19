import * as THREE from "three";
import {
  animateMainCamera,
  nudgeTranslation,
  nudgeZoom,
  rotateByDrag,
  translateByDrag,
  zoomByDrag,
} from "./gizmo/cameraActions.js";
import { createFaceMaterial } from "./gizmo/faceMaterials.js";

export function createViewCubeGizmo({
  camera,
  controls,
  size = 108,
  getMode = () => "rotate",
  getPlaneLock = () => "auto",
}) {
  const cubeScene = new THREE.Scene();
  const cubeCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 10);
  cubeCamera.position.set(0, 0, 3.45);

  const faceTextures = [];
  const faceDefinitions = [
    {
      color: 0xc73e1d,
      label: "Right",
      direction: new THREE.Vector3(1, 0, 0),
    },
    {
      color: 0x588157,
      label: "Left",
      direction: new THREE.Vector3(-1, 0, 0),
    },
    {
      color: 0x3a86ff,
      label: "Top",
      direction: new THREE.Vector3(0, 1, 0),
    },
    {
      color: 0xffbe0b,
      label: "Bottom",
      direction: new THREE.Vector3(0, -1, 0),
    },
    {
      color: 0x8338ec,
      label: "Front",
      direction: new THREE.Vector3(0, 0, 1),
    },
    {
      color: 0x2ec4b6,
      label: "Back",
      direction: new THREE.Vector3(0, 0, -1),
    },
  ];
  const faceEntries = faceDefinitions.map(({ color, label, direction }) => ({
    ...createFaceMaterial(color, label, faceTextures),
    direction,
  }));
  const cubeMaterials = faceEntries.map((entry) => entry.material);

  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cubeMaterials);
  cubeScene.add(cube);

  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(cube.geometry),
    new THREE.LineBasicMaterial({ color: 0x121418 }),
  );
  cube.add(edges);

  const cubeRenderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
  });
  cubeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  cubeRenderer.setSize(size, size);

  const element = cubeRenderer.domElement;
  element.className = "view-cube";
  element.style.width = `${size}px`;
  element.style.height = `${size}px`;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const drag = {
    isDown: false,
    isDragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    faceIndex: null,
    normalWorld: null,
  };
  let hoveredFaceIndex = null;
  let lastPlaneLock = null;

  element.addEventListener("pointerdown", (event) => {
    const hit = raycastCubeFace(event, element, pointer, raycaster, cubeCamera, cube);
    if (!hit) {
      return;
    }

    event.preventDefault();
    element.setPointerCapture(event.pointerId);

    const normal = hit.face.normal.clone();
    drag.normalWorld = normal.transformDirection(cube.matrixWorld).normalize();
    drag.faceIndex = hit.face.materialIndex;
    drag.isDown = true;
    drag.isDragging = false;
    drag.pointerId = event.pointerId;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    setHoveredFace(hit.face.materialIndex);
  });

  element.addEventListener("pointermove", (event) => {
    if (!drag.isDown) {
      const hit = raycastCubeFace(
        event,
        element,
        pointer,
        raycaster,
        cubeCamera,
        cube,
      );
      setHoveredFace(hit?.face?.materialIndex ?? null);
      return;
    }

    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    const totalX = event.clientX - drag.startX;
    const totalY = event.clientY - drag.startY;

    if (!drag.isDragging && Math.hypot(totalX, totalY) > 3) {
      drag.isDragging = true;
      syncInteractionVisuals();
    }

    if (drag.isDragging) {
      const mode = resolveMode(getMode());
      if (mode === "rotate") {
        rotateByDrag(dx, dy, controls);
      } else if (mode === "translate") {
        translateByDrag(dx, dy, camera, controls);
      } else if (mode === "scale") {
        zoomByDrag(dy, camera, controls);
      }
    }

    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
  });

  const finishDrag = ({ event = null, commitClick = false } = {}) => {
    if (!drag.isDown) {
      return;
    }

    const pointerId =
      event && typeof event.pointerId === "number"
        ? event.pointerId
        : drag.pointerId;
    if (
      typeof pointerId === "number" &&
      element.hasPointerCapture &&
      element.hasPointerCapture(pointerId)
    ) {
      element.releasePointerCapture(pointerId);
    }

    if (commitClick && !drag.isDragging && drag.normalWorld) {
      const mode = resolveMode(getMode());
      if (mode === "rotate") {
        const faceDirection =
          drag.faceIndex == null
            ? null
            : faceEntries[drag.faceIndex]?.direction?.clone() ?? null;
        animateMainCamera(
          (faceDirection ?? drag.normalWorld).clone(),
          camera,
          controls,
        );
      } else if (mode === "translate") {
        nudgeTranslation(drag.normalWorld.clone(), camera, controls);
      } else if (mode === "scale") {
        nudgeZoom(camera, controls, 0.88);
      }
    }

    drag.isDown = false;
    drag.isDragging = false;
    drag.pointerId = null;
    drag.faceIndex = null;
    drag.normalWorld = null;
    syncInteractionVisuals();
  };

  const releasePointer = (event) => {
    finishDrag({ event, commitClick: true });
  };

  const releasePointerFromWindow = (event) => {
    finishDrag({ event, commitClick: true });
  };

  const cancelPointerDrag = () => {
    finishDrag({ commitClick: false });
  };

  element.addEventListener("pointerup", releasePointer);
  element.addEventListener("pointercancel", releasePointer);
  element.addEventListener("pointerleave", () => setHoveredFace(null));

  function setHoveredFace(nextIndex) {
    if (hoveredFaceIndex === nextIndex) {
      return;
    }

    if (hoveredFaceIndex !== null && faceEntries[hoveredFaceIndex]) {
      faceEntries[hoveredFaceIndex].setHovered(false);
    }

    hoveredFaceIndex = nextIndex;

    if (hoveredFaceIndex !== null && faceEntries[hoveredFaceIndex]) {
      faceEntries[hoveredFaceIndex].setHovered(true);
    }
  }

  function syncFromMainCamera() {
    syncLockedFaces();
    syncInteractionVisuals();
    cube.quaternion.copy(camera.quaternion).invert();
    cubeRenderer.render(cubeScene, cubeCamera);
  }

  function syncLockedFaces() {
    const planeLock = getPlaneLock();
    if (planeLock === lastPlaneLock) {
      return;
    }

    lastPlaneLock = planeLock;
    const tint = lockTintForPlane(planeLock);

    for (const entry of faceEntries) {
      const direction = entry.direction;
      const isLockedFace =
        (planeLock === "x" && Math.abs(direction.x) > 0.5) ||
        (planeLock === "y" && Math.abs(direction.y) > 0.5) ||
        (planeLock === "z" && Math.abs(direction.z) > 0.5);

      entry.setLockTint(isLockedFace ? tint : null);
    }
  }

  function syncInteractionVisuals() {
    element.dataset.mode = resolveMode(getMode());
    element.classList.toggle("is-dragging", drag.isDragging);
  }

  syncInteractionVisuals();

  return {
    element,
    render: syncFromMainCamera,
    releasePointerFromWindow,
    cancelPointerDrag,
    dispose: () => {
      cube.geometry.dispose();
      faceEntries.forEach((entry) => entry.dispose());
      faceTextures.forEach((texture) => texture.dispose());
      edges.geometry.dispose();
      edges.material.dispose();
      cubeRenderer.dispose();
    },
  };
}

function resolveMode(mode) {
  if (mode === "translate" || mode === "scale") {
    return mode;
  }

  return "rotate";
}

function lockTintForPlane(planeLock) {
  if (planeLock === "x") {
    return 0xff8a80;
  }

  if (planeLock === "y") {
    return 0x8fb2ff;
  }

  if (planeLock === "z") {
    return 0x86e6dd;
  }

  return null;
}

function raycastCubeFace(event, element, pointer, raycaster, cubeCamera, cube) {
  const rect = element.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, cubeCamera);
  return raycaster.intersectObject(cube, false)[0] ?? null;
}
