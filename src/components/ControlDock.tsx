import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Move3d,
  RotateCw,
  Axis3d,
  Globe,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  ENGINEERING_FEASIBILITY_NOTES,
  GEOMETRY_SPECS,
  JOINT_SPECS,
  PRESET_POSES,
  WRIST_VARIANT_OPTIONS,
  type RobotDesignConfig,
} from '../robotics/specs';
import type { IKDragMode, RobotTelemetrySnapshot } from '../robotics/studioScene';

type DockTab = 'axes' | 'poses' | 'engineering';

interface ControlDockProps {
  telemetry: RobotTelemetrySnapshot;
  designConfig: RobotDesignConfig;
  axesVisible: boolean;
  workspaceVisible: boolean;
  ikDragMode: IKDragMode;
  onChangeDesignConfig: (config: RobotDesignConfig) => void;
  onChangeJoint: (index: number, deg: number) => void;
  onSelectPreset: (id: string, angles: [number, number, number, number, number, number]) => void;
  onToggleDemo: () => void;
  onToggleAxes: () => void;
  onToggleWorkspace: () => void;
  onChangeIKMode: (mode: IKDragMode) => void;
  onResetCamera: () => void;
}

export function ControlDock({
  telemetry,
  designConfig,
  axesVisible,
  workspaceVisible,
  ikDragMode,
  onChangeDesignConfig,
  onChangeJoint,
  onSelectPreset,
  onToggleDemo,
  onToggleAxes,
  onToggleWorkspace,
  onChangeIKMode,
  onResetCamera,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<DockTab>('axes');

  const tabs: Array<{ id: DockTab; label: string }> = [
    { id: 'axes', label: 'Eixos' },
    { id: 'poses', label: 'Poses & IK' },
    { id: 'engineering', label: 'Engenharia' },
  ];

  const { stability, collision, ikStatus } = telemetry;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(940px, 95vw)' }}
    >
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-sm bg-[#f5f6f8]/95 border border-[#14171c]/12 text-[#14171c]/80 hover:text-[#14171c] hover:bg-white text-[11px] font-medium shadow-sm transition-colors whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            Mostrar controles
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            Ocultar controles
          </>
        )}
      </button>

      {!collapsed && (
        <div
          className="pointer-events-auto w-full rounded-xl border border-[#14171c]/12 bg-[#f5f6f8]/[0.96] shadow-[0_8px_30px_rgba(15,20,28,0.12)] overflow-hidden"
          role="region"
          aria-label="Painel de controle do robô"
        >
          {/* Header bar: tabs + quick visual toggles + demo + reset camera */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2 border-b border-[#14171c]/8 bg-[#eceef1]/85">
            <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Categorias de controle">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    tab === t.id
                      ? 'bg-white text-[#14171c] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'text-[#14171c]/60 hover:text-[#14171c]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-pressed={axesVisible}
                onClick={onToggleAxes}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  axesVisible
                    ? 'bg-[#14171c] text-white'
                    : 'bg-white text-[#14171c]/80 border border-[#14171c]/12 hover:text-[#14171c]'
                }`}
              >
                <Axis3d className="w-3.5 h-3.5" aria-hidden="true" />
                Eixos
              </button>
              <button
                type="button"
                aria-pressed={workspaceVisible}
                onClick={onToggleWorkspace}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  workspaceVisible
                    ? 'bg-[#1f5eff] text-white'
                    : 'bg-white text-[#14171c]/80 border border-[#14171c]/12 hover:text-[#14171c]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                Alcance 360°
              </button>
              <button
                type="button"
                onClick={onToggleDemo}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  telemetry.demoPlaying
                    ? 'bg-[#1f5eff] text-white'
                    : 'bg-white text-[#14171c] border border-[#14171c]/12 hover:bg-[#fafbfc]'
                }`}
              >
                {telemetry.demoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Animar
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onResetCamera}
                aria-label="Restaurar câmera inicial"
                title="Restaurar câmera"
                className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white border border-[#14171c]/12 text-[#14171c]/70 hover:text-[#14171c] hover:bg-[#fafbfc] transition-colors shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Selected 80 cm chamfered base info + Live Punho A/B comparison */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-b border-[#14171c]/8 bg-[#f8f9fb]">
            <div className="flex items-center gap-2 text-[11px] text-[#14171c]/70">
              <span className="font-medium text-[#14171c]/55 whitespace-nowrap">Base:</span>
              <span className="font-medium text-[#14171c] whitespace-nowrap">
                80 cm · 200×200 (90°)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[#14171c]/60 whitespace-nowrap">
                Punho:
              </span>
              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#e5e8ee]"
                role="group"
                aria-label="Selecionar modelo do punho"
              >
                {WRIST_VARIANT_OPTIONS.map((opt) => {
                  const active = designConfig.wristVariant === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      title={opt.summary}
                      onClick={() =>
                        onChangeDesignConfig({ ...designConfig, wristVariant: opt.id })
                      }
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#14171c] text-white shadow-xs'
                          : 'text-[#14171c]/70 hover:text-[#14171c]'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {(collision.hasCollision || ikStatus.wristSingularity) && (
            <div className="px-4 py-1.5 bg-[#fef3c7] border-b border-[#d97706]/25 flex items-center gap-2 text-[11px] font-medium text-[#92400e]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {collision.hasCollision
                  ? `Proteção ativa: ${collision.description}`
                  : 'Singularidade de punho (J5 ≈ 0°): J4 estabilizado automaticamente'}
              </span>
            </div>
          )}

          <div className="px-4 py-3">
            {tab === 'axes' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2.5">
                {JOINT_SPECS.map((spec, idx) => {
                  const jState = telemetry.joints[idx];
                  const val = telemetry.targetDeg[idx];
                  const pct = Math.min(999, jState ? jState.limitPct : 0);
                  const isHigh = pct >= 85;
                  return (
                    <div key={spec.id} className="flex flex-col">
                      <div className="flex items-baseline justify-between gap-2 text-[11px]">
                        <label
                          htmlFor={`slider-${spec.id}`}
                          className="font-semibold text-[#14171c] whitespace-nowrap"
                        >
                          {spec.label}{' '}
                          <span className="font-normal text-[#14171c]/55">
                            {spec.name.split(' ')[0]}
                          </span>
                        </label>
                        <div className="font-mono-tabular flex items-center gap-1.5 text-[11px] whitespace-nowrap">
                          <span className="font-medium text-[#14171c]">
                            {jState ? jState.angleDeg.toFixed(1) : '0.0'}°
                          </span>
                          <span className="text-[#14171c]/35">·</span>
                          <span className="text-[#14171c]/70">
                            {jState ? Math.round(jState.absTorqueNm) : 0} N·m
                          </span>
                          <span
                            className={`font-medium ${
                              isHigh ? 'text-[#b45309]' : 'text-[#14171c]/55'
                            }`}
                          >
                            ({pct.toFixed(0)}%)
                          </span>
                        </div>
                      </div>
                      <input
                        id={`slider-${spec.id}`}
                        type="range"
                        className="eng-slider"
                        min={spec.minDeg}
                        max={spec.maxDeg}
                        step={0.5}
                        value={val}
                        onChange={(e) => onChangeJoint(idx, parseFloat(e.target.value))}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'poses' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-[#14171c]/55 mr-1 whitespace-nowrap">
                    Poses prontas:
                  </span>
                  {PRESET_POSES.map((pose) => (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => onSelectPreset(pose.id, [...pose.anglesDeg])}
                      title={pose.description}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        telemetry.activePreset === pose.id
                          ? 'bg-[#14171c] text-white'
                          : 'bg-white text-[#14171c] border border-[#14171c]/12 hover:bg-[#fafbfc]'
                      }`}
                    >
                      {pose.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#14171c]/8">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-medium text-[#14171c]/55 mr-1 whitespace-nowrap">
                      Arrastar cubo (IK):
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeIKMode('off')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        ikDragMode === 'off'
                          ? 'bg-[#14171c] text-white'
                          : 'bg-white border border-[#14171c]/12 text-[#14171c]/75 hover:text-[#14171c]'
                      }`}
                    >
                      Desligado
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeIKMode('translate')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        ikDragMode === 'translate'
                          ? 'bg-[#1f5eff] text-white'
                          : 'bg-white border border-[#14171c]/12 text-[#14171c]/75 hover:text-[#14171c]'
                      }`}
                    >
                      <Move3d className="w-3.5 h-3.5" aria-hidden="true" />
                      Mover posição
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeIKMode('rotate')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        ikDragMode === 'rotate'
                          ? 'bg-[#1f5eff] text-white'
                          : 'bg-white border border-[#14171c]/12 text-[#14171c]/75 hover:text-[#14171c]'
                      }`}
                    >
                      <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Girar punho
                    </button>
                  </div>

                  <div className="font-mono-tabular text-[11px] text-[#14171c]/70 whitespace-nowrap">
                    TCP ({telemetry.cubePos.x.toFixed(2)}, {telemetry.cubePos.y.toFixed(2)},{' '}
                    {telemetry.cubePos.z.toFixed(2)}) m
                    <span className="mx-1.5 text-[#14171c]/30">·</span>
                    Alcance {stability.horizontalReachM.toFixed(2)} m
                  </div>
                </div>
              </div>
            )}

            {tab === 'engineering' && (
              <div className="flex flex-col gap-3 max-h-[210px] overflow-y-auto pr-1">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-2.5 border-b border-[#14171c]/8 text-xs">
                  <div>
                    <div className="text-[11px] text-[#14171c]/55">Massa total</div>
                    <div className="font-mono-tabular font-semibold text-[#14171c]">
                      {stability.totalMassKg.toFixed(1)} kg
                      <span className="font-normal text-[#14171c]/50 ml-1">
                        (carga {GEOMETRY_SPECS.cubeMass} kg)
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#14171c]/55">Momento tombamento</div>
                    <div className="font-mono-tabular font-semibold text-[#14171c]">
                      {Math.round(stability.tippingMomentNm)} N·m
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#14171c]/55">Base solta (FS)</div>
                    <div
                      className={`font-mono-tabular font-semibold inline-flex items-center gap-1 ${
                        stability.freeBaseIsStable ? 'text-[#166534]' : 'text-[#b45309]'
                      }`}
                    >
                      {stability.freeBaseSafetyFactor > 20
                        ? '> 20'
                        : stability.freeBaseSafetyFactor.toFixed(2)}
                      <span className="text-[10px] font-normal">
                        {stability.freeBaseIsStable ? '(ok)' : '(< 2,0)'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#14171c]/55">Com chumbadores (FS)</div>
                    <div className="font-mono-tabular font-semibold text-[#166534] inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      {stability.anchoredSafetyFactor > 20
                        ? '> 20'
                        : stability.anchoredSafetyFactor.toFixed(2)}
                      <span className="text-[10px] font-normal">
                        (8× M16 · PCD Ø{Math.round(GEOMETRY_SPECS.anchorPCD * 1000)})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-2 text-[11px] leading-relaxed">
                  {ENGINEERING_FEASIBILITY_NOTES.map((note) => (
                    <div key={note.topic} className="text-[#14171c]/75">
                      <span className="font-semibold text-[#14171c]">{note.topic}</span>
                      <span className="mx-1.5 text-[#14171c]/35">·</span>
                      <span
                        className={
                          note.status === 'corrigido'
                            ? 'text-[#b45309] font-medium'
                            : note.status === 'ok'
                              ? 'text-[#166534] font-medium'
                              : 'text-[#1f5eff] font-medium'
                        }
                      >
                        {note.status === 'corrigido'
                          ? 'Corrigido'
                          : note.status === 'ok'
                            ? 'Viável'
                            : 'Escopo'}
                      </span>
                      <p className="mt-0.5">{note.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
