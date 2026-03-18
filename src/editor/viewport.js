import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createViewCubeGizmo } from "./viewCubeGizmo.js";
import { createViewportOverlayControls } from "../ui/viewportOverlayControls.js";
import { getState } from "../state/editorState.js";

export function createViewport(container) {
  const gridSize = 80;
  const gridHalf = gridSize / 2;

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
  const hoverTile = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xc7b07a,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  hoverTile.rotation.x = -Math.PI / 2;
  hoverTile.position.y = 0.02;
  hoverTile.visible = false;
  scene.add(hoverTile);

  const voxelRoot = new THREE.Group();
  scene.add(voxelRoot);

  const layerGroups = new Map();
  const voxelByKey = new Map();
  const materialByColor = new Map();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const gridPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  let hoveredCell = null;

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
    const cell = pickGridCell(event);
    if (!cell) {
      hoveredCell = null;
      hoverTile.visible = false;
      return;
    }

    hoveredCell = cell;
    hoverTile.visible = true;
    hoverTile.position.x = cell.x;
    hoverTile.position.z = cell.z;
    hoverTile.material.color.set(getState().activeSwatch);
  };

  const onPointerLeave = () => {
    hoveredCell = null;
    hoverTile.visible = false;
  };

  const onPointerDown = (event) => {
    const cell = pickGridCell(event);
    if (!cell) {
      return;
    }

    placeVoxel(cell);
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
      hoverTile.geometry.dispose();
      hoverTile.material.dispose();
      materialByColor.forEach((material) => material.dispose());
      renderer.dispose();
    },
  };

  function pickGridCell(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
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

    return { x: snappedX, z: snappedZ };
  }

  function placeVoxel(cell) {
    const { activeLayer, activeSwatch } = getState();
    const key = `${activeLayer}:${cell.x}:${cell.z}:0`;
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
    voxel.position.set(cell.x, 0.5, cell.z);
    voxel.userData.layer = activeLayer;
    layerGroup.add(voxel);
    voxelByKey.set(key, voxel);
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
