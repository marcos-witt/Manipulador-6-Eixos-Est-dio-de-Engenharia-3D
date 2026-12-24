import * as THREE from 'three';
import {
  DEFAULT_DESIGN_CONFIG,
  DEG,
  GEOMETRY_SPECS,
  getResolvedDimensions,
  PRESET_POSES,
  type JointAnglesDeg,
  type RobotDesignConfig,
} from './specs';
import type { RobotMaterialLibrary } from './materials';

export interface RobotAssembly {
  root: THREE.Group;
  joints: THREE.Group[]; // [J1, J2, J3, J4, J5, J6]
  flangeGroup: THREE.Group;
  cubeMesh: THREE.Group;
  targetAnchor: THREE.Object3D;
  workspaceGroup: THREE.Group;
  setAnglesDeg: (angles: JointAnglesDeg) => void;
  setAxesVisible: (visible: boolean) => void;
  setWorkspaceVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Project uniform physical meter-scale UVs onto every triangle based on its dominant normal
 * axis, preserving smooth vertex normals. Eliminates missing UVs on custom links and mismatched
 * stretching between CylinderGeometry, ExtrudeGeometry, and tapered square arms.
 */
function applyUniformWorldUVs(
  source: THREE.BufferGeometry,
  tileSizeMeters = 0.22,
): THREE.BufferGeometry {
  if (!source.getAttribute('normal')) {
    source.computeVertexNormals();
  }
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) {
    source.dispose();
  }
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);
    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    n.crossVectors(e1, e2);

    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);

    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      const x = pos.getX(idx);
      const y = pos.getY(idx);
      const z = pos.getZ(idx);
      if (ax >= ay && ax >= az) {
        uvs[idx * 2] = z / tileSizeMeters;
        uvs[idx * 2 + 1] = y / tileSizeMeters;
      } else if (ay >= az) {
        uvs[idx * 2] = x / tileSizeMeters;
        uvs[idx * 2 + 1] = z / tileSizeMeters;
      } else {
        uvs[idx * 2] = x / tileSizeMeters;
        uvs[idx * 2 + 1] = y / tileSizeMeters;
      }
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Tapered 1:1 square link along +Y with cylindrical ends and straight 90° flat mating pads
 * at both joints (pad1 at y=0..pad1, pad2 at y=length-pad2..length) so mating arms sit 100%
 * parallel at 90° without inclined ramp contact.
 */
function stripHiddenCaps(
  source: THREE.BufferGeometry,
  dropPositiveY: boolean,
  dropNegativeY: boolean,
): THREE.BufferGeometry {
  if (!dropPositiveY && !dropNegativeY) return source;
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const keptPos: number[] = [];
  const keptNrm: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const ny = (nrm.getY(i) + nrm.getY(i + 1) + nrm.getY(i + 2)) / 3;
    if (dropPositiveY && ny > 0.99) continue;
    if (dropNegativeY && ny < -0.99) continue;
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      keptPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      keptNrm.push(nrm.getX(idx), nrm.getY(idx), nrm.getZ(idx));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(keptPos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(keptNrm, 3));
  geo.dispose();
  return out;
}

