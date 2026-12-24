/**
 * Pure, DOM-free kinematics, dynamics, stability, and collision engine
 * for the 6-axis monocoque industrial manipulator.
 *
 * Coordinate convention (right-handed, Y-up, matching Three.js):
 *  - +X: forward
 *  - +Y: vertical up (floor at y = 0)
 *  - +Z: lateral axis (horizontal pitch axis for J2, J3, J5)
 *
 * Joint frames:
 *  - J1 (frame 0): origin (0, 0, 0), rotates around +Y
 *  - J2 (frame 1): origin (0, d1=0.8705, 0) in J1, rotates around -Z (+q2 pitches +Y arm toward +X)
 *  - J3 (frame 2): origin (0, a2=1.00, 0) in J2, rotates around -Z (+q3 pitches +X forearm toward -Y)
 *  - J4 (frame 3): origin (a3=1.00, 0, wristOffsetZ=+0.1605) in J3, rotates around -Z (wrist 1 pitch, ±90°)
 *  - J5 (frame 4): origin (d5x=+0.1205, d5y=-0.1205, d5z=-0.1605) in J4, rotates around +Y (wrist 2 yaw, world Z=0)
 *  - J6 (frame 5): origin (0, 0, 0) in J5, rotates around +X (flange roll)
 *  - Flange: (d6=0.1445, 0, 0) in J6
 *  - Screen center: (d6 + screenThickness/2 = 0.1485, 0, 0) in J6 (5.005 × 3.50 × 0.008 m IMAX 70mm 1.43:1)
 */

import {
  buildLinkMassCatalog,
  DEFAULT_DESIGN_CONFIG,
  DEG,
  GEOMETRY_SPECS,
  getResolvedDimensions,
  GRAVITY,
  JOINT_SPECS,
  RAD,
  type JointAnglesDeg,
  type JointAnglesRad,
  type LinkMassItem,
  type RobotDesignConfig,
} from './specs';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Column-major 4×4 matrix (matches Three.js Matrix4.elements layout) */
export type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

/** Row-major 3×3 rotation matrix */
export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

export interface FKResult {
  /** Frame transforms for J1..J6 (indices 0..5) */
  frames: Mat4[];
  /** World transform of the flange face */
  flange: Mat4;
  /** World transform of the 5.005 × 3.50 m IMAX 70mm screen center */
  cube: Mat4;
  /** World positions of key kinematic points */
  positions: {
    base: Vec3;
    j1: Vec3;
    j2: Vec3;
    j3: Vec3;
    wrist: Vec3;
    flange: Vec3;
    cubeCenter: Vec3;
  };
  /** World unit rotation axis vector (positive angle direction) for J1..J6 */
  jointAxes: Vec3[];
}

export interface JointDynamicsState {
  id: string;
  label: string;
  angleDeg: number;
  torqueNm: number;
  gravityTorqueNm: number;
  dynamicTorqueNm: number;
  absTorqueNm: number;
  limitPct: number;
  ratedTorqueNm: number;
  peakTorqueNm: number;
  atLimit: boolean;
  overload: boolean;
}

export interface StabilityState {
  totalMassKg: number;
  robotMassKg: number;
  payloadMassKg: number;
  systemCom: Vec3;
  horizontalReachM: number;
  tippingMomentNm: number;
  restoringMomentFreeNm: number;
  freeBaseSafetyFactor: number;
  freeBaseIsStable: boolean;
  anchoredSafetyFactor: number;
  anchoredIsStable: boolean;
  maxBoltTensionN: number;
  boltCapacityN: number;
  /** Overturning torque magnitude direction in XZ plane */
  tippingDirXZ: { x: number; z: number };
}

export interface CollisionReport {
  hasCollision: boolean;
  floorCollision: boolean;
  selfCollision: boolean;
  minFloorClearanceM: number;
  description: string | null;
}

export interface IKSolution {
  anglesDeg: JointAnglesDeg;
  reachable: boolean;
  clampedToLimit: boolean;
  wristSingularity: boolean;
  shoulderSingularity: boolean;
  positionErrorM: number;
  collisionDetected: boolean;
  /** Best valid IK branch index chosen */
  branchName: string;
}

// ---------- Vector & Matrix helpers ----------

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function wrapPi(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function degToRad6(deg: JointAnglesDeg): JointAnglesRad {
  return [deg[0] * DEG, deg[1] * DEG, deg[2] * DEG, deg[3] * DEG, deg[4] * DEG, deg[5] * DEG];
}

export function clampJointAnglesDeg(deg: JointAnglesDeg): JointAnglesDeg {
  return [
    clamp(deg[0], JOINT_SPECS[0].minDeg, JOINT_SPECS[0].maxDeg),
    clamp(deg[1], JOINT_SPECS[1].minDeg, JOINT_SPECS[1].maxDeg),
    clamp(deg[2], JOINT_SPECS[2].minDeg, JOINT_SPECS[2].maxDeg),
    clamp(deg[3], JOINT_SPECS[3].minDeg, JOINT_SPECS[3].maxDeg),
    clamp(deg[4], JOINT_SPECS[4].minDeg, JOINT_SPECS[4].maxDeg),
    clamp(deg[5], JOINT_SPECS[5].minDeg, JOINT_SPECS[5].maxDeg),
  ];
}

function mat4Mul(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16) as Mat4;
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4Trans(x: number, y: number, z: number): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}

