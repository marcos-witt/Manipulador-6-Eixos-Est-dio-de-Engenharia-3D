import * as THREE from 'three';

export interface RobotMaterialLibrary {
  shellAluminum: THREE.MeshPhysicalMaterial;
  screenFront: THREE.MeshStandardMaterial;
  screenBack: THREE.MeshStandardMaterial;
  screenEdge: THREE.MeshStandardMaterial;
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
    const bVal = Math.round(128 + (grain - 0.5) * 14);
    const rVal = Math.round(86 + (grain - 0.5) * 12); // direct satin ~0.34 roughness (material.roughness = 1.0)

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
  bumpMap.repeat.set(1, 1);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 1);
  roughnessMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap };
}

function createScreenFrontTexture(maxAnisotropy: number) {
  // Exact 1.43:1 pixel aspect ratio (1430 × 1000) so text and reticles never stretch
  const w = 1430;
  const h = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte cinema screen canvas
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.1, w * 0.5, h * 0.5, w * 0.65);
  bg.addColorStop(0, '#181c24');
  bg.addColorStop(1, '#0e1116');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Outer machined bezel margin (dark hairline frame)
  const bezel = 26;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bezel, bezel, w - bezel * 2, h - bezel * 2);

  // Rule-of-thirds subtle calibration grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1.5;
  for (const frac of [1 / 3, 2 / 3]) {
    ctx.beginPath();
    ctx.moveTo(w * frac, bezel);
    ctx.lineTo(w * frac, h - bezel);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(bezel, h * frac);
    ctx.lineTo(w - bezel, h * frac);
    ctx.stroke();
  }

  // Corner L-ticks (film aperture marks)
  const pad = 54;
  const tick = 38;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 2.5;
  const corners: Array<[number, number, number, number]> = [
    [pad, pad, 1, 1],
    [w - pad, pad, -1, 1],
    [pad, h - pad, 1, -1],
    [w - pad, h - pad, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * tick, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * tick);
    ctx.stroke();
  }

  // Delicate center optical reticle
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 68, cy);
  ctx.lineTo(cx - 16, cy);
  ctx.moveTo(cx + 16, cy);
  ctx.lineTo(cx + 68, cy);
  ctx.moveTo(cx, cy - 68);
  ctx.lineTo(cx, cy - 16);
  ctx.moveTo(cx, cy + 16);
  ctx.lineTo(cx, cy + 68);
  ctx.stroke();

  // Crisp understated cinema specification typography
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 44px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('IMAX 70mm · 1,43 : 1', cx, cy + 106);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = '500 26px "IBM Plex Mono", monospace';
  ctx.fillText('5,005 × 3,500 m  ·  17,52 m²  ·  20 kg', cx, cy + 150);

  // Dimension ticks along top & left edges
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText('5,005 m', cx, bezel + 36);
  ctx.save();
  ctx.translate(bezel + 36, cy);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('3,500 m', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createScreenBackTexture(maxAnisotropy: number) {
  const w = 1430;
  const h = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f232b';
  ctx.fillRect(0, 0, w, h);

  // Structural stiffening rib grid on rear backing plate
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
  ctx.lineWidth = 3;
  for (let i = 1; i < 6; i++) {
    const x = (w / 6) * i;
    ctx.beginPath();
    ctx.moveTo(x, 28);
    ctx.lineTo(x, h - 28);
    ctx.stroke();
  }
  for (let j = 1; j < 4; j++) {
    const y = (h / 4) * j;
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(w - 28, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Center mounting hub ring corresponding to J6 Ø170 mm flange
  const cx = w * 0.5;
  const cy = h * 0.5;
  const hubPx = (0.17 / 3.5) * h; // exact scale Ø170 mm
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, hubPx * 1.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, hubPx * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FIXAÇÃO CENTRAL J6 · Ø170 mm', cx, cy + hubPx * 2.1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText('5,005 × 3,50 m · IMAX 1,43:1 · 20 kg', cx, h - 52);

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
  const screenFrontTex = createScreenFrontTexture(maxAnisotropy);
  const screenBackTex = createScreenBackTexture(maxAnisotropy);
  const floorTex = createStudioFloorTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  // Unified satin anodized silver aluminum — identical micro-grain across every link & drum
  // roughness=1.0 so roughnessMap (~0.34) controls the exact physical roughness without double-multiplying
  const shellAluminum = new THREE.MeshPhysicalMaterial({
    color: 0xd6dae0,
    metalness: 0.72,
    roughness: 1.0,
    bumpMap: anodized.bumpMap,
    bumpScale: 0.00028,
    roughnessMap: anodized.roughnessMap,
    clearcoat: 0.06,
    clearcoatRoughness: 0.48,
    envMapIntensity: 1.05,
  });

  const screenFront = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: screenFrontTex,
    metalness: 0.08,
    roughness: 0.78,
  });

  const screenBack = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: screenBackTex,
    metalness: 0.38,
    roughness: 0.5,
  });

  const screenEdge = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    metalness: 0.48,
    roughness: 0.4,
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

  const textures = [
    anodized.bumpMap,
    anodized.roughnessMap,
    screenFrontTex,
    screenBackTex,
    floorTex,
    shadowTex,
  ];
  const materials: THREE.Material[] = [
    shellAluminum,
    screenFront,
    screenBack,
    screenEdge,
    floorMaterial,
    contactShadowMaterial,
    workspaceMaterial,
    workspaceWireMaterial,
  ];

  return {
    shellAluminum,
    screenFront,
    screenBack,
    screenEdge,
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