function createSquareTaperedLinkGeometry(
  r1: number,
  r2: number,
  length: number,
  pad1: number,
  pad2: number,
  curveSegments = 28,
): THREE.BufferGeometry {
  const y1 = Math.min(pad1, length * 0.42);
  const y2 = Math.max(y1 + 0.02, length - Math.min(pad2, length * 0.42));

  const positions: number[] = [];
  const indices: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // 1. Three square segments along Y: [0..y1] (r1->r1), [y1..y2] (r1->r2), [y2..length] (r2->r2)
  const segments: Array<[number, number, number, number]> = [
    [0, r1, y1, r1],
    [y1, r1, y2, r2],
    [y2, r2, length, r2],
  ];
  for (const [ya, sa, yb, sb] of segments) {
    // +Z face
    pushQuad([-sa, ya, sa], [sa, ya, sa], [sb, yb, sb], [-sb, yb, sb]);
    // -Z face
    pushQuad([sa, ya, -sa], [-sa, ya, -sa], [-sb, yb, -sb], [sb, yb, -sb]);
    // +X face
    pushQuad([sa, ya, sa], [sa, ya, -sa], [sb, yb, -sb], [sb, yb, sb]);
    // -X face
    pushQuad([-sa, ya, -sa], [-sa, ya, sa], [-sb, yb, sb], [-sb, yb, -sb]);
  }

  // 2. Bottom semicircle cap (center at (0,0), radius r1, depth z ∈ [-r1, +r1])
  const botRimStart = positions.length / 3;
  for (let k = 0; k <= curveSegments; k++) {
    const a = Math.PI + (k / curveSegments) * Math.PI; // π .. 2π
    const px = Math.cos(a) * r1;
    const py = Math.sin(a) * r1;
    positions.push(px, py, r1, px, py, -r1);
  }
  for (let k = 0; k < curveSegments; k++) {
    const i = botRimStart + k * 2;
    indices.push(i, i + 1, i + 3, i, i + 3, i + 2);
  }
  const botFrontCenter = positions.length / 3;
  positions.push(0, 0, r1);
  const botBackCenter = positions.length / 3;
  positions.push(0, 0, -r1);
  const botCapStart = positions.length / 3;
  for (let k = 0; k <= curveSegments; k++) {
    const a = Math.PI + (k / curveSegments) * Math.PI;
    const px = Math.cos(a) * r1;
    const py = Math.sin(a) * r1;
    positions.push(px, py, r1, px, py, -r1);
  }
  for (let k = 0; k < curveSegments; k++) {
    const i = botCapStart + k * 2;
    indices.push(botFrontCenter, i, i + 2);
    indices.push(botBackCenter, i + 3, i + 1);
  }

  // 3. Top semicircle cap (center at (0,length), radius r2, depth z ∈ [-r2, +r2])
  const topRimStart = positions.length / 3;
  for (let k = 0; k <= curveSegments; k++) {
    const a = (k / curveSegments) * Math.PI; // 0 .. π
    const px = Math.cos(a) * r2;
    const py = length + Math.sin(a) * r2;
    positions.push(px, py, r2, px, py, -r2);
  }
  for (let k = 0; k < curveSegments; k++) {
    const i = topRimStart + k * 2;
    indices.push(i, i + 1, i + 3, i, i + 3, i + 2);
  }
  const topFrontCenter = positions.length / 3;
  positions.push(0, length, r2);
  const topBackCenter = positions.length / 3;
  positions.push(0, length, -r2);
  const topCapStart = positions.length / 3;
  for (let k = 0; k <= curveSegments; k++) {
    const a = (k / curveSegments) * Math.PI;
    const px = Math.cos(a) * r2;
    const py = length + Math.sin(a) * r2;
    positions.push(px, py, r2, px, py, -r2);
  }
  for (let k = 0; k < curveSegments; k++) {
    const i = topCapStart + k * 2;
    indices.push(topFrontCenter, i, i + 2);
    indices.push(topBackCenter, i + 3, i + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return applyUniformWorldUVs(geo);
}

/**
 * One-ended stadium (obround) extruded along Z and centered at z = 0,
 * with crisp 90° sharp machined edges (zero bevel).
 * Semicircle around (0, 0) on -X, straight flat walls extending along +X to x = length.
 */
function createOneEndStadiumGeometry(
  r: number,
  length: number,
  depth: number,
  curveSegments = 24,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r, Math.PI * 0.5, Math.PI * 1.5, false);
  shape.lineTo(length, -r);
  shape.lineTo(length, r);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return applyUniformWorldUVs(geo);
}

/**
 * Tapered 1:1 square vertical base column along +Y:
 *  - Flat square bottom (2*rBot × 2*rBot) at y = 0 seated flush on the J1 drum (corners tangent to Ø340 mm)
 *  - Linear 1:1 taper from y = 0 to y = height - padTop (exact tangent to J2 cylinder outer radius)
 *  - Straight flat square pad (2*rTop × 2*rTop) from y = height - padTop to y = height
 *  - Semicircle cap centered at (0, height, 0) with radius rTop (Ø200 mm)
 */
function createTaperedBaseColumnGeometry(
  rBot: number,
  rTop: number,
  height: number,
  padTop: number,
  curveSegments = 28,
): THREE.BufferGeometry {
  const yTaperEnd = Math.max(0.04, height - padTop);
  const positions: number[] = [];
  const indices: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Bottom flat square face omitted — seated 100% flush and invisible on J1 drum

  // Tapered section [0..yTaperEnd] (rBot->rTop) + straight J2 pad [yTaperEnd..height] (rTop->rTop)
  const segments: Array<[number, number, number, number]> = [
    [0, rBot, yTaperEnd, rTop],
    [yTaperEnd, rTop, height, rTop],
  ];
  for (const [ya, sa, yb, sb] of segments) {
    // +Z face
    pushQuad([-sa, ya, sa], [sa, ya, sa], [sb, yb, sb], [-sb, yb, sb]);
    // -Z face
    pushQuad([sa, ya, -sa], [-sa, ya, -sa], [-sb, yb, -sb], [sb, yb, -sb]);
    // +X face
    pushQuad([sa, ya, sa], [sa, ya, -sa], [sb, yb, -sb], [sb, yb, sb]);
    // -X face
    pushQuad([-sa, ya, -sa], [-sa, ya, sa], [-sb, yb, sb], [-sb, yb, -sb]);
  }

  // Top semicircle cap (center at (0, height), radius rTop, depth z ∈ [-rTop, +rTop])
  const rimStart = positions.length / 3;
  for (let k = 0; k <= curveSegments; k++) {
    const a = (k / curveSegments) * Math.PI;
    const px = Math.cos(a) * rTop;
    const py = height + Math.sin(a) * rTop;
    positions.push(px, py, rTop, px, py, -rTop);
  }
  for (let k = 0; k < curveSegments; k++) {
    const i = rimStart + k * 2;
    indices.push(i, i + 1, i + 3, i, i + 3, i + 2);
  }
  const frontCenter = positions.length / 3;
  positions.push(0, height, rTop);
  const backCenter = positions.length / 3;
  positions.push(0, height, -rTop);
  const capStart = positions.length / 3;
  for (let k = 0; k <= curveSegments; k++) {
    const a = (k / curveSegments) * Math.PI;
    const px = Math.cos(a) * rTop;
    const py = height + Math.sin(a) * rTop;
    positions.push(px, py, rTop, px, py, -rTop);
  }
  for (let k = 0; k < curveSegments; k++) {
    const i = capStart + k * 2;
    indices.push(frontCenter, i, i + 2);
    indices.push(backCenter, i + 3, i + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return applyUniformWorldUVs(geo);
}

/** Build a clean RGB engineering coordinate triad helper */
function buildAxisTriad(
  length: number,
  geometriesOut: THREE.BufferGeometry[],
  sharedMats: [THREE.Material, THREE.Material, THREE.Material],
): THREE.Group {
  const g = new THREE.Group();
  const r = Math.max(0.004, length * 0.024);
  const headR = r * 2.5;
  const headL = length * 0.22;
  const shaftL = length - headL;

  const cylGeo = new THREE.CylinderGeometry(r, r, shaftL, 8);
  const coneGeo = new THREE.ConeGeometry(headR, headL, 10);
  geometriesOut.push(cylGeo, coneGeo);

  const specs = [
    { mat: sharedMats[0], rot: [0, 0, -Math.PI / 2] as const }, // X
    { mat: sharedMats[1], rot: [0, 0, 0] as const }, // Y
    { mat: sharedMats[2], rot: [Math.PI / 2, 0, 0] as const }, // Z
  ];

  for (const s of specs) {
    const pivot = new THREE.Group();
    pivot.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
    const shaft = new THREE.Mesh(cylGeo, s.mat);
    shaft.position.y = shaftL * 0.5;
    const head = new THREE.Mesh(coneGeo, s.mat);
    head.position.y = shaftL + headL * 0.5;
    pivot.add(shaft, head);
    g.add(pivot);
  }
  return g;
}

/**
 * True closed 360° reachable workspace envelope dome anchored to the active shoulder height & reach.
 */
function populateWorkspaceEnvelope(
  group: THREE.Group,
  mats: RobotMaterialLibrary,
  config: RobotDesignConfig,
): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];
  const dims = getResolvedDimensions(config);
  const d1 = dims.shoulderHeight;
  const outerR = dims.maxFlangeReachM;

  const profile: THREE.Vector2[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = THREE.MathUtils.lerp(0.01, Math.PI * 0.68, t);
    const r = outerR * Math.sin(theta);
    const y = d1 + outerR * Math.cos(theta);
    if (y >= 0.01) {
      profile.push(new THREE.Vector2(Math.max(0.005, r), y));
    }
  }
  const floorEdgeR = profile[profile.length - 1].x;
  profile.push(new THREE.Vector2(floorEdgeR, 0.01));
  profile.push(new THREE.Vector2(GEOMETRY_SPECS.baseRadius, 0.01));

  const lathe = new THREE.LatheGeometry(profile, 64, 0, Math.PI * 2);
  geos.push(lathe);

  const shell = new THREE.Mesh(lathe, mats.workspaceMaterial);
  shell.renderOrder = 2;
  group.add(shell);

  for (const ring of [
    { y: 0.02, r: floorEdgeR },
    { y: d1, r: outerR },
    { y: d1 + 1.1, r: Math.sqrt(Math.max(0, outerR * outerR - 1.1 * 1.1)) },
    { y: d1 + 1.75, r: Math.sqrt(Math.max(0, outerR * outerR - 1.75 * 1.75)) },
  ]) {
    if (ring.r < 0.15) continue;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    geos.push(lineGeo);
    group.add(new THREE.Line(lineGeo, mats.workspaceWireMaterial));
  }

  for (const azimuth of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const theta = THREE.MathUtils.lerp(0, Math.PI * 0.68, i / 48);
      const r = outerR * Math.sin(theta);
      const y = d1 + outerR * Math.cos(theta);
      if (y < 0.01) break;
      pts.push(new THREE.Vector3(Math.cos(azimuth) * r, y, Math.sin(azimuth) * r));
    }
    const arcGeo = new THREE.BufferGeometry().setFromPoints(pts);
    geos.push(arcGeo);
    group.add(new THREE.Line(arcGeo, mats.workspaceWireMaterial));
  }

  return geos;
}

