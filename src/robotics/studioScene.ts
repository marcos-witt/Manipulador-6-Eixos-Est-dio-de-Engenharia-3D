import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRobotMaterials } from './materials';
import { buildIndustrialRobot } from './robotBuilder';
import {
  checkCollisions,
  clampJointAnglesDeg,
  computeFK,
  computeIK,
  computeJointDynamicsAndStability,
  stepJointMotion,
  type AxisMotionState,
  type CollisionReport,
  type JointDynamicsState,
  type Mat3,
  type StabilityState,
} from './kinematics';
import {
  DEFAULT_DESIGN_CONFIG,
  DEMO_WAYPOINTS,
  PRESET_POSES,
  type JointAnglesDeg,
  type RobotDesignConfig,
} from './specs';

export type IKDragMode = 'off' | 'translate' | 'rotate';

export interface RobotTelemetrySnapshot {
  anglesDeg: JointAnglesDeg;
  targetDeg: JointAnglesDeg;
  joints: JointDynamicsState[];
  stability: StabilityState;
  collision: CollisionReport;
  cubePos: { x: number; y: number; z: number };
  ikStatus: {
    reachable: boolean;
    wristSingularity: boolean;
    shoulderSingularity: boolean;
    clampedToLimit: boolean;
    branchName: string;
    positionErrorM: number;
  };
  isMoving: boolean;
  demoPlaying: boolean;
  activePreset: string | null;
  designConfig: RobotDesignConfig;
}

export interface StudioSceneHandle {
  setTargetAngle: (jointIndex: number, deg: number) => void;
  setPresetPose: (presetId: string, anglesDeg: JointAnglesDeg) => void;
  setDemoPlaying: (playing: boolean) => void;
  setAxesVisible: (visible: boolean) => void;
  setWorkspaceVisible: (visible: boolean) => void;
  setIKDragMode: (mode: IKDragMode) => void;
  setDesignConfig: (config: RobotDesignConfig) => void;
  resetCamera: () => void;
  dispose: () => void;
}

