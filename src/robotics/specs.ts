/**
 * Engineering specifications, material densities, mass/CoM calculations,
 * actuator sizing, joint limits, and preset poses for the 6-axis CMES/UR-style manipulator.
 * All dimensions in SI units (meters, kilograms, radians/degrees, N·m).
 *
 * Unified Minimalist Grammar (Cylindrical rotating joints + 1:1 tapered square links + 90° cuts):
 *  - Base A (87.05 cm) / Base B (42 cm): dual Ø340×44 mm cylinders (0.50 mm air gap, H/D = 12.94%)
 *  - Column J1→J2: tapered 1:1 square link (240×240 → 200×200 mm) tangent to Ø340 base and Ø200 J2 drum
 *  - Arms: symmetric 1.00 m + 1.00 m tapered 1:1 square links (200→160→120 mm) tangent to joint cylinders
 *  - Wrist: 120×120 mm stadium block ending in dual Ø170×22 mm anodized aluminum cylinders (exact 1:2 scale, H/D = 12.94%)
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const GRAVITY = 9.80665; // m/s²

export type BaseVariantId = 'A' | 'B';

export interface RobotDesignConfig {
  baseVariant: BaseVariantId;
}

export const DEFAULT_DESIGN_CONFIG: RobotDesignConfig = {
  baseVariant: 'A',
};

export const DENSITIES = {
  A356_ALUMINUM: 2680, // Cast/machined aluminum alloy A356-T6 (kg/m³)
} as const;

export const GEOMETRY_SPECS = {
  baseRadius: 0.170, // m (Ø340.0 mm — exact 2.0× scale of wrist Ø170 mm cylinder)
  baseThickness: 0.044, // m (44 mm — exact 2.0× scale of wrist 22 mm; identical H/D = 12.94%)
  j1DrumRadius: 0.170, // m (Ø340.0 mm — rotating J1 drum matched 1:1 with floor cylinder)
  j1DrumHeight: 0.044, // m (44 mm — paired 1:1 with floor cylinder; H/D = 12.94%)
  jointPadMargin: 0, // m (0 = taper starts/ends tangent to each joint cylinder outer radius)
  shoulderHeightA: 0.8705, // m (Base A exact height: 0.8705 + 1.00 - 0.1205 = 1.750 m center -> 3.50 m screen flush on y = 0 at 90° L)
  shoulderHeightB: 0.42, // m (Base B compact cobot)
  upperArmLength: 1.0, // m (a2, J2 to J3 — symmetric with a3 to eliminate central dead zone)
  forearmLength: 1.0, // m (a3, J3 to J4 drum axis X — symmetric with a2)
  wristJ4ToJ5X: 0.1205, // m (60 mm forearm nose + 0.50 mm exact gap + 60 mm J4 step bar half-width)
  wristJ4ToJ5Y: -0.1205, // m (60 mm cap radius + 0.50 mm air gap + 60 mm J5 block radius)
  wristToFlange: 0.1445, // m (d6: 100 mm stadium + 22 mm J5 cylinder + 0.50 mm air gap + 22 mm J6 disc)
  flangeThickness: 0.022, // m (22 mm — standardized for both Ø170 mm wrist cylinders)
  screenAspectRatio: 1.43, // IMAX 70mm GT (1.43:1)
  screenHeight: 3.5, // m (exact 3.50 m height)
  screenWidth: 5.005, // m (3.50 × 1.43 = 5.005 m exact width)
  screenThickness: 0.008, // m (exact 8 mm thickness)
  screenMass: 20.0, // kg (lightweight tensioned screen / reference concept payload)

  // Standardized 1:1 square stage dimensions (exact -40 mm step: 240 → 200 → 160 → 120)
  columnBaseRadius: 0.120, // m (240×240 mm at J1 drum: diagonal 240*sqrt(2) = 339.4 mm tangent to Ø340 mm)
  columnRadius: 0.100, // m (200×200 mm straight pad at J2 shoulder drum)
  upperArmRadius: 0.100, // m (200×200 mm at J2 tapering 1:1 to 160×160 mm at J3)
  forearmRadius: 0.080, // m (160×160 mm at J3 tapering 1:1 to 120×120 mm at J4)
  wristRadius: 0.060, // m (120×120 mm square J4/J5 drums & bridge)
  flangeRadius: 0.085, // m (Ø170 mm — circumcircle of 120×120 mm block: 60*sqrt(2) = 84.85 mm)

  // Symmetric drum pair outer radii
  shoulderDrumRadius: 0.100, // m (Ø200 mm — J2)
  elbowDrumRadius: 0.080, // m (Ø160 mm — J3)
  wristDrumRadius: 0.060, // m (Ø120 mm — J4 & J5)

  // Extrusion depths / drum widths (exact 1:1 match with diameters)
  columnDrumWidth: 0.200, // m (top of column at J2: 200×200 mm, z ∈ [-0.100, +0.100])
  upperDrumWidth: 0.200, // m (upper arm starts 200×200 mm at z ∈ [+0.1005, +0.3005], ends 160×160 mm at z ∈ [+0.1205, +0.2805])
  elbowDrumWidth: 0.160, // m (forearm starts 160×160 mm at z ∈ [-0.040, +0.120], ends 120×120 mm at z ∈ [-0.020, +0.100])
  forearmDrumWidth: 0.120, // m (J4 bridge 120×120 mm: z ∈ [+0.1005, +0.2205])
  wristDrumWidth: 0.120, // m (J5 drum: Ø120×120 mm)

  jointSeamGap: 0.0005, // m (exact 0.50 mm clearance gap on every joint, no dark seam ring)
  armOffsetZ: 0.2005, // m (upper arm centerline: +0.100 + 0.0005 + 0.100)
  forearmOffsetZ: 0.04, // m (forearm centerline: J3 -Z flat face +0.1205 - 0.0005 - 0.080)
  wristOffsetZ: 0.1605, // m (J4/J5/J6 centerline: J4 +Z flat face +0.100 + 0.0005 + 0.060)

  // Concealed Ø560 mm steel sub-plate recessed flush under floor (PCD Ø480 mm)
  anchorCount: 8,
  anchorPCD: 0.480, // m (Ø480 mm pitch circle on concealed Ø560 mm sub-plate)
  anchorRadius: 0.240, // m
  anchorDesignPulloutN: 35000, // conservative cracked-concrete/plate pullout per bolt (N)

  // Hollow casting wall thicknesses (meters)
  wallBase: 0.012,
  wallTurret: 0.012,
  wallUpperArm: 0.008,
  wallForearm: 0.007,
  wallWrist: 0.006,
} as const;

export interface ResolvedRobotDimensions {
  baseVariant: BaseVariantId;
  baseRadius: number;
  baseThickness: number;
  j1DrumRadius: number;
  j1DrumHeight: number;
  columnBaseRadius: number;
  columnRadius: number;
  shoulderDrumRadius: number;
  elbowDrumRadius: number;
  wristDrumRadius: number;
  columnDrumWidth: number;
  upperDrumWidth: number;
  elbowDrumWidth: number;
  forearmDrumWidth: number;
  wristDrumWidth: number;
  shoulderHeight: number;
  wristJ4ToJ5X: number;
  wristJ4ToJ5Y: number;
  wristToFlange: number;
  j5BlockLen: number;
  flangeRadius: number;
  flangeThickness: number;
  armOffsetZ: number;
  forearmOffsetZ: number;
  wristOffsetZ: number;
  j4StepZ: number;
  screenOffsetZ: number;
  screenHeight: number;
  screenWidth: number;
  screenThickness: number;
  screenMassKg: number;
  anchorRadius: number;
  anchorPCD: number;
  columnBotY: number;
  columnShaftStartY: number;
  columnHeight: number;
  maxFlangeReachM: number;
  maxScreenReachM: number;
}

/**
 * Final locked configuration:
 *  - Base: Embutida Ø340 (2× Ø340×44 mm visible + concealed Ø560 / PCD Ø480 mm sub-plate)
 *  - Screen: Colmeia limpa (IMAX 70mm 5.005 × 3.50 m × 8 mm, 20 kg reference mass)
 *  - Wrist symmetry: Degrau em J4 (d5x = 0.1205 m with 0.50 mm clearance, J5/J6/flange/screen at Z = 0.000 m)
 */
