import * as THREE from "three";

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

function rotateByDrag(dx, dy, controls) {
  controls.rotateLeft(dx * 0.01);
  controls.rotateUp(dy * 0.01);
  controls.update();
}

function translateByDrag(dx, dy, camera, controls) {
  const distance = camera.position.distanceTo(controls.target);
  const speed = Math.max(0.004, distance * 0.00045);

  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const forward = new THREE.Vector3();

  camera.getWorldDirection(forward);
  right.crossVectors(forward, camera.up).normalize();
  up.copy(camera.up).normalize();

  const delta = right.multiplyScalar(-dx * speed).add(up.multiplyScalar(dy * speed));
  camera.position.add(delta);
  controls.target.add(delta);
  controls.update();
}

function zoomByDrag(dy, camera, controls) {
  const factor = Math.exp(dy * 0.01);
  const offset = camera.position.clone().sub(controls.target);
  const nextLength = THREE.MathUtils.clamp(offset.length() * factor, 3, 170);
  offset.setLength(nextLength);
  camera.position.copy(controls.target).add(offset);
  controls.update();
}

function nudgeTranslation(normalWorld, camera, controls) {
  const distance = camera.position.distanceTo(controls.target);
  const step = Math.max(0.2, distance * 0.045);
  const delta = normalWorld.multiplyScalar(step);

  animateCameraAndTarget(
    camera,
    controls,
    camera.position.clone().add(delta),
    controls.target.clone().add(delta),
    220,
  );
}

function nudgeZoom(camera, controls, factor) {
  const offset = camera.position.clone().sub(controls.target);
  const nextLength = THREE.MathUtils.clamp(offset.length() * factor, 3, 170);
  offset.setLength(nextLength);
  const destination = controls.target.clone().add(offset);
  animateCameraAndTarget(camera, controls, destination, controls.target.clone(), 220);
}

function createFaceMaterial(baseColor, label, textureBucket) {
  const normalTexture = createFaceTexture(baseColor, label, false);
  const hoverTexture = createFaceTexture(baseColor, label, true);

  textureBucket.push(normalTexture, hoverTexture);

  const material = new THREE.MeshBasicMaterial({
    map: normalTexture,
    toneMapped: false,
  });

  return {
    material,
    setHovered: (isHovered) => {
      material.map = isHovered ? hoverTexture : normalTexture;
      material.needsUpdate = true;
    },
    dispose: () => material.dispose(),
  };
}

function createFaceTexture(baseColor, label, isHovered) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;

  const context = canvas.getContext("2d");
  context.fillStyle = isHovered
    ? shadeHex(baseColor, 0.2)
    : `#${baseColor.toString(16).padStart(6, "0")}`;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = isHovered
    ? "rgba(255, 255, 255, 0.14)"
    : "rgba(16, 19, 26, 0.25)";
  context.fillRect(18, 18, canvas.width - 36, canvas.height - 36);

  context.strokeStyle = isHovered
    ? "rgba(255, 255, 255, 0.9)"
    : "rgba(255, 255, 255, 0.52)";
  context.lineWidth = isHovered ? 8 : 6;
  context.strokeRect(21, 21, canvas.width - 42, canvas.height - 42);

  context.fillStyle = "#f6f8fc";
  context.font = "700 46px Space Grotesk";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function shadeHex(colorInt, amount) {
  const color = new THREE.Color(colorInt);
  color.r = THREE.MathUtils.clamp(color.r + amount, 0, 1);
  color.g = THREE.MathUtils.clamp(color.g + amount, 0, 1);
  color.b = THREE.MathUtils.clamp(color.b + amount, 0, 1);
  return `#${color.getHexString()}`;
}

function animateMainCamera(direction, camera, controls) {
  const startPosition = camera.position.clone();
  const target = controls.target.clone();
  const radius = startPosition.distanceTo(target);

  const desiredPosition = target.clone().add(direction.multiplyScalar(radius));
  animateCameraAndTarget(camera, controls, desiredPosition, target, 260);
}

function animateCameraAndTarget(
  camera,
  controls,
  destination,
  target,
  duration = 260,
) {
  const startPosition = camera.position.clone();
  const startTarget = controls.target.clone();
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
