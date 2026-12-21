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
  PRESET_POSES,
  type JointAnglesDeg,
  type RobotDesignConfig,
} from './specs';

const ALL_VARIANTS: RobotDesignConfig[] = [
  { baseVariant: 'A', wristVariant: 'A' },
  { baseVariant: 'A', wristVariant: 'B' },
  { baseVariant: 'B', wristVariant: 'A' },
  { baseVariant: 'B', wristVariant: 'B' },
];

function approxEqual(actual: number, expected: number, tol = 1e-3, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${actual} to be within ${tol} of ${expected}`,
  );
}

test('FK at zero pose matches exact dimensions across Base A/B and Wrist A/B', () => {
  const fkAA = computeFK([0, 0, 0, 0, 0, 0], { baseVariant: 'A', wristVariant: 'A' });
  approxEqual(fkAA.positions.j2.y, 0.8, 1e-4, 'Base A j2.y');
  approxEqual(fkAA.positions.j3.y, 1.9, 1e-4, 'Base A j3.y');
  approxEqual(fkAA.positions.wrist.x, 1.08, 1e-4, 'wrist.x');
  approxEqual(fkAA.positions.flange.x, 1.228, 1e-4, 'Wrist A flange.x');
  approxEqual(fkAA.positions.cubeCenter.x, 1.428, 1e-4, 'Wrist A cube.x');

  const fkBB = computeFK([0, 0, 0, 0, 0, 0], { baseVariant: 'B', wristVariant: 'B' });
  approxEqual(fkBB.positions.j2.y, 0.42, 1e-4, 'Base B j2.y');
  approxEqual(fkBB.positions.j3.y, 1.52, 1e-4, 'Base B j3.y');
  approxEqual(fkBB.positions.flange.x, 1.166, 1e-4, 'Wrist B flange.x');
  approxEqual(fkBB.positions.cubeCenter.x, 1.366, 1e-4, 'Wrist B cube.x');
});

test('Minimalist 2-1-3 wrist maintains exact J3->J4 and J4->J5 geometry invariants', () => {
  for (const cfg of ALL_VARIANTS) {
    const fk = computeFK([32, 28, -45, 70, 52, -110], cfg);
    const j3 = fk.positions.j3;
    const j4 = { x: fk.frames[3][12], y: fk.frames[3][13], z: fk.frames[3][14] };
    const j5 = fk.positions.wrist;
    const dist34 = Math.hypot(j4.x - j3.x, j4.y - j3.y, j4.z - j3.z);
    const exp34 = Math.hypot(GEOMETRY_SPECS.forearmLength, GEOMETRY_SPECS.wristOffsetZ);
    approxEqual(dist34, exp34, 1e-4, 'J3->J4 forearm invariant');

    const dist45 = Math.hypot(j5.x - j4.x, j5.y - j4.y, j5.z - j4.z);
    const exp45 = Math.hypot(GEOMETRY_SPECS.wristJ4ToJ5X, GEOMETRY_SPECS.wristJ4ToJ5Y);
    approxEqual(dist45, exp45, 1e-4, 'J4->J5 wrist bridge invariant');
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
      const ik = computeIK(fk.positions.cubeCenter, mat4ToMat3(fk.cube), pose, { config: cfg });
      assert.ok(ik.reachable, `${cfg.baseVariant}/${cfg.wristVariant} pose ${pose} should be reachable`);
      assert.ok(
        ik.positionErrorM < 0.005,
        `${cfg.baseVariant}/${cfg.wristVariant} IK position error ${ik.positionErrorM} too large`,
      );
    }
  }
});

test('IK handles wrist singularity (J5 = 90°) smoothly without NaN', () => {
  const singularPose: JointAnglesDeg = [15, 25, -35, 40, 90, -25];
  const fk = computeFK(singularPose);
  const ik = computeIK(fk.positions.cubeCenter, mat4ToMat3(fk.cube), singularPose);
  assert.equal(ik.wristSingularity, true, 'should detect J5=90° wrist singularity');
  assert.ok(ik.positionErrorM < 0.005, 'should maintain position accurately at wrist singularity');
  for (let i = 0; i < 6; i++) {
    assert.ok(Number.isFinite(ik.anglesDeg[i]), `joint ${i} must be finite`);
  }
});

test('Joint limits clamp strictly to specification', () => {
  const clamped = clampJointAnglesDeg([200, -120, 180, -250, 220, 420]);
  assert.deepEqual(clamped, [170, -60, 140, -150, 165, 360]);
});

test('Collision guard detects floor penetration and all preset poses are collision-free across ALL 4 variants', () => {
  for (const cfg of ALL_VARIANTS) {
    const hitFloor = checkCollisions([0, 90, 0, 0, 0, 0], undefined, cfg);
    assert.equal(hitFloor.floorCollision, true, `${cfg.baseVariant}/${cfg.wristVariant} floor hit`);
    assert.equal(hitFloor.hasCollision, true);

    for (const preset of PRESET_POSES) {
      const col = checkCollisions(preset.anglesDeg, undefined, cfg);
      assert.equal(
        col.hasCollision,
        false,
        `${cfg.baseVariant}/${cfg.wristVariant} preset "${preset.label}" collision: ${col.description}`,
      );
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
    const expectedReach = cfg.wristVariant === 'A' ? 2.528 : 2.466;
    approxEqual(stability.horizontalReachM, expectedReach, 0.01, 'max horizontal reach');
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