export function getResolvedDimensions(
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): ResolvedRobotDimensions {
  const gap = GEOMETRY_SPECS.jointSeamGap;
  const baseRadius = GEOMETRY_SPECS.baseRadius;
  const baseThickness = GEOMETRY_SPECS.baseThickness;
  const j1DrumRadius = GEOMETRY_SPECS.j1DrumRadius;
  const j1DrumHeight = GEOMETRY_SPECS.j1DrumHeight;
  const columnBaseRadius = GEOMETRY_SPECS.columnBaseRadius;
  const columnRadius = GEOMETRY_SPECS.columnRadius;
  const shoulderDrumRadius = GEOMETRY_SPECS.shoulderDrumRadius;
  const elbowDrumRadius = GEOMETRY_SPECS.elbowDrumRadius;
  const wristDrumRadius = GEOMETRY_SPECS.wristDrumRadius;
  const flangeRadius = GEOMETRY_SPECS.flangeRadius;
  const flangeThickness = GEOMETRY_SPECS.flangeThickness;

  const columnDrumWidth = GEOMETRY_SPECS.columnDrumWidth;
  const upperDrumWidth = GEOMETRY_SPECS.upperDrumWidth;
  const elbowDrumWidth = GEOMETRY_SPECS.elbowDrumWidth;
  const forearmDrumWidth = GEOMETRY_SPECS.forearmDrumWidth;
  const wristDrumWidth = GEOMETRY_SPECS.wristDrumWidth;

  const wristJ4ToJ5X = GEOMETRY_SPECS.wristJ4ToJ5X;
  const wristJ4ToJ5Y = GEOMETRY_SPECS.wristJ4ToJ5Y;
  const wristToFlange = GEOMETRY_SPECS.wristToFlange;
  const j5BlockLen = +(wristToFlange - flangeThickness * 2 - gap).toFixed(4);

  const armOffsetZ = GEOMETRY_SPECS.armOffsetZ;
  const forearmOffsetZ = GEOMETRY_SPECS.forearmOffsetZ;
  const wristOffsetZ = GEOMETRY_SPECS.wristOffsetZ;
  const j4StepZ = -wristOffsetZ;
  const screenOffsetZ = 0;

  const screenHeight = GEOMETRY_SPECS.screenHeight;
  const screenWidth = GEOMETRY_SPECS.screenWidth;
  const screenThickness = GEOMETRY_SPECS.screenThickness;
  const screenMassKg = GEOMETRY_SPECS.screenMass;

  const anchorRadius = GEOMETRY_SPECS.anchorRadius;
  const anchorPCD = GEOMETRY_SPECS.anchorPCD;

  const columnBotY = baseThickness + gap + j1DrumHeight;
  const columnShaftStartY = columnBotY;
  const shoulderHeight =
    config.baseVariant === 'B'
      ? GEOMETRY_SPECS.shoulderHeightB
      : GEOMETRY_SPECS.shoulderHeightA;

  const columnHeight = shoulderHeight - columnShaftStartY;
  const maxFlangeReachM =
    GEOMETRY_SPECS.upperArmLength +
    GEOMETRY_SPECS.forearmLength +
    wristJ4ToJ5X +
    wristToFlange;
  const maxScreenReachM = maxFlangeReachM + screenThickness * 0.5;

  return {
    baseVariant: config.baseVariant,
    baseRadius,
    baseThickness,
    j1DrumRadius,
    j1DrumHeight,
    columnBaseRadius,
    columnRadius,
    shoulderDrumRadius,
    elbowDrumRadius,
    wristDrumRadius,
    columnDrumWidth,
    upperDrumWidth,
    elbowDrumWidth,
    forearmDrumWidth,
    wristDrumWidth,
    shoulderHeight,
    wristJ4ToJ5X,
    wristJ4ToJ5Y,
    wristToFlange,
    j5BlockLen,
    flangeRadius,
    flangeThickness,
    armOffsetZ,
    forearmOffsetZ,
    wristOffsetZ,
    j4StepZ,
    screenOffsetZ,
    screenHeight,
    screenWidth,
    screenThickness,
    screenMassKg,
    anchorRadius,
    anchorPCD,
    columnBotY,
    columnShaftStartY,
    columnHeight,
    maxFlangeReachM,
    maxScreenReachM,
  };
}

