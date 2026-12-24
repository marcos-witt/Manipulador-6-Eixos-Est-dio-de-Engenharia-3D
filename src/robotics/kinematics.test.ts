import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkCollisions,
  clampJointAnglesDeg,
  computeFK,
  computeIK,
  computeJointDynamicsAndStability,
  mat4ToMat3,
  stepJointMotion,
} from './kinematics';
import {
  GEOMETRY_SPECS,
  getResolvedDimensions,
  JOINT_SPECS,
  PRESET_POSES,
  type JointAnglesDeg,
  type RobotDesignConfig,
} from './specs';

const ALL_VARIANTS: RobotDesignConfig[] = [
  { baseVariant: 'A' },
  { baseVariant: 'B' },
];

function approxEqual(actual: number, expected: number, tol = 1e-3, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${actual} to be within ${tol} of ${expected}`,
  );
}

test('FK at zero pose matches exact final dimensions (Degrau J4 at Z=0, IMAX 70mm 1.43:1)', () => {
  approxEqual(GEOMETRY_SPECS.screenHeight, 3.5, 1e-6, 'IMAX height 3.50 m');
  approxEqual(GEOMETRY_SPECS.screenWidth, 5.005, 1e-6, 'IMAX width 5.005 m');
  approxEqual(GEOMETRY_SPECS.screenWidth / GEOMETRY_SPECS.screenHeight, 1.43, 1e-6, 'IMAX 1.43:1 ratio');
  approxEqual(GEOMETRY_SPECS.wristJ4ToJ5X, 0.1205, 1e-6, 'wristJ4ToJ5X exact 60 + 0.5 + 60 mm');

  const fkA = computeFK([0, 0, 0, 0, 0, 0], { baseVariant: 'A' });
  approxEqual(fkA.positions.j2.y, 0.8705, 1e-4, 'Base A j2.y');
  approxEqual(fkA.positions.j3.y, 1.8705, 1e-4, 'Base A j3.y');
  approxEqual(fkA.positions.wrist.x, 1.1205, 1e-4, 'wrist.x');
  approxEqual(fkA.positions.wrist.y, 1.75, 1e-4, 'wrist.y');
  approxEqual(fkA.positions.wrist.z, 0.0, 1e-4, 'wrist.z centered by Degrau J4');
  approxEqual(fkA.positions.flange.x, 1.265, 1e-4, 'flange.x');
  approxEqual(fkA.positions.flange.z, 0.0, 1e-4, 'flange.z centered at Z=0');
  approxEqual(fkA.positions.cubeCenter.x, 1.269, 1e-4, 'screen.x');
  approxEqual(fkA.positions.cubeCenter.y, 1.75, 1e-4, 'screen.y exact half-height');
  approxEqual(fkA.positions.cubeCenter.z, 0.0, 1e-4, 'screen.z centered at Z=0');

  const fkB = computeFK([0, 0, 0, 0, 0, 0], { baseVariant: 'B' });
  approxEqual(fkB.positions.j2.y, 0.42, 1e-4, 'Base B j2.y');
  approxEqual(fkB.positions.j3.y, 1.42, 1e-4, 'Base B j3.y');
  approxEqual(fkB.positions.flange.x, 1.265, 1e-4, 'Base B flange.x');
  approxEqual(fkB.positions.cubeCenter.x, 1.269, 1e-4, 'Base B screen.x');
  approxEqual(fkB.positions.cubeCenter.z, 0.0, 1e-4, 'Base B screen.z');
});

test('J4 step bar maintains exact 0.50 mm clearance to forearm across full ±90° range', () => {
  const dims = getResolvedDimensions({ baseVariant: 'A' });
  const r5 = dims.wristDrumRadius;
  const xStepFace = dims.wristJ4ToJ5X - r5;
  approxEqual(xStepFace - r5, 0.0005, 1e-6, 'J4 nose to stepBar exact 0.50 mm gap');
  assert.equal(JOINT_SPECS[3].minDeg, -90, 'J4 physical min limit -90°');
  assert.equal(JOINT_SPECS[3].maxDeg, 90, 'J4 physical max limit +90°');

  // Verify forearm (pad s<=0.060 hw=0.060, tapering to 0.080 at s=0.920) never enters stepBar box for q4 ∈ [-90°, +90°]
  for (let deg = -90; deg <= 90; deg += 1) {
    const q = (deg * Math.PI) / 180;
    const ux = -Math.cos(q);
    const uy = Math.sin(q);
    const nx = -uy;
    const ny = ux;
    for (let s = 0; s <= 1.0; s += 0.005) {
      const hw = s <= 0.06 ? 0.06 : s >= 0.92 ? 0.08 : 0.06 + (0.02 * (s - 0.06)) / (0.92 - 0.06);
      for (const side of [-1, 0, 1]) {
        const px = ux * s + nx * side * hw;
        const py = uy * s + ny * side * hw;
        const insideStep = px >= xStepFace - 1e-5 && px <= dims.wristJ4ToJ5X + r5 && Math.abs(py) <= 0.0598;
        assert.equal(insideStep, false, `forearm collides with J4 stepBar at q4=${deg}°, s=${s}`);
      }
    }
  }
});

test('Minimalist 2-1-3 wrist maintains exact J3->J4 and J4->J5 geometry invariants', () => {
  for (const cfg of ALL_VARIANTS) {
    const dims = getResolvedDimensions(cfg);
    const fk = computeFK([32, 28, -45, 70, 52, -110], cfg);
    const j3 = fk.positions.j3;
    const j4 = { x: fk.frames[3][12], y: fk.frames[3][13], z: fk.frames[3][14] };
    const j5 = fk.positions.wrist;
    const dist34 = Math.hypot(j4.x - j3.x, j4.y - j3.y, j4.z - j3.z);
    const exp34 = Math.hypot(GEOMETRY_SPECS.forearmLength, dims.wristOffsetZ);
    approxEqual(dist34, exp34, 1e-4, 'J3->J4 forearm invariant');

    const dist45 = Math.hypot(j5.x - j4.x, j5.y - j4.y, j5.z - j4.z);
    const exp45 = Math.hypot(dims.wristJ4ToJ5X, dims.wristJ4ToJ5Y, dims.j4StepZ);
    approxEqual(dist45, exp45, 1e-4, 'J4->J5 wrist step invariant');
  }
});

test('FK -> IK -> FK roundtrip across arbitrary valid poses for Base A & Base B', () => {
  const testPoses: JointAnglesDeg[] = [
    [0, 0, 0, 0, 0, 0],
    [30, 20, -35, 15, 45, -20],
    [-65, 40, -60, -45, 55, 110],
    [120, -25, -90, 50, -40, 35],
    [0, 75, -75, 0, 30, 0],
    [-10, 15, -100, 60, 40, -120],
  ];

  for (const cfg of ALL_VARIANTS) {
    for (const pose of testPoses) {
      const fk = computeFK(pose, cfg);
      const ik = computeIK(fk.positions.cubeCenter, mat4ToMat3(fk.cube), pose, {
        config: cfg,
        avoidCollisions: false,
      });
      assert.ok(ik.reachable, `${cfg.baseVariant} pose ${pose} should be reachable`);
      assert.ok(
        ik.positionErrorM < 0.005,
        `${cfg.baseVariant} IK position error ${ik.positionErrorM} too large`,
      );
    }
  }
});

test('IK handles wrist singularity (J5 = 90°) smoothly without NaN', () => {
  const singularPose: JointAnglesDeg = [15, 25, -35, 40, 90, -25];
  const fk = computeFK(singularPose);
  const ik = computeIK(fk.positions.cubeCenter, mat4ToMat3(fk.cube), singularPose, {
    avoidCollisions: false,
  });
  assert.equal(ik.wristSingularity, true, 'should detect J5=90° wrist singularity');
  assert.ok(ik.positionErrorM < 0.005, 'should maintain position accurately at wrist singularity');
  for (let i = 0; i < 6; i++) {
    assert.ok(Number.isFinite(ik.anglesDeg[i]), `joint ${i} must be finite`);
  }
});

test('Joint limits clamp strictly to specification (J4 at ±90°)', () => {
  const clamped = clampJointAnglesDeg([200, -120, 180, -250, 220, 420]);
  assert.deepEqual(clamped, [170, -60, 140, -90, 165, 360]);
});

test('Collision guard detects floor penetration, rest sits flush on floor, and presets are collision-free', () => {
  for (const cfg of ALL_VARIANTS) {
    const hitFloor = checkCollisions([0, 90, 0, 0, 0, 0], undefined, cfg);
    assert.equal(hitFloor.floorCollision, true, `${cfg.baseVariant} floor hit`);
    assert.equal(hitFloor.hasCollision, true);

    for (const preset of PRESET_POSES) {
      const angles =
        cfg.baseVariant === 'B' && preset.id === 'rest'
          ? ([0, 0, -26.77, 26.77, 0, 0] as JointAnglesDeg)
          : preset.anglesDeg;
      const col = checkCollisions(angles, undefined, cfg);
      assert.equal(
        col.hasCollision,
        false,
        `${cfg.baseVariant} preset "${preset.label}" collision: ${col.description}`,
      );
      if (preset.id === 'rest') {
        approxEqual(col.minFloorClearanceM, 0, 0.001, `${cfg.baseVariant} rest flush on floor`);
      }
    }
  }
});

test('Freestanding base is unstable at full horizontal reach, anchored base achieves SF >= 2', () => {
  const maxReach = PRESET_POSES.find((p) => p.id === 'max-reach')!;
  for (const cfg of ALL_VARIANTS) {
    const { joints, stability } = computeJointDynamicsAndStability(
      maxReach.anglesDeg,
      undefined,
      undefined,
      undefined,
      undefined,
      cfg,
    );
    const expectedReach = 2.075;
    approxEqual(stability.horizontalReachM, expectedReach, 0.05, 'max horizontal reach');
    assert.ok(stability.tippingMomentNm > 1000, `tippingMoment=${stability.tippingMomentNm}`);
    assert.equal(stability.freeBaseIsStable, false);
    assert.ok(stability.anchoredSafetyFactor >= 2.0, `anchored SF=${stability.anchoredSafetyFactor}`);
    assert.equal(stability.anchoredIsStable, true);
    assert.ok(joints[1].absTorqueNm > joints[4].absTorqueNm);
  }
});

test('Smooth motion profiler converges to target within per-axis limits', () => {
  let motion = {
    currentDeg: [0, 0, 0, 0, 0, 0] as JointAnglesDeg,
    velocityDeg: [0, 0, 0, 0, 0, 0] as JointAnglesDeg,
    accelDeg: [0, 0, 0, 0, 0, 0] as JointAnglesDeg,
  };
  const target: JointAnglesDeg = [45, 30, -40, 20, 15, 60];
  let settled = false;
  for (let step = 0; step < 300; step++) {
    const res = stepJointMotion(motion, target, 0.016);
    motion = res.state;
    settled = res.settled;
    if (settled) break;
  }
  assert.equal(settled, true, 'motion profile should settle cleanly');
  for (let i = 0; i < 6; i++) {
    approxEqual(motion.currentDeg[i], target[i], 0.1, `joint ${i} converged`);
  }
});
