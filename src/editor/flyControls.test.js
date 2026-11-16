import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { clampPitch, computeFlyDirection } from "./flyControls.js";

function cameraVectors(yaw, pitch) {
    const camera = new THREE.PerspectiveCamera();
    camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
        camera.quaternion,
    );
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    return { forward, right };
}

function expectVector(actual, expected) {
    expect(actual.x).toBeCloseTo(expected.x, 6);
    expect(actual.y).toBeCloseTo(expected.y, 6);
    expect(actual.z).toBeCloseTo(expected.z, 6);
}

describe("computeFlyDirection", () => {
    test("no keys held yields no movement", () => {
        expectVector(computeFlyDirection({}, 0.4, 0.2), { x: 0, y: 0, z: 0 });
    });

    test("forward follows the camera view direction including pitch", () => {
        const yaw = 0.7;
        const pitch = -0.3;
        const { forward } = cameraVectors(yaw, pitch);
        expectVector(
            computeFlyDirection({ forward: true }, yaw, pitch),
            forward,
        );
        expectVector(
            computeFlyDirection({ backward: true }, yaw, pitch),
            forward.clone().negate(),
        );
    });

    test("strafing follows the camera right vector and stays level", () => {
        const yaw = -1.2;
        const pitch = 0.5;
        const { right } = cameraVectors(yaw, pitch);
        const result = computeFlyDirection({ right: true }, yaw, pitch);
        expectVector(result, right);
        expect(result.y).toBeCloseTo(0, 6);
        expectVector(
            computeFlyDirection({ left: true }, yaw, pitch),
            right.clone().negate(),
        );
    });

    test("up and down move along world Y regardless of orientation", () => {
        expectVector(computeFlyDirection({ up: true }, 2, 0.8), {
            x: 0,
            y: 1,
            z: 0,
        });
        expectVector(computeFlyDirection({ down: true }, 2, 0.8), {
            x: 0,
            y: -1,
            z: 0,
        });
    });

    test("combined input is normalized and opposing keys cancel", () => {
        const result = computeFlyDirection(
            { forward: true, right: true, up: true },
            0,
            0,
        );
        expect(Math.hypot(result.x, result.y, result.z)).toBeCloseTo(1, 6);
        expectVector(
            computeFlyDirection({ forward: true, backward: true }, 0, 0),
            { x: 0, y: 0, z: 0 },
        );
    });
});

describe("clampPitch", () => {
    test("prevents looking past straight up or down", () => {
        expect(clampPitch(3)).toBeLessThan(Math.PI / 2);
        expect(clampPitch(-3)).toBeGreaterThan(-Math.PI / 2);
        expect(clampPitch(0.25)).toBe(0.25);
    });
});