function mat4RotX(a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}

function mat4RotY(a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

function mat4RotZ(a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mat4GetPos(m: Mat4): Vec3 {
  return { x: m[12], y: m[13], z: m[14] };
}

export function mat4TransformPoint(m: Mat4, p: [number, number, number]): Vec3 {
  return {
    x: m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    y: m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    z: m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  };
}

function mat4TransformDir(m: Mat4, d: [number, number, number]): Vec3 {
  return {
    x: m[0] * d[0] + m[4] * d[1] + m[8] * d[2],
    y: m[1] * d[0] + m[5] * d[1] + m[9] * d[2],
    z: m[2] * d[0] + m[6] * d[1] + m[10] * d[2],
  };
}

export function mat4ToMat3(m: Mat4): Mat3 {
  return [
    m[0], m[4], m[8],
    m[1], m[5], m[9],
    m[2], m[6], m[10],
  ];
}

function mat3Mul(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],

    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],

    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function mat3Transpose(m: Mat3): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vecSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vecDist(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// ---------- Forward Kinematics ----------

export function computeFK(
  anglesDeg: JointAnglesDeg,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): FKResult {
  const [q1, q2, q3, q4, q5, q6] = degToRad6(anglesDeg);
  const dims = getResolvedDimensions(config);
  const d1 = dims.shoulderHeight;
  const a2 = GEOMETRY_SPECS.upperArmLength;
  const a3 = GEOMETRY_SPECS.forearmLength;
  const wristOffsetZ = dims.wristOffsetZ;
  const d5x = GEOMETRY_SPECS.wristJ4ToJ5X;
  const d5y = dims.wristJ4ToJ5Y;
  const d5z = dims.j4StepZ;
  const d6 = dims.wristToFlange;
  const halfThick = dims.screenThickness * 0.5;

  // True CMES / UR 2-1-3 kinematic chain: J1(+Y), J2(-Z), J3(-Z), J4(-Z), J5(+Y), J6(+X)
  const t1 = mat4RotY(q1);
  const t2 = mat4Mul(t1, mat4Mul(mat4Trans(0, d1, 0), mat4RotZ(-q2)));
  const t3 = mat4Mul(t2, mat4Mul(mat4Trans(0, a2, 0), mat4RotZ(-q3)));
  const t4 = mat4Mul(t3, mat4Mul(mat4Trans(a3, 0, wristOffsetZ), mat4RotZ(-q4)));
  const t5 = mat4Mul(t4, mat4Mul(mat4Trans(d5x, d5y, d5z), mat4RotY(q5)));
  const t6 = mat4Mul(t5, mat4RotX(q6));

  const flange = mat4Mul(t6, mat4Trans(d6, 0, 0));
  const cube = mat4Mul(flange, mat4Trans(halfThick, 0, dims.screenOffsetZ));

  const frames: Mat4[] = [t1, t2, t3, t4, t5, t6];
  const jointAxes: Vec3[] = [
    mat4TransformDir(t1, [0, 1, 0]), // J1: +Y
    mat4TransformDir(t2, [0, 0, -1]), // J2: -Z
    mat4TransformDir(t3, [0, 0, -1]), // J3: -Z
    mat4TransformDir(t4, [0, 0, -1]), // J4: -Z (wrist 1 pitch)
    mat4TransformDir(t5, [0, 1, 0]), // J5: +Y (wrist 2 yaw)
    mat4TransformDir(t6, [1, 0, 0]), // J6: +X (tool flange roll)
  ];

  return {
    frames,
    flange,
    cube,
    positions: {
      base: { x: 0, y: 0, z: 0 },
      j1: mat4GetPos(t1),
      j2: mat4GetPos(t2),
      j3: mat4GetPos(t3),
      wrist: mat4GetPos(t5),
      flange: mat4GetPos(flange),
      cubeCenter: mat4GetPos(cube),
    },
    jointAxes,
  };
}

// ---------- Hybrid Analytical-Seeded + Damped Least Squares (DLS) IK for UR20-Style Offset Wrist ----------

/** Exact rotation error vector (axis * angle) from current rotation Rc to target rotation Rt */
function rotationErrorVec(rt: Mat3, rc: Mat3): Vec3 {
  const re = mat3Mul(rt, mat3Transpose(rc));
  const trace = re[0] + re[4] + re[8];
  const cosTheta = clamp((trace - 1) * 0.5, -1, 1);
  const theta = Math.acos(cosTheta);
  if (theta < 1e-6) {
    return { x: 0, y: 0, z: 0 };
  }
  const wx = re[7] - re[5];
  const wy = re[2] - re[6];
  const wz = re[3] - re[1];
  const sinTheta = Math.sin(theta);
  if (Math.abs(sinTheta) > 1e-4) {
    const s = theta / (2 * sinTheta);
    return { x: wx * s, y: wy * s, z: wz * s };
  }
  // Near pi: extract dominant axis from diagonal
  const ax = Math.sqrt(Math.max(0, (re[0] + 1) * 0.5));
  const ay = Math.sqrt(Math.max(0, (re[4] + 1) * 0.5));
  const az = Math.sqrt(Math.max(0, (re[8] + 1) * 0.5));
  const norm = Math.hypot(ax, ay, az) || 1;
  return {
    x: (ax / norm) * theta * (wx >= 0 ? 1 : -1),
    y: (ay / norm) * theta * (wy >= 0 ? 1 : -1),
    z: (az / norm) * theta * (wz >= 0 ? 1 : -1),
  };
}

/** Solve 6x6 linear system A * x = b via Gaussian elimination with partial pivoting */
function solveLinear6x6(A: number[][], b: number[]): number[] {
  const n = 6;
  const M: number[][] = [];
  for (let i = 0; i < n; i++) {
    M.push([...A[i], b[i]]);
  }
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > pivotVal) {
        pivotVal = val;
        pivotRow = r;
      }
    }
    if (pivotVal < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const diag = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / diag;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  const x = [0, 0, 0, 0, 0, 0];
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) > 1e-12 ? sum / M[i][i] : 0;
  }
  return x;
}