export interface JointSpec {
  id: string;
  label: string;
  name: string;
  minDeg: number;
  maxDeg: number;
  maxSpeedDegPerSec: number;
  maxAccelDegPerSec2: number;
  ratedTorqueNm: number;
  peakTorqueNm: number;
  gearRatio: number;
  housingOuterRadius: number;
  motorSpec: string;
  reducerSpec: string;
  bearingSpec: string;
  brakeEncoderSpec: string;
}

export const JOINT_SPECS: readonly JointSpec[] = [
  {
    id: 'j1',
    label: 'J1',
    name: 'Base (Rotação Vertical)',
    minDeg: -170,
    maxDeg: 170,
    maxSpeedDegPerSec: 110,
    maxAccelDegPerSec2: 240,
    ratedTorqueNm: 1400,
    peakTorqueNm: 2600,
    gearRatio: 161,
    housingOuterRadius: 0.170,
    motorSpec: 'Servo brushless 3,2 kW (Ø168 mm)',
    reducerSpec: 'Cicloidal de alta rigidez 161:1 (classe RV-80E)',
    bearingSpec: 'Rolamento de rolos cruzados Ø182 mm',
    brakeEncoderSpec: 'Freio eletromagnético + Encoder abs. 23 bits',
  },
  {
    id: 'j2',
    label: 'J2',
    name: 'Ombro (Inclinação)',
    minDeg: -60,
    maxDeg: 90,
    maxSpeedDegPerSec: 95,
    maxAccelDegPerSec2: 150,
    ratedTorqueNm: 1600,
    peakTorqueNm: 3000,
    gearRatio: 171,
    housingOuterRadius: 0.1,
    motorSpec: 'Servo brushless 3,8 kW (Ø170 mm)',
    reducerSpec: 'Cicloidal zero-backlash 171:1 (classe RV-80E/110E)',
    bearingSpec: 'Par de rolos cruzados Ø184 mm',
    brakeEncoderSpec: 'Freio 24 V falha-segura + Encoder 23 bits',
  },
  {
    id: 'j3',
    label: 'J3',
    name: 'Cotovelo (Inclinação)',
    minDeg: -140,
    maxDeg: 140,
    maxSpeedDegPerSec: 120,
    maxAccelDegPerSec2: 200,
    ratedTorqueNm: 720,
    peakTorqueNm: 1350,
    gearRatio: 121,
    housingOuterRadius: 0.08,
    motorSpec: 'Servo brushless 1,9 kW (Ø132 mm)',
    reducerSpec: 'Harmônico SHG-40 / RV-42N (Ø157–159 mm)',
    bearingSpec: 'Rolamento de rolos cruzados Ø144 mm',
    brakeEncoderSpec: 'Freio eletromagnético + Encoder 22 bits',
  },
  {
    id: 'j4',
    label: 'J4',
    name: 'Punho 1 (Inclinação)',
    minDeg: -90,
    maxDeg: 90,
    maxSpeedDegPerSec: 160,
    maxAccelDegPerSec2: 360,
    ratedTorqueNm: 260,
    peakTorqueNm: 480,
    gearRatio: 100,
    housingOuterRadius: 0.06,
    motorSpec: 'Servo frameless 850 W (Ø96 mm)',
    reducerSpec: 'Strain-wave harmônico SHG-25-2UH (Ø115 mm)',
    bearingSpec: 'Contato angular duplex Ø102 mm',
    brakeEncoderSpec: 'Freio compacto + Encoder eixo oco 21 bits',
  },
  {
    id: 'j5',
    label: 'J5',
    name: 'Punho 2 (Giro Lateral)',
    minDeg: -165,
    maxDeg: 165,
    maxSpeedDegPerSec: 180,
    maxAccelDegPerSec2: 160,
    ratedTorqueNm: 190,
    peakTorqueNm: 360,
    gearRatio: 100,
    housingOuterRadius: 0.06,
    motorSpec: 'Servo frameless 650 W (Ø92 mm)',
    reducerSpec: 'Strain-wave harmônico SHG-25-2UH (Ø115 mm)',
    bearingSpec: 'Contato angular Ø98 mm',
    brakeEncoderSpec: 'Freio 24 V + Encoder absoluto 21 bits',
  },
  {
    id: 'j6',
    label: 'J6',
    name: 'Rotação do Flange',
    minDeg: -360,
    maxDeg: 360,
    maxSpeedDegPerSec: 260,
    maxAccelDegPerSec2: 95,
    ratedTorqueNm: 110,
    peakTorqueNm: 220,
    gearRatio: 80,
    housingOuterRadius: 0.085,
    motorSpec: 'Servo frameless 450 W (Ø76 mm)',
    reducerSpec: 'Strain-wave harmônico 80:1 · flange alumínio Ø170×22 mm (insertos aço)',
    bearingSpec: 'Rolos cruzados de precisão Ø90 mm',
    brakeEncoderSpec: 'Freio permanente + Encoder 20 bits',
  },
] as const;

