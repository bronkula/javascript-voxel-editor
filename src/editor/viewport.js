import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createViewCubeGizmo } from "./viewCubeGizmo.js";
import { createViewportOverlayControls } from "../ui/viewportOverlayControls.js";
import { getState } from "../state/editorState.js";

export function createViewport(container) {
  const gridSize = 80;
  const gridHalf = gridSize / 2;
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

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
  controls.enableRotate = false;
  controls.enablePan = false;
  controls.enableZoom = false;

  const ambient = new THREE.AmbientLight(0xffffff, 0.72);
  const sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(14, 20, 8);
  scene.add(ambient, sun);

  const grid = new THREE.GridHelper(gridSize, gridSize, 0x2c3e50, 0x2a2f38);
  scene.add(grid);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(gridSize, gridSize),
    new THREE.MeshStandardMaterial({
      color: 0x181d25,
      roughness: 0.95,
      metalness: 0.05,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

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

  const layerGroups = new Map();
  const voxelByKey = new Map();
  const materialByColor = new Map();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const gridPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  let hoveredPlacement = null;

  const axis = new THREE.AxesHelper(2.5);
  axis.position.set(-39, 0.02, -39);
  scene.add(axis);

  const viewCube = createViewCubeGizmo({
    camera,
    controls,
    size: 108,
    getMode: () => getState().transformMode,
  });
  const overlay = document.createElement("div");
  overlay.className = "viewport-overlay";
  overlay.appendChild(viewCube.element);
  overlay.appendChild(
    createViewportOverlayControls({
      onResetHome: () => animateCameraTo(camera, controls, homePosition, homeTarget),
    }),
  );
  container.appendChild(overlay);

  const onPointerMove = (event) => {
    const placement = pickPlacement(event);
    if (!placement) {
      hoveredPlacement = null;
      hoverMarker.visible = false;
      return;
    }

    hoveredPlacement = placement;
    hoverMarker.visible = true;
    hoverMarker.material.color.set(getState().activeSwatch);
    hoverMarker.position.copy(placement.highlightCenter);
    hoverMarker.quaternion.setFromUnitVectors(axisZ, placement.normal);
  };

  const onPointerLeave = () => {
    hoveredPlacement = null;
    hoverMarker.visible = false;
  };

  const onPointerDown = (event) => {
    const placement = pickPlacement(event);
    if (!placement) {
      return;
    }

    placeVoxel(placement.placePosition);
  };

  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerleave", onPointerLeave);
  renderer.domElement.addEventListener("pointerdown", onPointerDown);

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

  const animate = () => {
    controls.update();
    renderer.render(scene, camera);
    viewCube.render();
    requestAnimationFrame(animate);
  };

  animate();

  return {
    dispose: () => {
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      resizeObserver.disconnect();
      controls.dispose();
      viewCube.dispose();
      voxelGeometry.dispose();
      hoverMarker.geometry.dispose();
      hoverMarker.material.dispose();
      materialByColor.forEach((material) => material.dispose());
      renderer.dispose();
    },
  };

  function pickPlacement(event) {
    const rect = renderer.domElement.getBoundingClientRect();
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
        .add(normal.clone().multiplyScalar(0.5 + 0.01));
      const placePosition = snapCenter(baseCenter.clone().add(normal));

      if (!isInsideBounds(placePosition)) {
        return null;
      }

      return {
        normal,
        highlightCenter,
        placePosition,
      };
    }

    const hit = raycaster.ray.intersectPlane(gridPlane, hitPoint);
    if (!hit) {
      return null;
    }

    const snappedX = Math.floor(hitPoint.x) + 0.5;
    const snappedZ = Math.floor(hitPoint.z) + 0.5;
    if (
      snappedX < -gridHalf ||
      snappedX > gridHalf ||
      snappedZ < -gridHalf ||
      snappedZ > gridHalf
    ) {
      return null;
    }

    return {
      normal: axisY.clone(),
      highlightCenter: new THREE.Vector3(snappedX, 0.01, snappedZ),
      placePosition: new THREE.Vector3(snappedX, 0.5, snappedZ),
    };
  }

  function placeVoxel(centerPosition) {
    const snappedCenter = snapCenter(centerPosition.clone());
    if (!isInsideBounds(snappedCenter) || snappedCenter.y < 0.5) {
      return;
    }

    const { activeLayer, activeSwatch } = getState();
    const key = toVoxelKey(activeLayer, snappedCenter);
    if (voxelByKey.has(key)) {
      return;
    }

    let layerGroup = layerGroups.get(activeLayer);
    if (!layerGroup) {
      layerGroup = new THREE.Group();
      layerGroups.set(activeLayer, layerGroup);
      voxelRoot.add(layerGroup);
    }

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
    voxel.userData.layer = activeLayer;
    layerGroup.add(voxel);
    voxelByKey.set(key, voxel);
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

  function isInsideBounds(position) {
    return (
      position.x >= -gridHalf &&
      position.x <= gridHalf &&
      position.z >= -gridHalf &&
      position.z <= gridHalf
    );
  }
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