/** Analytical UR/CMES 2-1-3 seeds to jump close to distant targets before DLS refinement */
function computeAnalyticalSeeds(
  targetCubePos: Vec3,
  targetCubeRot: Mat3,
  currentAnglesDeg: JointAnglesDeg,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): JointAnglesDeg[] {
  const dims = getResolvedDimensions(config);
  const d1 = dims.shoulderHeight;
  const a2 = GEOMETRY_SPECS.upperArmLength;
  const a3 = GEOMETRY_SPECS.forearmLength;
  const tcpOffset =
    GEOMETRY_SPECS.wristJ4ToJ5X + dims.wristToFlange + GEOMETRY_SPECS.screenThickness * 0.5;
  const wristCenter: Vec3 = {
    x: targetCubePos.x - targetCubeRot[0] * tcpOffset,
    y: targetCubePos.y - targetCubeRot[3] * tcpOffset,
    z: targetCubePos.z - targetCubeRot[6] * tcpOffset,
  };
  const currentRad = degToRad6(currentAnglesDeg);
  const rHoriz = Math.hypot(wristCenter.x, wristCenter.z);
  const q1s =
    rHoriz < 0.02
      ? [currentRad[0]]
      : [
          wrapPi(Math.atan2(-wristCenter.z, wristCenter.x)),
          wrapPi(Math.atan2(-wristCenter.z, wristCenter.x) + Math.PI),
        ];
  const seeds: JointAnglesDeg[] = [[...currentAnglesDeg] as JointAnglesDeg];
  const minR = Math.abs(a2 - a3) + 1e-4;
  const maxR = a2 + a3 - 1e-4;

  for (const q1 of q1s) {
    let xp = wristCenter.x * Math.cos(q1) - wristCenter.z * Math.sin(q1);
    let yp = wristCenter.y - d1;
    let d = Math.hypot(xp, yp);
    if (d > maxR) {
      xp *= maxR / d;
      yp *= maxR / d;
      d = maxR;
    } else if (d < minR) {
      if (d > 1e-6) {
        xp *= minR / d;
        yp *= minR / d;
      } else {
        xp = 0;
        yp = minR;
      }
      d = minR;
    }
    const sinQ3 = clamp((a2 * a2 + a3 * a3 - d * d) / (2 * a2 * a3), -1, 1);
    const q3a = Math.asin(sinQ3);
    const q3b = sinQ3 >= 0 ? Math.PI - q3a : -Math.PI - q3a;
    for (const q3 of [q3a, q3b]) {
      const A = a2 - a3 * Math.sin(q3);
      const B = a3 * Math.cos(q3);
      if (A * A + B * B < 1e-9) continue;
      const q2 = wrapPi(Math.atan2(A * xp - B * yp, B * xp + A * yp));
      const fk3 = mat4Mul(
        mat4RotY(q1),
        mat4Mul(
          mat4Trans(0, d1, 0),
          mat4Mul(mat4RotZ(-q2), mat4Mul(mat4Trans(0, a2, 0), mat4RotZ(-q3))),
        ),
      );
      const rw = mat3Mul(mat3Transpose(mat4ToMat3(fk3)), targetCubeRot);
      // Extract RotZ(-q4) * RotY(q5) * RotX(q6): col0 = [c4*c5, -s4*c5, -s5]
      const q5a = Math.asin(clamp(-rw[6], -1, 1));
      const q5b = q5a >= 0 ? Math.PI - q5a : -Math.PI - q5a;
      for (const q5 of [q5a, q5b]) {
        const c5 = Math.cos(q5);
        let q4 = currentRad[3];
        let q6 = currentRad[5];
        if (Math.abs(c5) > 1e-3) {
          q4 = Math.atan2(-rw[3] / c5, rw[0] / c5);
          q6 = Math.atan2(rw[7] / c5, rw[8] / c5);
        } else {
          // Near J5 = ±90° (J4 and J6 axes parallel)
          q6 = wrapPi(Math.atan2(rw[1], rw[4]) - q4 * (rw[6] < 0 ? -1 : 1));
        }
        seeds.push(
          clampJointAnglesDeg([q1 * RAD, q2 * RAD, q3 * RAD, q4 * RAD, q5 * RAD, q6 * RAD]),
        );
      }
    }
  }
  return seeds;
}

