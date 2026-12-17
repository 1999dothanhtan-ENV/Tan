/**
 * WWTP Design 3D — First-Person Engineer Simulator v10.0
 *  - Mặc định vào màn ở Góc nhìn Thứ 1 (đi bộ quanh trạm bằng WASD+Chuột hoặc Joystick+Vuốt phải)
 *  - Giữ 1 nút nhỏ `🦅 Toàn cảnh` để ngó nhanh từ trên cao
 *  - Đôi tay kỹ sư 3D gắn Camera (Tablet bản vẽ / Ống màu tương ứng / Cờ-lê vặn + tia sáng sửa chữa)
 *  - Minimap Canvas 2D góc trên phải (mũi tên xanh lá, ô mục tiêu vàng, chấm đỏ sự cố, Nhà Thổi khí/Hóa chất/VÀO/RA)
 *  - Pha 1: Thiết kế từng bể theo vị trí đánh dấu + đi lấy ống thực tế tại Nhà Thổi khí / Hóa chất / Cổng VÀO / Bể
 *  - Pha 2: Vận hành dài hơi 54s qua 3 ca + Đè nút sửa (Hold-to-Repair 3s/6s/10s) + Quyết định Vận hành (decisions.js)
 *  - HUD Tài chính nổi bật góc trên trái (Vốn Đầu tư + Chi phí Vận hành + Phí sửa sự cố + chữ đỏ bay lên `-XX triệu`)
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Box,
  Boxes,
  CheckCircle2,
  CircleDot,
  Cog,
  Coins,
  Cpu,
  Droplets,
  Fan,
  FastForward,
  Filter,
  Flame,
  FlaskConical,
  Gauge,
  HeartPulse,
  HelpCircle,
  Info,
  Layers,
  Leaf,
  Lightbulb,
  Maximize2,
  Orbit,
  Recycle,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import PlantSandbox3D from './PlantSandbox3D.jsx';
import MinimapHUD from './MinimapHUD.jsx';
import TankScene3D from '../three/TankScene3D.jsx';
import { LEVEL_LIST } from '../../designEngine/levels.js';
import { MATERIAL_LIST } from '../../designEngine/materials.js';
import { MODULE_SPECS } from '../../designEngine/modules.js';
import { evaluateFullPlant } from '../../designEngine/designEvaluator.js';
import { applyFieldDecisionsToResult, getDecisionsForLevel } from '../../designEngine/decisions.js';
import {
  evaluateSingleModule,
  findRotationPosition,
  getAvailableTankTypesForLevel,
  getDefaultParamsForSandboxTank,
  getRotatedDimensions,
  isFootprintValid,
  normalizeRotationDeg,
  QUICK_EDIT_CONFIG,
  SANDBOX_TANK_CATALOG,
} from '../../sandbox/gridConfig.js';
import {
  addPipe,
  removePipe,
  removePipesForTank,
  tracePlantSequence,
} from '../../sandbox/pipeGraph.js';
import {
  isSoundEnabled,
  playBoom,
  playCashOut,
  playPipe,
  playPlace,
  playRescue,
  playWarning,
  playWater,
  playWin,
  playWrenchTick,
  setSoundEnabled,
} from '../../sandbox/soundFx.js';
import {
  formatMoneyVi,
  getCorrosionBadgeVi,
  getMaterialNameVi,
  getModuleNameVi,
  getOptionLabelVi,
  getParamLabelVi,
  getParamPlainHintVi,
  getTechEduCard,
  shortenAlertVi,
} from '../../utils/viLabels.js';
import {
  buildOperationShiftPlan,
  computePhase1Objective,
  computeProximityAction,
  getBlueprintSlotsForLevel,
  OPERATION_DURATION_SEC,
  PIPE_KIND_META,
  SHIFT_MARKS,
} from './fpGameplayHelpers.js';

const ICON_MAP = {
  Filter,
  Droplets,
  Fan,
  Waves,
  FlaskConical,
  Flame,
  RefreshCw,
  Wind,
  Orbit,
  Timer,
  Boxes,
  ShieldCheck,
  CircleDot,
  Layers,
  Gauge,
  SlidersHorizontal,
  Cpu,
  Recycle,
  Sparkles,
  Cog,
  Zap,
};

const DOCK_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pretreatment', label: 'Tiền xử lý' },
  { id: 'bio', label: 'Sinh học' },
  { id: 'membrane_sludge', label: 'Màng & Bùn' },
];

const DECISION_TRIGGER_TIMES = [16.5, 34.5];

function TankIcon({ name, className = 'h-5 w-5', style }) {
  const IconComp = ICON_MAP[name] || Box;
  return <IconComp className={className} style={style} />;
}

function getShortLevelTitle(level) {
  if (!level) return 'Trạm xử lý nước';
  const map = {
    L1_DOMESTIC: 'Chung cư Ven Sông',
    L2_FOOD: 'Xưởng Thực phẩm',
    L3_SEAFOOD: 'Xưởng Thủy sản',
    L4_TEXTILE: 'Xưởng Dệt nhuộm',
    L5_BREWERY: 'Nhà máy Bia',
    L6_INDUSTRIAL: 'Khu Công nghiệp',
  };
  return map[level.id] || level.nameVi;
}

function formatBillionShort(vnd) {
  return `${(Math.max(0, vnd) / 1e9).toFixed(2)}`;
}

function formatMillionNum(vnd) {
  return `${Math.round(Math.max(0, vnd) / 1e6).toLocaleString('vi-VN')}`;
}

function cleanParamLabelPureVi(key, fallback) {
  const raw = getParamLabelVi(key, fallback);
  return String(raw)
    .replace(/\bHRT\b/gi, '')
    .replace(/\bMLSS\b/gi, '')
    .replace(/\/\s*SLR\b/gi, '')
    .replace(/\bPAC\b/gi, 'keo tụ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s+/g, '(')
    .trim();
}

function formatSliderVal(val, step = 1) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  if (step < 1) return n.toFixed(step < 0.1 ? 2 : 1);
  return String(Math.round(n));
}

function getShortMaterialButtonLabel(materialId) {
  switch (materialId) {
    case 'BTCT':
      return 'Bê tông';
    case 'BTCT_EPOXY':
      return 'Chống thấm';
    case 'CT3_SON':
      return 'Thép sơn';
    case 'SUS304':
      return 'Inox 304';
    case 'SUS316':
      return 'Inox 316';
    default:
      return getMaterialNameVi(materialId, true);
  }
}

function getLiveStageWaterHex(moduleType, levelId) {
  const isTextile = levelId === 'L4_TEXTILE';
  switch (moduleType) {
    case 'SCR':
    case 'OIL':
    case 'AER_TOWER':
    case 'EQ':
      return isTextile ? '#6b21a8' : '#4a3525';
    case 'PHYS':
      return isTextile ? '#7e22ce' : '#5e4633';
    case 'FENTON':
      return '#d97706';
    case 'UASB':
      return '#463a2d';
    case 'ANOX':
      return '#66472b';
    case 'AERO':
    case 'OX_DITCH':
    case 'MBBR':
      return '#7a4f28';
    case 'SBR':
      return '#3b82a0';
    case 'MBR':
    case 'CLAR':
    case 'LAMELLA':
      return '#0ea5e9';
    case 'FILTER':
    case 'UF':
    case 'NF':
    case 'RO':
    case 'DISINF':
      return '#22d3ee';
    case 'SLUDGE':
      return '#6b4226';
    default:
      return '#4a3525';
  }
}

function getLivePipeHex(fromModuleType, levelId) {
  if (!fromModuleType) {
    return levelId === 'L4_TEXTILE' ? '#7e22ce' : '#734b28';
  }
  switch (fromModuleType) {
    case 'SCR':
    case 'OIL':
    case 'AER_TOWER':
    case 'EQ':
      return levelId === 'L4_TEXTILE' ? '#7e22ce' : '#784c28';
    case 'PHYS':
    case 'FENTON':
    case 'UASB':
    case 'ANOX':
      return '#8a5a30';
    case 'AERO':
    case 'OX_DITCH':
    case 'MBBR':
      return '#9c6633';
    case 'SBR':
    case 'MBR':
    case 'CLAR':
    case 'LAMELLA':
      return '#0ea5e9';
    case 'FILTER':
    case 'UF':
    case 'NF':
    case 'RO':
    case 'DISINF':
      return '#06b6d4';
    default:
      return '#0284c7';
  }
}

/**
 * Bảng chỉnh nhanh thông số + Vật liệu PBR trực tiếp (nhìn thấy bể 3D trước mặt phình to/thu nhỏ ngay lập tức!)
 */
