import * as THREE from "three";

export function createViewCubeGizmo({ camera, controls, size = 108 }) {
  const cubeScene = new THREE.Scene();
  const cubeCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 10);
  cubeCamera.position.set(0, 0, 3.45);

  const faceTextures = [];
  const cubeMaterials = [
    createFaceMaterial(0xc73e1d, "Right", faceTextures),
    createFaceMaterial(0x588157, "Left", faceTextures),
    createFaceMaterial(0x3a86ff, "Top", faceTextures),
    createFaceMaterial(0xffbe0b, "Bottom", faceTextures),
    createFaceMaterial(0x8338ec, "Front", faceTextures),
    createFaceMaterial(0x2ec4b6, "Back", faceTextures),
  ];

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
      for (const texture of faceTextures) {
        texture.dispose();
      }
      edges.geometry.dispose();
      edges.material.dispose();
      cubeRenderer.dispose();
    },
  };
}

function createFaceMaterial(baseColor, label, textureBucket) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;

  const context = canvas.getContext("2d");
  context.fillStyle = `#${baseColor.toString(16).padStart(6, "0")}`;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = "rgba(16, 19, 26, 0.25)";
  context.fillRect(18, 18, canvas.width - 36, canvas.height - 36);

  context.strokeStyle = "rgba(255, 255, 255, 0.52)";
  context.lineWidth = 6;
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

  textureBucket.push(texture);
  return new THREE.MeshBasicMaterial({
    map: texture,
    toneMapped: false,
  });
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