/** Refine a seed pose against the exact offset-wrist FK using damped Levenberg-Marquardt Jacobian IK */
function refineIKDLS(
  seedDeg: JointAnglesDeg,
  targetCubePos: Vec3,
  targetCubeRot: Mat3,
  maxIters = 55,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): { anglesDeg: JointAnglesDeg; posErr: number; rotErr: number } {
  let q: JointAnglesDeg = [...seedDeg] as JointAnglesDeg;
  let posErr = 999;
  let rotErr = 999;
  const maxStepRad = 0.25;

  for (let iter = 0; iter < maxIters; iter++) {
    const fk = computeFK(q, config);
    const ep = vecSub(targetCubePos, fk.positions.cubeCenter);
    const er = rotationErrorVec(targetCubeRot, mat4ToMat3(fk.cube));
    posErr = Math.hypot(ep.x, ep.y, ep.z);
    rotErr = Math.hypot(er.x, er.y, er.z);
    if (posErr < 1e-4 && rotErr < 8e-4) break;

    const e = [ep.x, ep.y, ep.z, er.x, er.y, er.z];
    // Adaptive Levenberg-Marquardt damping for smooth handling near singularities
    const lambda = 0.015 + Math.min(0.18, posErr * 0.25 + rotErr * 0.08);
    const lamSq = lambda * lambda;

    // Geometric Jacobian columns: J[:,j] = [z_j × (p_tcp - p_j); z_j]
    const J: number[][] = [
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
    ];
    for (let j = 0; j < 6; j++) {
      const pj = mat4GetPos(fk.frames[j]);
      const zj = fk.jointAxes[j];
      const r = vecSub(fk.positions.cubeCenter, pj);
      const v = vecCross(zj, r);
      J[0][j] = v.x;
      J[1][j] = v.y;
      J[2][j] = v.z;
      J[3][j] = zj.x;
      J[4][j] = zj.y;
      J[5][j] = zj.z;
    }

    // Build A = J * J^T + lambda^2 * I
    const A: number[][] = [];
    for (let r = 0; r < 6; r++) {
      const row: number[] = [];
      for (let c = 0; c < 6; c++) {
        let sum = 0;
        for (let k = 0; k < 6; k++) sum += J[r][k] * J[c][k];
        row.push(sum + (r === c ? lamSq : 0));
      }
      A.push(row);
    }

    const y = solveLinear6x6(A, e);
    let maxDq = 0;
    const dq = [0, 0, 0, 0, 0, 0];
    for (let j = 0; j < 6; j++) {
      let sum = 0;
      for (let r = 0; r < 6; r++) sum += J[r][j] * y[r];
      dq[j] = sum;
      if (Math.abs(dq[j]) > maxDq) maxDq = Math.abs(dq[j]);
    }
    const scale = maxDq > maxStepRad ? maxStepRad / maxDq : 1;
    const nextQ: JointAnglesDeg = [
      q[0] + dq[0] * scale * RAD,
      q[1] + dq[1] * scale * RAD,
      q[2] + dq[2] * scale * RAD,
      q[3] + dq[3] * scale * RAD,
      q[4] + dq[4] * scale * RAD,
      q[5] + dq[5] * scale * RAD,
    ];
    q = clampJointAnglesDeg(nextQ);
  }
  return { anglesDeg: q, posErr, rotErr };
}

