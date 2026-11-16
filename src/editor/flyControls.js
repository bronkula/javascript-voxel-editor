import * as THREE from "three";

const MOVE_SPEED = 8;
const LOOK_SENSITIVITY = 0.0022;
const PITCH_LIMIT = Math.PI / 2 - 0.01;

const KEY_BINDINGS = {
    KeyW: "forward",
    KeyS: "backward",
    KeyA: "left",
    KeyD: "right",
    Space: "up",
    ControlLeft: "down",
    ControlRight: "down",
};

/**
 * Returns a unit world-space direction (or zero) for the held movement keys,
 * using the YXZ yaw/pitch convention of a camera looking down -Z.
 */
export function computeFlyDirection(held, yaw, pitch) {
    const forwardAmount = axisInput(held.forward, held.backward);
    const rightAmount = axisInput(held.right, held.left);
    const upAmount = axisInput(held.up, held.down);

    const cosPitch = Math.cos(pitch);
    const x =
        -Math.sin(yaw) * cosPitch * forwardAmount + Math.cos(yaw) * rightAmount;
    const y = Math.sin(pitch) * forwardAmount + upAmount;
    const z =
        -Math.cos(yaw) * cosPitch * forwardAmount - Math.sin(yaw) * rightAmount;

    const length = Math.hypot(x, y, z);
    if (length === 0) {
        return { x: 0, y: 0, z: 0 };
    }
    return { x: x / length, y: y / length, z: z / length };
}

export function clampPitch(pitch) {
    return Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
}

export function createFlyControls({ camera, domElement, onEnabledChange }) {
    const held = {};
    const euler = new THREE.Euler(0, 0, 0, "YXZ");
    let yaw = 0;
    let pitch = 0;
    let enabled = false;

    const onKeyDown = (event) => {
        const action = KEY_BINDINGS[event.code];
        if (!enabled || !action || isEditableTarget(event.target)) {
            return;
        }

        held[action] = true;
        event.preventDefault();
        event.stopImmediatePropagation();
    };

    const onKeyUp = (event) => {
        const action = KEY_BINDINGS[event.code];
        if (!action) {
            return;
        }

        held[action] = false;
        if (enabled) {
            event.preventDefault();
        }
    };

    const onMouseMove = (event) => {
        if (!enabled || document.pointerLockElement !== domElement) {
            return;
        }

        yaw -= event.movementX * LOOK_SENSITIVITY;
        pitch = clampPitch(pitch - event.movementY * LOOK_SENSITIVITY);
        applyOrientation();
    };

    const onCanvasClick = () => {
        if (enabled && document.pointerLockElement !== domElement) {
            domElement.requestPointerLock?.();
        }
    };

    let hadPointerLock = false;
    const onPointerLockChange = () => {
        const isLocked = document.pointerLockElement === domElement;
        // Esc releases pointer lock; treat that as leaving fly mode.
        if (enabled && hadPointerLock && !isLocked) {
            disable();
        }
        hadPointerLock = isLocked;
    };

    const clearHeld = () => {
        for (const key of Object.keys(held)) {
            held[key] = false;
        }
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", clearHeld);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    domElement.addEventListener("click", onCanvasClick);

    function applyOrientation() {
        euler.set(pitch, yaw, 0, "YXZ");
        camera.quaternion.setFromEuler(euler);
    }

    function enable() {
        if (enabled) {
            return;
        }

        euler.setFromQuaternion(camera.quaternion, "YXZ");
        yaw = euler.y;
        pitch = clampPitch(euler.x);
        applyOrientation();
        enabled = true;
        clearHeld();
        document.activeElement?.blur?.();
        domElement.requestPointerLock?.();
        onEnabledChange?.(true);
    }

    function disable() {
        if (!enabled) {
            return;
        }

        enabled = false;
        clearHeld();
        if (document.pointerLockElement === domElement) {
            document.exitPointerLock();
        }
        onEnabledChange?.(false);
    }

    function update(deltaSeconds) {
        if (!enabled) {
            return;
        }

        const direction = computeFlyDirection(held, yaw, pitch);
        const distance = MOVE_SPEED * deltaSeconds;
        camera.position.x += direction.x * distance;
        camera.position.y += direction.y * distance;
        camera.position.z += direction.z * distance;
    }

    return {
        enable,
        disable,
        toggle: () => (enabled ? disable() : enable()),
        isEnabled: () => enabled,
        update,
        dispose: () => {
            disable();
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("keyup", onKeyUp, true);
            window.removeEventListener("blur", clearHeld);
            document.removeEventListener("mousemove", onMouseMove);
            document.removeEventListener(
                "pointerlockchange",
                onPointerLockChange,
            );
            domElement.removeEventListener("click", onCanvasClick);
        },
    };
}

function axisInput(positive, negative) {
    return (positive ? 1 : 0) - (negative ? 1 : 0);
}

function isEditableTarget(target) {
    if (!(target instanceof HTMLElement)) {
        return false;
    }

    const tag = target.tagName;
    return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
    );
}