export type JointAnglesDeg = [number, number, number, number, number, number];
export type JointAnglesRad = [number, number, number, number, number, number];

export interface LinkMassItem {
  id: string;
  name: string;
  frameIndex: number;
  massKg: number;
  localCom: [number, number, number];
  derivation: string;
}

function hollowCylinderMass(rOut: number, length: number, wall: number, density: number): number {
  const rIn = Math.max(0, rOut - wall);
  return Math.PI * (rOut * rOut - rIn * rIn) * length * density;
}

function hollowTaperedStadiumMass(
  r1: number,
  r2: number,
  length: number,
  depth: number,
  wall: number,
  density: number,
): number {
  const hAvg = r1 + r2;
  const outerArea = (hAvg * depth - (hAvg - 2 * wall) * Math.max(0, depth - 2 * wall)) * 0.94;
  const shellWall = outerArea * length;
  const caps =
    hollowCylinderMass(r1, depth, wall, density) * 0.5 +
    hollowCylinderMass(r2, depth, wall, density) * 0.5;
  return shellWall * density + caps;
}

/**
 * Compute analytical masses & CoMs synchronized 1:1 with the active Base/Wrist variant.
 */
export function buildLinkMassCatalog(
  payloadMassKg: number = GEOMETRY_SPECS.screenMass,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): LinkMassItem[] {
  const dims = getResolvedDimensions(config);
  const rBase = dims.baseRadius;
  const hBase = dims.baseThickness;
  const rJ1 = dims.j1DrumRadius;
  const rColBot = dims.columnBaseRadius;
  const rJ2 = dims.shoulderDrumRadius;
  const rJ3 = dims.elbowDrumRadius;
  const rJ5 = dims.wristDrumRadius;
  const rFlange = dims.flangeRadius;
  const upDrumW = dims.upperDrumWidth;
  const elbowDrumW = dims.elbowDrumWidth;
  const foreDrumW = dims.forearmDrumWidth;
  const wristDrumW = dims.wristDrumWidth;
  const zArm = dims.armOffsetZ;
  const zFore = dims.forearmOffsetZ;
  const d5x = GEOMETRY_SPECS.wristJ4ToJ5X;

  // Floor cylinder + concealed Ø560 mm sub-plate anchors
  const basePlateMass =
    Math.PI * (rBase * rBase - 0.06 * 0.06) * hBase * DENSITIES.A356_ALUMINUM;
  const j1BearingAndAnchors = 11.4;

  // Rotating J1 drum + tapered 1:1 square column + J1/J2 drives
  const j1DrumMass = hollowCylinderMass(
    rJ1,
    dims.j1DrumHeight,
    GEOMETRY_SPECS.wallTurret,
    DENSITIES.A356_ALUMINUM,
  );
  const columnStadiumMass = hollowTaperedStadiumMass(
    rColBot,
    rJ2,
    Math.max(0.08, dims.columnHeight),
    (rColBot + rJ2),
    GEOMETRY_SPECS.wallTurret,
    DENSITIES.A356_ALUMINUM,
  );
  const j1j2DrivesMass = 33.5;

  // Tapered 1:1 square upper arm (200×200 → 160×160 mm, 1.00 m)
  const upperArmShellMass = hollowTaperedStadiumMass(
    rJ2,
    rJ3,
    GEOMETRY_SPECS.upperArmLength,
    (upDrumW + elbowDrumW) * 0.5,
    GEOMETRY_SPECS.wallUpperArm,
    DENSITIES.A356_ALUMINUM,
  );
  const j3DriveMass = 10.6;

  // Tapered 1:1 square forearm (160×160 → 120×120 mm, 1.00 m)
  const forearmShellMass = hollowTaperedStadiumMass(
    rJ3,
    rJ5,
    GEOMETRY_SPECS.forearmLength,
    (elbowDrumW + foreDrumW) * 0.5,
    GEOMETRY_SPECS.wallForearm,
    DENSITIES.A356_ALUMINUM,
  );
  const j4DriveMass = 6.2;

  // J4 wrist pitch drum + horizontal 120×120 bridge + L-step cross-bar (to Z=0) + outer cap + J5 fixed cap
  const stepLen = Math.abs(dims.j4StepZ);
  const j4BridgeMass =
    hollowCylinderMass(rJ5, foreDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) +
    hollowCylinderMass(rJ5, d5x, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM);
  const j4StepBarMass =
    (wristDrumW * wristDrumW - Math.pow(wristDrumW - 2 * GEOMETRY_SPECS.wallWrist, 2)) *
    stepLen *
    DENSITIES.A356_ALUMINUM;
  const j4OuterCapMass = hollowCylinderMass(rJ5, wristDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM);
  const j5FixedCapMass =
    hollowCylinderMass(rJ5, wristDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) * 0.65 +
    4.6;
  const j4AssemblyMass = j4BridgeMass + j4StepBarMass + j4OuterCapMass + j5FixedCapMass;
  const j4ComX =
    (j4BridgeMass * (d5x * 0.5) +
      (j4StepBarMass + j4OuterCapMass + j5FixedCapMass) * d5x) /
    j4AssemblyMass;
  const j4ComZ =
    (j4StepBarMass * (dims.j4StepZ * 0.5) + j5FixedCapMass * dims.j4StepZ) / j4AssemblyMass;

  // J5 rotating stadium block (120×120 mm, 100 mm straight run) + Ø170×22 mm aluminum adapter cylinder
  const j5BlockLen =
    dims.wristToFlange - dims.flangeThickness * 2 - GEOMETRY_SPECS.jointSeamGap;
  const j5BlockMass =
    hollowTaperedStadiumMass(
      rJ5,
      rJ5,
      j5BlockLen,
      wristDrumW,
      GEOMETRY_SPECS.wallWrist,
      DENSITIES.A356_ALUMINUM,
    ) * 0.55;
  const j5AdapterCylMass =
    Math.PI * (rFlange * rFlange - 0.03 * 0.03) * dims.flangeThickness * DENSITIES.A356_ALUMINUM;
  const wristJ5Mass =
    hollowCylinderMass(rJ5, wristDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) +
    j5BlockMass +
    j5AdapterCylMass +
    3.4;

  // J6 rotating anodized aluminum flange cylinder (Ø170×22 mm) + harmonic drive
  const flangeDiaMm = Math.round(rFlange * 2000);
  const flangeThickMm = Math.round(dims.flangeThickness * 1000);
  const flangeDiscMass =
    Math.PI * rFlange * rFlange * dims.flangeThickness * DENSITIES.A356_ALUMINUM;
  const wristJ6FlangeMass = flangeDiscMass + 1.5;

  return [
    {
      id: 'base-fixed',
      name: 'Cilindro de base no piso (Ø340 × 44 mm)',
      frameIndex: -1,
      massKg: +(basePlateMass + j1BearingAndAnchors).toFixed(2),
      localCom: [0, hBase * 0.5, 0],
      derivation: 'Cilindro usinado A356-T6 (escala 2:1 do punho, H/D = 12,94%) sobre sub-placa oculta Ø560 mm (8× M16, PCD Ø480 mm)',
    },
    {
      id: 'turret-j1',
      name:
        config.baseVariant === 'A'
          ? 'Tambor J1 (Ø340 × 44) + coluna cônica 240→200 mm'
          : 'Tambor J1 (Ø340 × 44) + torre cônica 42 cm',
      frameIndex: 0,
      massKg: +(j1DrumMass + columnStadiumMass + j1j2DrivesMass).toFixed(2),
      localCom: [0, hBase + (dims.shoulderHeight - hBase) * 0.51, 0],
      derivation: 'Coluna quadrada 1:1 (240×240 tangente a Ø340 mm) afinando até 200×200 mm tangente ao cilindro de J2',
    },
    {
      id: 'upper-arm-stadium',
      name: 'Braço quadrado J2→J3 (200×200 → 160×160 mm · 1,00 m)',
      frameIndex: 1,
      massKg: +upperArmShellMass.toFixed(2),
      localCom: [0, 0.478, zArm],
      derivation: 'Elo cônico 1:1 com faces de junção retas a 90° em z=+0,2005 m',
    },
    {
      id: 'elbow-drive',
      name: 'Acionamento do cotovelo J3 (SHG-40)',
      frameIndex: 1,
      massKg: j3DriveMass,
      localCom: [0, GEOMETRY_SPECS.upperArmLength, zArm],
      derivation: 'Servo brushless 1,9 kW + redutor classe SHG-40 + freio + encoder',
    },
    {
      id: 'forearm-stadium',
      name: 'Antebraço quadrado J3→J4 (160×160 → 120×120 mm · 1,00 m)',
      frameIndex: 2,
      massKg: +forearmShellMass.toFixed(2),
      localCom: [0.472, 0, zFore],
      derivation: 'Elo cônico 1:1 com faces de junção retas a 90° em z=+0,040 m',
    },
    {
      id: 'j4-drive',
      name: 'Acionamento do punho 1 (J4)',
      frameIndex: 2,
      massKg: j4DriveMass,
      localCom: [GEOMETRY_SPECS.forearmLength, 0, zFore],
      derivation: 'Servo frameless + harmônico SHG-25-2UH + freio',
    },
    {
      id: 'wrist-j4',
      name: 'Ponte J4 + degrau em L até Z=0 (120×120 mm)',
      frameIndex: 3,
      massKg: +j4AssemblyMass.toFixed(2),
      localCom: [+j4ComX.toFixed(4), -0.012, +j4ComZ.toFixed(4)],
      derivation: 'Ponte 120×120×120,5 mm (folga 0,50 mm do antebraço) + travessa L trazendo J5/J6 a Z = 0,000 m',
    },
    {
      id: 'wrist-j5',
      name: `Bloco estádio J5 (120×120) + cilindro Ø${flangeDiaMm}×${flangeThickMm} mm`,
      frameIndex: 4,
      massKg: +wristJ5Mass.toFixed(2),
      localCom: [0.056, 0, 0],
      derivation: `Bloco estádio 120×120 mm (até x=100 mm) assentado reto no cilindro adaptador de alumínio Ø${flangeDiaMm}×${flangeThickMm} mm`,
    },
    {
      id: 'wrist-j6-flange',
      name: `Disco de flange (J6, Ø${flangeDiaMm}×${flangeThickMm} mm)`,
      frameIndex: 5,
      massKg: +wristJ6FlangeMass.toFixed(2),
      localCom: [dims.wristToFlange - dims.flangeThickness * 0.5, 0, 0],
      derivation: `Harmônico J6 + disco Ø${flangeDiaMm}×${flangeThickMm} mm no mesmo acabamento anodizado de J5 com folga de 0,50 mm (d6=${dims.wristToFlange.toFixed(4)} m)`,
    },
    {
      id: 'payload-screen',
      name: 'Tela IMAX 70mm (5,005 × 3,50 m)',
      frameIndex: 5,
      massKg: payloadMassKg,
      localCom: [
        dims.wristToFlange + dims.screenThickness * 0.5,
        0,
        0,
      ],
      derivation: `Tela limpa 1,43:1 (${dims.screenWidth.toFixed(3)}×${dims.screenHeight.toFixed(2)}×${dims.screenThickness.toFixed(3)} m) centralizada em Z = 0 no flange Ø${flangeDiaMm} mm`,
    },
  ];
}