/**
 * Unified Minimalist 2-1-3 Manipulator (Cylindrical Joints + 1:1 Square Links):
 *  - Base A (87.05 cm) / Base B (42 cm): dual Ø340×44 mm cylinders (2:1 scale of wrist) + tapered 240→200 mm vertical square column
 *  - J2→J3 upper arm (200→160, 1.00 m) & J3→J4 forearm (160→120, 1.00 m) & J4→J5 bridge (120×120): sharp 90° edges, tangent tapers
 *  - Wrist: 120×120 mm stadium block ending in dual Ø170×22 mm anodized aluminum cylinders (0.50 mm gap, H/D = 12.94%)
 */
export function buildIndustrialRobot(
  mats: RobotMaterialLibrary,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): RobotAssembly {
  const root = new THREE.Group();
  root.name = 'robot-6-axis-root';

  const geometriesOut: THREE.BufferGeometry[] = [];
  const extraMaterialsOut: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesOut.push(g);
    return g;
  };

  const dims = getResolvedDimensions(config);
  const rBase = dims.baseRadius;
  const hBase = dims.baseThickness;
  const rJ1 = dims.j1DrumRadius;
  const j1DrumH = dims.j1DrumHeight;
  const rColBot = dims.columnBaseRadius;
  const padMargin = GEOMETRY_SPECS.jointPadMargin;

  const rJ2 = dims.shoulderDrumRadius;
  const rJ3 = dims.elbowDrumRadius;
  const rJ5 = dims.wristDrumRadius;
  const rFlange = dims.flangeRadius;

  const foreDrumW = dims.forearmDrumWidth;
  const wristDrumW = dims.wristDrumWidth;

  const gap = GEOMETRY_SPECS.jointSeamGap; // exact 0.50 mm
  const armOffsetZ = dims.armOffsetZ;
  const forearmOffsetZ = dims.forearmOffsetZ;
  const wristOffsetZ = dims.wristOffsetZ;
  const d5x = dims.wristJ4ToJ5X;
  const d5y = dims.wristJ4ToJ5Y;
  const d5z = dims.j4StepZ;

  const sharedAxisMats: [THREE.Material, THREE.Material, THREE.Material] = [
    new THREE.MeshBasicMaterial({ color: 0xd93025, depthTest: true }),
    new THREE.MeshBasicMaterial({ color: 0x188038, depthTest: true }),
    new THREE.MeshBasicMaterial({ color: 0x1a73e8, depthTest: true }),
  ];
  extraMaterialsOut.push(...sharedAxisMats);

  const addCyl = (
    parent: THREE.Object3D,
    r: number,
    len: number,
    mat: THREE.Material,
    segs = 40,
    cast = true,
    dropPosYCap = false,
    dropNegYCap = false,
  ): THREE.Mesh => {
    const baseGeo = new THREE.CylinderGeometry(r, r, len, segs);
    const trimmedGeo = stripHiddenCaps(baseGeo, dropPosYCap, dropNegYCap);
    const geo = trackGeo(
      mat === mats.shellAluminum ? applyUniformWorldUVs(trimmedGeo) : trimmedGeo,
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // FIXED BASE — Clean Ø340 × 44 mm (concealed Ø560 / PCD Ø480 sub-plate)
  // =========================================================================
  const baseGroup = new THREE.Group();
  baseGroup.name = 'base-fixed';
  root.add(baseGroup);

  const baseDisc = addCyl(baseGroup, rBase, hBase, mats.shellAluminum, 64, true, false, true);
  baseDisc.position.y = hBase * 0.5;

  // =========================================================================
  // J1 GROUP — Rotating J1 drum + tapered square column
  // =========================================================================
  const j1Group = new THREE.Group();
  j1Group.name = 'joint-j1';
  root.add(j1Group);

  const j1Axis = buildAxisTriad(0.45, geometriesOut, sharedAxisMats);
  j1Axis.position.set(0, 0.02, 0);
  j1Group.add(j1Axis);

  const j1Drum = addCyl(j1Group, rJ1, j1DrumH, mats.shellAluminum, 64);
  j1Drum.position.y = hBase + gap + j1DrumH * 0.5;

  const colGeo = trackGeo(
    createTaperedBaseColumnGeometry(
      rColBot,
      rJ2,
      Math.max(0.08, dims.columnHeight),
      rJ2 + padMargin,
      28,
    ),
  );
  const j1Column = new THREE.Mesh(colGeo, mats.shellAluminum);
  j1Column.castShadow = true;
  j1Column.receiveShadow = true;
  j1Column.position.set(0, dims.columnBotY, 0);
  j1Group.add(j1Column);

  // =========================================================================
  // J2 GROUP — Single tapered 1:1 square link (200×200 → 160×160 mm)
  // =========================================================================
  const j2Group = new THREE.Group();
  j2Group.name = 'joint-j2';
  j2Group.position.set(0, dims.shoulderHeight, 0);
  j1Group.add(j2Group);

  const j2Axis = buildAxisTriad(0.38, geometriesOut, sharedAxisMats);
  j2Group.add(j2Axis);

  const upperStadiumGeo = trackGeo(
    createSquareTaperedLinkGeometry(
      rJ2,
      rJ3,
      GEOMETRY_SPECS.upperArmLength,
      rJ2 + padMargin,
      rJ3 + padMargin,
      28,
    ),
  );
  const upperStadium = new THREE.Mesh(upperStadiumGeo, mats.shellAluminum);
  upperStadium.castShadow = true;
  upperStadium.receiveShadow = true;
  upperStadium.position.set(0, 0, armOffsetZ);
  j2Group.add(upperStadium);

  // =========================================================================
  // J3 GROUP — Tapered 1:1 square forearm with flat 90° joint pads
  // =========================================================================
  const j3Group = new THREE.Group();
  j3Group.name = 'joint-j3';
  j3Group.position.set(0, GEOMETRY_SPECS.upperArmLength, 0);
  j2Group.add(j3Group);

  const j3Axis = buildAxisTriad(0.32, geometriesOut, sharedAxisMats);
  j3Group.add(j3Axis);

  const forearmStadiumGeo = trackGeo(
    createSquareTaperedLinkGeometry(
      rJ3,
      rJ5,
      GEOMETRY_SPECS.forearmLength,
      rJ3 + padMargin,
      rJ5 + padMargin,
      28,
    ),
  );
  const forearmStadium = new THREE.Mesh(forearmStadiumGeo, mats.shellAluminum);
  forearmStadium.castShadow = true;
  forearmStadium.receiveShadow = true;
  forearmStadium.rotation.z = -Math.PI / 2;
  forearmStadium.position.set(0, 0, forearmOffsetZ);
  j3Group.add(forearmStadium);

  // =========================================================================
  // J4 GROUP — Bridge + L-step cross-bar closed to 0.50 mm clearance (Z = 0)
  // =========================================================================
  const j4Group = new THREE.Group();
  j4Group.name = 'joint-j4';
  j4Group.position.set(GEOMETRY_SPECS.forearmLength, 0, wristOffsetZ);
  j3Group.add(j4Group);

  const j4Axis = buildAxisTriad(0.26, geometriesOut, sharedAxisMats);
  j4Group.add(j4Axis);

  const j4StadiumGeo = trackGeo(
    createOneEndStadiumGeometry(rJ5 - 0.0002, d5x, foreDrumW, 24),
  );
  const j4StadiumBridge = new THREE.Mesh(j4StadiumGeo, mats.shellAluminum);
  j4StadiumBridge.castShadow = true;
  j4StadiumBridge.receiveShadow = true;
  j4Group.add(j4StadiumBridge);

  // Crisp L-step cross-bar at x = d5x (0.1205 m) — exact 0.50 mm gap to forearm nose (+0.060 m)
  const stepLen = Math.abs(d5z);
  const stepGeo = trackGeo(
    applyUniformWorldUVs(new THREE.BoxGeometry(wristDrumW, wristDrumW - 0.0004, stepLen)),
  );
  const stepBar = new THREE.Mesh(stepGeo, mats.shellAluminum);
  stepBar.position.set(d5x, 0, d5z * 0.5);
  stepBar.castShadow = true;
  stepBar.receiveShadow = true;
  j4Group.add(stepBar);

  const j4OuterCap = addCyl(j4Group, rJ5, wristDrumW, mats.shellAluminum, 32);
  j4OuterCap.position.set(d5x, 0, 0);

  const j5FixedCap = addCyl(j4Group, rJ5, wristDrumW, mats.shellAluminum, 36);
  j5FixedCap.position.set(d5x, 0, d5z);

  // =========================================================================
  // J5 GROUP — Rotating stadium block + adapter cylinder
  // =========================================================================
  const j5Group = new THREE.Group();
  j5Group.name = 'joint-j5';
  j5Group.position.set(d5x, d5y, d5z);
  j4Group.add(j5Group);

  const j5Axis = buildAxisTriad(0.24, geometriesOut, sharedAxisMats);
  j5Group.add(j5Axis);

  const flangeThickness = dims.flangeThickness;
  const flangeSeamX = dims.wristToFlange - flangeThickness - gap;
  const j5CylStart = flangeSeamX - flangeThickness;

  const j5StadiumGeo = trackGeo(
    createOneEndStadiumGeometry(rJ5, j5CylStart, wristDrumW, 24),
  );
  const j5Stadium = new THREE.Mesh(j5StadiumGeo, mats.shellAluminum);
  j5Stadium.castShadow = true;
  j5Stadium.receiveShadow = true;
  j5Stadium.rotation.x = Math.PI / 2;
  j5Group.add(j5Stadium);

  const j5AdapterCyl = addCyl(j5Group, rFlange, flangeThickness, mats.shellAluminum, 48);
  j5AdapterCyl.rotation.z = -Math.PI / 2;
  j5AdapterCyl.position.x = j5CylStart + flangeThickness * 0.5;

  // =========================================================================
  // J6 GROUP — 0.50 mm gap + anodized flange disc flush against screen back
  // =========================================================================
  const j6Group = new THREE.Group();
  j6Group.name = 'joint-j6';
  j5Group.add(j6Group);

  const flangeGroup = new THREE.Group();
  flangeGroup.position.x = dims.wristToFlange;
  j6Group.add(flangeGroup);

  const flangeMesh = addCyl(
    flangeGroup,
    rFlange,
    flangeThickness,
    mats.shellAluminum,
    48,
    true,
    true,
    false,
  );
  flangeMesh.rotation.z = -Math.PI / 2;
  flangeMesh.position.x = -flangeThickness * 0.5;
  flangeGroup.add(flangeMesh);

  // =========================================================================
  // IMAX 70mm SCREEN (1.43:1 · 5.005 × 3.50 × 0.008 m) — Clean minimalist backing at Z = 0
  // =========================================================================
  const cubeGroup = new THREE.Group();
  cubeGroup.name = 'payload-imax-screen';
  const scT = dims.screenThickness;
  const scH = dims.screenHeight;
  const scW = dims.screenWidth;
  cubeGroup.position.set(scT * 0.5, 0, 0);

  const screenGeo = trackGeo(new THREE.BoxGeometry(scT, scH, scW));
  const screenMesh = new THREE.Mesh(screenGeo, [
    mats.screenFront,
    mats.screenBack,
    mats.screenEdge,
    mats.screenEdge,
    mats.screenEdge,
    mats.screenEdge,
  ]);
  screenMesh.castShadow = true;
  screenMesh.receiveShadow = true;
  cubeGroup.add(screenMesh);

  const tcpAxis = buildAxisTriad(0.6, geometriesOut, sharedAxisMats);
  cubeGroup.add(tcpAxis);

  flangeGroup.add(cubeGroup);

  const targetAnchor = new THREE.Object3D();
  targetAnchor.name = 'ik-target-anchor';
  cubeGroup.add(targetAnchor);

  const axisTriads = [j1Axis, j2Axis, j3Axis, j4Axis, j5Axis, tcpAxis];
  axisTriads.forEach((a) => (a.visible = false));

  const workspaceGroup = new THREE.Group();
  workspaceGroup.visible = false;
  const workspaceGeos = populateWorkspaceEnvelope(workspaceGroup, mats, config);
  root.add(workspaceGroup);

  const setAnglesDeg = (angles: JointAnglesDeg) => {
    j1Group.rotation.y = angles[0] * DEG;
    j2Group.rotation.z = -angles[1] * DEG;
    j3Group.rotation.z = -angles[2] * DEG;
    j4Group.rotation.z = -angles[3] * DEG;
    j5Group.rotation.y = angles[4] * DEG;
    j6Group.rotation.x = angles[5] * DEG;
  };

  const setAxesVisible = (visible: boolean) => {
    axisTriads.forEach((a) => (a.visible = visible));
  };

  const setWorkspaceVisible = (visible: boolean) => {
    workspaceGroup.visible = visible;
  };

  setAnglesDeg([...PRESET_POSES[0].anglesDeg] as JointAnglesDeg);

  return {
    root,
    joints: [j1Group, j2Group, j3Group, j4Group, j5Group, j6Group],
    flangeGroup,
    cubeMesh: cubeGroup,
    targetAnchor,
    workspaceGroup,
    setAnglesDeg,
    setAxesVisible,
    setWorkspaceVisible,
    dispose: () => {
      workspaceGeos.forEach((g) => g.dispose());
      geometriesOut.forEach((g) => g.dispose());
      extraMaterialsOut.forEach((m) => m.dispose());
    },
  };
}