function TankQuickEditControls({ tank, level, evaluation, onUpdateParam, showEduCard = true }) {
  const spec = MODULE_SPECS[tank?.moduleType];
  const quickCfg = QUICK_EDIT_CONFIG[tank?.moduleType] || { sliders: [], modeKey: null };
  const eduCard = useMemo(() => getTechEduCard(tank?.moduleType), [tank?.moduleType]);

  const materialOptions = useMemo(() => {
    if (!tank || !level) return [];
    return MATERIAL_LIST.map((mat) => {
      const matRes = evaluateSingleModule(
        tank.moduleType,
        { ...(tank.params || {}), materialId: mat.id },
        level
      );
      const status = matRes?.materialEval?.status || 'optimal';
      return {
        mat,
        capexVnd: matRes?.capexVnd || 0,
        status,
        isOptimal: status === 'optimal',
        dotClass:
          status === 'severe_corrosion'
            ? 'bg-rose-500 shadow-[0_0_6px_#f43f5e] animate-pulse'
            : status === 'moderate_corrosion'
              ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
              : 'bg-emerald-400 shadow-[0_0_5px_#34d399]',
        dotTitle:
          status === 'severe_corrosion'
            ? 'Ăn mòn nặng!'
            : status === 'moderate_corrosion'
              ? 'Hơi ăn mòn'
              : status === 'over_spec_expensive'
                ? 'Bền (hơi đắt)'
                : 'Bền tốt',
      };
    });
  }, [tank, level]);

  if (!tank || !spec) return null;

  const ev = evaluation || evaluateSingleModule(tank.moduleType, tank.params, level);
  const matStatus = ev?.materialEval?.status || 'optimal';
  const isSevereCorr = matStatus === 'severe_corrosion';
  const isModCorr = matStatus === 'moderate_corrosion';
  const corrBadge = getCorrosionBadgeVi(
    ev?.visualEffects?.corrosionVisual,
    ev?.visualEffects?.corrosionLevel
  );

  return (
    <div className="space-y-2">
      {showEduCard && eduCard && (
        <div className="rounded-xl bg-gradient-to-r from-sky-950/75 to-emerald-950/65 border border-emerald-400/35 px-2.5 py-1.5 text-[11px] leading-snug space-y-0.5">
          <div className="text-sky-100">
            <span className="font-extrabold text-sky-300">Chức năng: </span>
            <span>{eduCard.whatVi}</span>
          </div>
          <div className="text-emerald-100">
            <span className="font-extrabold text-emerald-300">🌱 Môi trường: </span>
            <span>{eduCard.envVi}</span>
          </div>
        </div>
      )}

      {/* Thanh trượt thông số kích thước / vận hành */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        {quickCfg.sliders.slice(0, 3).map((paramKey) => {
          const schema = spec?.paramSchema?.[paramKey];
          if (!schema) return null;
          const curVal = tank.params?.[paramKey] ?? spec.defaultParams?.[paramKey] ?? schema.min;
          const hint = getParamPlainHintVi(paramKey);

          return (
            <div key={paramKey} className="rounded-xl bg-slate-950/85 border border-slate-800 px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-200 truncate">
                  {cleanParamLabelPureVi(paramKey, schema.label)}
                </span>
                <span className="font-tech font-extrabold text-cyan-300 shrink-0">
                  {formatSliderVal(curVal, schema.step)} {schema.unit || ''}
                </span>
              </div>
              <input
                type="range"
                min={schema.min}
                max={schema.max}
                step={schema.step}
                value={curVal}
                onChange={(e) => onUpdateParam(tank.id, paramKey, Number(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer my-0.5"
              />
              {hint && <div className="text-[10px] text-slate-400 truncate">{hint}</div>}
            </div>
          );
        })}

        {quickCfg.modeKey && spec?.paramSchema?.[quickCfg.modeKey]?.options && (
          <div className="rounded-xl bg-slate-950/85 border border-slate-800 px-2.5 py-1.5 flex flex-col justify-between">
            <div className="text-[11px] font-bold text-slate-200 mb-1">
              {cleanParamLabelPureVi(quickCfg.modeKey, spec.paramSchema[quickCfg.modeKey].label)}
            </div>
            <div className="flex flex-wrap gap-1">
              {spec.paramSchema[quickCfg.modeKey].options.map((opt) => {
                const isSelected = tank.params?.[quickCfg.modeKey] === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => onUpdateParam(tank.id, quickCfg.modeKey, opt.value)}
                    className={`flex-1 px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition whitespace-nowrap ${
                      isSelected
                        ? 'bg-sky-500/28 border-sky-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {getOptionLabelVi(quickCfg.modeKey, opt.value, opt.label)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 5 Vật liệu PBR thật */}
      <div className="flex items-center gap-1.5 overflow-x-auto train-scroll pb-0.5">
        <span className="text-[10px] font-bold text-slate-400 shrink-0">Vật liệu:</span>
        {materialOptions.map(({ mat, capexVnd, isOptimal, dotClass, dotTitle, status }) => {
          const isPicked = (tank.params?.materialId || spec?.defaultMaterialId) === mat.id;
          const swatchStyle =
            mat.id === 'SUS316'
              ? { background: 'linear-gradient(135deg, #f8fafc 0%, #94a3b8 50%, #ffffff 100%)' }
              : mat.id === 'SUS304'
                ? { background: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 100%)' }
                : mat.id === 'BTCT_EPOXY'
                  ? { background: 'linear-gradient(135deg, #5a8ca8 0%, #2f6382 100%)' }
                  : { backgroundColor: mat.pbrPreset.baseColor };

          return (
            <button
              key={mat.id}
              type="button"
              onClick={() => onUpdateParam(tank.id, 'materialId', mat.id)}
              title={`${getMaterialNameVi(mat.id)} • ${dotTitle}`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer transition active:scale-95 whitespace-nowrap ${
                isPicked
                  ? status === 'severe_corrosion'
                    ? 'bg-rose-950/75 border-rose-400 text-rose-100 shadow-[0_0_12px_-3px_rgba(244,63,94,0.75)]'
                    : status === 'moderate_corrosion'
                      ? 'bg-amber-950/65 border-amber-400 text-amber-100 shadow'
                      : 'bg-sky-500/28 border-sky-400 text-white shadow'
                  : 'bg-slate-950/88 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <span className="h-3 w-3 rounded-sm border border-white/30 shrink-0" style={swatchStyle} />
              <span>{getShortMaterialButtonLabel(mat.id)}</span>
              {isOptimal && <Star className="h-3 w-3 fill-amber-400 text-amber-400 shrink-0" />}
              <span className="font-tech text-[10px] text-amber-300/95">• {formatMoneyVi(capexVnd)}</span>
              <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} title={dotTitle} />
            </button>
          );
        })}
      </div>

      {/* 3 ô chi phí live riêng cho bể đang thiết kế */}
      <div className="grid grid-cols-3 gap-1.5 font-tech">
        <div className="rounded-xl bg-slate-950/88 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-1">
          <span className="text-[10px] text-slate-400 font-sans font-semibold whitespace-nowrap">Vốn bể</span>
          <span className="text-xs font-extrabold text-white whitespace-nowrap">
            {formatMoneyVi(ev?.capexVnd || 0)}
          </span>
        </div>

        <div
          className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-1 ${
            isSevereCorr
              ? 'bg-rose-950/55 border-rose-500/60'
              : isModCorr
                ? 'bg-amber-950/45 border-amber-500/50'
                : 'bg-slate-950/88 border-slate-800'
          }`}
        >
          <span className="text-[10px] text-slate-400 font-sans font-semibold truncate">
            {isSevereCorr || isModCorr ? corrBadge || 'Ăn mòn' : 'Vận hành/năm'}
          </span>
          <span
            className={`text-xs font-extrabold whitespace-nowrap ${
              isSevereCorr ? 'text-rose-300' : isModCorr ? 'text-amber-300' : 'text-sky-300'
            }`}
          >
            {formatMoneyVi(ev?.opexPerYearVnd ?? ev?.annualOpexVnd ?? 0)}
          </span>
        </div>

        <div
          className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-1 ${
            isSevereCorr
              ? 'bg-rose-950/55 border-rose-500/60'
              : matStatus === 'optimal'
                ? 'bg-emerald-950/40 border-emerald-500/45'
                : 'bg-slate-950/88 border-amber-500/40'
          }`}
        >
          <span className="text-[10px] text-amber-300/90 font-sans font-bold whitespace-nowrap">Tổng 3 năm</span>
          <span
            className={`text-xs font-extrabold whitespace-nowrap ${
              isSevereCorr ? 'text-rose-300' : matStatus === 'optimal' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {formatMoneyVi(ev?.tco3YearVnd ?? ev?.tco3YearsVnd ?? 0)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SandboxPlayView({ level, levelPassed = false, onClose, onSaveProgress, onSelectLevel }) {
  // Mặc định vào màn ở GÓC NHÌN THỨ 1 (First-Person Engineer Simulator v10.0)
  const [walkthroughMode, setWalkthroughMode] = useState(true);
  const [placedTanks, setPlacedTanks] = useState([]);
  const [pipes, setPipes] = useState([]);
  const [selectedPipeId, setSelectedPipeId] = useState(null);

  const [placingType, setPlacingType] = useState(null);
  const [placingRotationDeg, setPlacingRotationDeg] = useState(0);
  const [selectedTankId, setSelectedTankId] = useState(null);
  const [editingTankId, setEditingTankId] = useState(null);
  const [inspectTankId, setInspectTankId] = useState(null);
  const [movingTankId, setMovingTankId] = useState(null);
  const [dockTab, setDockTab] = useState('all');
  const [showEduCard, setShowEduCard] = useState(false);

  // Pha 1 Góc nhìn Thứ 1: cầm ống thực tế + hành động tương tác gần nhất + xoay nhìn bể khi thiết kế
  const [carriedPipe, setCarriedPipe] = useState(null); // { fromId, fromLabel, kind }
  const [proximityAction, setProximityAction] = useState(null);
  const [fpLookTarget, setFpLookTarget] = useState(null);

  // Pha 2: Vận hành dài hơi 54s + Đè nút sửa (3–10s) + Quyết định vận hành + Chữ đỏ chi phí bay lên
  const [simState, setSimState] = useState(null);
  const [repairHoldState, setRepairHoldState] = useState(null); // { incidentId, tankId, titleVi, holdSec, elapsedSec, costVnd }
  const [costFlyPopups, setCostFlyPopups] = useState([]); // [{ id, text }]
  const [redFlash, setRedFlash] = useState(false);
  const [hasPassedSession, setHasPassedSession] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [toastMsg, setToastMsg] = useState(null);
  const [showQuickGuide, setShowQuickGuide] = useState(false);

  // Refs chia sẻ giữa Three.js loop, MinimapHUD & Proximity check (0 re-render thừa ở 60 FPS)
  const playerPoseRef = useRef({ x: -6.8, y: 1.75, z: 9.25, yaw: -0.5, pitch: -0.05 });
  const tankBoundsRef = useRef(new Map());
  const toastTimerRef = useRef(null);
  const redFlashTimerRef = useRef(null);
  const nextIdCounterRef = useRef(1);
  const boomPlayedRef = useRef(new Set());
  const incidentWarnPlayedRef = useRef(new Set());
  const shiftWarnPlayedRef = useRef(new Set());
  const winPlayedRef = useRef(false);
  const holdingRepairRef = useRef({ active: false, incidentId: null, elapsed: 0, lastTickSound: 0 });
  const eKeyDownRef = useRef(false);

  // Danh sách các vị trí bể hướng dẫn theo từng màn
  const blueprintSlots = useMemo(() => getBlueprintSlotsForLevel(level), [level]);

  // Reset sân khi đổi màn -> mặc định về Góc nhìn Thứ 1 ngay Cổng chính
  useEffect(() => {
    setWalkthroughMode(true);
    setPlacedTanks([]);
    setPipes([]);
    setSelectedPipeId(null);
    setPlacingType(null);
    setPlacingRotationDeg(0);
    setSelectedTankId(null);
    setEditingTankId(null);
    setInspectTankId(null);
    setMovingTankId(null);
    setCarriedPipe(null);
    setProximityAction(null);
    setFpLookTarget(null);
    setSimState(null);
    setRepairHoldState(null);
    setCostFlyPopups([]);
    setRedFlash(false);
    setHasPassedSession(false);
    setDockTab('all');
    holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
    tankBoundsRef.current.clear();
  }, [level?.id]);

  const showToast = useCallback((msg, tone = 'info') => {
    setToastMsg({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const triggerRedFlash = useCallback(() => {
    setRedFlash(true);
    if (redFlashTimerRef.current) window.clearTimeout(redFlashTimerRef.current);
    redFlashTimerRef.current = window.setTimeout(() => setRedFlash(false), 1200);
  }, []);

  // Chữ đỏ bay lên "-85 triệu" kèm tiếng tính tiền mỗi khi tốn chi phí sửa sự cố hoặc quyết định vận hành
  const spawnCostPopup = useCallback((vndAmount) => {
    if (!vndAmount || vndAmount <= 0) return;
    playCashOut();
    const millions = Math.round(vndAmount / 1e6);
    const label =
      millions >= 1000
        ? `-${(vndAmount / 1e9).toFixed(2)} tỷ`
        : `-${millions.toLocaleString('vi-VN')} triệu`;
    const id = `cost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setCostFlyPopups((prev) => [...prev, { id, text: label }]);
    window.setTimeout(() => {
      setCostFlyPopups((prev) => prev.filter((p) => p.id !== id));
    }, 1650);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (redFlashTimerRef.current) window.clearTimeout(redFlashTimerRef.current);
    };
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playPipe();
  };

  const handleToggleWalkthrough = useCallback((nextActive) => {
    const wantFP = Boolean(nextActive);
    // Nếu đang mở hướng dẫn / soi mặt cắt / bảng chỉnh bể và nhấn ESC -> đóng bảng trước thay vì nhảy góc nhìn
    if (!wantFP) {
      if (showQuickGuide) {
        setShowQuickGuide(false);
        return;
      }
      if (inspectTankId) {
        setInspectTankId(null);
        return;
      }
      if (editingTankId) {
        setEditingTankId(null);
        return;
      }
    }
    setWalkthroughMode(wantFP);
    if (wantFP) {
      setPlacingType(null);
      setMovingTankId(null);
      setSelectedTankId(null);
      setSelectedPipeId(null);
    } else {
      holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
      setRepairHoldState(null);
    }
  }, [showQuickGuide, inspectTankId, editingTankId]);

  const availableTankTypes = useMemo(() => getAvailableTankTypesForLevel(level), [level]);
  const filteredDockTankTypes = useMemo(() => {
    if (dockTab === 'all') return availableTankTypes;
    return availableTankTypes.filter((code) => SANDBOX_TANK_CATALOG[code]?.dockTab === dockTab);
  }, [availableTankTypes, dockTab]);

  const pipeTrace = useMemo(() => tracePlantSequence(placedTanks, pipes), [placedTanks, pipes]);

  // Trạng thái NƯỚC / KHÍ / HÓA CHẤT / BÙN chảy sống
  const liveFlowState = useMemo(() => {
    const tankMap = new Map(placedTanks.map((t) => [t.id, t]));
    const tankWet = {};
    const tankAir = {};
    const tankChem = {};
    const tankColors = {};
    const pipeFlowing = {};
    const pipeColors = {};

    pipeTrace.waterPathTankIds.forEach((tid) => {
      const t = tankMap.get(tid);
      if (!t) return;
      tankWet[tid] = true;
      tankColors[tid] = getLiveStageWaterHex(t.moduleType, level?.id);
    });
    pipeTrace.connectedSludgeTankIds.forEach((tid) => {
      tankWet[tid] = true;
      tankColors[tid] = '#6b4226';
    });
    (pipeTrace.airConnectedTankIds || []).forEach((tid) => {
      tankAir[tid] = true;
    });
    (pipeTrace.chemConnectedTankIds || []).forEach((tid) => {
      tankChem[tid] = true;
    });

    let outfallColorHex = '#38f2ff';
    pipeTrace.waterPipeIds.forEach((pid, idx) => {
      pipeFlowing[pid] = true;
      if (idx === 0) {
        pipeColors[pid] = getLivePipeHex(null, level?.id);
      } else {
        const upTank = tankMap.get(pipeTrace.waterPathTankIds[idx - 1]);
        pipeColors[pid] = getLivePipeHex(upTank?.moduleType, level?.id);
      }
      if (pipeTrace.reachedOut && idx === pipeTrace.waterPipeIds.length - 1) {
        outfallColorHex = hasPassedSession ? '#38f2ff' : pipeColors[pid];
      }
    });
    pipeTrace.sludgePipeIds.forEach((pid) => {
      pipeFlowing[pid] = true;
      pipeColors[pid] = '#d97706';
    });
    (pipeTrace.rasPipeIds || []).forEach((pid) => {
      pipeFlowing[pid] = true;
      pipeColors[pid] = '#d97706';
    });
    (pipeTrace.airPipeIds || []).forEach((pid) => {
      pipeFlowing[pid] = true;
      pipeColors[pid] = '#38bdf8';
    });
    (pipeTrace.chemPipeIds || []).forEach((pid) => {
      pipeFlowing[pid] = true;
      pipeColors[pid] = '#facc15';
    });

    return {
      tankWet,
      tankAir,
      tankChem,
      tankColors,
      pipeFlowing,
      pipeColors,
      reachedOut: pipeTrace.reachedOut,
      outfallColorHex,
    };
  }, [placedTanks, pipeTrace, level?.id, hasPassedSession]);

  const catalogEvaluations = useMemo(() => {
    const map = {};
    availableTankTypes.forEach((code) => {
      const defParams = getDefaultParamsForSandboxTank(code, level);
      map[code] = evaluateSingleModule(code, defParams, level);
    });
    return map;
  }, [availableTankTypes, level]);

  const singleEvalByTankId = useMemo(() => {
    const map = {};
    placedTanks.forEach((tank) => {
      map[tank.id] = evaluateSingleModule(tank.moduleType, tank.params, level);
    });
    return map;
  }, [placedTanks, level]);

  const tankStatusMap = useMemo(() => {
    const map = {};
    placedTanks.forEach((tank) => {
      const ev = singleEvalByTankId[tank.id];
      if (!ev) map[tank.id] = 'ok';
      else if (!ev.canProceed || ev.visualEffects?.isOverflowing || ev.visualEffects?.equipmentBroken) map[tank.id] = 'bad';
      else if (
        (ev.warnings && ev.warnings.length > 0) ||
        ev.materialEval?.status === 'severe_corrosion' ||
        ev.materialEval?.status === 'moderate_corrosion'
      ) {
        map[tank.id] = 'warn';
      } else map[tank.id] = 'ok';
    });
    return map;
  }, [placedTanks, singleEvalByTankId]);

  // Tính tổng Vốn Đầu tư (CAPEX), Chi phí Vận hành/năm (OPEX) & Phí sửa sự cố + Quyết định live!
  const plantFinance = useMemo(() => {
    let totalCapexVnd = 0;
    let totalAnnualOpexVnd = 0;
    let totalFootprintM2 = 0;

    placedTanks.forEach((tank) => {
      const res = singleEvalByTankId[tank.id];
      totalCapexVnd += res?.capexVnd || 0;
      totalAnnualOpexVnd += res?.annualOpexVnd || 0;
      totalFootprintM2 += res?.footprintM2 || 0;
    });

    const decisionExtraCapex = simState?.decisionCapexVnd || 0;
    const decisionExtraOpex3Yr = simState?.decisionOpex3YrVnd || 0;
    const repairCostVnd = simState?.repairCostVnd || 0;

    const effectiveCapexVnd = Math.round(totalCapexVnd + decisionExtraCapex);
    const effectiveAnnualOpexVnd = Math.round(
      (simState?.baseResult?.annualOpexTotalVnd ?? totalAnnualOpexVnd) + decisionExtraOpex3Yr / 3
    );
    const maxCapexVnd = level?.maxCapexVnd || 1;
    const maxLandAreaM2 = level?.maxLandAreaM2 || 1;
    const capexRatio = effectiveCapexVnd / Math.max(1, maxCapexVnd);

    return {
      totalCapexVnd: effectiveCapexVnd,
      maxCapexVnd,
      capexRatio,
      overBudget: effectiveCapexVnd > maxCapexVnd,
      annualOpexVnd: effectiveAnnualOpexVnd,
      repairCostVnd,
      decisionExtraOpex3Yr,
      totalFootprintM2: Math.round(totalFootprintM2 * 10) / 10,
      maxLandAreaM2,
      overLand: totalFootprintM2 > maxLandAreaM2,
    };
  }, [placedTanks, singleEvalByTankId, level, simState]);

  const countByType = useMemo(() => {
    const counts = {};
    placedTanks.forEach((t) => {
      counts[t.moduleType] = (counts[t.moduleType] || 0) + 1;
    });
    return counts;
  }, [placedTanks]);

  // Mục tiêu Pha 1 hiện tại (Beacon 3D + chấm vàng Minimap + thanh nhiệm vụ góc trên trái)
  const phase1Objective = useMemo(
    () =>
      computePhase1Objective({
        blueprintSlots,
        placedTanks,
        pipes,
        pipeTrace,
        carriedPipe,
        tankBoundsMap: tankBoundsRef.current,
      }),
    [blueprintSlots, placedTanks, pipes, pipeTrace, carriedPipe]
  );

  // ---------------- HÀNH ĐỘNG ĐẶT / CHỈNH / XÓA BỂ & NỐI ỐNG ----------------
  const handlePickTankType = (code) => {
    if (simState?.active) return;
    setMovingTankId(null);
    setSelectedTankId(null);
    setEditingTankId(null);
    setSelectedPipeId(null);
    setPlacingRotationDeg(0);
    setPlacingType((prev) => (prev === code ? null : code));
  };

  const handlePlaceTank = useCallback(
    (moduleType, col, row, rotationDeg = 0, { openEditor = false } = {}) => {
      const dims = getRotatedDimensions(moduleType, rotationDeg);
      if (!isFootprintValid(col, row, dims.gridW, dims.gridD, placedTanks, null, level?.id)) {
        showToast('Ô này bị vướng hoặc ngoài khu đất!', 'warn');
        return null;
      }
      const newId = `b-${Date.now()}-${nextIdCounterRef.current++}`;
      const newTank = {
        id: newId,
        moduleType,
        col,
        row,
        rotationDeg: normalizeRotationDeg(rotationDeg),
        params: getDefaultParamsForSandboxTank(moduleType, level),
        placedAt: Date.now(),
      };
      setPlacedTanks((prev) => [...prev, newTank]);
      setPlacingType(null);
      setPlacingRotationDeg(0);
      setSelectedTankId(null);
      if (openEditor) setEditingTankId(newId);
      playPlace();
      return newTank;
    },
    [level, placedTanks, showToast]
  );

  const handleMoveTank = useCallback(
    (tankId, col, row) => {
      const target = placedTanks.find((t) => t.id === tankId);
      if (!target) {
        setMovingTankId(null);
        return;
      }
      const dims = getRotatedDimensions(target.moduleType, target.rotationDeg);
      if (!isFootprintValid(col, row, dims.gridW, dims.gridD, placedTanks, tankId, level?.id)) {
        showToast('Ô đích bị vướng hoặc ngoài khu đất!', 'warn');
        return;
      }
      setPlacedTanks((prev) => prev.map((t) => (t.id === tankId ? { ...t, col, row } : t)));
      setMovingTankId(null);
      setSelectedTankId(tankId);
      playPlace();
    },
    [placedTanks, level?.id, showToast]
  );

  const handleRotateSelected = useCallback(() => {
    if (!selectedTankId) return;
    const target = placedTanks.find((t) => t.id === selectedTankId);
    if (!target) return;
    const nextRot = normalizeRotationDeg(target.rotationDeg + 90);
    const validPos = findRotationPosition(target, nextRot, placedTanks, level?.id);
    if (!validPos) {
      showToast('Không đủ khoảng trống để xoay 90°!', 'warn');
      return;
    }
    setPlacedTanks((prev) =>
      prev.map((t) =>
        t.id === selectedTankId ? { ...t, col: validPos.col, row: validPos.row, rotationDeg: nextRot } : t
      )
    );
    playPlace();
  }, [placedTanks, selectedTankId, level?.id, showToast]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedTankId) return;
    setPlacedTanks((prev) => prev.filter((t) => t.id !== selectedTankId));
    setPipes((prev) => removePipesForTank(prev, selectedTankId));
    setSelectedTankId(null);
    setEditingTankId((prev) => (prev === selectedTankId ? null : prev));
    setInspectTankId((prev) => (prev === selectedTankId ? null : prev));
    setMovingTankId(null);
    setSelectedPipeId(null);
  }, [selectedTankId]);

  const handleUpdateTankParam = useCallback((tankId, key, value) => {
    setPlacedTanks((prev) =>
      prev.map((t) => (t.id === tankId ? { ...t, params: { ...(t.params || {}), [key]: value } } : t))
    );
  }, []);

  const handleConnectNodes = useCallback(
    (startNodeId, endNodeId, preferredKind = null) => {
      if (!startNodeId || !endNodeId || startNodeId === endNodeId || simState?.active) return false;
      setSelectedPipeId(null);
      setSelectedTankId(null);

      const res = addPipe(placedTanks, pipes, startNodeId, endNodeId, preferredKind);
      if (res.ok) {
        setPipes(res.pipes);
        playPipe();
        if (res.pipe?.kind === 'air') showToast('💨 Đã lắp ống Khí nén về Nhà Thổi khí!', 'ok');
        else if (res.pipe?.kind === 'chemical') showToast('🧪 Đã lắp ống Hóa chất về Nhà Hóa chất!', 'ok');
        else if (res.pipe?.isRecycle) showToast('🔄 Đã lắp ống tuần hoàn khử Nitơ!', 'ok');
        else if (res.pipe?.kind === 'sludge') showToast('🟤 Đã lắp ống xả bùn sang Xử lý bùn!', 'ok');
        else showToast('💧 Đã lắp ống Nước thải thành công!', 'ok');
        return true;
      }
      playWarning();
      showToast(res.reasonVi || 'Không thể lắp ống giữa 2 điểm này!', 'warn');
      return false;
    },
    [placedTanks, pipes, simState?.active, showToast]
  );

  const handleDeletePipe = useCallback(
    (pipeId) => {
      if (!pipeId) return;
      setPipes((prev) => removePipe(prev, pipeId));
      setSelectedPipeId(null);
      showToast('Đã tháo ống.', 'info');
    },
    [showToast]
  );

  const handleClearYard = () => {
    if (simState?.active) return;
    setPlacedTanks([]);
    setPipes([]);
    setCarriedPipe(null);
    setPlacingType(null);
    setMovingTankId(null);
    setSelectedTankId(null);
    setEditingTankId(null);
    setInspectTankId(null);
    setSelectedPipeId(null);
    showToast('Đã dọn sạch sân.', 'info');
  };

  // ---------------- THỰC THI TƯƠNG TÁC PHA 1 (PHÍM E HOẶC CHẠM NÚT) ----------------
  const executePhase1Action = useCallback(
    (action) => {
      if (!action || simState?.active) return;

      if (action.type === 'design_slot') {
        const sl = action.slot;
        const created = handlePlaceTank(sl.moduleType, sl.col, sl.row, sl.rotationDeg, { openEditor: true });
        if (created) {
          setFpLookTarget({ x: sl.worldX, y: 1.2, z: sl.worldZ, ts: Date.now() });
        }
      } else if (action.type === 'edit_tank') {
        const tk = action.tank;
        setEditingTankId(tk.id);
        const box = tankBoundsRef.current.get(tk.id);
        if (box) setFpLookTarget({ x: box.cx, y: 1.2, z: box.cz, ts: Date.now() });
      } else if (action.type === 'pickup_pipe') {
        const meta = PIPE_KIND_META[action.kind] || PIPE_KIND_META.water;
        setCarriedPipe({
          fromId: action.fromId,
          fromLabel: action.fromLabel,
          kind: action.kind,
        });
        setEditingTankId(null);
        playPipe();
        showToast(`${meta.emoji} Đã cầm ${meta.shortVi} từ ${action.fromLabel} — đi tới bể đích để lắp!`, 'ok');
      } else if (action.type === 'install_pipe') {
        const ok = handleConnectNodes(action.fromId, action.toId, action.kind);
        if (ok) {
          setCarriedPipe(null);
        }
      }
    },
    [simState?.active, handlePlaceTank, handleConnectNodes, showToast]
  );

  // ---------------- PHA 2: VẬN HÀNH DÀI HƠI 54 GIÂY + ĐÈ NÚT SỬA (3–10S) + QUYẾT ĐỊNH ----------------
  const computeFinalOperationResult = useCallback(
    (stateObj) => {
      const afterDecisions = applyFieldDecisionsToResult(
        stateObj.baseResult,
        level,
        stateObj.decisionChoices || {}
      );
      const repairedCount = (stateObj.incidents || []).filter((i) => i.status === 'repaired').length;
      const missedIncident = (stateObj.incidents || []).find((i) => i.status === 'missed');
      const hasFatal = (stateObj.fatalIssues || []).length > 0;
      const repairCostVnd = stateObj.repairCostVnd || 0;

      const totalTco3YearsVnd = Math.round((afterDecisions.totalTco3YearsVnd || 0) + repairCostVnd);
      const annualOpexTotalVnd = Math.round((afterDecisions.annualOpexTotalVnd || 0) + repairCostVnd / 3);

      let passed = false;
      let stars = 0;
      let failSummaryVi = '';

      if (hasFatal) {
        passed = false;
        stars = 0;
        failSummaryVi = stateObj.fatalIssues[0].reasonVi;
      } else if (missedIncident) {
        passed = false;
        stars = 0;
        failSummaryVi = `Chưa sửa kịp sự cố "${missedIncident.titleVi}" tại ${getModuleNameVi(missedIncident.moduleType)}!`;
      } else if (repairedCount === 0) {
        passed = Boolean(afterDecisions.passed);
        stars = afterDecisions.stars || 0;
        if (!passed) {
          failSummaryVi = shortenAlertVi(
            afterDecisions.bottlenecks?.[0]?.messageVi || 'Có chỉ tiêu vượt chuẩn QCVN.'
          );
        }
      } else {
        // Sửa kịp toàn bộ sự cố -> vượt chuẩn nhưng tính đủ phí sửa vào TCO để chấm sao công bằng!
        passed = !afterDecisions.overBudget;
        if (!passed) {
          failSummaryVi = `Vượt trần Vốn Đầu tư (${formatMoneyVi(afterDecisions.totalCapexVnd)} / ${formatMoneyVi(afterDecisions.maxCapexVnd)})!`;
        } else {
          const threeStarLimit = level?.tcoBenchmarks?.threeStarMax || 0;
          const twoStarLimit = level?.tcoBenchmarks?.twoStarMax || Infinity;
          const allLight = (stateObj.incidents || []).every((i) => i.severity === 'light');
          if (
            repairedCount === 1 &&
            allLight &&
            afterDecisions.passed &&
            totalTco3YearsVnd <= threeStarLimit
          ) {
            stars = 3;
          } else if (repairedCount <= 2 && totalTco3YearsVnd <= twoStarLimit) {
            stars = 2;
          } else {
            stars = 1;
          }
        }
      }

      return {
        ...afterDecisions,
        passed,
        stars,
        repairedCount,
        missedRepair: Boolean(missedIncident),
        repairCostVnd,
        annualOpexTotalVnd,
        totalTco3YearsVnd,
        failSummaryVi,
      };
    },
    [level]
  );

  const handleStartOperation = useCallback(
    (forceRestart = false) => {
      if (!forceRestart && simState?.active) return;
      if (!pipeTrace.isComplete) {
        showToast(pipeTrace.reasonVi || 'Cần nối thông tuyến ống từ VÀO → các bể → RA SÔNG trước!', 'warn');
        playWarning();
        return;
      }

      const baseResult = evaluateFullPlant(level.id, pipeTrace.placedModules, {
        utilityLinks: pipeTrace.utilityLinks,
      });
      const plan = buildOperationShiftPlan(baseResult, pipeTrace, level);
      const levelDecisions = getDecisionsForLevel(level.id).slice(0, 2).map((d, idx) => ({
        ...d,
        triggerSec: DECISION_TRIGGER_TIMES[idx] ?? (idx === 0 ? 16.5 : 34.5),
      }));

      boomPlayedRef.current = new Set();
      incidentWarnPlayedRef.current = new Set();
      shiftWarnPlayedRef.current = new Set();
      winPlayedRef.current = false;
      holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };

      setCarriedPipe(null);
      setEditingTankId(null);
      setInspectTankId(null);
      setSelectedTankId(null);
      setSelectedPipeId(null);
      setPlacingType(null);
      setMovingTankId(null);
      setRepairHoldState(null);
      setRedFlash(false);
      // Đảm bảo vận hành diễn ra ngay ở Góc nhìn Thứ 1!
      setWalkthroughMode(true);

      playWater();
      setSimState({
        active: true,
        runId: Date.now(),
        simTime: 0,
        baseResult,
        traceSnapshot: pipeTrace,
        fatalIssues: plan.fatalIssues,
        incidents: plan.incidents,
        decisions: levelDecisions,
        activeDecision: null,
        decisionChoices: {},
        decisionCapexVnd: 0,
        decisionOpex3YrVnd: 0,
        repairCostVnd: 0,
        rescueTriggerIds: [],
        failEndTime: null,
        done: false,
        finalResult: null,
      });
    },
    [simState?.active, pipeTrace, level, showToast]
  );

  const handleCompleteRepair = useCallback(
    (incidentId) => {
      setSimState((prev) => {
        if (!prev || !prev.active || prev.done) return prev;
        const target = prev.incidents.find((i) => i.id === incidentId && i.status === 'active');
        if (!target) return prev;

        playRescue();
        spawnCostPopup(target.repairCostVnd);
        showToast(
          `✅ Đã sửa xong ${getModuleNameVi(target.moduleType)}! (-${Math.round(target.repairCostVnd / 1e6)} tr vận hành)`,
          'ok'
        );

        return {
          ...prev,
          incidents: prev.incidents.map((i) =>
            i.id === incidentId ? { ...i, status: 'repaired', repairedAt: prev.simTime } : i
          ),
          repairCostVnd: (prev.repairCostVnd || 0) + target.repairCostVnd,
          rescueTriggerIds: [...prev.rescueTriggerIds, { id: incidentId, tankId: target.tankId }],
        };
      });
      holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
      setRepairHoldState(null);
    },
    [spawnCostPopup, showToast]
  );

  const handlePickDecisionOption = useCallback(
    (decisionId, optionKey) => {
      setSimState((prev) => {
        if (!prev || !prev.activeDecision || prev.activeDecision.id !== decisionId) return prev;
        const d = prev.activeDecision;
        const opt = optionKey === 'A' ? d.optionA : d.optionB;
        const totalCostNow = (opt.penaltyCapexVnd || 0) + (opt.penaltyOpex3YrVnd || 0);
        if (totalCostNow > 0) {
          spawnCostPopup(totalCostNow);
        } else {
          playPipe();
        }
        return {
          ...prev,
          activeDecision: null,
          decisionChoices: { ...(prev.decisionChoices || {}), [decisionId]: optionKey },
          decisionCapexVnd: (prev.decisionCapexVnd || 0) + (opt.penaltyCapexVnd || 0),
          decisionOpex3YrVnd: (prev.decisionOpex3YrVnd || 0) + (opt.penaltyOpex3YrVnd || 0),
        };
      });
    },
    [spawnCostPopup]
  );

  const handleFastForwardOperation = () => {
    setSimState((prev) => {
      if (!prev || !prev.active || prev.done) return prev;
      const settled = (prev.incidents || []).map((inc) =>
        inc.status === 'pending' || inc.status === 'active' ? { ...inc, status: 'missed' } : inc
      );
      const nextState = {
        ...prev,
        simTime: OPERATION_DURATION_SEC,
        incidents: settled,
        activeDecision: null,
        done: true,
      };
      return { ...nextState, finalResult: computeFinalOperationResult(nextState) };
    });
    holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
    setRepairHoldState(null);
  };

  const handleStopAndFix = () => {
    setSimState(null);
    setRepairHoldState(null);
    setRedFlash(false);
    holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
    showToast('Quay lại Pha Thiết kế — đi tới bể cần nâng cấp rồi bấm E!', 'info');
  };

  // ---------------- VÒNG LẶP ĐỒNG HỒ PHA 2 (54S) + GIỮ ĐÈ SỬA (3–10S) + PROXIMITY ----------------
  const proximityCheckRef = useRef({});
  proximityCheckRef.current = {
    blueprintSlots,
    placedTanks,
    pipes,
    carriedPipe,
    simState,
    phase1Objective,
    walkthroughMode,
    editingTankId,
    inspectTankId,
    executePhase1Action,
    handleCompleteRepair,
  };

  // Kiểm tra khoảng cách tương tác (~12 lần/giây) + tiến độ Đè nút sửa (60 FPS khi đang đè)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastProxCheck = 0;
    let lastProxKey = '';

    const loop = (now) => {
      rafId = window.requestAnimationFrame(loop);
      const dt = Math.min(0.06, (now - lastTs) / 1000);
      lastTs = now;
      const ctx = proximityCheckRef.current;

      // 1) Cập nhật Proximity Action ở CẢ Góc nhìn Thứ 1 lẫn Toàn cảnh (trừ khi mở modal hoặc đang kéo đặt bể)
      if (!ctx.editingTankId && !ctx.inspectTankId && !ctx.simState?.activeDecision) {
        if (now - lastProxCheck >= 85) {
          lastProxCheck = now;
          const act = computeProximityAction({
            playerPose: playerPoseRef.current,
            tankBoundsMap: tankBoundsRef.current,
            blueprintSlots: ctx.blueprintSlots,
            placedTanks: ctx.placedTanks,
            pipes: ctx.pipes,
            carriedPipe: ctx.carriedPipe,
            simState: ctx.simState,
            phase1Objective: ctx.phase1Objective,
          });
          const key = act
            ? `${act.type}|${act.slot?.id || act.tank?.id || act.fromId || ''}|${act.toId || ''}|${act.incident?.id || ''}`
            : 'none';
          if (key !== lastProxKey) {
            lastProxKey = key;
            setProximityAction(act);
          }
        }
      } else if (lastProxKey !== 'hidden') {
        lastProxKey = 'hidden';
        setProximityAction(null);
      }

      // 2) Tiến độ ĐÈ NÚT SỬA (Hold-to-Repair 3s / 6s / 10s)
      const hold = holdingRepairRef.current;
      if (hold.active && ctx.simState?.active && !ctx.simState.done && !ctx.simState.activeDecision) {
        const activeInc = (ctx.simState.incidents || []).find(
          (i) => i.id === hold.incidentId && i.status === 'active'
        );
        // Xác nhận người chơi vẫn đứng đủ gần bể (< 4.8m)
        let stillNear = false;
        if (activeInc) {
          const tk = ctx.placedTanks.find((t) => t.id === activeInc.tankId);
          if (tk) {
            const box = tankBoundsRef.current.get(tk.id);
            const px = playerPoseRef.current.x;
            const pz = playerPoseRef.current.z;
            if (box) {
              const d = Math.hypot(
                Math.max(0, Math.abs(px - box.cx) - box.halfW),
                Math.max(0, Math.abs(pz - box.cz) - box.halfD)
              );
              stillNear = d <= 4.85;
            } else {
              stillNear = true;
            }
          }
        }

        if (!activeInc || !stillNear) {
          // Thả tay hoặc đi quá xa -> ngắt sửa ngay!
          holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
          setRepairHoldState(null);
        } else {
          hold.elapsed += dt;
          if (now - hold.lastTickSound >= 360) {
            hold.lastTickSound = now;
            playWrenchTick();
          }
          if (hold.elapsed >= activeInc.holdSec) {
            ctx.handleCompleteRepair(activeInc.id);
          } else {
            setRepairHoldState({
              incidentId: activeInc.id,
              tankId: activeInc.tankId,
              titleVi: activeInc.titleVi,
              holdSec: activeInc.holdSec,
              elapsedSec: hold.elapsed,
              costVnd: activeInc.repairCostVnd,
            });
          }
        }
      }
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Đồng hồ Pha 2 (54 giây) — tự tạm dừng khi mở thẻ Quyết định Vận hành
  useEffect(() => {
    if (!simState?.active || simState.done || simState.activeDecision) return undefined;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.06, (now - lastTs) / 1000);
      lastTs = now;

      setSimState((prev) => {
        if (!prev || !prev.active || prev.done || prev.activeDecision) return prev;
        const nextTime = Math.min(OPERATION_DURATION_SEC, prev.simTime + dt);

        // Cảnh báo chuyển ca (Ca 2 tại 18s, Ca 3 tại 36s)
        if (nextTime >= 18 && !shiftWarnPlayedRef.current.has(2)) {
          shiftWarnPlayedRef.current.add(2);
          playWarning();
        }
        if (nextTime >= 36 && !shiftWarnPlayedRef.current.has(3)) {
          shiftWarnPlayedRef.current.add(3);
          playWarning();
        }

        // Kích hoạt Thẻ Quyết định Vận hành (decisions.js) tại 16.5s & 34.5s
        const dueDecision = (prev.decisions || []).find(
          (d) => !(prev.decisionChoices && prev.decisionChoices[d.id]) && nextTime >= d.triggerSec
        );
        if (dueDecision) {
          holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
          setRepairHoldState(null);
          playWarning();
          return {
            ...prev,
            simTime: nextTime,
            activeDecision: dueDecision,
          };
        }

        // Cập nhật trạng thái sự cố (pending -> active -> missed)
        let newlyMissed = false;
        const nextIncidents = (prev.incidents || []).map((inc) => {
          if (inc.status === 'pending' && nextTime >= inc.triggerTime) {
            if (!incidentWarnPlayedRef.current.has(inc.id)) {
              incidentWarnPlayedRef.current.add(inc.id);
              playWarning();
            }
            return { ...inc, status: 'active' };
          }
          if (inc.status === 'active' && nextTime >= inc.triggerTime + inc.failWindowSec) {
            newlyMissed = true;
            return { ...inc, status: 'missed' };
          }
          return inc;
        });

        const fatalTriggered = (prev.fatalIssues || []).some((f) => nextTime >= f.boomTime);
        let nextFailEndTime = prev.failEndTime;
        if ((fatalTriggered || newlyMissed) && nextFailEndTime === null) {
          nextFailEndTime = Math.min(OPERATION_DURATION_SEC, nextTime + 2.0);
        }

        const finished =
          nextTime >= OPERATION_DURATION_SEC || (nextFailEndTime !== null && nextTime >= nextFailEndTime);
        if (finished) {
          const doneState = {
            ...prev,
            simTime: nextTime,
            incidents: nextIncidents,
            failEndTime: nextFailEndTime,
            done: true,
          };
          return { ...doneState, finalResult: computeFinalOperationResult(doneState) };
        }

        return {
          ...prev,
          simTime: nextTime,
          incidents: nextIncidents,
          failEndTime: nextFailEndTime,
        };
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [simState?.active, simState?.done, simState?.activeDecision, computeFinalOperationResult]);

  // Lưu kết quả Sao & âm thanh chiến thắng
  useEffect(() => {
    if (simState?.active && simState.done && simState.finalResult && !winPlayedRef.current) {
      winPlayedRef.current = true;
      const res = simState.finalResult;
      if (res.passed) {
        setHasPassedSession(true);
        playWin();
      } else {
        playWarning();
      }
      onSaveProgress?.(level?.id, {
        stars: res.stars || 0,
        bestTcoVnd: res.totalTco3YearsVnd || 0,
        passed: Boolean(res.passed),
      });
    }
  }, [simState?.active, simState?.done, simState?.finalResult, level?.id, onSaveProgress]);

  // Bắt đầu / dừng giữ đè sửa sự cố (dùng chung cho Phím E và Nút cảm ứng!)
  const startHoldRepair = useCallback((incident) => {
    if (!incident) return;
    holdingRepairRef.current = {
      active: true,
      incidentId: incident.id,
      elapsed: 0,
      lastTickSound: 0,
    };
    setRepairHoldState({
      incidentId: incident.id,
      tankId: incident.tankId,
      titleVi: incident.titleVi,
      holdSec: incident.holdSec,
      elapsedSec: 0,
      costVnd: incident.repairCostVnd,
    });
    playWrenchTick();
  }, []);

  const stopHoldRepair = useCallback(() => {
    if (holdingRepairRef.current.active) {
      holdingRepairRef.current = { active: false, incidentId: null, elapsed: 0, lastTickSound: 0 };
      setRepairHoldState(null);
    }
  }, []);

  // Quản lý phím tắt sạch sẽ 100% không rò rỉ listener (E tương tác / giữ sửa, X bỏ ống, R xoay)
  const keyActionRef = useRef({});
  keyActionRef.current = {
    walkthroughMode,
    simState,
    proximityAction,
    carriedPipe,
    editingTankId,
    inspectTankId,
    placingType,
    selectedTankId,
    movingTankId,
    executePhase1Action,
    startHoldRepair,
    stopHoldRepair,
    handleRotateSelected,
    handleDeleteSelected,
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = keyActionRef.current;

      // Phím E: Tương tác Pha 1 hoặc Đè giữ sửa Pha 2 (hoạt động ở CẢ Góc nhìn Thứ 1 & Toàn cảnh!)
      if (e.code === 'KeyE' || e.key === 'e' || e.key === 'E') {
        if (k.editingTankId || k.inspectTankId || k.simState?.activeDecision) return;
        if (k.proximityAction && !k.placingType && !k.movingTankId) {
          e.preventDefault();
          if (k.proximityAction.type === 'repair') {
            if (!eKeyDownRef.current && !holdingRepairRef.current.active) {
              eKeyDownRef.current = true;
              k.startHoldRepair(k.proximityAction.incident);
            }
          } else if (!e.repeat) {
            k.executePhase1Action(k.proximityAction);
          }
        }
        return;
      }

      // Phím X: Bỏ ống đang cầm
      if ((e.code === 'KeyX' || e.key === 'x' || e.key === 'X') && k.carriedPipe && !k.simState?.active) {
        setCarriedPipe(null);
        return;
      }

      // Phím tắt cho chế độ Toàn cảnh
      if (!k.walkthroughMode && !k.simState?.active) {
        if (e.key === 'Escape') {
          setPlacingType(null);
          setMovingTankId(null);
          setSelectedTankId(null);
          setEditingTankId(null);
          setInspectTankId(null);
          setSelectedPipeId(null);
        } else if (e.key === 'r' || e.key === 'R') {
          if (k.placingType) setPlacingRotationDeg((prev) => normalizeRotationDeg(prev + 90));
          else if (k.selectedTankId && !k.movingTankId) k.handleRotateSelected();
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && k.selectedTankId && !k.movingTankId && !k.editingTankId) {
          k.handleDeleteSelected();
        }
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'KeyE' || e.key === 'e' || e.key === 'E') {
        eKeyDownRef.current = false;
        keyActionRef.current.stopHoldRepair();
      }
    };

    const onBlur = () => {
      eKeyDownRef.current = false;
      keyActionRef.current.stopHoldRepair();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Trạng thái 3D cho Pha 2 (nước chảy, sự cố nhấp nháy & bốc khói/bọt, nổ, pháo hoa)
  const simVisualState = useMemo(() => {
    if (!simState?.active || !simState.baseResult) return null;
    const res = simState.baseResult;
    const traceSnap = simState.traceSnapshot || pipeTrace;
    const simTime = simState.simTime || 0;
    const isShockPhase = simTime >= 18;
    const isAgingPhase = simTime >= 36;

    const hasExplodedFatal = (simState.fatalIssues || []).some((f) => simTime >= f.boomTime);
    const hasMissedIncident = (simState.incidents || []).some((r) => r.status === 'missed');
    const riverMurky = hasExplodedFatal || hasMissedIncident;

    const tankStates = {};
    const pipeStates = {};
    const modByTankId = new Map();

    traceSnap.placedModules.forEach((pm, idx) => {
      modByTankId.set(pm.tankId, {
        idx,
        nomMod: res.moduleResults?.[idx],
        moduleType: pm.moduleType,
      });
    });

    const fatalByTank = new Map((simState.fatalIssues || []).map((f) => [f.tankId, f]));
    const missedByTank = new Map(
      (simState.incidents || []).filter((r) => r.status === 'missed').map((r) => [r.tankId, r])
    );

    const effHex = riverMurky ? '#ca8a04' : '#38f2ff';

    traceSnap.waterPipeIds.forEach((pid, pIdx) => {
      let colorHex = getLivePipeHex(null, level?.id);
      if (pIdx > 0) {
        const upTankId = traceSnap.waterPathTankIds[pIdx - 1];
        const info = modByTankId.get(upTankId);
        colorHex = getLivePipeHex(info?.moduleType, level?.id);
      }
      if (pIdx === traceSnap.waterPipeIds.length - 1) {
        colorHex = riverMurky ? '#ef4444' : effHex;
      }
      pipeStates[pid] = { flowing: true, colorHex };
    });
    traceSnap.sludgePipeIds.forEach((pid) => {
      pipeStates[pid] = { flowing: true, colorHex: '#d97706' };
    });
    (traceSnap.rasPipeIds || []).forEach((pid) => {
      pipeStates[pid] = { flowing: true, colorHex: '#d97706' };
    });
    (traceSnap.airPipeIds || []).forEach((pid) => {
      pipeStates[pid] = { flowing: true, colorHex: '#38bdf8' };
    });
    (traceSnap.chemPipeIds || []).forEach((pid) => {
      pipeStates[pid] = { flowing: true, colorHex: '#facc15' };
    });

    traceSnap.placedModules.forEach((pm) => {
      const info = modByTankId.get(pm.tankId);
      const fatal = fatalByTank.get(pm.tankId);
      const missed = missedByTank.get(pm.tankId);
      const failed = Boolean((fatal && simTime >= fatal.boomTime) || missed);
      const alertLabel = fatal?.alertLabel || missed?.titleVi || '💥 SỰ CỐ NẶNG!';
      const corrVis = info?.nomMod?.visualEffects?.corrosionVisual || 'none';
      const repairedCorr = (simState.incidents || []).some(
        (r) => r.tankId === pm.tankId && r.isCorrosion && r.status === 'repaired'
      );
      const corroded =
        isAgingPhase &&
        !repairedCorr &&
        (corrVis === 'heavy_rust' || corrVis === 'spalling_cracks' || corrVis === 'pitting_rust');

      tankStates[pm.tankId] = {
        hasWater: true,
        waterColorHex: failed ? '#292524' : getLiveStageWaterHex(pm.moduleType, level?.id),
        failed,
        alertLabel,
        flareExtinguished: Boolean(isShockPhase && failed && pm.moduleType === 'UASB'),
        corroded,
        corrosionVisual: corrVis,
      };
    });

    const activeRescues = (simState.incidents || [])
      .filter((r) => r.status === 'active')
      .map((r) => {
        const remainingSec = Math.max(0, r.triggerTime + r.failWindowSec - simTime);
        return {
          id: r.id,
          tankId: r.tankId,
          moduleType: r.moduleType,
          emoji: r.emoji,
          shortActionVi: `Giữ ${r.holdSec}s`,
          remainingSec,
          progress: remainingSec / r.failWindowSec,
        };
      });

    return {
      active: true,
      runId: simState.runId || 0,
      simTime,
      outfallFlowing: true,
      outfallColorHex: effHex,
      riverMurky,
      pipeStates,
      tankStates,
      activeRescues,
      recentRescuePopups: [],
      rescueTriggerIds: simState.rescueTriggerIds || [],
      celebrate: Boolean(simState.done && simState.finalResult?.passed),
    };
  }, [simState, pipeTrace, level?.id]);

  // Phát tiếng nổ BÙM + nháy đỏ viền màn hình khi có bể vỡ
  useEffect(() => {
    if (!simVisualState?.active) return;
    let newlyExploded = false;
    Object.entries(simVisualState.tankStates || {}).forEach(([tid, st]) => {
      if (st.failed && !boomPlayedRef.current.has(tid)) {
        boomPlayedRef.current.add(tid);
        newlyExploded = true;
      }
    });
    if (newlyExploded) {
      playBoom();
      triggerRedFlash();
    }
  }, [simVisualState, triggerRedFlash]);

  // HUD Sức khỏe sông & 3 chỉ số QCVN live trong Pha 2
  const shiftHud = useMemo(() => {
    if (!simState?.active || !simState.baseResult) return null;
    const res = simState.baseResult;
    const t = simState.simTime || 0;
    const eff = t >= 18 ? res.shockEvaluation?.finalEffluent || res.finalEffluent : res.finalEffluent;
    const limits = level?.limits || { cod: 75, tss: 50, residualCl2Max: 1.0 };

    const activeIncidents = (simState.incidents || []).filter((r) => r.status === 'active');
    const repairedCount = (simState.incidents || []).filter((r) => r.status === 'repaired').length;
    const missedCount = (simState.incidents || []).filter((r) => r.status === 'missed').length;
    const fatalExploded = (simState.fatalIssues || []).some((f) => t >= f.boomTime);

    const rescuedSafe = repairedCount > 0 && missedCount === 0 && !fatalExploded && activeIncidents.length === 0;
    const rawCod = Math.round(eff?.cod ?? 0);
    const rawTss = Math.round(eff?.tss ?? 0);
    const cod = rescuedSafe ? Math.min(rawCod, Math.max(18, Math.round(limits.cod * 0.78))) : rawCod;
    const tss = rescuedSafe ? Math.min(rawTss, Math.max(12, Math.round(limits.tss * 0.75))) : rawTss;
    const cl2 = Number((eff?.residualCl2MgL || 0).toFixed(2));

    let riverHealth = 100;
    if (fatalExploded) riverHealth = 15;
    else if (missedCount > 0) riverHealth = 24;
    else {
      riverHealth -= activeIncidents.length * 22;
      riverHealth -= repairedCount * 6;
      if (cod > limits.cod && !rescuedSafe) riverHealth -= 24;
      if (tss > limits.tss && !rescuedSafe) riverHealth -= 18;
      if (cl2 > (limits.residualCl2Max ?? 1.0)) riverHealth -= 32;
    }
    riverHealth = Math.max(0, Math.min(100, Math.round(riverHealth)));

    const curShift = SHIFT_MARKS.find((s) => t >= s.start && t < s.end) || SHIFT_MARKS[2];

    return {
      riverHealth,
      cod,
      codFail: cod > limits.cod,
      tss,
      tssFail: tss > limits.tss,
      cl2,
      cl2Fail: cl2 > (limits.residualCl2Max ?? 1.0),
      curShift,
      activeIncidents,
    };
  }, [simState, level?.limits]);

  // Trạng thái Tay Kỹ sư 3D: 'repair' | 'pipe' | 'design'
  const handsMode = useMemo(() => {
    if (repairHoldState || proximityAction?.type === 'repair') return 'repair';
    if (carriedPipe) return 'pipe';
    return 'design';
  }, [repairHoldState, proximityAction?.type, carriedPipe]);

  const activeIncidentTankIds = useMemo(() => {
    if (!simState?.active) return [];
    return (simState.incidents || []).filter((i) => i.status === 'active').map((i) => i.tankId);
  }, [simState]);

  const editingTank = editingTankId ? placedTanks.find((t) => t.id === editingTankId) : null;
  const inspectTank = inspectTankId ? placedTanks.find((t) => t.id === inspectTankId) : null;
  const activePlacingSpec = placingType ? SANDBOX_TANK_CATALOG[placingType] : null;
  const activeMovingTank = movingTankId ? placedTanks.find((t) => t.id === movingTankId) : null;
  const activeMovingSpec = activeMovingTank ? SANDBOX_TANK_CATALOG[activeMovingTank.moduleType] : null;

  const nextLevel = useMemo(() => {
    if (!level) return null;
    const idx = LEVEL_LIST.findIndex((l) => l.id === level.id);
    return idx >= 0 && idx < LEVEL_LIST.length - 1 ? LEVEL_LIST[idx + 1] : null;
  }, [level]);

  // Các màu thanh tiến độ Vốn đầu tư (Xanh -> Vàng -> Đỏ khi gần chạm trần)
  const capexBarColor =
    plantFinance.capexRatio > 0.96
      ? 'bg-rose-500'
      : plantFinance.capexRatio > 0.75
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const fpPaused = Boolean(
    inspectTank || simState?.activeDecision || (simState?.active && simState?.done) || showQuickGuide
  );

  return (
    <div className="fixed inset-0 z-40 bg-[#070d19] text-slate-100 flex flex-col h-[100dvh] w-full overflow-hidden">
      {/* Viền chớp đỏ khi bể gặp sự cố nổ */}
      {redFlash && <div className="pointer-events-none fixed inset-0 z-50 red-alert-vignette" />}

      {/* ================= KHUNG SÂN 3D CHÍNH (TOÀN MÀN HÌNH Ở GÓC NHÌN THỨ 1) ================= */}
      <main className="relative flex-1 min-h-0 w-full">
        <PlantSandbox3D
          level={level}
          placedTanks={placedTanks}
          pipes={pipes}
          blueprintSlots={blueprintSlots}
          targetBeacon={simState?.active ? null : phase1Objective.beacon}
          handsMode={handsMode}
          carriedPipeKind={carriedPipe?.kind || 'water'}
          isRepairing={Boolean(repairHoldState)}
          fpPaused={fpPaused}
          fpLookTarget={fpLookTarget}
          playerPoseRef={playerPoseRef}
          tankBoundsRef={tankBoundsRef}
          selectedPipeId={selectedPipeId}
          placingType={placingType}
          placingRotationDeg={placingRotationDeg}
          selectedTankId={selectedTankId}
          movingTankId={movingTankId}
          tankStatusMap={tankStatusMap}
          tankEvalMap={singleEvalByTankId}
          liveFlowState={liveFlowState}
          simVisualState={simVisualState}
          walkthroughMode={walkthroughMode}
          canWalkthrough={true}
          onToggleWalkthrough={handleToggleWalkthrough}
          onPlaceTank={handlePlaceTank}
          onSelectTank={(id) => {
            setSelectedTankId(id);
            if (!id) setEditingTankId(null);
          }}
          onEditSelected={() => {
            if (!selectedTankId) return;
            setPlacingType(null);
            setMovingTankId(null);
            setEditingTankId(selectedTankId);
          }}
          onInspectSelected={() => {
            if (!selectedTankId) return;
            setPlacingType(null);
            setMovingTankId(null);
            setInspectTankId(selectedTankId);
          }}
          onMoveTank={handleMoveTank}
          onRotateSelected={handleRotateSelected}
          onDeleteSelected={handleDeleteSelected}
          onConnectNodes={handleConnectNodes}
          onSelectPipe={(pid) => setSelectedPipeId(pid)}
          onDeletePipe={handleDeletePipe}
          onInvalidPlacement={() => showToast('Ô này bị vướng hoặc ngoài khu đất!', 'warn')}
          onRescueTap={(rid) => {
            // Ở chế độ Toàn cảnh vẫn cho nhắc xuống Góc nhìn Thứ 1 đè sửa
            void rid;
            setWalkthroughMode(true);
            showToast('Chạy tới bể đang báo động & giữ nút Sửa (E)!', 'warn');
          }}
          onDragHint={(msg) => showToast(msg, 'info')}
        />

        {/* ===================================================================== */}
        {/* GÓC TRÊN TRÁI: BẢNG TÀI CHÍNH NỔI BẬT + THANH NHIỆM VỤ / CA VẬN HÀNH */}
        {/* ===================================================================== */}
        <div className="absolute top-2.5 left-2.5 z-20 flex flex-col gap-1.5 max-w-[min(58vw,365px)] pointer-events-none">
          {/* Hàng điều hướng siêu gọn: Sảnh | Tên Màn | Âm thanh | Trợ giúp */}
          <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-slate-950/90 hover:bg-slate-800 active:scale-95 text-slate-100 border border-slate-700 text-[11px] font-bold cursor-pointer backdrop-blur-md shadow"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-sky-400" />
              <span>Sảnh</span>
            </button>

            <div className="px-2.5 py-1.5 rounded-xl bg-slate-950/88 border border-sky-400/40 backdrop-blur-md shadow flex items-center gap-1.5 min-w-0">
              <span
                className="font-tech text-[10px] font-black px-1.5 py-0.5 rounded border shrink-0"
                style={{
                  color: level?.themeAccent || '#38bdf8',
                  borderColor: `${level?.themeAccent || '#38bdf8'}66`,
                  backgroundColor: `${level?.themeAccent || '#38bdf8'}20`,
                }}
              >
                Màn {level?.order || 1}
              </span>
              <span className="text-[11px] sm:text-xs font-extrabold text-white truncate">
                {getShortLevelTitle(level)}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleSound}
              className="p-1.5 min-h-[34px] min-w-[34px] rounded-xl bg-slate-950/88 hover:bg-slate-800 border border-slate-700 text-sky-300 flex items-center justify-center cursor-pointer backdrop-blur-md shadow"
              title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
            </button>

            <button
              type="button"
              onClick={() => setShowQuickGuide(true)}
              className="p-1.5 min-h-[34px] min-w-[34px] rounded-xl bg-slate-950/88 hover:bg-slate-800 border border-slate-700 text-amber-300 flex items-center justify-center cursor-pointer backdrop-blur-md shadow"
              title="Hướng dẫn điều khiển"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>

          {/* 2 THẺ TÀI CHÍNH TƯƠNG PHẢN CAO (LUÔN HIỆN RÕ Ở GÓC TRÊN TRÁI) */}
          <div className="pointer-events-auto relative grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {/* Thẻ 1: 💰 Vốn Đầu tư (Xây dựng) */}
            <div
              className={`rounded-2xl px-3 py-2 border-2 backdrop-blur-md shadow-xl ${
                plantFinance.overBudget
                  ? 'bg-rose-950/92 border-rose-400 text-rose-100'
                  : plantFinance.capexRatio > 0.75
                    ? 'bg-slate-950/92 border-amber-400/80 text-white'
                    : 'bg-slate-950/90 border-emerald-400/60 text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-slate-300">
                <span>💰 Vốn Đầu tư</span>
                <span className="font-tech text-[10px] text-slate-400">
                  {plantFinance.totalFootprintM2}/{plantFinance.maxLandAreaM2}m²
                </span>
              </div>
              <div className="font-tech text-sm sm:text-base font-black tracking-tight mt-0.5 leading-none">
                <span
                  className={
                    plantFinance.overBudget
                      ? 'text-rose-300'
                      : plantFinance.capexRatio > 0.75
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                  }
                >
                  {formatBillionShort(plantFinance.totalCapexVnd)}
                </span>
                <span className="text-slate-400 text-xs"> / {formatBillionShort(plantFinance.maxCapexVnd)} tỷ</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${capexBarColor}`}
                  style={{ width: `${Math.min(100, Math.round(plantFinance.capexRatio * 100))}%` }}
                />
              </div>
            </div>

            {/* Thẻ 2: ⚡ Chi phí Vận hành (Phát sinh) + Phí sửa sự cố */}
            <div
              className={`rounded-2xl px-3 py-2 border-2 backdrop-blur-md shadow-xl ${
                plantFinance.repairCostVnd > 0
                  ? 'bg-amber-950/90 border-rose-400/85 text-white'
                  : 'bg-slate-950/90 border-sky-400/60 text-white'
              }`}
            >
              <div className="text-[10px] font-bold text-slate-300">⚡ Chi phí Vận hành</div>
              <div className="font-tech text-sm sm:text-base font-black text-sky-300 tracking-tight mt-0.5 leading-none">
                {formatMillionNum(plantFinance.annualOpexVnd)}{' '}
                <span className="text-[11px] font-bold text-slate-300">tr/năm</span>
              </div>
              <div
                className={`mt-1 text-[10px] font-tech font-extrabold leading-tight ${
                  plantFinance.repairCostVnd > 0 ? 'text-rose-300' : 'text-slate-400'
                }`}
              >
                Sửa sự cố: +{formatMillionNum(plantFinance.repairCostVnd)} tr
              </div>
            </div>

            {/* Chữ đỏ bay lên "-85 triệu" ngay trên thẻ Chi phí Vận hành */}
            <div className="pointer-events-none absolute -bottom-2 right-4 z-40">
              {costFlyPopups.map((pop) => (
                <div
                  key={pop.id}
                  className="wwtp-float-cost px-3 py-1 rounded-full bg-rose-600 border-2 border-rose-200 text-white font-tech text-sm font-black shadow-[0_0_24px_rgba(244,63,94,0.95)] whitespace-nowrap"
                >
                  {pop.text}
                </div>
              ))}
            </div>
          </div>

          {/* THANH NHIỆM VỤ GỌN (Pha 1: Hướng dẫn từng bước | Pha 2: Tiến trình 3 ca & Sức khỏe sông) */}
          {!simState?.active ? (
            <div className="pointer-events-auto rounded-2xl bg-slate-950/90 border border-amber-400/55 shadow-xl backdrop-blur-md px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/55 text-amber-200">
                  {phase1Objective.badgeVi}
                </span>
                <span className="font-tech text-[10px] text-sky-300 font-bold">
                  {placedTanks.length}/{blueprintSlots.length} bể • {pipes.length} ống
                </span>
              </div>
              <div className="text-xs font-bold text-white leading-snug">{phase1Objective.stepTextVi}</div>

              {carriedPipe && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-950/80 border border-sky-400/60 px-2.5 py-1">
                  <span className="text-[11px] font-bold text-cyan-200 truncate">
                    {PIPE_KIND_META[carriedPipe.kind]?.emoji} Đang cầm {PIPE_KIND_META[carriedPipe.kind]?.shortVi} (từ{' '}
                    {carriedPipe.fromLabel})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCarriedPipe(null)}
                    className="px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-rose-900/70 text-[10px] font-bold text-rose-200 border border-rose-400/40 cursor-pointer shrink-0"
                  >
                    Bỏ (X)
                  </button>
                </div>
              )}

              {/* Nút nổi bật Bắt đầu Vận hành ngay khi đã nối thông mạch */}
              {pipeTrace.isComplete && (
                <button
                  type="button"
                  onClick={() => handleStartOperation(false)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-cyan-400 via-emerald-400 to-teal-300 hover:from-cyan-300 hover:to-emerald-300 active:scale-95 text-slate-950 text-xs font-black border border-white/60 shadow-lg wwtp-comm-glow cursor-pointer transition"
                >
                  <span>🌊 Bắt đầu Vận hành (54s • 3 Ca)</span>
                </button>
              )}
            </div>
          ) : (
            shiftHud && (
              <div className="pointer-events-auto rounded-2xl bg-slate-950/92 border border-cyan-400/65 shadow-xl backdrop-blur-md px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-cyan-200 truncate">{shiftHud.curShift.labelVi}</span>
                  <span className="font-tech text-xs font-black text-amber-300 shrink-0">
                    {Math.floor(simState.simTime)}s / {OPERATION_DURATION_SEC}s
                  </span>
                </div>

                {/* Thanh tiến độ 3 ca */}
                <div className="h-2 w-full rounded-full bg-slate-900 grid grid-cols-3 gap-0.5 p-0.5">
                  {[0, 1, 2].map((seg) => {
                    const segStart = seg * 18;
                    const fillPct = Math.max(0, Math.min(100, ((simState.simTime - segStart) / 18) * 100));
                    const barCls = seg === 0 ? 'bg-cyan-400' : seg === 1 ? 'bg-amber-400' : 'bg-rose-400';
                    return (
                      <div key={seg} className="h-full rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full ${barCls} transition-all duration-100`} style={{ width: `${fillPct}%` }} />
                      </div>
                    );
                  })}
                </div>

                {/* Sức khỏe sông + 3 chỉ tiêu COD / TSS / Clo dư */}
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <div className="inline-flex items-center gap-1 font-bold text-white">
                    <HeartPulse
                      className={`h-3.5 w-3.5 ${
                        shiftHud.riverHealth >= 75
                          ? 'text-emerald-400'
                          : shiftHud.riverHealth >= 45
                            ? 'text-amber-400'
                            : 'text-rose-500 animate-pulse'
                      }`}
                    />
                    <span>Sông: {shiftHud.riverHealth}%</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-tech font-bold">
                    <span className={shiftHud.codFail ? 'text-rose-400' : 'text-cyan-300'}>COD {shiftHud.cod}</span>
                    <span className={shiftHud.tssFail ? 'text-rose-400' : 'text-sky-300'}>TSS {shiftHud.tss}</span>
                    <span className={shiftHud.cl2Fail ? 'text-rose-400' : 'text-emerald-300'}>Cl₂ {shiftHud.cl2}</span>
                  </div>
                </div>

                {/* Báo động sự cố đang xảy ra -> dẫn đường chấm đỏ trên Minimap */}
                {shiftHud.activeIncidents.length > 0 && (
                  <div className="rounded-xl bg-rose-950/90 border border-rose-400 px-2.5 py-1.5 animate-pulse space-y-0.5">
                    {shiftHud.activeIncidents.map((inc) => (
                      <div key={inc.id} className="flex items-center justify-between gap-1 text-[11px] font-black text-rose-100">
                        <span className="truncate">
                          🚨 {getModuleNameVi(inc.moduleType, true)}: {inc.titleVi}
                        </span>
                        <span className="font-tech text-[10px] px-1.5 py-0.5 rounded bg-rose-500/40 text-amber-200 shrink-0">
                          {inc.badgeVi}
                        </span>
                      </div>
                    ))}
                    <div className="text-[10px] text-amber-200 font-semibold">
                      🏃 Chạy tới chấm ĐỎ trên bản đồ &amp; đè nút Sửa (E)!
                    </div>
                  </div>
                )}

                {!simState.done && (
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={handleStopAndFix}
                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[10px] font-bold text-slate-300 border border-slate-700 cursor-pointer"
                    >
                      Dừng sửa bể
                    </button>
                    <button
                      type="button"
                      onClick={handleFastForwardOperation}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[10px] font-bold text-cyan-200 border border-cyan-500/40 cursor-pointer"
                    >
                      <FastForward className="h-3 w-3" />
                      <span>Kết thúc nhanh</span>
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>

        {/* ===================================================================== */}
        {/* GÓC TRÊN PHẢI (GÓC NHÌN THỨ 1): MINIMAP CANVAS 2D + NÚT 🦅 TOÀN CẢNH */}
        {/* ===================================================================== */}
        {walkthroughMode && (
          <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-end gap-1.5">
            <MinimapHUD
              levelId={level?.id || 'L1_DOMESTIC'}
              placedTanks={placedTanks}
              pipes={pipes}
              blueprintSlots={blueprintSlots}
              targetBeacon={simState?.active ? null : phase1Objective.beacon}
              activeIncidentTankIds={activeIncidentTankIds}
              playerPoseRef={playerPoseRef}
              tankBoundsRef={tankBoundsRef}
            />
            <button
              type="button"
              onClick={() => handleToggleWalkthrough(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl bg-slate-950/90 hover:bg-slate-800 active:scale-95 text-sky-100 border border-sky-400/60 shadow-xl backdrop-blur-md text-[11px] font-black cursor-pointer transition whitespace-nowrap"
              title="Ngó nhanh toàn cảnh trạm từ trên cao"
            >
              <span>🦅 Toàn cảnh</span>
            </button>
          </div>
        )}

        {/* ===================================================================== */}
        {/* VÒNG TRÒN TIẾN ĐỘ ĐÈ NÚT SỬA (HOLD-TO-REPAIR 3–10S) NGAY GIỮA MÀN HÌNH */}
        {/* ===================================================================== */}
        {repairHoldState && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            {(() => {
              const pct = Math.max(0, Math.min(1, repairHoldState.elapsedSec / Math.max(0.1, repairHoldState.holdSec)));
              const r = 54;
              const circ = 2 * Math.PI * r;
              const offset = circ * (1 - pct);
              return (
                <div className="flex flex-col items-center gap-2 rounded-3xl bg-slate-950/88 border-2 border-amber-400/85 px-6 py-4 shadow-[0_0_40px_rgba(250,204,21,0.45)] backdrop-blur-md">
                  <div className="relative h-[128px] w-[128px] flex items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 128 128">
                      <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(51,65,85,0.8)" strokeWidth="10" />
                      <circle
                        cx="64"
                        cy="64"
                        r={r}
                        fill="none"
                        stroke="#facc15"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <Wrench className="h-6 w-6 text-amber-300 animate-bounce" />
                      <span className="font-tech text-xl font-black text-white leading-tight">
                        {Math.round(pct * 100)}%
                      </span>
                      <span className="font-tech text-[11px] font-bold text-amber-200">
                        {repairHoldState.elapsedSec.toFixed(1)}s / {repairHoldState.holdSec}s
                      </span>
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-black text-amber-200">{repairHoldState.titleVi}</div>
                    <div className="text-[11px] font-bold text-rose-300">
                      Đừng thả tay! Chi phí sửa: -{Math.round(repairHoldState.costVnd / 1e6)} triệu
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ===================================================================== */}
        {/* NÚT TƯƠNG TÁC TRUNG TÂM DƯỚI KHI ĐỨNG GẦN BỂ / TRẠM (CẢ FP & TOÀN CẢNH) */}
        {/* ===================================================================== */}
        {proximityAction && !editingTank && !inspectTank && !simState?.activeDecision && !placingType && !movingTankId && (
          <div
            className={`absolute ${
              walkthroughMode || simState?.active ? 'bottom-14 sm:bottom-12' : 'bottom-28 sm:bottom-24'
            } left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[92vw]`}
          >
            {proximityAction.type === 'repair' ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startHoldRepair(proximityAction.incident);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  stopHoldRepair();
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  stopHoldRepair();
                }}
                onPointerLeave={() => stopHoldRepair()}
                className="wwtp-rescue-btn select-none touch-none px-6 py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 border-2 border-amber-300 text-white shadow-2xl cursor-pointer active:scale-95 flex flex-col items-center"
              >
                <span className="text-sm sm:text-base font-black tracking-tight">
                  {proximityAction.labelVi} • Phím [E]
                </span>
                <span className="text-[11px] font-bold text-amber-100">{proximityAction.subLabelVi}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => executePhase1Action(proximityAction)}
                  className="px-5 py-3 rounded-2xl bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400 hover:from-sky-400 hover:to-emerald-300 active:scale-95 text-slate-950 border-2 border-white/80 shadow-[0_12px_32px_rgba(14,165,233,0.55)] cursor-pointer transition flex flex-col items-center"
                >
                  <span className="text-xs sm:text-sm font-black whitespace-nowrap">
                    {proximityAction.labelVi}{' '}
                    <span className="font-tech px-1.5 py-0.5 rounded bg-slate-950/20 text-[10px]">E</span>
                  </span>
                  {proximityAction.subLabelVi && (
                    <span className="text-[10px] font-bold text-slate-900/90">{proximityAction.subLabelVi}</span>
                  )}
                </button>

                {proximityAction.secondaryEditTank && (
                  <button
                    type="button"
                    onClick={() => setEditingTankId(proximityAction.secondaryEditTank.id)}
                    className="px-3.5 py-3 rounded-2xl bg-slate-950/92 hover:bg-slate-800 active:scale-95 text-sky-200 border border-sky-400/60 shadow-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    ⚙️ Chỉnh bể
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Thanh báo đặt/xoay bể khi đang ở chế độ Toàn cảnh */}
        {!walkthroughMode && (activePlacingSpec || activeMovingSpec) && !simState?.active && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/94 border border-sky-400/65 shadow-2xl backdrop-blur-md">
              <span className="text-xs font-extrabold text-sky-200">
                {activeMovingSpec ? `Đặt lại ${activeMovingSpec.shortNameVi}` : `Thả ${activePlacingSpec.shortNameVi}`}
              </span>
              {activePlacingSpec && (
                <button
                  type="button"
                  onClick={() => setPlacingRotationDeg((prev) => normalizeRotationDeg(prev + 90))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/25 text-sky-100 border border-sky-400/50 text-[11px] font-bold cursor-pointer"
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Xoay</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPlacingType(null);
                  setMovingTankId(null);
                }}
                className="h-7 w-7 rounded-lg bg-slate-800 text-slate-200 border border-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Toast thông báo gọn */}
        {toastMsg && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[84vw]">
            <div
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold shadow-2xl backdrop-blur-md border text-center ${
                toastMsg.tone === 'warn'
                  ? 'bg-rose-950/95 border-rose-400/80 text-rose-100'
                  : toastMsg.tone === 'ok'
                    ? 'bg-emerald-950/95 border-emerald-400/80 text-emerald-100'
                    : 'bg-slate-950/95 border-sky-400/70 text-sky-100'
              }`}
            >
              {toastMsg.msg}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* PHA 1: BẢNG THIẾT KẾ TRỰC TIẾP TRONG GÓC NHÌN THỨ 1                   */}
        {/* (Giữ trống >60% màn hình phía trên để nhìn trực tiếp bể phình to/đổi PBR) */}
        {/* ===================================================================== */}
        {editingTank && !simState?.active && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 w-[min(96vw,820px)] max-h-[44dvh] overflow-y-auto rounded-2xl border-2 border-emerald-400/70 bg-[#071122]/94 backdrop-blur-md shadow-[0_-12px_40px_rgba(2,6,23,0.85)] px-3.5 py-2.5">
            {(() => {
              const ev = singleEvalByTankId[editingTank.id];
              const tankStatus = tankStatusMap[editingTank.id] || 'ok';
              const topAlert = ev?.blockReasons?.[0] || ev?.warnings?.[0] || null;
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          tankStatus === 'bad'
                            ? 'bg-rose-500 animate-pulse'
                            : tankStatus === 'warn'
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                      />
                      <span className="text-xs sm:text-sm font-black text-white truncate">
                        🏗️ Thiết kế trực tiếp: {getModuleNameVi(editingTank.moduleType, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowEduCard((prev) => !prev)}
                        className={`inline-flex items-center justify-center h-6 w-6 rounded-full border shrink-0 cursor-pointer ${
                          showEduCard
                            ? 'bg-sky-500/30 border-sky-400 text-sky-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                        title="Thông tin công nghệ"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                      {topAlert && (
                        <span className="hidden md:inline text-[11px] font-semibold text-amber-300 truncate">
                          • {shortenAlertVi(topAlert)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectTankId(editingTank.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500/22 hover:bg-cyan-500/35 text-cyan-100 border border-cyan-400/50 text-[11px] font-bold cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>Soi mặt cắt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTankId(null);
                          playPlace();
                          showToast(`✅ Đã xác nhận xây ${getModuleNameVi(editingTank.moduleType, true)}!`, 'ok');
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 text-xs font-black cursor-pointer shadow-lg active:scale-95"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Xác nhận xây</span>
                      </button>
                    </div>
                  </div>

                  <TankQuickEditControls
                    tank={editingTank}
                    level={level}
                    evaluation={ev}
                    onUpdateParam={handleUpdateTankParam}
                    showEduCard={showEduCard}
                  />
                </div>
              );
            })()}
          </div>
        )}

        {/* ===================================================================== */}
        {/* PHA 2: THẺ QUYẾT ĐỊNH VẬN HÀNH TƯƠNG TÁC (decisions.js)               */}
        {/* ===================================================================== */}
        {simState?.active && simState.activeDecision && !simState.done && (
          <div className="absolute inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3">
            {(() => {
              const d = simState.activeDecision;
              return (
                <div className="w-full max-w-lg rounded-2xl bg-[#091326]/98 border-2 border-amber-400/80 shadow-2xl p-4 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/25 border border-amber-400/70 text-amber-200 font-tech text-[11px] font-black">
                      ⚡ TÌNH HUỐNG VẬN HÀNH
                    </span>
                    <span className="text-[11px] text-slate-400 font-semibold">Đồng hồ ca trực đang tạm dừng</span>
                  </div>

                  <h3 className="text-base sm:text-lg font-black text-white leading-snug">{d.titleVi}</h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[d.optionA, d.optionB].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handlePickDecisionOption(d.id, opt.key)}
                        className={`text-left rounded-2xl p-3.5 border-2 cursor-pointer transition active:scale-95 space-y-1.5 ${
                          opt.key === 'A'
                            ? 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-400/75'
                            : 'bg-sky-950/45 hover:bg-sky-900/55 border-sky-400/65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-tech text-xs font-black px-2 py-0.5 rounded bg-slate-900 text-white border border-slate-700">
                            Phương án {opt.key}
                          </span>
                          <span
                            className={`font-tech text-[11px] font-black ${
                              opt.penaltyCapexVnd > 0 || opt.penaltyOpex3YrVnd > 0
                                ? 'text-rose-300'
                                : 'text-emerald-300'
                            }`}
                          >
                            {opt.costTagVi}
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-white leading-snug">{opt.labelVi}</div>
                        <div className="text-[11px] font-semibold text-slate-300">{opt.effectTagVi}</div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ===================================================================== */}
        {/* BẢNG TỔNG KẾT SAU CA VẬN HÀNH 54 GIÂY                                 */}
        {/* ===================================================================== */}
        {simState?.active && simState.done && simState.finalResult && (
          <div className="absolute inset-0 z-40 bg-slate-950/76 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
            {(() => {
              const res = simState.finalResult;
              const failedList = !res.passed
                ? [
                    ...(res.qcvn?.failedChecks || []),
                    ...(res.shockEvaluation?.qcvn?.failedChecks || []).filter(
                      (sc) => !(res.qcvn?.failedChecks || []).some((fc) => fc.key === sc.key)
                    ),
                  ]
                : [];
              return (
                <div className="w-full max-w-lg rounded-2xl bg-[#091326]/98 border-2 border-sky-400/70 shadow-2xl p-4 sm:p-5 space-y-3.5 my-auto">
                  <div className="flex flex-col items-center text-center gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`h-8 w-8 ${
                            n <= (res.stars || 0)
                              ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.85)]'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="inline-flex items-center gap-1.5">
                      {res.passed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
                      )}
                      <h2 className={`text-base sm:text-lg font-black ${res.passed ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {res.passed ? `ĐẠT CHUẨN QCVN (${res.stars} SAO!)` : 'KHÔNG ĐẠT CHUẨN QCVN'}
                      </h2>
                    </div>

                    <p className={`text-xs font-semibold ${res.passed ? 'text-emerald-200' : 'text-rose-200'}`}>
                      {res.passed
                        ? res.repairedCount > 0
                          ? `Hoàn thành 3 ca vận hành • Đã sửa ${res.repairedCount} sự cố (+${formatMoneyVi(res.repairCostVnd)}). Tối ưu bể hơn để không tốn phí sửa & đạt 3★!`
                          : 'Trạm vận hành mượt mà suốt 3 ca không phát sinh sự cố — xuất sắc!'
                        : res.failSummaryVi || 'Có chỉ tiêu vượt ngưỡng QCVN hoặc bể quá tải.'}
                    </p>
                  </div>

                  {failedList.length > 0 && (
                    <div className="rounded-xl bg-rose-950/60 border border-rose-500/60 p-2.5">
                      <div className="text-[11px] font-bold text-rose-200 mb-1 flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Chỉ tiêu vượt chuẩn:</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {failedList.map((c) => (
                          <span
                            key={c.key}
                            className="font-tech text-[11px] font-bold px-2 py-0.5 rounded-lg bg-rose-500/25 border border-rose-400/50 text-rose-100"
                          >
                            {c.label}: {c.value} ({c.key === 'pH' ? c.limit : `≤ ${c.limit}`})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4 Ô Tổng kết Kinh tế Đầu tư – Vận hành – Phí sự cố – Tổng 3 năm */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-tech text-center">
                    <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-2">
                      <div className="text-[10px] text-slate-400 font-sans">Vốn Đầu tư</div>
                      <div className={`text-xs sm:text-sm font-black ${res.overBudget ? 'text-rose-300' : 'text-white'}`}>
                        {formatMoneyVi(res.totalCapexVnd)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-2">
                      <div className="text-[10px] text-slate-400 font-sans">Vận hành/năm</div>
                      <div className="text-xs sm:text-sm font-black text-sky-300">
                        {formatMoneyVi(res.annualOpexTotalVnd)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/90 border border-rose-500/45 p-2">
                      <div className="text-[10px] text-rose-300 font-sans font-bold">Phí sửa sự cố</div>
                      <div className="text-xs sm:text-sm font-black text-rose-300">
                        +{formatMoneyVi(res.repairCostVnd || 0)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/90 border border-amber-500/50 p-2">
                      <div className="text-[10px] text-amber-300 font-sans font-bold">Tổng 3 năm</div>
                      <div className="text-xs sm:text-sm font-black text-amber-300">
                        {formatMoneyVi(res.totalTco3YearsVnd)}
                      </div>
                    </div>
                  </div>

                  {/* Tác động Môi trường */}
                  <div className="rounded-xl bg-emerald-950/45 border border-emerald-400/45 px-3 py-2 flex items-start gap-2">
                    <Leaf className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-[11px] leading-snug text-emerald-100">
                      <div className="font-extrabold text-emerald-300">
                        🌱 Tác động Môi trường{' '}
                        {res.waterReusePct > 0 ? `• ♻️ Tái sử dụng ${res.waterReusePct}% nước` : ''}
                      </div>
                      <div>
                        {res.envImpactVi ||
                          (res.passed
                            ? 'Nước sau xử lý đạt chuẩn QCVN, an toàn cho hệ sinh thái dòng sông.'
                            : 'Cần nâng cấp thiết kế bể & vật liệu để bảo vệ môi trường nước.')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleStopAndFix}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      <span>🔧 Quay lại sửa bể</span>
                    </button>

                    {res.passed && nextLevel && onSelectLevel ? (
                      <button
                        type="button"
                        onClick={() => onSelectLevel(nextLevel)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-xs sm:text-sm font-black cursor-pointer shadow-lg"
                      >
                        <span>Màn tiếp theo</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStartOperation(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-sky-400 to-cyan-400 text-slate-950 text-xs sm:text-sm font-black cursor-pointer shadow-lg"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Chạy lại ca trực</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Modal hướng dẫn nhanh Góc nhìn Thứ 1 */}
        {showQuickGuide && (
          <div
            className="absolute inset-0 z-50 bg-slate-950/78 backdrop-blur-sm flex items-center justify-center p-3"
            onClick={() => setShowQuickGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#091326] border border-sky-400/60 p-4 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-sky-300">👷 Hướng dẫn Kỹ sư Góc nhìn Thứ 1</h3>
                <button
                  type="button"
                  onClick={() => setShowQuickGuide(false)}
                  className="p-1.5 rounded-lg bg-slate-900 text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ul className="space-y-2 text-xs text-slate-200 leading-relaxed">
                <li>
                  <strong className="text-white">1. Di chuyển:</strong> Dùng <kbd className="px-1 rounded bg-slate-800">WASD</kbd> / Mũi tên (+ Shift chạy) &amp; kéo chuột xoay 360° (Điện thoại: Joystick trái + vuốt phải).
                </li>
                <li>
                  <strong className="text-amber-300">2. Pha Thiết kế bể:</strong> Đi theo cột sáng vàng &amp; chấm vàng trên Minimap. Lại gần (&lt; 4m) bấm <strong className="text-cyan-300">E</strong> để chỉnh kích thước &amp; vật liệu 3D trực tiếp!
                </li>
                <li>
                  <strong className="text-sky-300">3. Đi lấy ống thực tế:</strong> Đi tới 💨 Nhà Thổi khí, 🧪 Nhà Hóa chất, Cổng VÀO hoặc bể trước bấm <strong className="text-cyan-300">E</strong> lấy ống → đi sang bể đích bấm <strong className="text-cyan-300">E</strong> lắp ống!
                </li>
                <li>
                  <strong className="text-rose-300">4. Pha Vận hành (54s):</strong> Khi có báo động đỏ trên Minimap, chạy tới bể (&lt; 4.5m) và <strong className="text-amber-300">nhấn giữ (đè) nút Sửa / phím E</strong> 3–10 giây để khắc phục sự cố!
                </li>
              </ul>
              <button
                type="button"
                onClick={() => setShowQuickGuide(false)}
                className="w-full py-2 rounded-xl bg-sky-500 text-slate-950 font-black text-xs cursor-pointer"
              >
                Đã hiểu — Tiếp tục làm việc!
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ================= KHO BỂ CHỈ HIỆN KHI NGƯỜI CHƠI BẬT CHẾ ĐỘ 🦅 TOÀN CẢNH ================= */}
      {!walkthroughMode && !simState?.active && !editingTank && (
        <footer className="shrink-0 z-30 h-[23dvh] min-h-[144px] max-h-[192px] border-t border-sky-400/25 bg-[#091326]/98 backdrop-blur-md flex flex-col px-2.5 sm:px-4 py-1.5 gap-1.5">
          <div className="flex items-center justify-between gap-1.5 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto train-scroll min-w-0">
              <span className="text-xs font-extrabold text-white whitespace-nowrap mr-0.5">Kho bể (Toàn cảnh)</span>
              {DOCK_TABS.map((tab) => {
                const count =
                  tab.id === 'all'
                    ? availableTankTypes.length
                    : availableTankTypes.filter((c) => SANDBOX_TANK_CATALOG[c]?.dockTab === tab.id).length;
                if (tab.id !== 'all' && count === 0) return null;
                const active = dockTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDockTab(tab.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-sky-500/30 border-sky-400 text-white'
                        : 'bg-slate-900/90 border-slate-700 text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => showToast(`💡 ${phase1Objective.stepTextVi}`, 'info')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-500/18 text-amber-200 border border-amber-400/45 text-[11px] font-bold cursor-pointer"
              >
                <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
                <span>Gợi ý</span>
              </button>
              <button
                type="button"
                onClick={handleClearYard}
                disabled={placedTanks.length === 0 && pipes.length === 0}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900 disabled:opacity-40 text-slate-200 border border-slate-700 text-[11px] font-bold cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Dọn sân</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex items-stretch gap-2 overflow-x-auto train-scroll pb-0.5">
            {filteredDockTankTypes.map((code) => {
              const spec = SANDBOX_TANK_CATALOG[code];
              if (!spec) return null;
              const isActive = placingType === code;
              const placedCount = countByType[code] || 0;
              const evalRes = catalogEvaluations[code];

              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handlePickTankType(code)}
                  className={`relative min-w-[88px] sm:min-w-[98px] rounded-2xl p-1.5 border flex flex-col items-center justify-between gap-0.5 shrink-0 cursor-pointer transition ${
                    isActive
                      ? 'bg-sky-500/25 border-sky-400 -translate-y-0.5'
                      : 'bg-slate-950/88 hover:bg-slate-900 border-slate-800'
                  }`}
                >
                  {placedCount > 0 && (
                    <span className="absolute top-1 right-1 font-tech text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 leading-none">
                      ×{placedCount}
                    </span>
                  )}
                  <div
                    className="mt-1 h-8 w-8 rounded-xl flex items-center justify-center border shrink-0"
                    style={{ backgroundColor: `${spec.accentHex}24`, borderColor: `${spec.accentHex}66` }}
                  >
                    <TankIcon name={spec.iconName} className="h-4 w-4" style={{ color: spec.accentHex }} />
                  </div>
                  <div className="text-center leading-tight w-full">
                    <div className="text-[11px] font-bold text-slate-100 truncate">{spec.shortNameVi}</div>
                    <div className="font-tech text-[9px] text-amber-300/90 mt-0.5">
                      {formatMoneyVi(evalRes?.capexVnd || 0)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </footer>
      )}

      {/* ================= POPUP SOI MẶT CẮT 3D CHI TIẾT ================= */}
      {inspectTank && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setInspectTankId(null)}
        >
          {(() => {
            const inspectEval = singleEvalByTankId[inspectTank.id];
            return (
              <div
                className="w-full max-w-4xl h-[90dvh] rounded-2xl bg-[#091326] border border-cyan-400/50 shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-[#081020]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Search className="h-4 w-4 text-cyan-400 shrink-0" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-white truncate">
                      Mặt cắt 3D — {getModuleNameVi(inspectTank.moduleType, true)}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectTankId(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 text-xs font-bold cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    <span>Lưu &amp; Đóng</span>
                  </button>
                </div>
                <div className="flex-1 min-h-[240px] p-1.5 sm:p-2 bg-[#060c18]">
                  <TankScene3D
                    moduleType={inspectTank.moduleType}
                    params={inspectTank.params}
                    visualEffects={inspectEval?.visualEffects || {}}
                    metrics={inspectEval?.calculatedMetrics || {}}
                  />
                </div>
                <div className="shrink-0 max-h-[38dvh] overflow-y-auto border-t border-cyan-400/30 bg-[#081122] px-3 py-2">
                  <TankQuickEditControls
                    tank={inspectTank}
                    level={level}
                    evaluation={inspectEval}
                    onUpdateParam={handleUpdateTankParam}
                    showEduCard={true}
                  />
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
