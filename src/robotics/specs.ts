/**
 * Engineering specifications, material densities, mass/CoM calculations,
 * actuator sizing, joint limits, and preset poses for the 6-axis CMES/UR-style manipulator.
 * All dimensions in SI units (meters, kilograms, radians/degrees, N·m).
 *
 * Unified Minimalist Grammar (Cylindrical rotating joints + Flat-sided stadium bars + 90° cuts):
 *  - Base A: 80 cm shoulder height with flat-sided vertical stadium column (210×160 mm) on Ø210 mm J1 drum
 *  - Base B: 42 cm compact cobot shoulder height with short flat-sided vertical stadium link on Ø210 mm J1 drum
 *  - Wrist A: flat-sided stadium bar (116×116 mm) exiting J5 + thin Ø100×14 mm brushed steel flange
 *  - Wrist B: direct flush Ø100×14 mm brushed steel flange seated cleanly into J5 drum (minimal protrusion)
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const GRAVITY = 9.80665; // m/s²
export const PHI = (1 + Math.sqrt(5)) / 2;
export const SQRT_PHI = Math.sqrt(PHI);

export type BaseVariantId = 'A' | 'B';
export type WristVariantId = 'A' | 'B';

export interface RobotDesignConfig {
  baseVariant: BaseVariantId;
  wristVariant: WristVariantId;
}

export const DEFAULT_DESIGN_CONFIG: RobotDesignConfig = {
  baseVariant: 'A',
  wristVariant: 'A',
};

export interface DesignOptionMeta<T extends string> {
  id: T;
  shortLabel: string;
  title: string;
  summary: string;
}

export const BASE_VARIANT_OPTIONS: readonly DesignOptionMeta<BaseVariantId>[] = [
  {
    id: 'A',
    shortLabel: '80 cm · quadrado 200×200',
    title: 'Base 80 cm — Coluna quadrada 200×200 mm tangente ao tambor Ø283 mm',
    summary: 'Coluna 1:1 (200×200 mm) em quina 90° apoiada nas 4 pontas sobre tambor Ø283 mm.',
  },
  {
    id: 'B',
    shortLabel: 'B · 42 cm cobot',
    title: 'Base B — Compacta estilo cobot (42 cm)',
    summary: 'Cilindro curto J1 no piso + coluna quadrada compacta ligando direto ao ombro a 42 cm.',
  },
];

export const WRIST_VARIANT_OPTIONS: readonly DesignOptionMeta<WristVariantId>[] = [
  {
    id: 'A',
    shortLabel: 'A · Barra reta',
    title: 'Punho A — Barra reta 90° + disco fino',
    summary: 'Barra quadrada 70×70 mm em quina viva 90° encaixando exata dentro do disco Ø100 mm.',
  },
  {
    id: 'B',
    shortLabel: 'B · Direto',
    title: 'Punho B — Disco fino direto no tambor',
    summary: 'Sem barra intermediária: disco metálico Ø100 mm montado reto em quina de 90° no tambor J5.',
  },
];

export const DENSITIES = {
  A356_ALUMINUM: 2680, // Cast/machined aluminum alloy A356-T6 (kg/m³)
  AISI_4140_STEEL: 7850, // Alloy steel for shafts, bearings, flange (kg/m³)
  COPPER: 8960,
  COMPOSITE_AVG_MOTOR: 5400,
} as const;

export const GEOMETRY_SPECS = {
  baseRadius: 0.180, // m (Ø360 mm floor platter, 90° crisp edge)
  baseThickness: 0.022, // m (22 mm crisp floor ring)
  baseWallThickness: 0.012, // m
  j1DrumRadius: 0.1415, // m (Ø283.0 mm — exact circumcircle touching the 4 corners of 200×200 mm square column: 100*sqrt(2)=141.421 mm)
  j1DrumHeight: 0.086, // m (Ø283 × 86 mm rotating J1 drum, crisp 90° edge)
  baseChamferHeight: 0, // m (zero chamfer — direct 90° seat on drum)
  stadiumBevel: 0, // m (zero bevel across all arms)
  jointPadMargin: 0.015, // m (flat 90° mating pad margin past joint cylinder radius before square taper starts)
  turretTopY: 0.8, // m (80 cm shoulder height)
  shoulderHeight: 0.8, // m (Base A d1 = 0.80 m)
  shoulderHeightA: 0.8, // m (Base A tall square column)
  shoulderHeightB: 0.42, // m (Base B compact cobot)
  upperArmLength: 1.1, // m (a2, J2 to J3)
  forearmLength: 0.94, // m (a3, J3 to J4 drum axis X)
  wristJ4ToJ5X: 0.14, // m (horizontal bridge from J4 axis to J5 vertical axis)
  wristJ4ToJ5Y: -0.12, // m (vertical drop from J4 axis to J5/J6 rotating center)
  wristToFlange: 0.148, // m (default Wrist A d6)
  wristToFlangeA: 0.148, // m (Wrist A: crisp 90° 70×70 square bar + 14 mm steel disc)
  wristToFlangeB: 0.086, // m (Wrist B: direct flush 90° 14 mm steel disc on J5)
  wristBarSize: 0.07, // m (70×70 mm square bar: diagonal radius 49.5 mm inscribes cleanly inside Ø100 mm flange)
  wristBarCornerChamfer: 0, // m (zero corner chamfer — sharp 90° corners)
  flangeThickness: 0.014, // m (14 mm crisp thin brushed steel ISO 9409-1 disc)
  cubeSize: 0.4, // m (40 cm cube)
  cubeMass: 20.0, // kg payload

  // Standardized 1:1 square stage dimensions (Width = Depth = Cylinder Ø)
  columnRadius: 0.100, // m (200×200 mm square base column & Ø200×200 mm J2 shoulder drum)
  upperArmRadius: 0.100, // m (200×200 mm at J2 tapering 1:1 to 160×160 mm at J3)
  forearmRadius: 0.080, // m (160×160 mm at J3 tapering 1:1 to 120×120 mm at J4)
  wristRadius: 0.060, // m (120×120 mm square J4/J5 drums & bridge)
  flangeRadius: 0.05, // m (Ø100 mm — ISO 9409-1-100-6-M8 standard for 20 kg class)

  // Symmetric drum pair outer radii
  shoulderDrumRadius: 0.100, // m (Ø200 mm — J2)
  elbowDrumRadius: 0.080, // m (Ø160 mm — J3)
  wristDrumRadius: 0.060, // m (Ø120 mm — J4 & J5)

  // Extrusion depths / drum widths (exact 1:1 match with diameters)
  columnDrumWidth: 0.200, // m (200×200 mm column: z ∈ [-0.100, +0.100])
  upperDrumWidth: 0.200, // m (upper arm starts 200×200 mm at z ∈ [+0.104, +0.304], ends 160×160 mm at z ∈ [+0.124, +0.284])
  elbowDrumWidth: 0.160, // m (forearm starts 160×160 mm at z ∈ [-0.040, +0.120], ends 120×120 mm at z ∈ [-0.020, +0.100])
  forearmDrumWidth: 0.120, // m (J4 bridge 120×120 mm: z ∈ [+0.104, +0.224])
  wristDrumWidth: 0.120, // m (J5 drum: Ø120×120 mm)

  jointSeamGap: 0.004, // m (uniform crisp 4 mm hairline dark seam)
  armOffsetZ: 0.204, // m (upper arm centerline: +0.100 + 0.004 + 0.100)
  forearmOffsetZ: 0.040, // m (forearm centerline: J3 -Z flat face +0.124 - 0.004 - 0.080)
  wristOffsetZ: 0.164, // m (J4/J5/J6 centerline: J4 +Z flat face +0.100 + 0.004 + 0.060)

  // Concealed anchor bolts on Ø360 mm floor ring
  anchorCount: 8,
  anchorBoltDiameter: 0.016, // M16 grade 10.9
  anchorPCD: 0.322, // m (Ø322 mm pitch circle: 19.5 mm clearance to Ø283 J1 drum, 19 mm edge distance)
  anchorRadius: 0.161, // m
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
  wristVariant: WristVariantId;
  shoulderHeight: number;
  wristToFlange: number;
  flangeThickness: number;
  columnBotY: number;
  columnShaftStartY: number;
  columnHeight: number;
  maxFlangeReachM: number;
  maxCubeReachM: number;
}

export function getResolvedDimensions(
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): ResolvedRobotDimensions {
  const shoulderHeight =
    config.baseVariant === 'A' ? GEOMETRY_SPECS.shoulderHeightA : GEOMETRY_SPECS.shoulderHeightB;
  const wristToFlange =
    config.wristVariant === 'A' ? GEOMETRY_SPECS.wristToFlangeA : GEOMETRY_SPECS.wristToFlangeB;
  const columnBotY =
    GEOMETRY_SPECS.baseThickness + GEOMETRY_SPECS.jointSeamGap + GEOMETRY_SPECS.j1DrumHeight;
  const columnShaftStartY = columnBotY + GEOMETRY_SPECS.baseChamferHeight;
  const columnHeight = shoulderHeight - columnShaftStartY;
  const maxFlangeReachM =
    GEOMETRY_SPECS.upperArmLength +
    GEOMETRY_SPECS.forearmLength +
    GEOMETRY_SPECS.wristJ4ToJ5X +
    wristToFlange;
  const maxCubeReachM = maxFlangeReachM + GEOMETRY_SPECS.cubeSize * 0.5;

  return {
    baseVariant: config.baseVariant,
    wristVariant: config.wristVariant,
    shoulderHeight,
    wristToFlange,
    flangeThickness: GEOMETRY_SPECS.flangeThickness,
    columnBotY,
    columnShaftStartY,
    columnHeight,
    maxFlangeReachM,
    maxCubeReachM,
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
    housingOuterRadius: 0.1,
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
    maxAccelDegPerSec2: 200,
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
    maxAccelDegPerSec2: 260,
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
    minDeg: -150,
    maxDeg: 150,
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
    maxAccelDegPerSec2: 420,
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
    maxAccelDegPerSec2: 600,
    ratedTorqueNm: 110,
    peakTorqueNm: 220,
    gearRatio: 80,
    housingOuterRadius: 0.05,
    motorSpec: 'Servo frameless 450 W (Ø76 mm)',
    reducerSpec: 'Strain-wave harmônico 80:1 · flange ISO 9409-1-100-6-M8',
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
  payloadMassKg: number = GEOMETRY_SPECS.cubeMass,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): LinkMassItem[] {
  const dims = getResolvedDimensions(config);
  const rBase = GEOMETRY_SPECS.baseRadius;
  const hBase = GEOMETRY_SPECS.baseThickness;
  const rJ1 = GEOMETRY_SPECS.j1DrumRadius;
  const rJ2 = GEOMETRY_SPECS.shoulderDrumRadius;
  const rJ3 = GEOMETRY_SPECS.elbowDrumRadius;
  const rJ5 = GEOMETRY_SPECS.wristDrumRadius;
  const rFlange = GEOMETRY_SPECS.flangeRadius;
  const colDrumW = GEOMETRY_SPECS.columnDrumWidth;
  const upDrumW = GEOMETRY_SPECS.upperDrumWidth;
  const elbowDrumW = GEOMETRY_SPECS.elbowDrumWidth;
  const foreDrumW = GEOMETRY_SPECS.forearmDrumWidth;
  const wristDrumW = GEOMETRY_SPECS.wristDrumWidth;
  const zArm = GEOMETRY_SPECS.armOffsetZ;
  const zFore = GEOMETRY_SPECS.forearmOffsetZ;
  const d5x = GEOMETRY_SPECS.wristJ4ToJ5X;

  // Slim Ø336×22 mm floor ring + concealed anchor hardware + J1 bearing seat
  const basePlateMass = Math.PI * (rBase * rBase - 0.06 * 0.06) * hBase * DENSITIES.A356_ALUMINUM;
  const j1BearingAndAnchors = 11.4;

  // Rotating Ø256×86 mm J1 drum + 30 mm 45° chamfer collar + flat-sided vertical column (210×160 mm) + J2 drives
  const j1DrumMass = hollowCylinderMass(
    rJ1,
    GEOMETRY_SPECS.j1DrumHeight + GEOMETRY_SPECS.baseChamferHeight * 0.65,
    GEOMETRY_SPECS.wallTurret,
    DENSITIES.A356_ALUMINUM,
  );
  const columnStadiumMass = hollowTaperedStadiumMass(
    rJ2,
    rJ2,
    Math.max(0.08, dims.columnHeight),
    colDrumW,
    GEOMETRY_SPECS.wallTurret,
    DENSITIES.A356_ALUMINUM,
  );
  const j1j2DrivesMass = 33.5;

  // Tapered stadium upper arm (Ø210→Ø160 × 160 mm, 1.10 m)
  const upperArmShellMass = hollowTaperedStadiumMass(
    rJ2,
    rJ3,
    GEOMETRY_SPECS.upperArmLength,
    (upDrumW + elbowDrumW) * 0.5,
    GEOMETRY_SPECS.wallUpperArm,
    DENSITIES.A356_ALUMINUM,
  );
  const j3DriveMass = 10.6;

  // Tapered 1:1 square forearm (160×160 → 120×120 mm, 0.94 m)
  const forearmShellMass = hollowTaperedStadiumMass(
    rJ3,
    rJ5,
    GEOMETRY_SPECS.forearmLength,
    (elbowDrumW + foreDrumW) * 0.5,
    GEOMETRY_SPECS.wallForearm,
    DENSITIES.A356_ALUMINUM,
  );
  const j4DriveMass = 6.2;

  // J4 wrist pitch drum + horizontal 120×120 square bridge + J5 fixed upper cap
  const j4AssemblyMass =
    hollowCylinderMass(rJ5, foreDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) +
    hollowCylinderMass(rJ5, d5x, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) +
    hollowCylinderMass(rJ5, wristDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) * 0.65 +
    4.6;

  // J5 rotating drum (Ø120×120 mm) + Wrist A (70×70 square bar) OR Wrist B (direct 90° seat)
  const wristOutExtraMass =
    config.wristVariant === 'A'
      ? hollowTaperedStadiumMass(
          GEOMETRY_SPECS.wristBarSize * 0.5,
          GEOMETRY_SPECS.wristBarSize * 0.5,
          dims.wristToFlange - dims.flangeThickness - GEOMETRY_SPECS.jointSeamGap - 0.03,
          GEOMETRY_SPECS.wristBarSize,
          GEOMETRY_SPECS.wallWrist,
          DENSITIES.A356_ALUMINUM,
        ) * 0.65
      : hollowCylinderMass(rFlange, 0.024, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM);
  const wristJ5Mass =
    hollowCylinderMass(rJ5, wristDrumW, GEOMETRY_SPECS.wallWrist, DENSITIES.A356_ALUMINUM) +
    wristOutExtraMass +
    3.4;

  // J6 thin brushed steel ISO 9409-1-100-6-M8 flange (Ø100×14 mm) + harmonic drive
  const flangeSteelMass =
    Math.PI * rFlange * rFlange * dims.flangeThickness * DENSITIES.AISI_4140_STEEL;
  const wristJ6FlangeMass = flangeSteelMass + 1.5;

  return [
    {
      id: 'base-fixed',
      name: 'Anel de base no piso (Ø360 × 22 mm)',
      frameIndex: -1,
      massKg: +(basePlateMass + j1BearingAndAnchors).toFixed(2),
      localCom: [0, hBase * 0.5, 0],
      derivation: 'Anel usinado A356-T6 em quina 90° com 8 chumbadores M16 ocultos (PCD Ø322 mm)',
    },
    {
      id: 'turret-j1',
      name:
        config.baseVariant === 'A'
          ? 'Tambor J1 (Ø283) + coluna quadrada 200×200 mm'
          : 'Tambor J1 (Ø283) + torre quadrada 42 cm',
      frameIndex: 0,
      massKg: +(j1DrumMass + columnStadiumMass + j1j2DrivesMass).toFixed(2),
      localCom: [0, hBase + (dims.shoulderHeight - hBase) * 0.54, 0],
      derivation: 'Tambor Ø283 mm tangente às 4 pontas da coluna quadrada 200×200 mm em quina 90°',
    },
    {
      id: 'upper-arm-stadium',
      name: 'Braço quadrado J2→J3 (200×200 → 160×160 mm)',
      frameIndex: 1,
      massKg: +upperArmShellMass.toFixed(2),
      localCom: [0, 0.5, zArm],
      derivation: 'Elo cônico 1:1 com faces de junção retas a 90° em z=+0,204 m',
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
      name: 'Antebraço quadrado J3→J4 (160×160 → 120×120 mm)',
      frameIndex: 2,
      massKg: +forearmShellMass.toFixed(2),
      localCom: [0.44, 0, zFore],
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
      name: 'Ponte quadrada J4→J5 (120×120 mm)',
      frameIndex: 3,
      massKg: +j4AssemblyMass.toFixed(2),
      localCom: [0.075, -0.015, 0],
      derivation: 'Elo quadrado 120×120×140 mm fundido + cabeçote vertical de J5',
    },
    {
      id: 'wrist-j5',
      name:
        config.wristVariant === 'A'
          ? 'Tambor J5 + barra reta 70×70 mm'
          : 'Tambor J5 com assento reto 90° para o disco',
      frameIndex: 4,
      massKg: +wristJ5Mass.toFixed(2),
      localCom: [config.wristVariant === 'A' ? 0.036 : 0.016, 0, 0],
      derivation:
        config.wristVariant === 'A'
          ? 'Barra quadrada 70×70 mm (quina 90°) inscrita exata no disco Ø100 mm'
          : 'Tambor Ø120 mm com assento reto Ø100 mm em quina 90° direto para o disco',
    },
    {
      id: 'wrist-j6-flange',
      name: 'Disco aço fino ISO 100 (J6, Ø100 × 14 mm)',
      frameIndex: 5,
      massKg: +wristJ6FlangeMass.toFixed(2),
      localCom: [dims.wristToFlange - dims.flangeThickness * 0.5, 0, 0],
      derivation: `Harmônico J6 + disco aço escovado fino 14 mm (d6=${dims.wristToFlange.toFixed(3)} m)`,
    },
    {
      id: 'payload-cube',
      name: 'Carga útil (cubo 40 cm)',
      frameIndex: 5,
      massKg: payloadMassKg,
      localCom: [dims.wristToFlange + GEOMETRY_SPECS.cubeSize * 0.5, 0, 0],
      derivation: 'Cubo 0,40×0,40×0,40 m fixado reto no disco J6',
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
    description: 'Posição zero: braço estádio vertical, antebraço horizontal e cubo à frente.',
    anglesDeg: [0, 0, 0, 0, 0, 0],
  },
  {
    id: 'max-reach',
    label: 'Alcance Máx',
    description: 'Extensão horizontal máxima (até ~2,53 m no centro do cubo).',
    anglesDeg: [0, 88, -88, 0, 0, 0],
  },
  {
    id: 'up',
    label: 'Para Cima',
    description: 'Braço e antebraço alinhados na vertical com punho apontando para cima.',
    anglesDeg: [0, 0, -90, 0, 0, 0],
  },
  {
    id: 'down',
    label: 'Para Baixo',
    description: 'Punho e carga voltados para o piso com folga segura sobre a base de 80 cm.',
    anglesDeg: [0, 12, 42, 36, 0, 0],
  },
  {
    id: 'compact',
    label: 'Compacta',
    description: 'Pose recolhida sobre a base, com o punho voltado para baixo.',
    anglesDeg: [0, -28, 42, 76, 0, 0],
  },
];

export const DEMO_WAYPOINTS: readonly JointAnglesDeg[] = [
  [0, 0, 0, 0, 0, 0],
  [48, 30, -22, 35, 32, 90],
  [78, 66, -54, -20, -45, -60],
  [0, 12, 42, 36, 0, 0],
  [-58, 22, -46, 55, -52, 120],
  [0, -28, 42, 76, 0, 0],
  [18, 4, -84, 15, 25, 45],
  [0, 0, 0, 0, 0, 0],
];

export interface FeasibilityNote {
  topic: string;
  status: 'ok' | 'corrigido' | 'aproximacao';
  summary: string;
}

export const ENGINEERING_FEASIBILITY_NOTES: readonly FeasibilityNote[] = [
  {
    topic: 'Base quadrada 200×200 mm tangente ao tambor Ø283 mm',
    status: 'corrigido',
    summary:
      'Coluna 1:1 (200×200 mm) sem achatamento, com o tambor J1 (Ø283 mm) tocando exatamente as 4 pontas em quina perfeita de 90°.',
  },
  {
    topic: 'Braços cônicos 1:1 com zonas de junção retas a 90°',
    status: 'corrigido',
    summary:
      'Braço (200×200 → 160×160) e antebraço (160×160 → 120×120) afinam em quadrado perfeito e planificam em faces retas a 90° nas junções para encaixe sem inclinação.',
  },
  {
    topic: 'Punho A (barra reta 70×70) vs Punho B (direto)',
    status: 'ok',
    summary:
      'Ponte J4→J5 padronizada em 120×120 mm (Ø120). Punho A e B seguem em quina 90° selecionáveis no painel.',
  },
  {
    topic: 'O que é cálculo real vs. aproximação',
    status: 'aproximacao',
    summary:
      'Cálculo real: cinemática 2-1-3, massas/CGs conforme o punho ativo, torques nos 6 eixos e tombamento. Aproximação: arrancamento no concreto (35 kN) e colisão por cápsulas.',
  },
];

