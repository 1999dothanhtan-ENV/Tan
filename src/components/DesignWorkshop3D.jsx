import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  FlaskConical,
  HelpCircle,
  Lock,
  Maximize2,
  Plus,
  Rocket,
  RotateCcw,
  Sliders,
  Wallet,
  Layers,
} from 'lucide-react';
import TankScene3D from './three/TankScene3D.jsx';
import BioLabOverlay from './BioLabOverlay.jsx';
import ProcessTrainBar from './ProcessTrainBar.jsx';
import PlantBuilderPanel from './PlantBuilderPanel.jsx';
import CommissioningRunModal from './CommissioningRunModal.jsx';
import SpotlightTour, { hasDoneSpotlightTour, setSpotlightTourDone } from './SpotlightTour.jsx';
import { LEVEL_LIST } from '../designEngine/levels.js';
import { MATERIAL_LIST } from '../designEngine/materials.js';
import { MODULE_SPECS } from '../designEngine/modules.js';
import { createInitialStream, evaluateFullPlant, validateModuleDesign } from '../designEngine/designEvaluator.js';
import {
  formatMoneyVi,
  getCorrosionBadgeVi,
  getMaterialNameVi,
  getModuleNameVi,
  getOptionLabelVi,
  getParamLabelVi,
  getParamPlainHintVi,
  shortenAlertVi,
} from '../utils/viLabels.js';

export const STAGE1_MODULES = ['SCR', 'OIL', 'EQ', 'PHYS', 'UASB', 'ANOX'];
export const STAGE2_MODULES = ['AERO', 'CLAR', 'LAMELLA', 'FILTER', 'DISINF', 'SLUDGE'];
export const ALL_MODULES = [...STAGE1_MODULES, ...STAGE2_MODULES];

const FAULT_SCENARIOS = {
  SCR: { params: { channelWidthM: 0.15, gapMm: 30, operationMode: 'manual', materialId: 'CT3_SON' }, stream: { Q: 450, salinity: 8000 } },
  OIL: { params: { hrtMin: 6, operationMode: 'manual', materialId: 'BTCT' }, stream: { fog: 260, pH: 4.8 } },
  EQ: { params: { hrtHours: 1.5, mixingType: 'air', materialId: 'BTCT' }, stream: { cod: 2400, fog: 160 } },
  PHYS: { params: { hrtMin: 12, pacDoseMgL: 0, neutralizeMode: 'none', materialId: 'BTCT' }, stream: { pH: 4.5 } },
  UASB: { params: { volumeM3: 80, hasFlare: true, materialId: 'BTCT' }, stream: { Q: 1500, pH: 5.0 } },
  ANOX: { params: { hrtHours: 1.5, irRatioPct: 300, materialId: 'CT3_SON' }, stream: { upstreamChlorineShock: true, cl2ResidualMgL: 3 } },
  AERO: { params: { volumeM3: 110, mlssMgL: 3800, airSupplyFactor: 50, materialId: 'BTCT' }, stream: { fog: 145, shockLoadFactor: 1.35 } },
  CLAR: {
    params: { surfaceAreaM2: 8, operationMode: 'manual_hopper', materialId: 'BTCT' },
    stream: { Q: 550, needsClarifier: true, aeroVisited: true, mlssCarryoverMgL: 3600, svi: 295, microbiologyState: 'bulking_filamentous' },
  },
  LAMELLA: {
    params: { surfaceAreaM2: 4, plateAngleDeg: 45, materialId: 'CT3_SON' },
    stream: { Q: 800, needsClarifier: true, aeroVisited: true, svi: 265, microbiologyState: 'bulking_filamentous', salinity: 6000 },
  },
  FILTER: { params: { filterMedia: 'sand_carbon', filtrationRateMh: 15, materialId: 'CT3_SON' }, stream: { tss: 260, color: 240, salinity: 5000 } },
  DISINF: { params: { contactTimeMin: 15, cl2DoseMgL: 14, materialId: 'BTCT' }, stream: { tss: 45, cod: 120, coliform: 2_500_000 } },
  SLUDGE: { params: { capacityKgDay: 220, polymerDoseKgT: 2.0, materialId: 'CT3_SON' }, stream: { sludgeLoadKgDay: 980, salinity: 4000 } },
};

const METRIC_DEFS = {
  SCR: [['Vận tốc', 'velocityMs', 'm/s', 2], ['Khe hở', 'gapMm', 'mm', 0]],
  OIL: [['Lưu nước', 'hrtMin', 'phút', 0], ['Khử dầu', 'fogRemovalPct', '%', 0]],
  EQ: [['Lưu nước', 'hrtHours', 'giờ', 1], ['Thể tích', 'volumeM3', 'm³', 0]],
  PHYS: [['Khử màu', 'colorRemovalPct', '%', 0], ['Bùn hóa lý', 'chemSludgeKgDay', 'kg/d', 0]],
  UASB: [['Tải COD', 'olrKgCodM3d', 'kg/m³', 1], ['Khí gas', 'biogasNm3Day', 'm³/d', 0]],
  ANOX: [['Lưu nước', 'hrtHours', 'giờ', 1], ['Tuần hoàn', 'irRatioPct', '%', 0]],
  AERO: [['Oxy DO', 'doMgL', 'mg/L', 2], ['Chỉ số SVI', 'svi', 'mL/g', 0]],
  CLAR: [['Tải mặt', 'slrMh', 'm/h', 2], ['Trôi bùn', 'sludgeCarryoverPct', '%', 0]],
  LAMELLA: [['Tải mặt', 'slrEffMh', 'm/h', 2], ['Trôi cặn', 'sludgeCarryoverPct', '%', 0]],
  FILTER: [['Tốc độ lọc', 'filtrationRateMh', 'm/h', 1], ['Diện tích', 'filterAreaM2', 'm²', 1]],
  DISINF: [['Tiếp xúc', 'contactTimeMin', 'phút', 0], ['Clo dư', 'residualCl2MgL', 'mg/L', 2]],
  SLUDGE: [['Tải máy', 'loadRatioPct', '%', 0], ['Độ khô', 'cakeDrySolidsPct', '%', 0]],
};

