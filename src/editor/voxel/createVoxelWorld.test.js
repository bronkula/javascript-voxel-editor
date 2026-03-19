import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { createVoxelWorld } from "./createVoxelWorld.js";
import { getState, updateState } from "../../state/editorState.js";

function findHoverMarker(scene) {
  let marker = null;
  scene.traverse((node) => {
    if (
      node.isMesh &&
      node.geometry?.type === "PlaneGeometry" &&
      node.material?.opacity === 0.38
    ) {
      marker = node;
    }
  });
  return marker;
}

function expectNear(value, expected, epsilon = 0.02) {
  expect(Math.abs(value - expected)).toBeLessThanOrEqual(epsilon);
}

function nearestHalf(value) {
  return Math.round(value - 0.5) + 0.5;
}

describe("createVoxelWorld draw action", () => {
  test("clicking the base grid commits a 1x1x1 voxel on pointer up", () => {
    const snapshot = structuredClone(getState());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(0, 10, 10);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const domElement = {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 100,
        height: 100,
      }),
      setPointerCapture: () => {},
      hasPointerCapture: () => false,
      releasePointerCapture: () => {},
    };

    updateState({
      activeTool: "draw",
      toolSettings: {
        ...getState().toolSettings,
        draw: { drawSize: 1 },
      },
    });

    const voxelWorld = createVoxelWorld({
      scene,
      camera,
      domElement,
      gridHalf: 40,
      getState,
      setBaseGridVisible: () => {},
    });

    voxelWorld.onPointerDown({
      clientX: 50,
      clientY: 50,
      pointerId: 1,
    });

    expect(voxelWorld.exportVoxelEntries()).toHaveLength(0);

    voxelWorld.onPointerUp({ pointerId: 1 });

    const placed = [];
    scene.traverse((node) => {
      if (
        node.isMesh &&
        node.geometry?.type === "BoxGeometry" &&
        typeof node.userData?.layerId === "string"
      ) {
        placed.push(node);
      }
    });

    expect(placed.length).toBe(1);

    const [voxel] = placed;
    expect(voxel.geometry.parameters.width).toBe(1);
    expect(voxel.geometry.parameters.height).toBe(1);
    expect(voxel.geometry.parameters.depth).toBe(1);

    expect(voxel.position.x).toBe(0.5);
    expect(voxel.position.y).toBe(0.5);
    expect(voxel.position.z).toBe(0.5);

    voxelWorld.dispose();
    updateState(snapshot);
  });

  test("dragging a draw ray across the grid creates 4 voxels", () => {
    const snapshot = structuredClone(getState());

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
    camera.position.set(0, 20, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const domElement = {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 100,
        height: 100,
      }),
      setPointerCapture: () => {},
      hasPointerCapture: () => false,
      releasePointerCapture: () => {},
    };

    updateState({
      activeTool: "draw",
      toolSettings: {
        ...getState().toolSettings,
        draw: { drawSize: 1 },
      },
    });

    const voxelWorld = createVoxelWorld({
      scene,
      camera,
      domElement,
      gridHalf: 40,
      getState,
      setBaseGridVisible: () => {},
    });

    voxelWorld.onPointerDown({
      clientX: 53,
      clientY: 50,
      pointerId: 2,
    });

    voxelWorld.onPointerMove({
      clientX: 68,
      clientY: 50,
      pointerId: 2,
      shiftKey: true,
    });

    voxelWorld.onPointerUp({ pointerId: 2 });

    const entries = voxelWorld
      .exportVoxelEntries()
      .sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z);

    expect(entries).toHaveLength(4);

    const z = entries[0].z;
    expect(entries.every((entry) => entry.y === 0)).toBe(true);
    expect(entries.every((entry) => entry.z === z)).toBe(true);
    expect(entries.map((entry) => entry.x)).toEqual([0, 1, 2, 3]);

    voxelWorld.dispose();
    updateState(snapshot);
  });

  test("drag draw creates the next voxel at the cell edge, not at cell center", () => {
    const snapshot = structuredClone(getState());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(18, 14, 18);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const rect = {
      left: 0,
      top: 0,
      width: 200,
      height: 200,
    };

    const domElement = {
      getBoundingClientRect: () => rect,
      setPointerCapture: () => {},
      hasPointerCapture: () => false,
      releasePointerCapture: () => {},
    };

    const toClient = (worldPoint) => {
      const projected = worldPoint.clone().project(camera);
      return {
        clientX: rect.left + (projected.x + 1) * 0.5 * rect.width,
        clientY: rect.top + (-projected.y + 1) * 0.5 * rect.height,
      };
    };

    updateState({
      activeTool: "draw",
      toolSettings: {
        ...getState().toolSettings,
        draw: { drawSize: 1 },
      },
    });

    const voxelWorld = createVoxelWorld({
      scene,
      camera,
      domElement,
      gridHalf: 40,
      getState,
      setBaseGridVisible: () => {},
    });

    // Start in the first ground cell (x,z in [0,1)).
    const start = toClient(new THREE.Vector3(0.1, 0, 0.1));
    // Move past the square center but still inside the same square.
    const mid = toClient(new THREE.Vector3(0.6, 0, 0.1));
    // Move beyond the square edge into the next cell.
    const edge = toClient(new THREE.Vector3(1.1, 0, 0.1));

    voxelWorld.onPointerDown({
      ...start,
      pointerId: 3,
    });

    voxelWorld.onPointerMove({
      ...mid,
      pointerId: 3,
      shiftKey: false,
    });

    // Draw voxels are staged until pointer up commits the stroke.
    expect(voxelWorld.exportVoxelEntries()).toHaveLength(0);

    voxelWorld.onPointerMove({
      ...edge,
      pointerId: 3,
      shiftKey: false,
    });

    expect(voxelWorld.exportVoxelEntries()).toHaveLength(0);

    voxelWorld.onPointerUp({ pointerId: 3 });

    expect(voxelWorld.exportVoxelEntries()).toHaveLength(2);

    voxelWorld.dispose();
    updateState(snapshot);
  });

  test("pointer move highlights the hovered base cell face", () => {
    const snapshot = structuredClone(getState());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(0, 10, 10);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const domElement = {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 100,
        height: 100,
      }),
      setPointerCapture: () => {},
      hasPointerCapture: () => false,
      releasePointerCapture: () => {},
    };

    updateState({
      activeTool: "draw",
      planeLock: "auto",
    });

    const voxelWorld = createVoxelWorld({
      scene,
      camera,
      domElement,
      gridHalf: 40,
      getState,
      setBaseGridVisible: () => {},
    });

    voxelWorld.onPointerMove({
      clientX: 50,
      clientY: 50,
    });

    const hoverMarker = findHoverMarker(scene);
    expect(hoverMarker).toBeTruthy();
    expect(hoverMarker.visible).toBe(true);
    expectNear(hoverMarker.position.x, 0.5, 0.01);
    expectNear(hoverMarker.position.y, 0.01, 0.01);
    expectNear(hoverMarker.position.z, 0.5, 0.01);

    const markerNormal = new THREE.Vector3(0, 0, 1)
      .applyQuaternion(hoverMarker.quaternion)
      .normalize();
    expectNear(markerNormal.x, 0, 0.01);
    expectNear(markerNormal.y, 1, 0.01);
    expectNear(markerNormal.z, 0, 0.01);

    voxelWorld.dispose();
    updateState(snapshot);
  });

  test("pointer move highlight aligns to locked plane normals and snapped cells", () => {
    const snapshot = structuredClone(getState());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(18, 14, 18);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const rect = {
      left: 0,
      top: 0,
      width: 200,
      height: 200,
    };

    const domElement = {
      getBoundingClientRect: () => rect,
      setPointerCapture: () => {},
      hasPointerCapture: () => false,
      releasePointerCapture: () => {},
    };

    const toClient = (worldPoint) => {
      const projected = worldPoint.clone().project(camera);
      return {
        clientX: rect.left + (projected.x + 1) * 0.5 * rect.width,
        clientY: rect.top + (-projected.y + 1) * 0.5 * rect.height,
      };
    };

    updateState({
      activeTool: "draw",
    });

    const voxelWorld = createVoxelWorld({
      scene,
      camera,
      domElement,
      gridHalf: 40,
      getState,
      setBaseGridVisible: () => {},
    });

    const pointer = toClient(new THREE.Vector3(2.2, 0, 1.8));

    const lockedCases = [
      {
        planeLock: "x",
        expectedNormal: new THREE.Vector3(1, 0, 0),
        axis: "x",
      },
      {
        planeLock: "y",
        expectedNormal: new THREE.Vector3(0, 1, 0),
        axis: "y",
      },
      {
        planeLock: "z",
        expectedNormal: new THREE.Vector3(0, 0, 1),
        axis: "z",
      },
    ];

    for (const lockedCase of lockedCases) {
      updateState({ planeLock: lockedCase.planeLock });

      voxelWorld.onPointerMove(pointer);

      const hoverMarker = findHoverMarker(scene);
      expect(hoverMarker).toBeTruthy();
      expect(hoverMarker.visible).toBe(true);

      const markerNormal = new THREE.Vector3(0, 0, 1)
        .applyQuaternion(hoverMarker.quaternion)
        .normalize();
      expectNear(markerNormal.x, lockedCase.expectedNormal.x, 0.01);
      expectNear(markerNormal.y, lockedCase.expectedNormal.y, 0.01);
      expectNear(markerNormal.z, lockedCase.expectedNormal.z, 0.01);

      const pos = hoverMarker.position;
      if (lockedCase.axis === "x") {
        expectNear(pos.x - nearestHalf(pos.x), 0.01, 0.01);
        expectNear(pos.y, nearestHalf(pos.y), 0.01);
        expectNear(pos.z, nearestHalf(pos.z), 0.01);
      }

      if (lockedCase.axis === "y") {
        expectNear(pos.y - nearestHalf(pos.y), 0.01, 0.01);
        expectNear(pos.x, nearestHalf(pos.x), 0.01);
        expectNear(pos.z, nearestHalf(pos.z), 0.01);
      }

      if (lockedCase.axis === "z") {
        expectNear(pos.z - nearestHalf(pos.z), 0.01, 0.01);
        expectNear(pos.x, nearestHalf(pos.x), 0.01);
        expectNear(pos.y, nearestHalf(pos.y), 0.01);
      }
    }

    voxelWorld.dispose();
    updateState(snapshot);
  });
});