export interface PresetPose {
  id: string;
  label: string;
  description: string;
  anglesDeg: JointAnglesDeg;
}

export const PRESET_POSES: readonly PresetPose[] = [
  {
    id: 'rest',
    label: 'Repouso',
    description: 'L perfeito de 90° (todos os eixos a 0°): tela IMAX 70mm vertical apoiada no piso (y = 0).',
    anglesDeg: [0, 0, 0, 0, 0, 0],
  },
  {
    id: 'max-reach',
    label: 'Alcance Máx',
    description: 'Braço estendido na horizontal com a tela nivelada acima do piso.',
    anglesDeg: [0, 88, -88, -90, 0, 0],
  },
  {
    id: 'up',
    label: 'Para Cima',
    description: 'Braço e antebraço na vertical com a tela voltada para o alto.',
    anglesDeg: [0, 0, -90, 0, 0, 0],
  },
  {
    id: 'tilt-down',
    label: 'Inclinada',
    description: 'Tela inclinada levemente para baixo em direção ao público.',
    anglesDeg: [0, 12, -55, 65, 0, 0],
  },
  {
    id: 'compact',
    label: 'Compacta',
    description: 'Pose recolhida próxima à base mantendo a tela vertical.',
    anglesDeg: [0, -24, -38, 62, 0, 0],
  },
];

