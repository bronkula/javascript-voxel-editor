import * as THREE from "three";

export function rotateByDrag(dx, dy, controls) {
  controls.rotateLeft(dx * 0.01);
  controls.rotateUp(dy * 0.01);
  controls.update();
}

export function translateByDrag(dx, dy, camera, controls) {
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

export function zoomByDrag(dy, camera, controls) {
  const factor = Math.exp(dy * 0.01);
  const offset = camera.position.clone().sub(controls.target);
  const nextLength = THREE.MathUtils.clamp(offset.length() * factor, 3, 170);
  offset.setLength(nextLength);
  camera.position.copy(controls.target).add(offset);
  controls.update();
}

export function nudgeTranslation(normalWorld, camera, controls) {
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

export function nudgeZoom(camera, controls, factor) {
  const offset = camera.position.clone().sub(controls.target);
  const nextLength = THREE.MathUtils.clamp(offset.length() * factor, 3, 170);
  offset.setLength(nextLength);
  const destination = controls.target.clone().add(offset);
  animateCameraAndTarget(camera, controls, destination, controls.target.clone(), 220);
}

export function animateMainCamera(direction, camera, controls) {
  const startPosition = camera.position.clone();
  const target = controls.target.clone();
  const radius = startPosition.distanceTo(target);

  const desiredPosition = target.clone().add(direction.multiplyScalar(radius));
  animateCameraAndTarget(camera, controls, desiredPosition, target, 260);
}

function animateCameraAndTarget(camera, controls, destination, target, duration = 260) {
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
