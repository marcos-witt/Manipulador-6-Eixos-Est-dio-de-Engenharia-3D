import * as THREE from 'three';
import {
  DEFAULT_DESIGN_CONFIG,
  DEG,
  GEOMETRY_SPECS,
  getResolvedDimensions,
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
 * Tapered 1:1 square link along +Y with cylindrical ends and straight 90° flat mating pads
 * at both joints (pad1 at y=0..pad1, pad2 at y=length-pad2..length) so mating arms sit 100%
 * parallel at 90° without inclined ramp contact.
 */
function createSquareTaperedLinkGeometry(
  r1: number,
  r2: number,
  length: number,
  pad1: number,
  pad2: number,
  curveSegments = 56,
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
  return geo;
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
  curveSegments = 48,
): THREE.ExtrudeGeometry {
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
  return geo;
}

/** Build a clean RGB engineering coordinate triad helper */
function buildAxisTriad(
  length: number,
  geometriesOut: THREE.BufferGeometry[],
  materialsOut: THREE.Material[],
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
    { color: 0xd93025, rot: [0, 0, -Math.PI / 2] as const }, // X
    { color: 0x188038, rot: [0, 0, 0] as const }, // Y
    { color: 0x1a73e8, rot: [Math.PI / 2, 0, 0] as const }, // Z
  ];

  for (const s of specs) {
    const mat = new THREE.MeshBasicMaterial({ color: s.color, depthTest: true });
    materialsOut.push(mat);
    const pivot = new THREE.Group();
    pivot.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
    const shaft = new THREE.Mesh(cylGeo, mat);
    shaft.position.y = shaftL * 0.5;
    const head = new THREE.Mesh(coneGeo, mat);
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
 * Unified Minimalist 2-1-3 Manipulator (Cylindrical Joints + Flat-Sided Stadium Bars):
 *  - Base A (80 cm) / Base B (42 cm): slim floor ring + rotating Ø210 mm J1 drum + flat-sided 210×160 mm vertical stadium link up to J2
 *  - J2→J3 upper arm & J3→J4 forearm & J4→J5 bridge: flat-sided stadium bars
 *  - Wrist A (flat-sided 116×116 mm bar + thin 14 mm steel disc) / Wrist B (direct flush 14 mm steel disc into J5 drum)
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
  const rBase = GEOMETRY_SPECS.baseRadius; // 0.180 m (Ø360 mm)
  const hBase = GEOMETRY_SPECS.baseThickness; // 0.022 m
  const rJ1 = GEOMETRY_SPECS.j1DrumRadius; // 0.1415 m (Ø283.0 mm — tangent to the 4 corners of 200×200 mm square column)
  const j1DrumH = GEOMETRY_SPECS.j1DrumHeight; // 0.086 m
  const padMargin = GEOMETRY_SPECS.jointPadMargin; // 0.015 m flat 90° pad past cylinder radius

  const rJ2 = GEOMETRY_SPECS.shoulderDrumRadius; // 0.100 m (Ø200 mm)
  const rJ3 = GEOMETRY_SPECS.elbowDrumRadius; // 0.080 m (Ø160 mm)
  const rJ5 = GEOMETRY_SPECS.wristDrumRadius; // 0.060 m (Ø120 mm)
  const rFlange = GEOMETRY_SPECS.flangeRadius; // 0.050 m (Ø100 mm)

  const colDrumW = GEOMETRY_SPECS.columnDrumWidth; // 0.200 m (200×200 mm 1:1 square)
  const foreDrumW = GEOMETRY_SPECS.forearmDrumWidth; // 0.120 m (120×120 mm 1:1 square)
  const wristDrumW = GEOMETRY_SPECS.wristDrumWidth; // 0.120 m (Ø120×120 mm)

  const gap = GEOMETRY_SPECS.jointSeamGap; // 0.004 m
  const armOffsetZ = GEOMETRY_SPECS.armOffsetZ; // +0.204 m
  const forearmOffsetZ = GEOMETRY_SPECS.forearmOffsetZ; // +0.040 m
  const wristOffsetZ = GEOMETRY_SPECS.wristOffsetZ; // +0.164 m
  const d5x = GEOMETRY_SPECS.wristJ4ToJ5X; // +0.14 m
  const d5y = GEOMETRY_SPECS.wristJ4ToJ5Y; // -0.12 m

  const addCyl = (
    parent: THREE.Object3D,
    r: number,
    len: number,
    mat: THREE.Material,
    segs = 64,
    cast = true,
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.CylinderGeometry(r, r, len, segs));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // FIXED BASE — Crisp 90° floor ring Ø360 × 22 mm (zero bevel)
  // =========================================================================
  const baseGroup = new THREE.Group();
  baseGroup.name = 'base-fixed';
  root.add(baseGroup);

  const baseDisc = addCyl(baseGroup, rBase, hBase, mats.shellAluminum, 96);
  baseDisc.position.y = hBase * 0.5;

  const j1Seam = addCyl(baseGroup, rJ1 - 0.003, gap, mats.seamDark, 96, false);
  j1Seam.position.y = hBase + gap * 0.5;

  // =========================================================================
  // J1 GROUP — Ø283×86 mm J1 drum touching the 4 tips of 200×200 mm square column
  // =========================================================================
  const j1Group = new THREE.Group();
  j1Group.name = 'joint-j1';
  root.add(j1Group);

  const j1Axis = buildAxisTriad(0.45, geometriesOut, extraMaterialsOut);
  j1Axis.position.set(0, 0.02, 0);
  j1Group.add(j1Axis);

  const j1Drum = addCyl(j1Group, rJ1, j1DrumH, mats.shellAluminum, 128);
  j1Drum.position.y = hBase + gap + j1DrumH * 0.5;

  // 1:1 perfect square vertical column (200×200 mm, sharp 90° corners) seated flush on Ø283 drum
  const colGeo = trackGeo(
    createOneEndStadiumGeometry(rJ2, Math.max(0.05, dims.columnHeight), colDrumW, 56),
  );
  const j1Column = new THREE.Mesh(colGeo, mats.shellAluminum);
  j1Column.castShadow = true;
  j1Column.receiveShadow = true;
  j1Column.rotation.z = -Math.PI / 2;
  j1Column.position.set(0, dims.shoulderHeight, 0);
  j1Group.add(j1Column);

  // Flush 4 mm seam seated against column +Z face (z ∈ [+0.100, +0.104])
  const j2Seam = addCyl(j1Group, rJ2 - 0.001, gap, mats.seamDark, 64, false);
  j2Seam.rotation.x = Math.PI / 2;
  j2Seam.position.set(0, dims.shoulderHeight, rJ2 + gap * 0.5);

  // =========================================================================
  // J2 GROUP — Tapered 1:1 square upper arm (200×200 → 160×160 mm) with flat 90° joint pads
  // =========================================================================
  const j2Group = new THREE.Group();
  j2Group.name = 'joint-j2';
  j2Group.position.set(0, dims.shoulderHeight, 0);
  j1Group.add(j2Group);

  const j2Axis = buildAxisTriad(0.38, geometriesOut, extraMaterialsOut);
  j2Group.add(j2Axis);

  const upperStadiumGeo = trackGeo(
    createSquareTaperedLinkGeometry(
      rJ2,
      rJ3,
      GEOMETRY_SPECS.upperArmLength,
      rJ2 + padMargin,
      rJ3 + padMargin,
      56,
    ),
  );
  const upperStadium = new THREE.Mesh(upperStadiumGeo, mats.shellAluminum);
  upperStadium.castShadow = true;
  upperStadium.receiveShadow = true;
  upperStadium.position.set(0, 0, armOffsetZ);
  j2Group.add(upperStadium);

  // Flush 4 mm seam seated against flat J3 -Z mating pad (z ∈ [+0.120, +0.124])
  const j3Seam = addCyl(j2Group, rJ3 - 0.001, gap, mats.seamDark, 64, false);
  j3Seam.rotation.x = Math.PI / 2;
  j3Seam.position.set(0, GEOMETRY_SPECS.upperArmLength, armOffsetZ - rJ3 - gap * 0.5);

  // =========================================================================
  // J3 GROUP — Tapered 1:1 square forearm (160×160 → 120×120 mm) with flat 90° joint pads
  // =========================================================================
  const j3Group = new THREE.Group();
  j3Group.name = 'joint-j3';
  j3Group.position.set(0, GEOMETRY_SPECS.upperArmLength, 0);
  j2Group.add(j3Group);

  const j3Axis = buildAxisTriad(0.32, geometriesOut, extraMaterialsOut);
  j3Group.add(j3Axis);

  const forearmStadiumGeo = trackGeo(
    createSquareTaperedLinkGeometry(
      rJ3,
      rJ5,
      GEOMETRY_SPECS.forearmLength,
      rJ3 + padMargin,
      rJ5 + padMargin,
      56,
    ),
  );
  const forearmStadium = new THREE.Mesh(forearmStadiumGeo, mats.shellAluminum);
  forearmStadium.castShadow = true;
  forearmStadium.receiveShadow = true;
  forearmStadium.rotation.z = -Math.PI / 2;
  forearmStadium.position.set(0, 0, forearmOffsetZ);
  j3Group.add(forearmStadium);

  // Flush 4 mm seam seated against flat J4 +Z mating pad (z ∈ [+0.100, +0.104])
  const j4Seam = addCyl(j3Group, rJ5 - 0.001, gap, mats.seamDark, 64, false);
  j4Seam.rotation.x = Math.PI / 2;
  j4Seam.position.set(GEOMETRY_SPECS.forearmLength, 0, forearmOffsetZ + rJ5 + gap * 0.5);

  // =========================================================================
  // J4 GROUP — Square bridge (120×120 mm) into J5 vertical cap (Ø120×120 mm)
  // =========================================================================
  const j4Group = new THREE.Group();
  j4Group.name = 'joint-j4';
  j4Group.position.set(GEOMETRY_SPECS.forearmLength, 0, wristOffsetZ);
  j3Group.add(j4Group);

  const j4Axis = buildAxisTriad(0.26, geometriesOut, extraMaterialsOut);
  j4Group.add(j4Axis);

  const j4StadiumGeo = trackGeo(
    createOneEndStadiumGeometry(rJ5 - 0.0002, d5x, foreDrumW - 0.0004, 48),
  );
  const j4StadiumBridge = new THREE.Mesh(j4StadiumGeo, mats.shellAluminum);
  j4StadiumBridge.castShadow = true;
  j4StadiumBridge.receiveShadow = true;
  j4Group.add(j4StadiumBridge);

  const j5FixedCap = addCyl(j4Group, rJ5, wristDrumW, mats.shellAluminum, 64);
  j5FixedCap.position.set(d5x, 0, 0);

  const j5Seam = addCyl(j4Group, rJ5 - 0.002, gap, mats.seamDark, 64, false);
  j5Seam.position.set(d5x, -wristDrumW * 0.5 - gap * 0.5, 0);

  // =========================================================================
  // J5 GROUP — Vertical drum (Ø116×116 mm) + Wrist A (70×70 square 90°) OR Wrist B (direct 90°)
  // =========================================================================
  const j5Group = new THREE.Group();
  j5Group.name = 'joint-j5';
  j5Group.position.set(d5x, d5y, 0);
  j4Group.add(j5Group);

  const j5Axis = buildAxisTriad(0.24, geometriesOut, extraMaterialsOut);
  j5Group.add(j5Axis);

  const j5DrumMesh = addCyl(j5Group, rJ5, wristDrumW, mats.shellAluminum, 64);
  j5DrumMesh.position.set(0, 0, 0);

  const flangeThickness = dims.flangeThickness; // 0.014 m thin steel disc
  const flangeSeamX = dims.wristToFlange - flangeThickness - gap;

  if (config.wristVariant === 'A') {
    // Wrist A: clean 90° 70×70 mm square bar whose 4 corners inscribe inside Ø100 mm disc (zero chamfer)
    const barSize = GEOMETRY_SPECS.wristBarSize;
    const j5BarGeo = trackGeo(new THREE.BoxGeometry(flangeSeamX, barSize, barSize));
    const j5Bar = new THREE.Mesh(j5BarGeo, mats.shellAluminum);
    j5Bar.castShadow = true;
    j5Bar.receiveShadow = true;
    j5Bar.position.x = flangeSeamX * 0.5;
    j5Group.add(j5Bar);
  } else {
    // Wrist B: flush Ø100 mm straight 90° seating pad into J6 steel disc (zero chamfer)
    const bossStart = 0.026;
    const bossLen = flangeSeamX - bossStart;
    const j5Pad = addCyl(j5Group, rFlange, bossLen, mats.shellAluminum, 96);
    j5Pad.rotation.z = -Math.PI / 2;
    j5Pad.position.x = bossStart + bossLen * 0.5;
  }

  // =========================================================================
  // J6 GROUP — Crisp 4 mm seam + thin ISO 9409-1-100 steel disc (Ø100×14 mm) flush on cube
  // =========================================================================
  const j6Group = new THREE.Group();
  j6Group.name = 'joint-j6';
  j5Group.add(j6Group);

  const j6Seam = addCyl(
    j6Group,
    config.wristVariant === 'A' ? rFlange - 0.001 : rFlange - 0.002,
    gap,
    mats.seamDark,
    96,
    false,
  );
  j6Seam.rotation.z = -Math.PI / 2;
  j6Seam.position.x = flangeSeamX + gap * 0.5;

  const flangeGroup = new THREE.Group();
  flangeGroup.position.x = dims.wristToFlange;
  j6Group.add(flangeGroup);

  const flangeMesh = addCyl(flangeGroup, rFlange, flangeThickness, mats.flangeSteel, 96);
  flangeMesh.rotation.z = -Math.PI / 2;
  flangeMesh.position.x = -flangeThickness * 0.5;
  flangeGroup.add(flangeMesh);

  // =========================================================================
  // PAYLOAD CUBE — Clean matte graphite 40 × 40 × 40 cm (20 kg) block flush at 90°
  // =========================================================================
  const cubeGroup = new THREE.Group();
  cubeGroup.name = 'payload-cube-20kg';
  const s = GEOMETRY_SPECS.cubeSize;
  cubeGroup.position.x = s * 0.5;

  const cubeGeo = trackGeo(new THREE.BoxGeometry(s, s, s));
  const cubeMesh = new THREE.Mesh(cubeGeo, mats.payloadCube);
  cubeMesh.castShadow = true;
  cubeMesh.receiveShadow = true;
  cubeGroup.add(cubeMesh);

  const tcpAxis = buildAxisTriad(0.34, geometriesOut, extraMaterialsOut);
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

  setAnglesDeg([0, 0, 0, 0, 0, 0]);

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