const WORKSHOP_TOUR_STEPS = [
  {
    target: '[data-tour="scene-3d"]',
    title: 'Khung 3D',
    text: 'Khung 3D: Chạm kéo để xoay 360°, cuộn để phóng to xem bể.',
    nextLabel: 'Tiếp →',
  },
  {
    target: '[data-tour="train-bar"]',
    title: 'Dây chuyền bể',
    text: 'Dây chuyền bể: Nước chảy từ trái sang phải. Bể nào báo Đỏ là đang lỗi!',
    nextLabel: 'Tiếp →',
  },
  {
    target: '[data-tour="slider-size"]',
    title: 'Thanh kích thước',
    text: 'Thanh kích thước: Kéo thử sang phải để tăng kích thước bể — bể 3D sẽ phình to ngay!',
    allowClickTarget: true,
    nextLabel: 'Tiếp →',
  },
  {
    target: '[data-tour="tab-material"]',
    title: 'Vật liệu & Chi phí',
    text: 'Vật liệu & Chi phí: Bấm vào đây để đổi Bê tông / Inox và xem tổng tiền.',
    allowClickTarget: true,
    nextLabel: 'Tiếp →',
  },
  {
    target: '[data-tour="budget-bar"]',
    title: 'Ngân sách & Quỹ đất',
    text: 'Ngân sách & Quỹ đất: Canh đừng vượt mức màu đỏ kẻo Chủ đầu tư từ chối nhé!',
    nextLabel: 'Tiếp →',
  },
  {
    target: '[data-tour="btn-run"]',
    title: 'Nghiệm thu 15s',
    text: 'Nghiệm thu 15s: Chỉnh hết lỗi Đỏ rồi bấm nút này để chạy thử toàn nhà máy 3D!',
    nextLabel: 'Bắt đầu chơi! 🚀',
  },
];

function buildCrudeParamsForModule(moduleType, level) {
  const Q = level?.influent?.Q || 150;
  const lvlId = level?.id || 'L1_DOMESTIC';
  const aeroByLevel = { L1_DOMESTIC: 40, L2_FOOD: 140, L3_SEAFOOD: 240, L4_TEXTILE: 150, L5_BREWERY: 190, L6_INDUSTRIAL: 300 };
  const clarByLevel = { L1_DOMESTIC: 8, L2_FOOD: 14, L3_SEAFOOD: 20, L4_TEXTILE: 14, L5_BREWERY: 16, L6_INDUSTRIAL: 22 };
  const scrWidth = Q <= 200 ? 0.3 : Q <= 350 ? 0.45 : Q <= 650 ? 0.65 : 0.85;

  switch (moduleType) {
    case 'SCR':
      return { gapMm: 26, channelWidthM: scrWidth, operationMode: 'manual', materialId: 'CT3_SON' };
    case 'OIL':
      return { hrtMin: 16, operationMode: 'manual', materialId: 'BTCT' };
    case 'EQ':
      return { hrtHours: 3, mixingType: 'air', materialId: 'BTCT' };
    case 'PHYS':
      return { pacDoseMgL: 40, neutralizeMode: 'none', hrtMin: 20, materialId: 'BTCT' };
    case 'UASB':
      return { volumeM3: lvlId === 'L5_BREWERY' ? 275 : 225, hasFlare: false, materialId: 'BTCT' };
    case 'ANOX':
      return { hrtHours: 2, irRatioPct: 100, materialId: 'BTCT' };
    case 'AERO':
      return { volumeM3: aeroByLevel[lvlId] || 110, mlssMgL: 2400, airSupplyFactor: 85, materialId: 'BTCT' };
    case 'CLAR':
      return { surfaceAreaM2: clarByLevel[lvlId] || 16, operationMode: 'manual_hopper', materialId: 'BTCT' };
    case 'LAMELLA':
      return { surfaceAreaM2: 10, plateAngleDeg: 48, materialId: 'CT3_SON' };
    case 'FILTER':
      return { filterMedia: 'sand_only', filtrationRateMh: 12, materialId: 'CT3_SON' };
    case 'DISINF':
      return { contactTimeMin: 15, cl2DoseMgL: 2, materialId: 'BTCT' };
    case 'SLUDGE':
      return { equipmentType: 'drying_bed', capacityKgDay: lvlId === 'L4_TEXTILE' ? 275 : 475, polymerDoseKgT: 2.5, materialId: 'CT3_SON' };
    default:
      return { ...MODULE_SPECS[moduleType].defaultParams };
  }
}

let uidSeq = 1;
function makePlacedItem(moduleType, overrideParams = {}, level = null) {
  const baseParams = level ? buildCrudeParamsForModule(moduleType, level) : MODULE_SPECS[moduleType].defaultParams;
  return { uid: `${moduleType}-${uidSeq++}`, moduleType, params: { ...baseParams, ...overrideParams } };
}

