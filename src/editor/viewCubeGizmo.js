import * as THREE from "three";

export function createViewCubeGizmo({ camera, controls, size = 108 }) {
  const cubeScene = new THREE.Scene();
  const cubeCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 10);
  cubeCamera.position.set(0, 0, 3);

  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [
    new THREE.MeshBasicMaterial({ color: 0xc73e1d }),
    new THREE.MeshBasicMaterial({ color: 0x588157 }),
    new THREE.MeshBasicMaterial({ color: 0x3a86ff }),
    new THREE.MeshBasicMaterial({ color: 0xffbe0b }),
    new THREE.MeshBasicMaterial({ color: 0x8338ec }),
    new THREE.MeshBasicMaterial({ color: 0x2ec4b6 }),
  ]);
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
  element.width = size;
  element.height = size;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  element.addEventListener("pointerdown", (event) => {
    const rect = element.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, cubeCamera);
    const hit = raycaster.intersectObject(cube, false)[0];

    if (!hit) {
      return;
    }

    const normal = hit.face.normal.clone();
    const normalWorld = normal.transformDirection(cube.matrixWorld).normalize();
    animateMainCamera(normalWorld, camera, controls);
  });

  function syncFromMainCamera() {
    cube.quaternion.copy(camera.quaternion).invert();
    cubeRenderer.render(cubeScene, cubeCamera);
  }

  return {
    element,
    render: syncFromMainCamera,
    dispose: () => {
      cube.geometry.dispose();
      cube.material.forEach((material) => material.dispose());
      edges.geometry.dispose();
      edges.material.dispose();
      cubeRenderer.dispose();
    },
  };
}

function animateMainCamera(direction, camera, controls) {
  const startPosition = camera.position.clone();
  const target = controls.target.clone();
  const radius = startPosition.distanceTo(target);

  const desiredPosition = target.clone().add(direction.multiplyScalar(radius));
  const duration = 260;
  const start = performance.now();

  const step = (now) => {
    const elapsed = now - start;
    const t = Math.min(1, elapsed / duration);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    camera.position.lerpVectors(startPosition, desiredPosition, ease);
    camera.lookAt(target);
    controls.update();

    if (t < 1) {
      requestAnimationFrame(step);
    }
  };

  requestAnimationFrame(step);
}