export function computeIK(
  targetCubePos: Vec3,
  targetCubeRot: Mat3,
  currentAnglesDeg: JointAnglesDeg,
  options?: {
    /** Prevent returning colliding poses (if false, still flags collisionDetected) */
    avoidCollisions?: boolean;
    config?: RobotDesignConfig;
  },
): IKSolution {
  const cfg = options?.config ?? DEFAULT_DESIGN_CONFIG;
  const seeds = computeAnalyticalSeeds(targetCubePos, targetCubeRot, currentAnglesDeg, cfg);
  let bestScore = Infinity;
  let bestAngles: JointAnglesDeg = [...currentAnglesDeg] as JointAnglesDeg;
  let bestPosErr = Infinity;
  let bestRotErr = Infinity;
  let bestCollision = false;
  let bestBranchName = 'cobot-dls';

  const weights = [1.4, 2.0, 1.8, 0.9, 1.0, 0.4];
  for (let s = 0; s < seeds.length; s++) {
    const res = refineIKDLS(seeds[s], targetCubePos, targetCubeRot, s === 0 ? 50 : 42, cfg);
    const col = checkCollisions(res.anglesDeg, undefined, cfg);
    let jointCost = 0;
    for (let i = 0; i < 6; i++) {
      jointCost += weights[i] * Math.abs(res.anglesDeg[i] - currentAnglesDeg[i]);
    }
    const collisionPenalty = col.hasCollision ? (options?.avoidCollisions === false ? 80 : 1200) : 0;
    const totalScore = res.posErr * 4000 + res.rotErr * 450 + jointCost * 0.2 + collisionPenalty;
    if (totalScore < bestScore) {
      bestScore = totalScore;
      bestAngles = res.anglesDeg;
      bestPosErr = res.posErr;
      bestRotErr = res.rotErr;
      bestCollision = col.hasCollision;
      bestBranchName = s === 0 ? 'contínuo · DLS' : 'offset · DLS';
    }
  }

  const fkFinal = computeFK(bestAngles, cfg);
  const rHoriz = Math.hypot(fkFinal.positions.wrist.x, fkFinal.positions.wrist.z);
  const shoulderSingularity = rHoriz < 0.02;
  // In CMES/UR 2-1-3 wrist (J4=-Z, J5=+Y, J6=+X), J4 and J6 align when J5 = ±90° (cos q5 = 0)
  const wristSingularity = Math.abs(Math.cos(bestAngles[4] * DEG)) < 0.02;
  const clampedToLimit = bestAngles.some((v, i) => v <= JOINT_SPECS[i].minDeg + 0.05 || v >= JOINT_SPECS[i].maxDeg - 0.05);

  return {
    anglesDeg: bestAngles,
    reachable: bestPosErr < 0.02 && bestRotErr < 0.08,
    clampedToLimit,
    wristSingularity,
    shoulderSingularity,
    positionErrorM: bestPosErr,
    collisionDetected: bestCollision,
    branchName: bestBranchName,
  };
}

// ---------- Collision Detection (Floor + Self-Collision) ----------

function closestDistSegmentToSegment(p1: Vec3, p2: Vec3, p3: Vec3, p4: Vec3): number {
  const d1 = vecSub(p2, p1);
  const d2 = vecSub(p4, p3);
  const r = vecSub(p1, p3);
  const a = vecDot(d1, d1);
  const e = vecDot(d2, d2);
  const f = vecDot(d2, r);

  let s = 0;
  let t = 0;
  if (a <= 1e-8 && e <= 1e-8) {
    return vecDist(p1, p3);
  }
  if (a <= 1e-8) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = vecDot(d1, r);
    if (e <= 1e-8) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = vecDot(d1, d2);
      const denom = a * e - b * b;
      if (denom !== 0) {
        s = clamp((b * f - c * e) / denom, 0, 1);
      } else {
        s = 0;
      }
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const c1 = { x: p1.x + d1.x * s, y: p1.y + d1.y * s, z: p1.z + d1.z * s };
  const c2 = { x: p3.x + d2.x * t, y: p3.y + d2.y * t, z: p3.z + d2.z * t };
  return vecDist(c1, c2);
}

/** Minimum Y among all 8 corners of the rotated IMAX screen */
export function getCubeMinY(
  screenTransform: Mat4,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): number {
  const dims = getResolvedDimensions(config);
  const hx = dims.screenThickness * 0.5;
  const hy = dims.screenHeight * 0.5;
  const hz = dims.screenWidth * 0.5;
  let minY = Infinity;
  for (const sx of [-hx, hx]) {
    for (const sy of [-hy, hy]) {
      for (const sz of [-hz, hz]) {
        const y =
          screenTransform[1] * sx +
          screenTransform[5] * sy +
          screenTransform[9] * sz +
          screenTransform[13];
        if (y < minY) minY = y;
      }
    }
  }
  return minY;
}

