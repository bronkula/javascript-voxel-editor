import * as THREE from "three";
import { describe, expect, test, vi } from "vitest";
import { rotateByDrag, translateByDrag, zoomByDrag } from "./cameraActions.js";

describe("cameraActions", () => {
  test("rotateByDrag forwards scaled deltas to controls", () => {
    const controls = {
      rotateLeft: vi.fn(),
      rotateUp: vi.fn(),
      update: vi.fn(),
    };

    rotateByDrag(10, -5, controls);

    expect(controls.rotateLeft).toHaveBeenCalledWith(0.1);
    expect(controls.rotateUp).toHaveBeenCalledWith(-0.05);
    expect(controls.update).toHaveBeenCalled();
  });

  test("translateByDrag moves camera and target together", () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(10, 10, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const controls = {
      target: new THREE.Vector3(0, 0, 0),
      update: vi.fn(),
    };

    const beforeOffset = camera.position.clone().sub(controls.target);
    translateByDrag(8, -6, camera, controls);
    const afterOffset = camera.position.clone().sub(controls.target);

    expect(beforeOffset.distanceTo(afterOffset)).toBeLessThan(1e-10);
    expect(controls.update).toHaveBeenCalled();
  });

  test("zoomByDrag adjusts camera distance from target", () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 10, 10);
    const controls = {
      target: new THREE.Vector3(0, 0, 0),
      update: vi.fn(),
    };

    const distanceBefore = camera.position.distanceTo(controls.target);
    zoomByDrag(-20, camera, controls);
    const distanceAfter = camera.position.distanceTo(controls.target);

    expect(distanceAfter).toBeLessThan(distanceBefore);
    expect(controls.update).toHaveBeenCalled();
  });
});
