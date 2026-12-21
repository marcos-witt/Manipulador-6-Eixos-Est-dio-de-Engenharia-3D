import * as THREE from 'three';

export interface RobotMaterialLibrary {
  shellAluminum: THREE.MeshPhysicalMaterial;
  seamDark: THREE.MeshStandardMaterial;
  flangeSteel: THREE.MeshPhysicalMaterial;
  payloadCube: THREE.MeshStandardMaterial;
  floorMaterial: THREE.MeshStandardMaterial;
  contactShadowMaterial: THREE.MeshBasicMaterial;
  workspaceMaterial: THREE.MeshPhysicalMaterial;
  workspaceWireMaterial: THREE.LineBasicMaterial;
  dispose: () => void;
}

/** Deterministic PRNG for procedural textures (zero external files) */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Subtle satin bead-blasted anodized aluminum micro-grain (Apple unibody finish) */
function createAnodizedAluminumTextures(maxAnisotropy: number) {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const rand = mulberry32(4219);

  for (let i = 0; i < size * size; i++) {
    const grain = (rand() + rand()) * 0.5;
    const bVal = Math.round(124 + (grain - 0.5) * 20);
    const rVal = Math.round(74 + (grain - 0.5) * 18); // satin ~0.29 roughness

    const idx = i * 4;
    bImg.data[idx] = bVal;
    bImg.data[idx + 1] = bVal;
    bImg.data[idx + 2] = bVal;
    bImg.data[idx + 3] = 255;

    rImg.data[idx] = rVal;
    rImg.data[idx + 1] = rVal;
    rImg.data[idx + 2] = rVal;
    rImg.data[idx + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  roughnessMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap };
}

function createPayloadCubeTexture(maxAnisotropy: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean matte graphite anodized block
  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, size, size);

  // Hairline inset frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, size - 64, size - 64);

  // Minimal precision center-of-mass reticle
  const c = size / 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 28, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(c - 48, c);
  ctx.lineTo(c - 10, c);
  ctx.moveTo(c + 10, c);
  ctx.lineTo(c + 48, c);
  ctx.moveTo(c, c - 48);
  ctx.lineTo(c, c - 10);
  ctx.moveTo(c, c + 10);
  ctx.lineTo(c, c + 48);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.arc(c, c, 18, 0, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.arc(c, c, 18, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.font = '600 24px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('20 kg', c, size - 68);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText('400 mm', c, size - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStudioFloorTexture(maxAnisotropy: number) {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfd4dc';
  ctx.fillRect(0, 0, size, size);

  const c = size / 2;
  const pxPerMeter = size / 12;

  // Fine 0.5 m grid
  ctx.strokeStyle = 'rgba(20, 23, 28, 0.05)';
  ctx.lineWidth = 1.5;
  for (let m = -6; m <= 6; m += 0.5) {
    const pos = c + m * pxPerMeter;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Major 1 m grid
  ctx.strokeStyle = 'rgba(20, 23, 28, 0.1)';
  ctx.lineWidth = 2;
  for (let m = -6; m <= 6; m += 1) {
    const pos = c + m * pxPerMeter;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Full 360° reach guide rings
  const rings = [
    { r: 1.0, color: 'rgba(20, 23, 28, 0.16)', dash: [] as number[], label: '1,0 m', angle: 0.25 },
    { r: 2.0, color: 'rgba(20, 23, 28, 0.16)', dash: [] as number[], label: '2,0 m', angle: 0.14 },
    { r: 2.5, color: 'rgba(31, 94, 255, 0.34)', dash: [12, 12], label: '2,5 m máx', angle: 0.04 },
  ];

  for (const ring of rings) {
    ctx.save();
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 3;
    ctx.setLineDash(ring.dash);
    ctx.beginPath();
    ctx.arc(c, c, ring.r * pxPerMeter, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const lx = c + Math.cos(ring.angle) * (ring.r * pxPerMeter);
    const ly = c + Math.sin(ring.angle) * (ring.r * pxPerMeter);
    ctx.fillStyle = ring.r === 2.5 ? 'rgba(31, 94, 255, 0.72)' : 'rgba(20, 23, 28, 0.48)';
    ctx.font = '600 20px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(ring.label, lx + 12, ly + 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.16, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(12, 16, 24, 0.58)');
  grad.addColorStop(0.55, 'rgba(12, 16, 24, 0.22)');
  grad.addColorStop(1, 'rgba(12, 16, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createRobotMaterials(maxAnisotropy: number): RobotMaterialLibrary {
  const anodized = createAnodizedAluminumTextures(maxAnisotropy);
  const cubeTex = createPayloadCubeTexture(maxAnisotropy);
  const floorTex = createStudioFloorTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  // Signature Apple-style satin anodized silver aluminum
  const shellAluminum = new THREE.MeshPhysicalMaterial({
    color: 0xd4d8de,
    metalness: 0.78,
    roughness: 0.28,
    bumpMap: anodized.bumpMap,
    bumpScale: 0.0007,
    roughnessMap: anodized.roughnessMap,
    clearcoat: 0.14,
    clearcoatRoughness: 0.44,
    envMapIntensity: 1.15,
  });

  // Ultra-fine dark recessed seam gap between flush cylindrical modules
  const seamDark = new THREE.MeshStandardMaterial({
    color: 0x20242b,
    metalness: 0.42,
    roughness: 0.44,
  });

  // Machined stainless steel flange
  const flangeSteel = new THREE.MeshPhysicalMaterial({
    color: 0xc2c8d1,
    metalness: 0.94,
    roughness: 0.19,
    clearcoat: 0.08,
    envMapIntensity: 1.25,
  });

  const payloadCube = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: cubeTex,
    metalness: 0.34,
    roughness: 0.52,
  });

  const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex,
    metalness: 0.02,
    roughness: 0.84,
  });

  const contactShadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });

  const workspaceMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x1f5eff,
    metalness: 0.0,
    roughness: 0.25,
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const workspaceWireMaterial = new THREE.LineBasicMaterial({
    color: 0x1f5eff,
    transparent: true,
    opacity: 0.3,
  });

  const textures = [anodized.bumpMap, anodized.roughnessMap, cubeTex, floorTex, shadowTex];
  const materials: THREE.Material[] = [
    shellAluminum,
    seamDark,
    flangeSteel,
    payloadCube,
    floorMaterial,
    contactShadowMaterial,
    workspaceMaterial,
    workspaceWireMaterial,
  ];

  return {
    shellAluminum,
    seamDark,
    flangeSteel,
    payloadCube,
    floorMaterial,
    contactShadowMaterial,
    workspaceMaterial,
    workspaceWireMaterial,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