export function checkCollisions(
  anglesDeg: JointAnglesDeg,
  fkInput?: FKResult,
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): CollisionReport {
  const dims = getResolvedDimensions(config);
  const fk = fkInput ?? computeFK(anglesDeg, config);
  const { j3, wrist, flange, cubeCenter } = fk.positions;
  const floorSafeY = -0.002;
  const zOff = dims.armOffsetZ;

  const armBaseWorld = mat4TransformPoint(fk.frames[1], [0, 0, zOff]);
  const armTopWorld = mat4TransformPoint(fk.frames[1], [0, GEOMETRY_SPECS.upperArmLength, zOff]);

  const cubeMinY = getCubeMinY(fk.cube, config);
  const wristMinY = wrist.y - dims.wristDrumRadius;
  const elbowMinY = j3.y - dims.elbowDrumRadius;
  const flangeMinY = flange.y - dims.flangeRadius;

  const minFloorClearanceM = Math.min(cubeMinY, wristMinY, elbowMinY, flangeMinY);
  const floorCollision = minFloorClearanceM < floorSafeY;

  const baseP1: Vec3 = { x: 0, y: dims.baseThickness, z: 0 };
  const baseP2: Vec3 = { x: 0, y: Math.max(baseP1.y + 0.05, dims.shoulderHeight - 0.08), z: 0 };
  const foreStart = mat4TransformPoint(fk.frames[2], [0, 0, dims.forearmOffsetZ]);
  const foreEnd = mat4TransformPoint(fk.frames[2], [GEOMETRY_SPECS.forearmLength, 0, dims.forearmOffsetZ]);
  const forearmToBase = closestDistSegmentToSegment(foreStart, foreEnd, baseP1, baseP2);
  const cubeToBase = closestDistSegmentToSegment(
    baseP1,
    { x: 0, y: dims.shoulderHeight, z: 0 },
    cubeCenter,
    cubeCenter,
  );
  const cubeToUpperArm = closestDistSegmentToSegment(armBaseWorld, armTopWorld, cubeCenter, cubeCenter);

  let selfCollision = false;
  let description: string | null = null;

  if (floorCollision) {
    if (cubeMinY < floorSafeY) {
      description = 'Tela próxima ou abaixo do piso (y = 0)';
    } else if (wristMinY < floorSafeY) {
      description = 'Punho próximo ao piso (y = 0)';
    } else {
      description = 'Cotovelo próximo ao piso (y = 0)';
    }
  }

  // Min center distance: tapered column max half-depth 0.120 + forearm drum R=0.060 (+20 mm margin)
  if (forearmToBase < 0.2) {
    selfCollision = true;
    description = 'Autocolisão: antebraço com a base/coluna';
  } else if (cubeToBase < 0.22 && cubeCenter.y < dims.shoulderHeight + 0.12) {
    selfCollision = true;
    description = 'Autocolisão: tela com a base/coluna';
  } else if (cubeToUpperArm < 0.16 && Math.abs(anglesDeg[2]) > 120) {
    selfCollision = true;
    description = 'Autocolisão: tela com o braço superior';
  } else if (Math.abs(anglesDeg[1]) > 45 && Math.abs(anglesDeg[2]) < 15 && j3.y < 0.22) {
    selfCollision = true;
    description = 'Limite geométrico inferior atingido';
  }

  return {
    hasCollision: floorCollision || selfCollision,
    floorCollision,
    selfCollision,
    minFloorClearanceM,
    description,
  };
}

// ---------- Dynamics: Real-time Joint Torques & Overturning Stability ----------

const CATALOG_CACHE = new Map<string, LinkMassItem[]>();
function getLinkCatalog(config: RobotDesignConfig): LinkMassItem[] {
  const dims = getResolvedDimensions(config);
  const key = dims.baseVariant;
  let hit = CATALOG_CACHE.get(key);
  if (!hit) {
    hit = buildLinkMassCatalog(dims.screenMassKg, config);
    CATALOG_CACHE.set(key, hit);
  }
  return hit;
}