function buildInitialTrainForLevel(level) {
  if (!level) return [];
  if (level.mode === 'fixed' && Array.isArray(level.fixedModules)) {
    return level.fixedModules.map((m) => makePlacedItem(m, {}, level));
  }
  if (level.id === 'L4_TEXTILE') {
    return ['SCR', 'EQ', 'PHYS', 'AERO', 'LAMELLA', 'DISINF', 'SLUDGE'].map((m) => makePlacedItem(m, {}, level));
  }
  if (level.id === 'L5_BREWERY') {
    return ['SCR', 'EQ', 'PHYS', 'UASB', 'AERO', 'CLAR', 'DISINF', 'SLUDGE'].map((m) => makePlacedItem(m, {}, level));
  }
  return ['SCR', 'OIL', 'EQ', 'AERO', 'CLAR', 'DISINF', 'SLUDGE'].map((m) => makePlacedItem(m, {}, level));
}

function defaultsOf(type) {
  return { ...MODULE_SPECS[type].defaultParams };
}

function useTicker(value, ms = 500) {
  const safeVal = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [v, setV] = useState(safeVal);
  const cur = useRef(safeVal);
  useEffect(() => {
    const from = Number.isFinite(cur.current) ? cur.current : 0;
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      cur.current = from + (safeVal - from) * e;
      setV(cur.current);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [safeVal, ms]);
  return v;
}

function CostTile({ label, value, tone }) {
  const v = useTicker(value ?? 0);
  return (
    <div className={`rounded-xl bg-slate-950/85 border px-2.5 py-2 ${tone || ''}`}>
      <div className="text-[10px] text-slate-400">{label}</div>
      <div className="font-tech text-sm sm:text-base font-bold mt-0.5 tabular-nums">{formatMoneyVi(v)}</div>
    </div>
  );
}

export default function DesignWorkshop3D({
  initialLevel,
  mode = 'campaign',
  forceStartTour = false,
  onClose,
  onOpenBrief,
  onSaveProgress,
}) {
  const [workshopMode, setWorkshopMode] = useState(mode);
  const [levelId, setLevelId] = useState((initialLevel || LEVEL_LIST[0]).id);

  // Mặc định ĐÓNG Kho chọn bể để không chiếm màn hình điện thoại!
  const [showBuilder, setShowBuilder] = useState(false);
  const [controlTab, setControlTab] = useState('tune'); // 'tune' (⚙️ Chỉnh bể) | 'mat' (🧱 Vật liệu & Chi phí)
  const [showCommissioning, setShowCommissioning] = useState(false);
  const [workshopTourOpen, setWorkshopTourOpen] = useState(
    () =>
      forceStartTour ||
      (mode === 'campaign' && (initialLevel || LEVEL_LIST[0]).id === 'L1_DOMESTIC' && !hasDoneSpotlightTour())
  );

  const [trainsByLevel, setTrainsByLevel] = useState(() =>
    Object.fromEntries(LEVEL_LIST.map((lvl) => [lvl.id, buildInitialTrainForLevel(lvl)]))
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const [labModuleType, setLabModuleType] = useState('SCR');
  const [labParamsBy, setLabParamsBy] = useState(() => Object.fromEntries(ALL_MODULES.map((m) => [m, defaultsOf(m)])));
  const [faultBy, setFaultBy] = useState({});
  const savedFaultRef = useRef({});

  useEffect(() => {
    setWorkshopMode(mode);
  }, [mode]);

  useEffect(() => {
    if (initialLevel?.id) {
      setLevelId(initialLevel.id);
      setActiveIndex(0);
      setShowBuilder(false);
      setShowCommissioning(false);
      if (mode === 'campaign' && initialLevel.id === 'L1_DOMESTIC' && !hasDoneSpotlightTour()) {
        setControlTab('tune');
        setWorkshopTourOpen(true);
      }
    }
  }, [initialLevel, mode]);

  const handleReplayWorkshopTour = () => {
    setWorkshopMode('campaign');
    setShowBuilder(false);
    setShowCommissioning(false);
    setControlTab('tune');
    setWorkshopTourOpen(true);
  };

  const handleTourStepChange = useCallback((idx) => {
    // Đảm bảo bước 3 (Thanh kích thước) luôn mở tab Chỉnh bể
    if (idx === 2) setControlTab('tune');
  }, []);

  const handleCloseWorkshopTour = useCallback(() => {
    setSpotlightTourDone(true);
    setWorkshopTourOpen(false);
  }, []);

  const level = useMemo(() => LEVEL_LIST.find((l) => l.id === levelId) || LEVEL_LIST[0], [levelId]);
  const levelIndex = useMemo(() => LEVEL_LIST.findIndex((l) => l.id === level.id), [level.id]);
  const placedModules = trainsByLevel[level.id] || [];
  const safeActiveIndex = placedModules.length > 0 ? Math.min(activeIndex, placedModules.length - 1) : 0;

  const fullPlantEval = useMemo(() => {
    if (workshopMode !== 'campaign') return null;
    try {
      return evaluateFullPlant(level.id, placedModules);
    } catch {
      return null;
    }
  }, [workshopMode, level.id, placedModules]);

  const aeroLabPreview = useMemo(() => {
    if (workshopMode !== 'lab') return null;
    try {
      const base = createInitialStream(level);
      return validateModuleDesign('AERO', labParamsBy.AERO, { ...base, pH: 7.2, fog: Math.min(base.fog, 35) }, level);
    } catch {
      return null;
    }
  }, [workshopMode, level, labParamsBy.AERO]);

  const currentPlaced = workshopMode === 'campaign' ? placedModules[safeActiveIndex] || null : null;
  const moduleType = workshopMode === 'campaign' ? currentPlaced?.moduleType || 'SCR' : labModuleType;
  const spec = MODULE_SPECS[moduleType];
  const params = workshopMode === 'campaign' ? currentPlaced?.params || defaultsOf(moduleType) : labParamsBy[moduleType];
  const faultKey = workshopMode === 'campaign' ? `camp:${level.id}:${currentPlaced?.uid || moduleType}` : `lab:${moduleType}`;
  const faulty = !!faultBy[faultKey];

  const stream = useMemo(() => {
    const base = createInitialStream(level);
    let contextual = base;
    if (workshopMode === 'campaign') {
      if (fullPlantEval && safeActiveIndex > 0) {
        for (let i = safeActiveIndex - 1; i >= 0; i--) {
          const prevRes = fullPlantEval.moduleResults[i];
          if (prevRes && prevRes.moduleType !== 'SLUDGE') {
            contextual = { ...prevRes.effluentStream };
            break;
          }
        }
      }
      if (moduleType === 'SLUDGE' && fullPlantEval) {
        contextual = { ...contextual, sludgeLoadKgDay: fullPlantEval.totalSludgeGeneratedKgDay };
      }
    } else {
      if (moduleType === 'CLAR' || moduleType === 'LAMELLA') {
        contextual = aeroLabPreview?.effluentStream
          ? { ...aeroLabPreview.effluentStream }
          : { ...base, aeroVisited: true, needsClarifier: true, mlssCarryoverMgL: 3200, svi: 108, microbiologyState: 'healthy_vorticella_rotifer' };
      } else if (moduleType === 'FILTER') {
        contextual = { ...base, tss: 28, cod: Math.min(base.cod, 85), bod5: Math.min(base.bod5, 30), color: Math.min(base.color, 95), pH: 7.2 };
      } else if (moduleType === 'DISINF') {
        contextual = { ...base, tss: 16, cod: 42, bod5: 15, pH: 7.2 };
      } else if (moduleType === 'SLUDGE') {
        contextual = { ...base, sludgeLoadKgDay: Math.max(260, Math.round(base.Q * 0.85)) };
      }
    }
    return faulty ? { ...contextual, ...FAULT_SCENARIOS[moduleType].stream } : contextual;
  }, [workshopMode, level, fullPlantEval, safeActiveIndex, moduleType, aeroLabPreview, faulty]);

  const result = useMemo(() => {
    if (workshopMode === 'campaign' && !faulty && fullPlantEval?.moduleResults?.[safeActiveIndex]) {
      return fullPlantEval.moduleResults[safeActiveIndex];
    }
    try {
      return validateModuleDesign(moduleType, params, stream, level);
    } catch {
      return null;
    }
  }, [workshopMode, faulty, fullPlantEval, safeActiveIndex, moduleType, params, stream, level]);

  const sceneMetrics = useMemo(() => (result ? { ...result.calculatedMetrics, Q: stream.Q } : {}), [result, stream]);

  const bioLabData = useMemo(() => {
    if (moduleType === 'AERO' && result) {
      return {
        svi: result.calculatedMetrics.svi ?? 105,
        sv30Ml: Math.round((result.calculatedMetrics.sv30Pct ?? 32) * 10),
        microbiologyState: result.calculatedMetrics.microbiologyState || 'healthy_vorticella_rotifer',
      };
    }
    if (moduleType === 'CLAR') {
      const svi = stream.svi ?? 108;
      const mlss = stream.mlssCarryoverMgL || 3200;
      return {
        svi,
        sv30Ml: Math.min(990, Math.max(120, Math.round((mlss * svi) / 1000))),
        microbiologyState: stream.microbiologyState || 'healthy_vorticella_rotifer',
      };
    }
    return null;
  }, [moduleType, result, stream]);

  const setParam = (key, value) => {
    if (workshopMode === 'campaign') {
      setTrainsByLevel((prev) => {
        const list = [...(prev[level.id] || [])];
        if (!list[safeActiveIndex]) return prev;
        list[safeActiveIndex] = { ...list[safeActiveIndex], params: { ...list[safeActiveIndex].params, [key]: value } };
        return { ...prev, [level.id]: list };
      });
    } else {
      setLabParamsBy((p) => ({ ...p, [labModuleType]: { ...p[labModuleType], [key]: value } }));
    }
  };

  const handleAddModule = (mType, zoneId) => {
    setTrainsByLevel((prev) => {
      const list = [...(prev[level.id] || [])];
      const newItem = makePlacedItem(mType, {}, level);
      if (level.mode === 'zoned' && Array.isArray(level.zones)) {
        const zoneOrder = level.zones.map((z) => z.id);
        const targetZoneIdx = zoneOrder.indexOf(zoneId);
        let insertAt = list.length;
        for (let i = 0; i < list.length; i++) {
          const itemZoneIdx = level.zones.findIndex((z) => z.allowed.includes(list[i].moduleType));
          if (itemZoneIdx > targetZoneIdx) {
            insertAt = i;
            break;
          }
        }
        list.splice(insertAt, 0, newItem);
        setActiveIndex(insertAt);
      } else {
        list.push(newItem);
        setActiveIndex(list.length - 1);
      }
      return { ...prev, [level.id]: list };
    });
  };

  const handleRemoveModule = (idx) => {
    setTrainsByLevel((prev) => {
      const list = [...(prev[level.id] || [])];
      list.splice(idx, 1);
      return { ...prev, [level.id]: list };
    });
    setActiveIndex((cur) => Math.max(0, Math.min(cur > idx ? cur - 1 : cur, Math.max(0, placedModules.length - 2))));
  };

  const handleRemoveByType = (mType) => {
    const idx = placedModules.findIndex((m) => m.moduleType === mType);
    if (idx !== -1) handleRemoveModule(idx);
  };

  const handleMoveModule = (fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= placedModules.length || toIdx >= placedModules.length) return;
    setTrainsByLevel((prev) => {
      const list = [...(prev[level.id] || [])];
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, [level.id]: list };
    });
    setActiveIndex(toIdx);
  };

  const handleSelectModuleType = (mType) => {
    const idx = placedModules.findIndex((m) => m.moduleType === mType);
    if (idx !== -1) setActiveIndex(idx);
  };

  const handleResetSkeleton = () => {
    setTrainsByLevel((prev) => ({ ...prev, [level.id]: buildInitialTrainForLevel(level) }));
    setActiveIndex(0);
  };

  const handleClearAll = () => {
    setTrainsByLevel((prev) => ({ ...prev, [level.id]: [] }));
    setActiveIndex(0);
  };

  const handleChangeLevel = (newLvlId) => {
    const nextLvl = LEVEL_LIST.find((l) => l.id === newLvlId) || LEVEL_LIST[0];
    setLevelId(nextLvl.id);
    setActiveIndex(0);
    setShowBuilder(false);
    setShowCommissioning(false);
  };

  const handleJumpToModule = (idx, targetType) => {
    setShowCommissioning(false);
    if (idx >= 0 && idx < placedModules.length) {
      setActiveIndex(idx);
    } else if (targetType === 'BUDGET' && placedModules.length > 0) {
      const priciestIdx = placedModules.reduce(
        (best, _, i) => ((fullPlantEval?.moduleResults?.[i]?.capexVnd || 0) > (fullPlantEval?.moduleResults?.[best]?.capexVnd || 0) ? i : best),
        0
      );
      setActiveIndex(priciestIdx);
      setControlTab('mat');
    } else if (level.mode !== 'fixed') {
      setShowBuilder(true);
    }
  };

  const toggleFault = () => {
    if (!faulty) {
      savedFaultRef.current[faultKey] = { ...params };
      const faultP = FAULT_SCENARIOS[moduleType]?.params || {};
      if (workshopMode === 'campaign') {
        setTrainsByLevel((prev) => {
          const list = [...(prev[level.id] || [])];
          if (!list[safeActiveIndex]) return prev;
          list[safeActiveIndex] = { ...list[safeActiveIndex], params: { ...list[safeActiveIndex].params, ...faultP } };
          return { ...prev, [level.id]: list };
        });
      } else {
        setLabParamsBy((p) => ({ ...p, [labModuleType]: { ...p[labModuleType], ...faultP } }));
      }
      setFaultBy((f) => ({ ...f, [faultKey]: true }));
    } else {
      const restore = savedFaultRef.current[faultKey] || defaultsOf(moduleType);
      if (workshopMode === 'campaign') {
        setTrainsByLevel((prev) => {
          const list = [...(prev[level.id] || [])];
          if (!list[safeActiveIndex]) return prev;
          list[safeActiveIndex] = { ...list[safeActiveIndex], params: { ...restore } };
          return { ...prev, [level.id]: list };
        });
      } else {
        setLabParamsBy((p) => ({ ...p, [labModuleType]: { ...restore } }));
      }
      setFaultBy((f) => ({ ...f, [faultKey]: false }));
    }
  };

  const ve = result?.visualEffects;
  const isRed = !!result && (!result?.canProceed || ve?.isOverflowing || ve?.equipmentBroken || ve?.waterQualityState === 'septic_black_dead');
  const corrBadge = ve ? getCorrosionBadgeVi(ve?.corrosionVisual, ve?.corrosionLevel) : null;
  const isYellow = !!result && !isRed && ((result?.warnings?.length || 0) > 0 || !!corrBadge);

  const hardBlockCount = (fullPlantEval?.moduleResults || []).filter((r) => !r?.canProceed).length;
  const canCommission = placedModules.length > 0 && hardBlockCount === 0;
  const activeBlocked = !!result && !result?.canProceed;

  const totalLand = fullPlantEval?.totalFootprintM2 || 0;
  const landOver = totalLand > (level?.maxLandAreaM2 || 500);
  const totalCapex = fullPlantEval?.totalCapexVnd || 0;
  const capexOver = totalCapex > (level?.maxCapexVnd || 10e9);

  // Rút gọn thành tối đa 1 dòng cảnh báo ngắn (5–8 từ, 100% tiếng Việt)
  const shortAlert = useMemo(() => {
    if (!result) return null;
    if ((result?.blockReasons?.length || 0) > 0) return { tone: 'bad', text: shortenAlertVi(result?.blockReasons?.[0]) };
    if ((result?.warnings?.length || 0) > 0) return { tone: 'warn', text: shortenAlertVi(result?.warnings?.[0]) };
    if (corrBadge) return { tone: 'warn', text: corrBadge };
    return { tone: 'ok', text: `✅ ${getModuleNameVi(moduleType, true)} đạt chuẩn` };
  }, [result, corrBadge, moduleType]);

  const numericKeys = Object.entries(spec?.paramSchema || {}).filter(([, s]) => typeof s?.min === 'number');
  const optionKeys = Object.entries(spec?.paramSchema || {}).filter(([, s]) => Array.isArray(s?.options));
  const sizeSliderKey = useMemo(() => {
    const keys = numericKeys.map(([k]) => k);
    for (const preferred of ['channelWidthM', 'volumeM3', 'surfaceAreaM2', 'hrtHours', 'hrtMin', 'capacityKgDay']) {
      if (keys.includes(preferred)) return preferred;
    }
    return keys[0] || null;
  }, [numericKeys]);

  return (
    <div className="fixed inset-0 z-40 h-[100dvh] flex flex-col overflow-hidden bg-[#070d19] blueprint-grid text-slate-100">
      {/* ================= HEADER SIÊU GỌN ================= */}
      <div className="shrink-0 border-b border-sky-400/20 bg-[#070d19]/96 backdrop-blur px-2.5 sm:px-4 py-1.5 flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl text-xs bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Sảnh</span>
        </button>

        <select
          value={levelId}
          onChange={(e) => handleChangeLevel(e.target.value)}
          className="bg-slate-900 border border-slate-700 rounded-xl text-xs font-semibold px-2 py-1.5 min-h-[38px] text-slate-100 min-w-0 flex-1 max-w-[200px] sm:max-w-[240px]"
        >
          {LEVEL_LIST.map((l) => (
            <option key={l.id} value={l.id}>
              Màn {l.order}: {l.nameVi}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          {workshopMode === 'campaign' && level.mode !== 'fixed' && (
            <button
              type="button"
              onClick={() => setShowBuilder(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl text-xs font-bold bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/60 text-violet-100 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Chọn bể</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReplayWorkshopTour}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[38px] min-w-[38px] rounded-xl text-xs font-semibold bg-slate-900 hover:bg-sky-950/75 border border-sky-400/35 text-sky-200 cursor-pointer"
            title="Chạy lại hướng dẫn Spotlight"
            aria-label="Hướng dẫn Spotlight"
          >
            <HelpCircle className="h-4 w-4 text-sky-400 shrink-0" />
            <span className="hidden sm:inline">Hướng dẫn</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenBrief?.(level)}
            className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 cursor-pointer"
            title="Xem đề bài"
          >
            <BookOpen className="h-4 w-4" />
          </button>

          {workshopMode === 'campaign' && (
            <button
              type="button"
              data-tour="btn-run"
              disabled={!canCommission}
              onClick={() => setShowCommissioning(true)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold border transition-all ${
                canCommission
                  ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 border-emerald-300 wwtp-comm-glow cursor-pointer'
                  : 'bg-slate-900 border-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Rocket className="h-3.5 w-3.5" />
              <span>Chạy thử</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= THANH DÂY CHUYỀN 1 HÀNG + ĐẤT & VỐN XÂY ================= */}
      <div className="shrink-0 px-2.5 sm:px-4 pt-1.5 pb-1 bg-[#081020]/90 border-b border-slate-800/80 space-y-1">
        {workshopMode === 'campaign' ? (
          <>
            <div className="flex items-center justify-between gap-2 text-[11px] font-tech">
              <div data-tour="budget-bar" className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border ${
                    landOver ? 'bg-rose-950/65 border-rose-500/60 text-rose-200' : 'bg-slate-900/90 border-slate-800 text-slate-300'
                  }`}
                >
                  <Maximize2 className="h-3 w-3 text-sky-400" />
                  Đất: <b>{totalLand.toFixed(0)}</b>/{level.maxLandAreaM2}m²
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border ${
                    capexOver ? 'bg-rose-950/70 border-rose-500/70 text-rose-100' : 'bg-slate-900/90 border-slate-800 text-slate-300'
                  }`}
                >
                  <Wallet className="h-3 w-3 text-amber-300" />
                  Vốn xây: <b>{(totalCapex / 1e9).toFixed(2)}</b>/{(level.maxCapexVnd / 1e9).toFixed(2)} tỷ
                </span>
              </div>

              {level.mode === 'fixed' && activeIndex < placedModules.length - 1 && (
                <button
                  type="button"
                  disabled={activeBlocked}
                  onClick={() => setActiveIndex(activeIndex + 1)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                    activeBlocked
                      ? 'bg-rose-950/50 border-rose-500/50 text-rose-300 cursor-not-allowed'
                      : 'bg-sky-500/20 border-sky-400/60 text-sky-200 cursor-pointer'
                  }`}
                >
                  {activeBlocked && <Lock className="h-3 w-3" />}
                  Bể tiếp <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>

            <ProcessTrainBar
              level={level}
              placedModules={placedModules}
              moduleResults={fullPlantEval?.moduleResults || []}
              activeIndex={safeActiveIndex}
              onSelectIndex={(idx) => setActiveIndex(idx)}
              onMoveModule={handleMoveModule}
              onRemoveModule={handleRemoveModule}
            />
          </>
        ) : (
          /* Chế độ Phòng thử 12 bể: 1 hàng cuộn ngang */
          <div className="flex items-center gap-1.5 overflow-x-auto train-scroll py-1">
            {ALL_MODULES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLabModuleType(m)}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border shrink-0 cursor-pointer ${
                  m === labModuleType ? 'bg-sky-500/25 border-sky-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                {getModuleNameVi(m)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ================= BỐ CỤC CHÍNH: MOBILE GHIM 3D NỬA TRÊN (42vh) + CHỈNH BỂ NỬA DƯỚI ================= */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2 lg:gap-4 p-2 sm:p-3 max-w-[1720px] w-full mx-auto overflow-hidden">
        {/* NỬA TRÊN (MOBILE) / CỘT TRÁI 70% (DESKTOP): KHUNG 3D GHIM CỐ ĐỊNH */}
        <div className="h-[42vh] min-h-[225px] lg:h-full lg:col-span-8 flex flex-col gap-2 shrink-0 lg:shrink">
          <div data-tour="scene-3d" className="relative flex-1 min-h-0 cad-panel rounded-2xl p-1">
            {result ? (
              <TankScene3D
                moduleType={moduleType}
                params={result.params}
                visualEffects={result.visualEffects}
                metrics={sceneMetrics}
              >
                {bioLabData && (
                  <BioLabOverlay
                    moduleType={moduleType}
                    sv30Ml={bioLabData.sv30Ml}
                    svi={bioLabData.svi}
                    microbiologyState={bioLabData.microbiologyState}
                  />
                )}
              </TankScene3D>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Bấm &ldquo;+ Chọn bể&rdquo; để lắp công trình 3D
              </div>
            )}

            {/* Dải thông số live nhỏ gọn nổi góc dưới trái (không chiếm chiều cao màn hình) */}
            {result && (
              <div className="hidden sm:flex absolute left-2.5 bottom-14 z-10 items-center gap-1.5 pointer-events-none">
                {METRIC_DEFS[moduleType].map(([label, key, unit, dp]) => {
                  const val = result.calculatedMetrics[key];
                  if (val === undefined) return null;
                  return (
                    <div
                      key={key}
                      className="rounded-lg px-2 py-1 bg-slate-950/80 backdrop-blur border border-slate-700/80 font-tech text-[10px]"
                    >
                      <span className="text-slate-400">{label}: </span>
                      <b className="text-sky-300">
                        {Number(val).toFixed(dp)} {unit}
                      </b>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* NỬA DƯỚI (MOBILE) / CỘT PHẢI 30% (DESKTOP): BẢNG ĐIỀU KHIỂN 2 TAB SIÊU GỌN */}
        <div className="flex-1 min-h-0 lg:col-span-4 flex flex-col cad-panel rounded-2xl overflow-hidden">
          {/* Thanh chuyển 2 Tab: ⚙️ Chỉnh bể | 🧱 Vật liệu & Chi phí */}
          <div className="shrink-0 grid grid-cols-2 gap-1 p-1.5 bg-slate-950/90 border-b border-slate-800">
            <button
              type="button"
              onClick={() => setControlTab('tune')}
              className={`flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                controlTab === 'tune'
                  ? 'bg-sky-500/25 text-sky-100 border border-sky-400/60'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>⚙️ Chỉnh bể</span>
            </button>
            <button
              type="button"
              data-tour="tab-material"
              onClick={() => setControlTab('mat')}
              className={`flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                controlTab === 'mat'
                  ? 'bg-amber-500/20 text-amber-100 border border-amber-400/60'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>🧱 Vật liệu &amp; Chi phí</span>
            </button>
          </div>

          {/* 1 dòng trạng thái cực ngắn gọn (5–8 từ tiếng Việt) */}
          {shortAlert && (
            <div
              className={`shrink-0 px-3 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 border-b ${
                shortAlert.tone === 'bad'
                  ? 'bg-rose-950/60 border-rose-500/45 text-rose-100'
                  : shortAlert.tone === 'warn'
                    ? 'bg-amber-950/45 border-amber-500/40 text-amber-100'
                    : 'bg-emerald-950/35 border-emerald-500/30 text-emerald-200'
              }`}
            >
              <span className="truncate">{shortAlert.text}</span>
              {result && (
                <span className="font-tech text-[10px] shrink-0 opacity-90">
                  {METRIC_DEFS[moduleType][0] && result.calculatedMetrics[METRIC_DEFS[moduleType][0][1]] !== undefined
                    ? `${METRIC_DEFS[moduleType][0][0]}: ${Number(result.calculatedMetrics[METRIC_DEFS[moduleType][0][1]]).toFixed(METRIC_DEFS[moduleType][0][3])}${METRIC_DEFS[moduleType][0][2]}`
                    : `${result.footprintM2}m²`}
                </span>
              )}
            </div>
          )}

          {/* Nội dung Tab (cuộn độc lập, khung 3D phía trên KHÔNG trôi đi!) */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {controlTab === 'tune' ? (
              <>
                {numericKeys.map(([key, s]) => {
                  const plainHint = getParamPlainHintVi(key);
                  return (
                    <div
                      key={key}
                      data-tour={key === sizeSliderKey ? 'slider-size' : undefined}
                      className="space-y-0.5 rounded-xl p-1 -mx-1"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-slate-200 font-medium">{getParamLabelVi(key, s.label)}</span>
                        <span className="font-tech font-bold text-sky-300 tabular-nums shrink-0">
                          {params[key]} {s.unit}
                        </span>
                      </div>
                      {plainHint && (
                        <div className="text-[10px] sm:text-[11px] text-slate-400 leading-tight">{plainHint}</div>
                      )}
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        step={s.step}
                        value={Math.min(s.max, Math.max(s.min, Number(params[key])))}
                        onChange={(e) => setParam(key, Number(e.target.value))}
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                  );
                })}

                {optionKeys.map(([key, s]) => (
                  <div key={key}>
                    <div className="text-[11px] text-slate-400 mb-1.5">{getParamLabelVi(key, s.label)}</div>
                    <div className={`grid ${s.options.length === 2 ? 'grid-cols-2' : 'grid-cols-2'} gap-1.5`}>
                      {s.options.map((o) => {
                        const active = params[key] === o.value;
                        return (
                          <button
                            key={String(o.value)}
                            type="button"
                            onClick={() => setParam(key, o.value)}
                            className={`px-2.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer transition-colors text-center ${
                              active
                                ? 'bg-sky-500/25 border-sky-400 text-white'
                                : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {getOptionLabelVi(key, o.value, o.label)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <>
                <div>
                  <div className="text-xs font-semibold text-slate-200 mb-2">Chọn vật liệu</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(MATERIAL_LIST || []).map((mat) => {
                      if (!mat?.id) return null;
                      const active = params?.materialId === mat?.id;
                      const rec = Boolean(spec?.recommendedMaterials?.includes?.(mat?.id));
                      const capexMult = Number.isFinite(Number(mat?.capexMultiplier)) ? Number(mat?.capexMultiplier) : 1;
                      return (
                        <button
                          key={mat?.id}
                          type="button"
                          onClick={() => setParam('materialId', mat?.id)}
                          className={`rounded-xl px-2.5 py-2 min-h-[46px] border text-left cursor-pointer transition-colors flex items-center gap-2 ${
                            active ? 'bg-sky-500/25 border-sky-400 text-white' : 'bg-slate-950/75 border-slate-800 text-slate-300'
                          }`}
                        >
                          <span
                            className="h-5 w-5 rounded border border-white/25 shrink-0"
                            style={{ backgroundColor: mat?.pbrPreset?.baseColor || '#64748b' }}
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold truncate">
                              {getMaterialNameVi(mat?.id, true)} {rec ? '★' : ''}
                            </div>
                            <div className="font-tech text-[9px] text-amber-300">×{capexMult.toFixed(2)}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {corrBadge && (
                  <div className="rounded-xl px-3 py-2 bg-orange-950/50 border border-orange-500/50 text-xs font-semibold text-orange-200">
                    {corrBadge} — Đổi vật liệu chống ăn mòn
                  </div>
                )}

                {result && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <CostTile label="Vốn xây" value={result?.capexVnd ?? 0} tone="border-slate-800 text-white" />
                    <CostTile label="Vận hành/năm" value={result?.annualOpexVnd ?? 0} tone="border-slate-800 text-sky-300" />
                    <CostTile label="Tổng 3 năm" value={result?.tco3YearsVnd ?? 0} tone="border-amber-500/45 text-amber-300" />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={toggleFault}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl text-xs font-bold border cursor-pointer ${
                      faulty ? 'bg-slate-800 border-slate-600 text-white' : 'bg-rose-600/80 border-rose-400/60 text-white'
                    }`}
                  >
                    {faulty ? <RotateCcw className="h-3.5 w-3.5" /> : <FlaskConical className="h-3.5 w-3.5" />}
                    {faulty ? 'Khôi phục bể' : 'Thử làm hỏng bể'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkshopMode((m) => (m === 'campaign' ? 'lab' : 'campaign'))}
                    className="px-3 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                  >
                    {workshopMode === 'lab' ? 'Về Màn chơi' : 'Phòng thử 12 bể'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Ngăn kéo trượt lên Chọn bể (chỉ mở khi bấm "+ Chọn bể") */}
      <PlantBuilderPanel
        open={showBuilder}
        onClose={() => setShowBuilder(false)}
        level={level}
        placedModules={placedModules}
        onAddModule={handleAddModule}
        onSelectModuleType={handleSelectModuleType}
        onRemoveByType={handleRemoveByType}
        onResetSkeleton={handleResetSkeleton}
        onClearAll={handleClearAll}
      />

      {/* Màn chạy Nghiệm thu 15 giây */}
      {showCommissioning && workshopMode === 'campaign' && (
        <CommissioningRunModal
          level={level}
          placedModules={placedModules}
          onClose={() => setShowCommissioning(false)}
          onJumpToModule={handleJumpToModule}
          onSaveProgress={onSaveProgress}
          hasNextLevel={levelIndex >= 0 && levelIndex < LEVEL_LIST.length - 1}
          onNextLevel={() => {
            const nextLvl = LEVEL_LIST[levelIndex + 1];
            if (nextLvl) handleChangeLevel(nextLvl.id);
          }}
        />
      )}
      {/* Hướng dẫn Tân thủ Spotlight Chặng B (6 bước nhảy từng nút) */}
      <SpotlightTour
        open={workshopTourOpen && workshopMode === 'campaign' && !showBuilder && !showCommissioning}
        steps={WORKSHOP_TOUR_STEPS}
        onStepChange={handleTourStepChange}
        onComplete={handleCloseWorkshopTour}
        onSkip={handleCloseWorkshopTour}
      />
    </div>
  );
}