const _vec3A = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _mat4A = new THREE.Matrix4();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createStudioScene(
  mountEl: HTMLElement,
  onTelemetry: (snapshot: RobotTelemetrySnapshot) => void,
  initialConfig: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): StudioSceneHandle {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(mountEl.clientWidth, 320);
  const height = Math.max(mountEl.clientHeight, 240);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('aria-label', 'Cena 3D interativa do braço robótico de 6 eixos');
  renderer.domElement.setAttribute('data-testid', 'robot-canvas');
  mountEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const bgColor = new THREE.Color(0xdce0e7);
  scene.background = bgColor;
  scene.fog = new THREE.Fog(0xdce0e7, 18, 42);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 90);
  const defaultCamPos = new THREE.Vector3(7.4, 3.2, 8.6);
  const defaultCamTarget = new THREE.Vector3(0.55, 1.95, 0.1);
  camera.position.copy(defaultCamPos);

  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.target.copy(defaultCamTarget);
  orbit.enableDamping = !isSoftwareGl;
  orbit.dampingFactor = 0.06;
  orbit.maxPolarAngle = Math.PI * 0.492;
  orbit.minDistance = 1.6;
  orbit.maxDistance = 24.0;
  orbit.update();

  // Balanced warm/cool 3-point studio lighting rig
  const hemi = new THREE.HemisphereLight(0xf1f5fc, 0xb8bec8, 0.66);
  hemi.position.set(0, 12, 0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.15);
  keyLight.position.set(5.8, 8.2, 5.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -6.0;
  keyLight.shadow.camera.right = 6.0;
  keyLight.shadow.camera.top = 6.2;
  keyLight.shadow.camera.bottom = -1.8;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xcfe0f5, 0.85);
  fillLight.position.set(-5.0, 3.2, 2.6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 1.0);
  rimLight.position.set(-2.5, 4.5, -5.0);
  scene.add(rimLight);

  let designConfig: RobotDesignConfig = { ...initialConfig };
  let axesVisibleState = false;
  let workspaceVisibleState = false;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const mats = createRobotMaterials(maxAniso);
  let robot = buildIndustrialRobot(mats, designConfig);
  scene.add(robot.root);

  // Studio floor with full 360° reach markings
  const floorGeo = new THREE.PlaneGeometry(12, 12);
  const floorMesh = new THREE.Mesh(floorGeo, mats.floorMaterial);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const outerFloorGeo = new THREE.CircleGeometry(46, 64);
  const outerFloorMat = new THREE.MeshStandardMaterial({
    color: 0xcfd4dc,
    metalness: 0.02,
    roughness: 0.84,
  });
  const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
  outerFloor.rotation.x = -Math.PI / 2;
  outerFloor.position.y = -0.004;
  outerFloor.receiveShadow = true;
  scene.add(outerFloor);

  // Soft radial contact shadow grounded beneath Ø340 mm base cylinder
  const shadowGeo = new THREE.CircleGeometry(0.31, 48);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadowMaterial);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.002;
  scene.add(contactShadow);

  // Subtle projected Center-of-Mass marker on floor
  const comMarkerGroup = new THREE.Group();
  const comRingGeo = new THREE.RingGeometry(0.042, 0.062, 32);
  const comRingMat = new THREE.MeshBasicMaterial({
    color: 0x1f5eff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const comRing = new THREE.Mesh(comRingGeo, comRingMat);
  comRing.rotation.x = -Math.PI / 2;
  comRing.position.y = 0.006;
  const comDotGeo = new THREE.CircleGeometry(0.02, 20);
  const comDot = new THREE.Mesh(comDotGeo, comRingMat);
  comDot.rotation.x = -Math.PI / 2;
  comDot.position.y = 0.007;
  comMarkerGroup.add(comRing, comDot);
  scene.add(comMarkerGroup);

  // TransformControls gizmo for dragging the cube in IK mode
  const ikTargetProxy = new THREE.Object3D();
  ikTargetProxy.position.set(1.4, 1.9, 0);
  scene.add(ikTargetProxy);

  const transformControls = new TransformControls(camera, renderer.domElement);
  transformControls.setSize(0.85);
  transformControls.setSpace('world');
  scene.add(transformControls.getHelper());
  transformControls.detach();

  const restPose: JointAnglesDeg = [...PRESET_POSES[0].anglesDeg] as JointAnglesDeg;
  let motion: AxisMotionState = {
    currentDeg: [...restPose] as JointAnglesDeg,
    velocityDeg: [0, 0, 0, 0, 0, 0],
    accelDeg: [0, 0, 0, 0, 0, 0],
  };
  let targetDeg: JointAnglesDeg = [...restPose] as JointAnglesDeg;
  let demoPlaying = false;
  let demoWaypointIdx = 1;
  let demoHoldTimer = 0;
  let activePreset: string | null = 'rest';
  let ikDragMode: IKDragMode = 'off';
  let isDraggingGizmo = false;
  let camTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  let lastIKStatus = {
    reachable: true,
    wristSingularity: false,
    shoulderSingularity: false,
    clampedToLimit: false,
    branchName: 'frente · cot-baixo',
    positionErrorM: 0,
  };

  let lastTelemetryEmit = 0;
  let disposed = false;
  let frameId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let lastTickMs = performance.now();

  const syncProxyToCube = () => {
    robot.root.updateMatrixWorld(true);
    robot.targetAnchor.getWorldPosition(_vec3A);
    robot.targetAnchor.getWorldQuaternion(_quatA);
    ikTargetProxy.position.copy(_vec3A);
    ikTargetProxy.quaternion.copy(_quatA);
  };

  const emitTelemetry = (force = false) => {
    const now = performance.now();
    if (!force && now - lastTelemetryEmit < 85) return;
    lastTelemetryEmit = now;

    const fk = computeFK(motion.currentDeg, designConfig);
    const col = checkCollisions(motion.currentDeg, fk, designConfig);
    const { joints, stability } = computeJointDynamicsAndStability(
      motion.currentDeg,
      motion.velocityDeg,
      motion.accelDeg,
      fk,
      undefined,
      designConfig,
    );

    comMarkerGroup.position.set(stability.systemCom.x, 0, stability.systemCom.z);
    comRingMat.color.setHex(stability.freeBaseIsStable ? 0x188038 : 0x1f5eff);

    const isMoving = motion.velocityDeg.some((v) => Math.abs(v) > 0.1) || demoPlaying;

    onTelemetry({
      anglesDeg: [...motion.currentDeg] as JointAnglesDeg,
      targetDeg: [...targetDeg] as JointAnglesDeg,
      joints,
      stability,
      collision: col,
      cubePos: { ...fk.positions.cubeCenter },
      ikStatus: { ...lastIKStatus },
      isMoving,
      demoPlaying,
      activePreset,
      designConfig: { ...designConfig },
    });
  };

  const applyCollisionGuard = (proposed: JointAnglesDeg, fallback: JointAnglesDeg): JointAnglesDeg => {
    const clamped = clampJointAnglesDeg(proposed);
    if (!checkCollisions(clamped, undefined, designConfig).hasCollision) return clamped;

    let lo = 0;
    let hi = 1;
    let safe = fallback;
    for (let iter = 0; iter < 10; iter++) {
      const mid = (lo + hi) * 0.5;
      const cand: JointAnglesDeg = [
        fallback[0] + (clamped[0] - fallback[0]) * mid,
        fallback[1] + (clamped[1] - fallback[1]) * mid,
        fallback[2] + (clamped[2] - fallback[2]) * mid,
        fallback[3] + (clamped[3] - fallback[3]) * mid,
        fallback[4] + (clamped[4] - fallback[4]) * mid,
        fallback[5] + (clamped[5] - fallback[5]) * mid,
      ];
      if (!checkCollisions(cand, undefined, designConfig).hasCollision) {
        safe = cand;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return safe;
  };

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 72);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  function advanceSimulation(dt: number): boolean {
    let keepGoing = false;

    if (camTransition) {
      const k = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(camTransition.pos, k);
      orbit.target.lerp(camTransition.target, k);
      if (camera.position.distanceTo(camTransition.pos) < 0.02) {
        camera.position.copy(camTransition.pos);
        orbit.target.copy(camTransition.target);
        camTransition = null;
      } else {
        keepGoing = true;
      }
    }

    if (demoPlaying && !isDraggingGizmo) {
      keepGoing = true;
      const res = stepJointMotion(motion, targetDeg, dt);
      motion = res.state;
      if (res.settled) {
        demoHoldTimer += dt;
        if (demoHoldTimer >= 0.45) {
          demoHoldTimer = 0;
          demoWaypointIdx = (demoWaypointIdx + 1) % DEMO_WAYPOINTS.length;
          targetDeg = [...DEMO_WAYPOINTS[demoWaypointIdx]] as JointAnglesDeg;
        }
      }
    } else if (!isDraggingGizmo) {
      const res = stepJointMotion(motion, targetDeg, dt);
      motion = res.state;
      if (!res.settled) keepGoing = true;
    }

    robot.setAnglesDeg(motion.currentDeg);

    if (ikDragMode !== 'off' && !isDraggingGizmo) {
      syncProxyToCube();
    }

    orbit.update();
    return keepGoing;
  }

  function requestRender() {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastTickMs) / 1000, 0.004), 0.05);
      lastTickMs = now;

      const needsMore = advanceSimulation(dt);
      renderer.render(scene, camera);
      emitTelemetry(!needsMore);

      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (needsMore || renderDirty) {
          requestRender();
        }
      };

      if (isSoftwareGl) afterDraw(done);
      else done();
    });
  }

  orbit.addEventListener('start', () => {
    camTransition = null;
  });
  orbit.addEventListener('change', () => {
    requestRender();
  });

  transformControls.addEventListener('dragging-changed', (e) => {
    const dragging = Boolean(e.value);
    isDraggingGizmo = dragging;
    orbit.enabled = !dragging;
    if (dragging) {
      demoPlaying = false;
      activePreset = null;
    } else {
      syncProxyToCube();
      emitTelemetry(true);
    }
    requestRender();
  });

  transformControls.addEventListener('objectChange', () => {
    if (!isDraggingGizmo || ikDragMode === 'off') return;
    if (ikTargetProxy.position.y < 0.06) {
      ikTargetProxy.position.y = 0.06;
    }
    _mat4A.makeRotationFromQuaternion(ikTargetProxy.quaternion);
    const e = _mat4A.elements;
    const targetRot: Mat3 = [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
    const ik = computeIK(
      {
        x: ikTargetProxy.position.x,
        y: ikTargetProxy.position.y,
        z: ikTargetProxy.position.z,
      },
      targetRot,
      motion.currentDeg,
      { avoidCollisions: true, config: designConfig },
    );

    lastIKStatus = {
      reachable: ik.reachable,
      wristSingularity: ik.wristSingularity,
      shoulderSingularity: ik.shoulderSingularity,
      clampedToLimit: ik.clampedToLimit,
      branchName: ik.branchName,
      positionErrorM: ik.positionErrorM,
    };

    const safeAngles = applyCollisionGuard(ik.anglesDeg, motion.currentDeg);
    targetDeg = safeAngles;
    motion.currentDeg = [...safeAngles] as JointAnglesDeg;
    motion.velocityDeg = [0, 0, 0, 0, 0, 0];
    motion.accelDeg = [0, 0, 0, 0, 0, 0];
    robot.setAnglesDeg(motion.currentDeg);
    emitTelemetry(false);
    requestRender();
  });

  const handleResize = () => {
    if (disposed) return;
    const w = Math.max(mountEl.clientWidth, 1);
    const h = Math.max(mountEl.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    requestRender();
  };
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(mountEl);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  syncProxyToCube();
  emitTelemetry(true);
  requestRender();

  return {
    setTargetAngle: (jointIndex: number, deg: number) => {
      demoPlaying = false;
      activePreset = null;
      const candidate: JointAnglesDeg = [...targetDeg] as JointAnglesDeg;
      candidate[jointIndex] = deg;
      targetDeg = applyCollisionGuard(candidate, motion.currentDeg);
      emitTelemetry(true);
      requestRender();
    },
    setPresetPose: (presetId: string, anglesDeg: JointAnglesDeg) => {
      demoPlaying = false;
      activePreset = presetId;
      targetDeg = applyCollisionGuard(anglesDeg, motion.currentDeg);
      emitTelemetry(true);
      requestRender();
    },
    setDemoPlaying: (playing: boolean) => {
      demoPlaying = playing;
      if (playing) {
        activePreset = null;
        demoHoldTimer = 0;
        targetDeg = [...DEMO_WAYPOINTS[demoWaypointIdx]] as JointAnglesDeg;
      }
      emitTelemetry(true);
      requestRender();
    },
    setAxesVisible: (visible: boolean) => {
      axesVisibleState = visible;
      robot.setAxesVisible(visible);
      requestRender();
    },
    setWorkspaceVisible: (visible: boolean) => {
      workspaceVisibleState = visible;
      robot.setWorkspaceVisible(visible);
      requestRender();
    },
    setIKDragMode: (mode: IKDragMode) => {
      ikDragMode = mode;
      if (mode === 'off') {
        transformControls.detach();
      } else {
        demoPlaying = false;
        syncProxyToCube();
        transformControls.setMode(mode);
        transformControls.attach(ikTargetProxy);
      }
      requestRender();
    },
    setDesignConfig: (nextConfig: RobotDesignConfig) => {
      if (nextConfig.baseVariant === designConfig.baseVariant) {
        return;
      }
      designConfig = { ...nextConfig };
      scene.remove(robot.root);
      robot.dispose();
      robot = buildIndustrialRobot(mats, designConfig);
      robot.setAxesVisible(axesVisibleState);
      robot.setWorkspaceVisible(workspaceVisibleState);
      if (checkCollisions(motion.currentDeg, undefined, designConfig).hasCollision) {
        const safe = applyCollisionGuard(motion.currentDeg, [...PRESET_POSES[0].anglesDeg] as JointAnglesDeg);
        motion.currentDeg = safe;
        targetDeg = safe;
        motion.velocityDeg = [0, 0, 0, 0, 0, 0];
      }
      robot.setAnglesDeg(motion.currentDeg);
      scene.add(robot.root);
      if (ikDragMode !== 'off') {
        syncProxyToCube();
      }
      emitTelemetry(true);
      requestRender();
    },
    resetCamera: () => {
      camTransition = {
        pos: defaultCamPos.clone(),
        target: defaultCamTarget.clone(),
      };
      requestRender();
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      transformControls.dispose();
      orbit.dispose();
      robot.dispose();
      mats.dispose();
      floorGeo.dispose();
      outerFloorGeo.dispose();
      outerFloorMat.dispose();
      shadowGeo.dispose();
      comRingGeo.dispose();
      comDotGeo.dispose();
      comRingMat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
}
