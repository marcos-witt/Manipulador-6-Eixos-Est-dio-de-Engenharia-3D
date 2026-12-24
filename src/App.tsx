import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { downloadStandaloneHtml } from './robotics/exportStandaloneHtml';
import {
  createStudioScene,
  type IKDragMode,
  type RobotTelemetrySnapshot,
  type StudioSceneHandle,
} from './robotics/studioScene';
import {
  computeFK,
  computeJointDynamicsAndStability,
  checkCollisions,
} from './robotics/kinematics';
import {
  DEFAULT_DESIGN_CONFIG,
  getResolvedDimensions,
  PRESET_POSES,
  type RobotDesignConfig,
} from './robotics/specs';

function createInitialTelemetry(config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG): RobotTelemetrySnapshot {
  const initialAngles: [number, number, number, number, number, number] = [
    ...PRESET_POSES[0].anglesDeg,
  ] as [number, number, number, number, number, number];
  const fk = computeFK(initialAngles, config);
  const { joints, stability } = computeJointDynamicsAndStability(
    initialAngles,
    undefined,
    undefined,
    fk,
    undefined,
    config,
  );
  const collision = checkCollisions(initialAngles, fk, config);
  return {
    anglesDeg: initialAngles,
    targetDeg: initialAngles,
    joints,
    stability,
    collision,
    cubePos: { ...fk.positions.cubeCenter },
    ikStatus: {
      reachable: true,
      wristSingularity: false,
      shoulderSingularity: false,
      clampedToLimit: false,
      branchName: 'frente · cot-baixo',
      positionErrorM: 0,
    },
    isMoving: false,
    demoPlaying: false,
    activePreset: 'rest',
    designConfig: { ...config },
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<StudioSceneHandle | null>(null);

  const designConfig = DEFAULT_DESIGN_CONFIG;
  const [telemetry, setTelemetry] = useState<RobotTelemetrySnapshot>(() =>
    createInitialTelemetry(DEFAULT_DESIGN_CONFIG),
  );
  const [axesVisible, setAxesVisible] = useState(false);
  const [workspaceVisible, setWorkspaceVisible] = useState(false);
  const [ikDragMode, setIKDragMode] = useState<IKDragMode>('off');
  const dims = getResolvedDimensions(designConfig);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const handle = createStudioScene(
      el,
      (snap) => {
        setTelemetry(snap);
      },
      DEFAULT_DESIGN_CONFIG,
    );
    sceneRef.current = handle;
    return () => {
      handle.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleChangeJoint = (index: number, deg: number) => {
    sceneRef.current?.setTargetAngle(index, deg);
  };

  const handleSelectPreset = (id: string, angles: [number, number, number, number, number, number]) => {
    sceneRef.current?.setPresetPose(id, angles);
  };

  const handleToggleDemo = () => {
    sceneRef.current?.setDemoPlaying(!telemetry.demoPlaying);
  };

  const handleToggleAxes = () => {
    setAxesVisible((prev) => {
      const next = !prev;
      sceneRef.current?.setAxesVisible(next);
      return next;
    });
  };

  const handleToggleWorkspace = () => {
    setWorkspaceVisible((prev) => {
      const next = !prev;
      sceneRef.current?.setWorkspaceVisible(next);
      return next;
    });
  };

  const handleChangeIKMode = (mode: IKDragMode) => {
    setIKDragMode(mode);
    sceneRef.current?.setIKDragMode(mode);
  };

  const handleResetCamera = () => {
    sceneRef.current?.resetCamera();
  };

  return (
    <main
      className="relative w-full h-full overflow-hidden bg-[#dce0e7] select-none"
      data-state={telemetry.demoPlaying ? 'animating' : 'ready'}
      data-active-preset={telemetry.activePreset ?? 'custom'}
      data-base-variant={designConfig.baseVariant}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      <header className="fixed top-4 left-5 right-5 z-10 flex items-start justify-between gap-4 pointer-events-none">
        <div>
          <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-[#14171c] leading-tight">
            Manipulador 6 Eixos
          </h1>
          <p className="mt-0.5 text-[11.5px] text-[#14171c]/60 font-mono-tabular">
            Base {(dims.shoulderHeight * 100).toFixed(2).replace('.', ',')} cm (2× Ø{Math.round(dims.baseRadius * 2000)}×{Math.round(dims.baseThickness * 1000)})
            <span className="mx-1.5 text-[#14171c]/28">·</span>
            Degrau J4 (Z = 0)
            <span className="mx-1.5 text-[#14171c]/28">·</span>
            Tela {dims.screenWidth.toFixed(3).replace('.', ',')}×{dims.screenHeight.toFixed(2).replace('.', ',')} m
            <span className="mx-1.5 text-[#14171c]/28">·</span>
            {dims.screenMassKg} kg
            <span className="mx-1.5 text-[#14171c]/28">·</span>
            FS {telemetry.stability.anchoredSafetyFactor > 20 ? '> 20' : telemetry.stability.anchoredSafetyFactor.toFixed(1)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadStandaloneHtml(designConfig)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f5f6f8]/[0.94] border border-[#14171c]/12 text-[#14171c] hover:bg-white text-xs font-medium shadow-sm transition-colors whitespace-nowrap shrink-0"
          title="Baixar cena completa em um único arquivo HTML com Three.js 0.174.0 fixo"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Baixar HTML
        </button>
      </header>

      <ControlDock
        telemetry={telemetry}
        designConfig={designConfig}
        axesVisible={axesVisible}
        workspaceVisible={workspaceVisible}
        ikDragMode={ikDragMode}
        onChangeJoint={handleChangeJoint}
        onSelectPreset={handleSelectPreset}
        onToggleDemo={handleToggleDemo}
        onToggleAxes={handleToggleAxes}
        onToggleWorkspace={handleToggleWorkspace}
        onChangeIKMode={handleChangeIKMode}
        onResetCamera={handleResetCamera}
      />
    </main>
  );
}
