import * as THREE from "three";

export function createFaceMaterial(baseColor, label, textureBucket) {
  const normalTexture = createFaceTexture(baseColor, label, false);
  const hoverTexture = createFaceTexture(baseColor, label, true);

  textureBucket.push(normalTexture, hoverTexture);

  const material = new THREE.MeshBasicMaterial({
    map: normalTexture,
    toneMapped: false,
    color: 0xffffff,
  });

  let isHovered = false;
  let lockTint = null;

  function sync() {
    material.map = isHovered ? hoverTexture : normalTexture;
    material.color.set(lockTint ?? 0xffffff);
    if (isHovered && lockTint != null) {
      material.color.lerp(new THREE.Color(0xffffff), 0.28);
    }
    material.needsUpdate = true;
  }

  return {
    material,
    setHovered: (nextHovered) => {
      isHovered = Boolean(nextHovered);
      sync();
    },
    setLockTint: (hexColorOrNull) => {
      lockTint = Number.isFinite(hexColorOrNull) ? hexColorOrNull : null;
      sync();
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