export function computeJointDynamicsAndStability(
  anglesDeg: JointAnglesDeg,
  velDegPerSec: JointAnglesDeg = [0, 0, 0, 0, 0, 0],
  accelDegPerSec2: JointAnglesDeg = [0, 0, 0, 0, 0, 0],
  fkInput?: FKResult,
  catalogArg?: LinkMassItem[],
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): {
  joints: JointDynamicsState[];
  stability: StabilityState;
} {
  const dims = getResolvedDimensions(config);
  const catalog = catalogArg ?? getLinkCatalog(config);
  const fk = fkInput ?? computeFK(anglesDeg, config);
  const gVec: Vec3 = { x: 0, y: -GRAVITY, z: 0 };

  // Precompute world CoM position and mass of every link item
  let totalMassKg = 0;
  let robotMassKg = 0;
  let payloadMassKg = 0;
  let comX = 0;
  let comY = 0;
  let comZ = 0;

  const worldItems = catalog.map((item) => {
    const pos =
      item.frameIndex < 0
        ? { x: item.localCom[0], y: item.localCom[1], z: item.localCom[2] }
        : mat4TransformPoint(fk.frames[item.frameIndex], item.localCom);
    totalMassKg += item.massKg;
    if (item.id === 'payload-screen') payloadMassKg += item.massKg;
    else robotMassKg += item.massKg;
    comX += pos.x * item.massKg;
    comY += pos.y * item.massKg;
    comZ += pos.z * item.massKg;
    return { ...item, worldCom: pos };
  });

  const systemCom: Vec3 = {
    x: comX / totalMassKg,
    y: comY / totalMassKg,
    z: comZ / totalMassKg,
  };

  const alphaRad = degToRad6(accelDegPerSec2);
  const omegaRad = degToRad6(velDegPerSec);

  // Compute torque at each joint i:
  // Static gravity torque: sum_{k with frame >= i} z_i · ((r_k - p_i) × (-m_k * g))
  // Dynamic inertial term (simplified Newton-Euler rigid body term from joint angular accelerations/velocities)
  const joints: JointDynamicsState[] = [];

  for (let i = 0; i < 6; i++) {
    const p_i = mat4GetPos(fk.frames[i]);
    const z_i = fk.jointAxes[i];
    let gravityTorque = 0;
    let effectiveInertia = 0;

    for (const item of worldItems) {
      if (item.frameIndex < i) continue;
      const r = vecSub(item.worldCom, p_i);
      // Force required to SUPPORT the link against gravity is -m * g = (0, +m*g, 0)
      const supportForce: Vec3 = { x: 0, y: -item.massKg * gVec.y, z: 0 };
      const moment = vecCross(r, supportForce);
      gravityTorque += vecDot(z_i, moment);

      // Exact parallel-axis theorem: I = z^T (R I_cm R^T) z + m * d^2 for the 5.005 × 3.50 × 0.008 m screen
      const rDotZ = vecDot(r, z_i);
      const rSq = vecDot(r, r);
      if (item.id === 'payload-screen') {
        const lx = dims.screenThickness;
        const ly = dims.screenHeight;
        const lz = dims.screenWidth;
        const f5 = fk.frames[5];
        const cx = z_i.x * f5[0] + z_i.y * f5[1] + z_i.z * f5[2];
        const cy = z_i.x * f5[4] + z_i.y * f5[5] + z_i.z * f5[6];
        const cz = z_i.x * f5[8] + z_i.y * f5[9] + z_i.z * f5[10];
        const ixx = (item.massKg * (ly * ly + lz * lz)) / 12;
        const iyy = (item.massKg * (lx * lx + lz * lz)) / 12;
        const izz = (item.massKg * (lx * lx + ly * ly)) / 12;
        const iScreenCm = ixx * cx * cx + iyy * cy * cy + izz * cz * cz;
        const perpDistSq = Math.max(0, rSq - rDotZ * rDotZ);
        effectiveInertia += iScreenCm + item.massKg * perpDistSq;
      } else {
        const perpDistSq = Math.max(0.002, rSq - rDotZ * rDotZ);
        effectiveInertia += item.massKg * perpDistSq;
      }
    }

    // Dynamic torque from angular acceleration + mild Coriolis/viscous contribution
    const dynTorque = effectiveInertia * alphaRad[i] + 0.04 * effectiveInertia * omegaRad[i] * Math.abs(omegaRad[i]);
    const totalTorque = gravityTorque + dynTorque;
    const spec = JOINT_SPECS[i];
    const absTorqueNm = Math.abs(totalTorque);
    const limitPct = (absTorqueNm / spec.ratedTorqueNm) * 100;
    const atLimit =
      anglesDeg[i] <= spec.minDeg + 0.1 || anglesDeg[i] >= spec.maxDeg - 0.1;

    joints.push({
      id: spec.id,
      label: spec.label,
      angleDeg: anglesDeg[i],
      torqueNm: totalTorque,
      gravityTorqueNm: gravityTorque,
      dynamicTorqueNm: dynTorque,
      absTorqueNm,
      limitPct,
      ratedTorqueNm: spec.ratedTorqueNm,
      peakTorqueNm: spec.peakTorqueNm,
      atLimit,
      overload: absTorqueNm > spec.ratedTorqueNm,
    });
  }

  // Overturning stability about the circular Ø340 mm base perimeter
  const horizontalOffset = Math.hypot(systemCom.x, systemCom.z);
  const tippingMomentStatic = totalMassKg * GRAVITY * horizontalOffset;
  // Only pitch acceleration (J2) drives horizontal overturning; vertical yaw (J1) creates torsional shear only
  const dynamicOverturn = Math.abs(joints[1].dynamicTorqueNm) * 0.65;
  const tippingMomentNm = tippingMomentStatic + dynamicOverturn;

  const effectiveBaseR = dims.baseRadius;
  const restoringMomentFreeNm = totalMassKg * GRAVITY * effectiveBaseR;
  const freeBaseSafetyFactor =
    tippingMomentNm > 1e-3 ? restoringMomentFreeNm / tippingMomentNm : 99.9;

  // Anchored base with 8× M16 grade 10.9 bolts on dims.anchorRadius:
  const nBolts = GEOMETRY_SPECS.anchorCount;
  const rBolt = dims.anchorRadius;
  let sumTensionLeverSq = 0;
  for (let b = 0; b < nBolts; b++) {
    // 22.5° offset places all 8 M16 bolts clear outside the base column corners
    const theta = ((b + 0.5) / nBolts) * Math.PI * 2;
    const xBolt = rBolt * Math.cos(theta);
    if (xBolt < -1e-4) {
      const d = effectiveBaseR - xBolt;
      sumTensionLeverSq += d * d;
    }
  }
  const excessMoment = Math.max(0, tippingMomentNm - restoringMomentFreeNm);
  const maxBoltDistance = effectiveBaseR + rBolt;
  const maxBoltTensionN = (excessMoment * maxBoltDistance) / sumTensionLeverSq;
  const boltMomentCapacity =
    GEOMETRY_SPECS.anchorDesignPulloutN * (sumTensionLeverSq / maxBoltDistance);
  const totalAnchoredCapacityNm = restoringMomentFreeNm + boltMomentCapacity;
  const anchoredSafetyFactor =
    tippingMomentNm > 1e-3 ? totalAnchoredCapacityNm / tippingMomentNm : 99.9;

  const tippingDirXZ =
    horizontalOffset > 1e-4
      ? { x: systemCom.x / horizontalOffset, z: systemCom.z / horizontalOffset }
      : { x: 1, z: 0 };

  return {
    joints,
    stability: {
      totalMassKg: +totalMassKg.toFixed(1),
      robotMassKg: +robotMassKg.toFixed(1),
      payloadMassKg: +payloadMassKg.toFixed(1),
      systemCom,
      horizontalReachM: Math.hypot(fk.positions.cubeCenter.x, fk.positions.cubeCenter.z),
      tippingMomentNm,
      restoringMomentFreeNm,
      freeBaseSafetyFactor,
      freeBaseIsStable: freeBaseSafetyFactor >= 2.0,
      anchoredSafetyFactor,
      anchoredIsStable: anchoredSafetyFactor >= 2.0,
      maxBoltTensionN,
      boltCapacityN: GEOMETRY_SPECS.anchorDesignPulloutN,
      tippingDirXZ,
    },
  };
}

