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
}) {
  const cubeScene = new THREE.Scene();
  const cubeCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 10);
  cubeCamera.position.set(0, 0, 3.45);

  const faceTextures = [];
  const faceEntries = [
    createFaceMaterial(0xc73e1d, "Right", faceTextures),
    createFaceMaterial(0x588157, "Left", faceTextures),
    createFaceMaterial(0x3a86ff, "Top", faceTextures),
    createFaceMaterial(0xffbe0b, "Bottom", faceTextures),
    createFaceMaterial(0x8338ec, "Front", faceTextures),
    createFaceMaterial(0x2ec4b6, "Back", faceTextures),
  ];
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
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    normalWorld: null,
  };
  let hoveredFaceIndex = null;

  element.addEventListener("pointerdown", (event) => {
    const hit = raycastCubeFace(event, element, pointer, raycaster, cubeCamera, cube);
    if (!hit) {
      return;
    }

    event.preventDefault();
    element.setPointerCapture(event.pointerId);

    const normal = hit.face.normal.clone();
    drag.normalWorld = normal.transformDirection(cube.matrixWorld).normalize();
    drag.isDown = true;
    drag.isDragging = false;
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
      const mode = getMode();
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

  const releasePointer = (event) => {
    if (!drag.isDown) {
      return;
    }

    if (element.hasPointerCapture(event.pointerId)) {
      element.releasePointerCapture(event.pointerId);
    }

    if (!drag.isDragging && drag.normalWorld) {
      const mode = getMode();
      if (mode === "rotate") {
        animateMainCamera(drag.normalWorld.clone(), camera, controls);
      } else if (mode === "translate") {
        nudgeTranslation(drag.normalWorld.clone(), camera, controls);
      } else if (mode === "scale") {
        nudgeZoom(camera, controls, 0.88);
      }
    }

    drag.isDown = false;
    drag.isDragging = false;
    drag.normalWorld = null;
    syncInteractionVisuals();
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
    syncInteractionVisuals();
    cube.quaternion.copy(camera.quaternion).invert();
    cubeRenderer.render(cubeScene, cubeCamera);
  }

  function syncInteractionVisuals() {
    element.dataset.mode = getMode();
    element.classList.toggle("is-dragging", drag.isDragging);
  }

  syncInteractionVisuals();

  return {
    element,
    render: syncFromMainCamera,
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

function raycastCubeFace(event, element, pointer, raycaster, cubeCamera, cube) {
  const rect = element.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, cubeCamera);
  return raycaster.intersectObject(cube, false)[0] ?? null;
}