export const DEMO_WAYPOINTS: readonly JointAnglesDeg[] = [
  [0, 0, 0, 0, 0, 0],
  [0, 0, -35, 35, 0, 0],
  [30, 8, -50, 42, 18, 0],
  [0, 12, -55, 65, 0, 0],
  [-36, 16, -64, 48, -22, 0],
  [0, -24, -38, 62, 0, 0],
  [22, 0, -90, 0, 0, 0],
  [-55, -4, -46, 50, -14, 0],
  [0, 0, -35, 35, 0, 0],
  [0, 0, 0, 0, 0, 0],
];

export interface FeasibilityNote {
  topic: string;
  status: 'ok' | 'corrigido' | 'aproximacao';
  summary: string;
}

export const ENGINEERING_FEASIBILITY_NOTES: readonly FeasibilityNote[] = [
  {
    topic: 'Tela IMAX 70mm (1,43:1 · 5,005 × 3,50 m)',
    status: 'ok',
    summary:
      'Altura exata de 3,50 m × largura de 5,005 m (diagonal 6,11 m · área 17,52 m² · espessura 8 mm), fixada pelo centro traseiro no flange Ø170 mm.',
  },
  {
    topic: 'Base embutida Ø340 + sub-placa oculta Ø560',
    status: 'corrigido',
    summary:
      'Escala visual limpa 2:1 (base 2× Ø340×44 mm, punho 2× Ø170×22 mm, H/D = 12,94%) ancorada em sub-placa oculta Ø560 mm (8× M16 em PCD Ø480 mm).',
  },
  {
    topic: 'Degrau em J4 fechado a 0,50 mm (Z = 0,000 m)',
    status: 'corrigido',
    summary:
      'Travessa em L (d5x = 0,1205 m) alinha J5, J6, flange e tela exatamente em Z = 0,000 m, fechando o vão para 0,50 mm com limite físico J4 em ±90°.',
  },
  {
    topic: 'O que é cálculo real vs. aproximação',
    status: 'aproximacao',
    summary:
      'Cálculo real: cinemática 2-1-3, massas/CGs em alumínio A356-T6, tensor de inércia completo da tela 5,005×3,50×0,008 m (referência leve 20 kg), torques e tombamento. Nota: uma tela rígida real de 17,5 m² exige estrutura/atuadores muito maiores.',
  },
];