// ---------- Motion Profile (Smooth accel/decel with per-axis max speed) ----------

export interface AxisMotionState {
  currentDeg: JointAnglesDeg;
  velocityDeg: JointAnglesDeg;
  accelDeg: JointAnglesDeg;
}

/**
 * Advance each joint smoothly toward targetDeg respecting per-axis max speed & acceleration.
 * Uses analytical braking-distance envelope so joints accelerate cleanly and settle without overshoot.
 */
export function stepJointMotion(
  state: AxisMotionState,
  targetDeg: JointAnglesDeg,
  dt: number,
): { state: AxisMotionState; settled: boolean } {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
  const nextCurrent: JointAnglesDeg = [...state.currentDeg] as JointAnglesDeg;
  const nextVel: JointAnglesDeg = [...state.velocityDeg] as JointAnglesDeg;
  const nextAccel: JointAnglesDeg = [0, 0, 0, 0, 0, 0];
  let settled = true;

  // Compute synchronized move horizon so all 6 axes arrive together (prevents J2 outrunning J3 into floor)
  let maxMoveTime = 0;
  for (let i = 0; i < 6; i++) {
    const spec = JOINT_SPECS[i];
    const target = clamp(targetDeg[i], spec.minDeg, spec.maxDeg);
    const err = Math.abs(target - state.currentDeg[i]);
    if (err >= 0.03) {
      maxMoveTime = Math.max(maxMoveTime, err / spec.maxSpeedDegPerSec);
    }
  }

  for (let i = 0; i < 6; i++) {
    const spec = JOINT_SPECS[i];
    const target = clamp(targetDeg[i], spec.minDeg, spec.maxDeg);
    const err = target - state.currentDeg[i];
    const v = state.velocityDeg[i];
    const vMax = spec.maxSpeedDegPerSec;
    const aMax = spec.maxAccelDegPerSec2;

    if (Math.abs(err) < 0.03 && Math.abs(v) < 0.08) {
      nextCurrent[i] = target;
      nextVel[i] = 0;
      nextAccel[i] = 0;
      continue;
    }

    settled = false;
    const vSync = maxMoveTime > 1e-4 ? Math.abs(err) / maxMoveTime : vMax;
    const vCruise = Math.min(vMax, vSync, Math.sqrt(2 * aMax * Math.abs(err) * 0.78));
    const vDes = Math.sign(err) * vCruise;
    const dv = vDes - v;
    const maxDv = aMax * safeDt;
    const appliedDv = clamp(dv, -maxDv, maxDv);
    const newV = v + appliedDv;
    const newPos = state.currentDeg[i] + newV * safeDt;

    // Prevent crossing target
    if ((err > 0 && newPos >= target) || (err < 0 && newPos <= target)) {
      nextCurrent[i] = target;
      nextVel[i] = 0;
      nextAccel[i] = clamp((0 - v) / safeDt, -aMax, aMax);
    } else {
      nextCurrent[i] = clamp(newPos, spec.minDeg, spec.maxDeg);
      nextVel[i] = newV;
      nextAccel[i] = appliedDv / safeDt;
    }
  }

  return {
    state: {
      currentDeg: nextCurrent,
      velocityDeg: nextVel,
      accelDeg: nextAccel,
    },
    settled,
  };
}
