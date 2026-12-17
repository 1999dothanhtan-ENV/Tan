import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Compass,
  Droplets,
  ExternalLink,
  Gauge,
  HelpCircle,
  Layers,
  Maximize2,
  Sparkles,
  Star,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { LEVEL_LIST } from './designEngine/levels.js';
import { MATERIAL_LIST } from './designEngine/materials.js';
import { MODULE_LIST } from './designEngine/modules.js';
import { evaluateFullPlant, REFERENCE_DESIGNS } from './designEngine/designEvaluator.js';
import DesignWorkshop3D from './components/DesignWorkshop3D.jsx';
import SandboxPlayView from './components/sandbox/SandboxPlayView.jsx';
import SpotlightTour, { hasDoneSpotlightTour, setSpotlightTourDone } from './components/SpotlightTour.jsx';
import {
  getCorrosionBadgeVi,
  getMaterialNameVi,
  getMicroStateBadgeVi,
  getModuleNameVi,
} from './utils/viLabels.js';

function formatBillion(vnd) {
  return `${(vnd / 1e9).toFixed(2)} tỷ`;
}

function formatMillion(vnd) {
  return `${Math.round(vnd / 1e6).toLocaleString('vi-VN')} tr`;
}

function cloneDesign(list) {
  return list.map((m) => ({ moduleType: m.moduleType, params: { ...m.params } }));
}

function buildScenarioDesigns(level) {
  const base = REFERENCE_DESIGNS[level.id] || [];
  const mechSet = new Set(['SCR', 'OIL', 'FILTER', 'SLUDGE']);

  const cheapMaterialTrap = cloneDesign(base).map((m) => ({
    moduleType: m.moduleType,
    params: { ...m.params, materialId: mechSet.has(m.moduleType) ? 'CT3_SON' : 'BTCT' },
  }));

  let thirdLabel = 'Thử lỗi công nghệ';
  let thirdDesign = cloneDesign(base);

  if (level.id === 'L1_DOMESTIC') {
    thirdLabel = 'Quá đắt (Inox 316 + Tự động)';
    thirdDesign = cloneDesign(base).map((m) => {
      const p = { ...m.params, materialId: 'SUS316' };
      if (m.moduleType === 'SCR') p.operationMode = 'mechanical';
      if (m.moduleType === 'CLAR') p.operationMode = 'mechanical_scraper';
      return { moduleType: m.moduleType, params: p };
    });
  } else if (level.id === 'L2_FOOD') {
    thirdLabel = 'Thiếu khí gây bùn nở sợi';
    thirdDesign = cloneDesign(base).map((m) =>
      m.moduleType === 'AERO' ? { ...m, params: { ...m.params, airSupplyFactor: 50 } } : m
    );
  } else if (level.id === 'L3_SEAFOOD') {
    thirdLabel = 'Dùng thủ công ở trạm lớn';
    thirdDesign = cloneDesign(base).map((m) => {
      if (m.moduleType === 'SCR') return { ...m, params: { ...m.params, operationMode: 'manual' } };
      if (m.moduleType === 'CLAR') return { ...m, params: { ...m.params, operationMode: 'manual_hopper' } };
      return m;
    });
  } else if (level.id === 'L4_TEXTILE') {
    thirdLabel = 'Sân phơi bùn vượt đất';
    thirdDesign = cloneDesign(base).map((m) =>
      m.moduleType === 'SLUDGE'
        ? { ...m, params: { ...m.params, equipmentType: 'drying_bed', materialId: 'BTCT_EPOXY' } }
        : m
    );
  } else if (level.id === 'L5_BREWERY') {
    thirdLabel = 'Bỏ trung hòa axit (chết Kỵ khí)';
    thirdDesign = cloneDesign(base).map((m) =>
      m.moduleType === 'PHYS' ? { ...m, params: { ...m.params, neutralizeMode: 'none' } } : m
    );
  } else {
    thirdLabel = 'Đặt Khử trùng trước Hiếu khí';
    const d = cloneDesign(base);
    const idx = d.findIndex((m) => m.moduleType === 'DISINF');
    if (idx !== -1) {
      const [disinf] = d.splice(idx, 1);
      d.splice(3, 0, disinf);
    }
    thirdDesign = d;
  }

  return [
    { id: 'optimal', label: 'Mẫu chuẩn 3★', tag: 'Tối ưu', design: base },
    { id: 'corrosion_trap', label: 'Vật liệu rẻ (Bê tông + Thép sơn)', tag: 'Ăn mòn', design: cheapMaterialTrap },
    { id: 'signature_trap', label: thirdLabel, tag: 'Thử lỗi', design: thirdDesign },
  ];
}

function getModeStyle(mode) {
  if (mode === 'fixed') return { pill: 'bg-sky-500/12 text-sky-300 border-sky-400/30', label: 'Khung sẵn' };
  if (mode === 'zoned') return { pill: 'bg-violet-500/15 text-violet-300 border-violet-400/35', label: 'Chọn phân khu' };
  return { pill: 'bg-rose-500/15 text-rose-300 border-rose-400/35', label: 'Tự do 100%' };
}

function BrandLogoBadge({ src, fallbackSrc = null, alt, sizeClass = 'h-9 w-9' }) {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [hidden, setHidden] = useState(false);

  if (hidden || !currentSrc) return null;
  return (
    <div
      className={`${sizeClass} rounded-lg bg-white p-1 border border-sky-300/60 shadow-sm flex items-center justify-center shrink-0 overflow-hidden`}
    >
      <img
        src={currentSrc}
        alt={alt}
        className="h-full w-full object-contain"
        onError={() => {
          if (fallbackSrc && currentSrc !== fallbackSrc) {
            setCurrentSrc(fallbackSrc);
          } else {
            setHidden(true);
          }
        }}
      />
    </div>
  );
}

function WaterDropletSwatch({ colorHex, size = 'md', label }) {
  const dims = size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  return (
    <div className="flex flex-col items-center gap-0.5 shrink-0">
      <div
        className={`${dims} relative rounded-full border border-white/20 shadow-inner flex items-center justify-center overflow-hidden`}
        style={{
          background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.42) 0%, ${colorHex} 45%, #060b14 100%)`,
          boxShadow: `0 0 16px -4px ${colorHex}`,
        }}
      >
        <Droplets className="h-4 w-4 text-white/80 drop-shadow" />
      </div>
      {label && <span className="font-tech text-[9px] text-slate-400">{label}</span>}
    </div>
  );
}

function StarRow({ stars = 0, size = 'md' }) {
  const iconCls = size === 'lg' ? 'h-5 w-5' : 'h-3.5 w-3.5';
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={`${iconCls} ${
            n <= stars ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.55)]' : 'text-slate-700'
          }`}
        />
      ))}
    </div>
  );
}

const PROGRESS_STORAGE_KEY = 'wwtp_design_3d_progress_v5';

function loadCampaignProgress() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const LOBBY_TOUR_STEPS = [
  {
    target: '[data-tour="level-1"]',
    title: 'Dự án đầu tiên',
    text: 'Chào tân thủ! Bấm vào Dự án 1 để bắt đầu xây trạm xử lý nước đầu tiên.',
    allowClickTarget: true,
    nextLabel: 'Vào Dự án 1 →',
  },
];

export default function App() {
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [activeScenarioId, setActiveScenarioId] = useState('optimal');
  const [sandboxLevel, setSandboxLevel] = useState(null);
  const [workshopState, setWorkshopState] = useState(null);
  const [progressByLevel, setProgressByLevel] = useState(() => loadCampaignProgress());
  const [lobbyTourOpen, setLobbyTourOpen] = useState(() => !hasDoneSpotlightTour());

  const handleOpenLevel = (lvl) => {
    setLobbyTourOpen(false);
    setSpotlightTourDone(true);
    setWorkshopState(null);
    setSandboxLevel(lvl);
  };

  const handleSkipLobbyTour = () => {
    setLobbyTourOpen(false);
    setSpotlightTourDone(true);
  };

  const handleCompleteLobbyTour = () => {
    setLobbyTourOpen(false);
    setSpotlightTourDone(true);
    setWorkshopState(null);
    setSandboxLevel(LEVEL_LIST[0]);
  };

  const totalStars = useMemo(
    () => LEVEL_LIST.reduce((acc, lvl) => acc + Math.max(0, Math.min(3, Number(progressByLevel[lvl.id]?.stars) || 0)), 0),
    [progressByLevel]
  );
  const completedCount = useMemo(
    () => LEVEL_LIST.filter((lvl) => (progressByLevel[lvl.id]?.stars || 0) > 0).length,
    [progressByLevel]
  );

  const handleSaveProgress = (levelId, { stars = 0, bestTcoVnd = 0, passed = false }) => {
    if (!levelId) return;
    setProgressByLevel((prev) => {
      const cur = prev[levelId] || { stars: 0, bestTcoVnd: null, passed: false };
      const nextStars = Math.max(cur.stars || 0, stars || 0);
      const nextBestTco =
        passed && bestTcoVnd > 0
          ? cur.bestTcoVnd && cur.bestTcoVnd > 0
            ? Math.min(cur.bestTcoVnd, bestTcoVnd)
            : bestTcoVnd
          : cur.bestTcoVnd;
      const updated = {
        ...prev,
        [levelId]: { stars: nextStars, bestTcoVnd: nextBestTco, passed: cur.passed || passed, updatedAt: Date.now() },
      };
      try {
        window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
      return updated;
    });
  };

  const scenarios = useMemo(() => (selectedLevel ? buildScenarioDesigns(selectedLevel) : []), [selectedLevel]);
  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeScenarioId) || scenarios[0] || null,
    [scenarios, activeScenarioId]
  );
  const simulationResult = useMemo(
    () => (selectedLevel && activeScenario ? evaluateFullPlant(selectedLevel.id, activeScenario.design) : null),
    [selectedLevel, activeScenario]
  );

  return (
    <div className="min-h-screen blueprint-grid text-slate-100 flex flex-col">
      {/* Header 100% tiếng Việt gọn đẹp */}
      <header className="sticky top-0 z-30 border-b border-sky-400/15 bg-[#070d19]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <BrandLogoBadge
                src="/logos/logo-hcmus.png"
                alt="Logo Trường ĐH Khoa học Tự nhiên TP.HCM"
                sizeClass="h-9 w-9 sm:h-10 sm:w-10"
              />
              <BrandLogoBadge
                src="/logos/logo-env.png"
                fallbackSrc="/logos/logo-env.jpg"
                alt="Logo Khoa Môi trường - ĐH Khoa học Tự nhiên"
                sizeClass="h-9 w-9 sm:h-10 sm:w-10"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <h1 className="text-sm sm:text-lg font-black tracking-tight text-white truncate">
                TRẠM XỬ LÝ NƯỚC THẢI <span className="text-sky-400">3D</span>
              </h1>
              <p className="text-[10px] sm:text-xs font-semibold text-amber-300/95 truncate">
                Khoa Môi trường, ĐH Khoa học Tự nhiên
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-lg bg-amber-500/12 border border-amber-400/35 font-tech text-xs font-bold text-amber-200">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span>{totalStars}/18★</span>
            </div>

            <button
              type="button"
              onClick={() => setLobbyTourOpen(true)}
              className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 min-h-[38px] min-w-[38px] rounded-lg text-xs font-semibold bg-slate-900 hover:bg-sky-950/75 text-sky-200 border border-sky-400/35 cursor-pointer"
              title="Chạy lại hướng dẫn Spotlight"
              aria-label="Hướng dẫn Spotlight"
            >
              <HelpCircle className="h-4 w-4 text-sky-400 shrink-0" />
              <span className="hidden sm:inline">Hướng dẫn</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSandboxLevel(null);
                setWorkshopState({ level: LEVEL_LIST[0], mode: 'campaign' });
              }}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold bg-slate-900 hover:bg-sky-950/75 text-sky-200 border border-sky-400/35 cursor-pointer"
              title="Mở chế độ Xưởng cũ để xem mặt cắt 3D từng bể"
            >
              <span>🧪 Xưởng cũ (Mặt cắt 3D)</span>
            </button>

            <a
              href="https://wwtphcmus.netlify.app"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium bg-slate-900 hover:bg-sky-950/80 text-sky-200 border border-sky-400/30"
            >
              <Activity className="h-3.5 w-3.5 text-sky-400" />
              <span>Bản Vận hành</span>
              <ExternalLink className="h-3 w-3 opacity-75" />
            </a>
          </div>
        </div>
      </header>

      {/* Nội dung chính */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
        {/* Banner tiến độ gọn */}
        <section className="cad-panel rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <BrandLogoBadge
                src="/logos/logo-hcmus.png"
                alt="Logo Trường ĐH Khoa học Tự nhiên TP.HCM"
                sizeClass="h-12 w-12"
              />
              <BrandLogoBadge
                src="/logos/logo-env.png"
                fallbackSrc="/logos/logo-env.jpg"
                alt="Logo Khoa Môi trường - ĐH Khoa học Tự nhiên"
                sizeClass="h-12 w-12"
              />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-amber-300">
                <Layers className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span className="truncate">Trạm Xử Lý Nước Thải — Khoa Môi trường, ĐH Khoa học Tự nhiên</span>
              </div>
              <h2 className="text-base sm:text-2xl font-black text-white mt-0.5">
                TRẠM XỬ LÝ NƯỚC THẢI • <span className="text-sky-400">Kỹ sư Góc nhìn Thứ 1</span>
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                6 Dự án Thực tế — Đạt chuẩn QCVN &amp; Tối ưu Kinh tế Đầu tư – Vận hành
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 shrink-0">
            <div className="rounded-xl bg-slate-950/75 border border-amber-500/35 px-3 py-2 text-center">
              <div className="font-tech text-base sm:text-lg font-bold text-amber-300">{totalStars}/18★</div>
              <div className="text-[10px] text-slate-400">Tổng sao</div>
            </div>
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-3 py-2 text-center">
              <div className="font-tech text-base sm:text-lg font-bold text-emerald-300">
                {completedCount}/{LEVEL_LIST.length}
              </div>
              <div className="text-[10px] text-slate-400">Đã vượt</div>
            </div>
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-3 py-2 text-center">
              <div className="font-tech text-base sm:text-lg font-bold text-sky-300">{MODULE_LIST.length}</div>
              <div className="text-[10px] text-slate-400">Loại bể</div>
            </div>
          </div>
        </section>

        {/* Lưới 6 Màn chơi */}
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {LEVEL_LIST.map((lvl) => {
            const modeStyle = getModeStyle(lvl.mode);
            const inf = lvl.influent;
            const prog = progressByLevel[lvl.id] || { stars: 0, bestTcoVnd: null, passed: false };

            return (
              <article
                key={lvl.id}
                data-tour={lvl.id === 'L1_DOMESTIC' ? 'level-1' : undefined}
                onClick={() => handleOpenLevel(lvl, 'campaign')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenLevel(lvl, 'campaign');
                  }
                }}
                className="group cad-panel rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-18px_rgba(56,189,248,0.35)]"
              >
                <div
                  className="h-1 w-full"
                  style={{ background: `linear-gradient(90deg, ${lvl.themeAccent}, rgba(56,189,248,0.18))` }}
                />

                <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="font-tech text-[11px] font-bold px-2 py-0.5 rounded border"
                        style={{
                          color: lvl.themeAccent,
                          borderColor: `${lvl.themeAccent}55`,
                          backgroundColor: `${lvl.themeAccent}18`,
                        }}
                      >
                        Màn {lvl.order}
                      </span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${modeStyle.pill}`}>
                        {modeStyle.label}
                      </span>
                    </div>
                    <StarRow stars={prog.stars} />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-base font-bold text-white group-hover:text-sky-300 truncate">{lvl.nameVi}</h4>
                      <div className="font-tech text-[10px] text-emerald-300 mt-0.5 truncate">
                        {lvl.standardName.split('—')[0].trim()} {inf.salinity > 0 ? '• Nước mặn' : ''}
                      </div>
                    </div>
                    <WaterDropletSwatch colorHex={lvl.influentColorHex} />
                  </div>

                  {/* 4 số liệu nước đầu vào */}
                  <div className="grid grid-cols-4 gap-1 text-center font-tech bg-slate-950/75 border border-slate-800 rounded-xl p-2">
                    <div>
                      <div className="text-[9px] text-slate-500">Lưu lượng</div>
                      <div className="text-[11px] font-bold text-sky-300">{inf.Q}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">COD</div>
                      <div className="text-[11px] font-bold text-slate-100">{inf.cod}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">Dầu mỡ</div>
                      <div className="text-[11px] font-bold text-amber-300">{inf.fog}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">pH</div>
                      <div className={`text-[11px] font-bold ${inf.pH < 5.8 || inf.pH > 9.0 ? 'text-rose-400' : 'text-slate-100'}`}>
                        {inf.pH}
                      </div>
                    </div>
                  </div>

                  {/* Đất & Mục tiêu 3 sao */}
                  <div className="grid grid-cols-2 gap-1.5 font-tech text-[11px]">
                    <div className="rounded-lg bg-slate-900/75 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Maximize2 className="h-3 w-3 text-sky-400" /> Đất
                      </span>
                      <span className="font-bold text-white">{lvl.maxLandAreaM2}m²</span>
                    </div>
                    <div className="rounded-lg bg-slate-900/75 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Gauge className="h-3 w-3 text-amber-400" /> 3★
                      </span>
                      <span className="font-bold text-amber-300">≤{formatBillion(lvl.tcoBenchmarks.threeStarMax)}</span>
                    </div>
                  </div>
                  {prog.bestTcoVnd > 0 && (
                    <div className="rounded-lg bg-emerald-950/45 border border-emerald-500/35 px-2.5 py-1 flex items-center justify-between font-tech text-[11px]">
                      <span className="text-emerald-200 font-sans font-semibold">Kỷ lục Tổng 3 năm</span>
                      <span className="font-bold text-emerald-300">{formatBillion(prog.bestTcoVnd)}</span>
                    </div>
                  )}
                </div>

                <div className="px-3.5 py-2.5 bg-slate-950/65 border-t border-slate-800/80 flex items-center justify-between text-xs font-bold text-sky-300 group-hover:bg-sky-950/40">
                  <span className="flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5" /> Chơi màn này
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLevel(lvl);
                        setActiveScenarioId('optimal');
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer"
                    >
                      Xem mẫu
                    </button>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* Bảng 5 Vật liệu 100% tiếng Việt */}
        <section className="cad-panel rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h3 className="text-xs font-bold uppercase text-slate-300 flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-sky-400" /> 5 Vật liệu xây bể
            </h3>
            <span className="font-tech text-[10px] text-slate-500">Hệ số Vốn xây</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {MATERIAL_LIST.map((mat) => (
              <div key={mat.id} className="rounded-xl bg-slate-950/75 border border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-4 w-4 rounded border border-white/25 shrink-0" style={{ backgroundColor: mat.pbrPreset.baseColor }} />
                  <span className="text-xs font-semibold text-white truncate">{getMaterialNameVi(mat.id, true)}</span>
                </div>
                <span className="font-tech text-[11px] text-amber-300 shrink-0">×{mat.capexMultiplier.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Sân chơi Sandbox Mặt bằng 3D */}
      {sandboxLevel && (
        <SandboxPlayView
          level={sandboxLevel}
          levelPassed={Boolean(
            progressByLevel[sandboxLevel.id]?.passed || (progressByLevel[sandboxLevel.id]?.stars || 0) > 0
          )}
          onClose={() => setSandboxLevel(null)}
          onSaveProgress={handleSaveProgress}
          onSelectLevel={(nextLvl) => setSandboxLevel(nextLvl)}
        />
      )}

      {/* Xưởng Thiết kế 3D (Chế độ cũ — Soi mặt cắt 3D) */}
      {workshopState && (
        <DesignWorkshop3D
          initialLevel={workshopState.level}
          mode={workshopState.mode}
          forceStartTour={!!workshopState.startTour}
          onClose={() => setWorkshopState(null)}
          onOpenBrief={(lvl) => {
            setSelectedLevel(lvl);
            setActiveScenarioId('optimal');
          }}
          onSaveProgress={handleSaveProgress}
        />
      )}

      {/* Hướng dẫn Tân thủ Spotlight Chặng A — Sảnh Dự án */}
      <SpotlightTour
        open={lobbyTourOpen && !sandboxLevel && !workshopState && !selectedLevel}
        steps={LOBBY_TOUR_STEPS}
        onComplete={handleCompleteLobbyTour}
        onSkip={handleSkipLobbyTour}
      />

      {/* Modal Xem mẫu & Đề bài (100% tiếng Việt gọn nhẹ) */}
      {selectedLevel && simulationResult && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/82 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
          onClick={() => setSelectedLevel(null)}
        >
          <div
            className="cad-panel rounded-2xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto shadow-2xl border border-sky-400/35"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-20 bg-[#091224]/96 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="font-tech text-[11px] font-bold px-2 py-0.5 rounded border"
                    style={{
                      color: selectedLevel.themeAccent,
                      borderColor: `${selectedLevel.themeAccent}55`,
                      backgroundColor: `${selectedLevel.themeAccent}18`,
                    }}
                  >
                    Màn {selectedLevel.order}
                  </span>
                  <span className="font-tech text-[11px] text-emerald-300 truncate">{selectedLevel.standardName}</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white mt-0.5 truncate">{selectedLevel.nameVi}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLevel(null)}
                className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Chọn nhanh 3 kịch bản tham khảo */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Chọn phương án mẫu để so sánh:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {scenarios.map((sc) => {
                    const active = sc.id === activeScenario?.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setActiveScenarioId(sc.id)}
                        className={`text-left rounded-xl p-2.5 min-h-[48px] border cursor-pointer flex items-center justify-between gap-2 ${
                          active ? 'bg-sky-500/20 border-sky-400 text-white' : 'bg-slate-950/70 border-slate-800 text-slate-300'
                        }`}
                      >
                        <span className="text-xs font-semibold">{sc.label}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            sc.id === 'optimal'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : sc.id === 'corrosion_trap'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {sc.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kết quả nhanh */}
              <div
                className={`rounded-xl p-3.5 border flex flex-wrap items-center justify-between gap-3 ${
                  simulationResult.passed ? 'bg-emerald-950/35 border-emerald-500/45' : 'bg-rose-950/35 border-rose-500/45'
                }`}
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  {simulationResult.passed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-400" />
                  )}
                  <span className={`font-tech text-sm font-bold ${simulationResult.passed ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {simulationResult.passed ? 'ĐẠT CHUẨN QCVN' : 'KHÔNG ĐẠT CHUẨN'}
                  </span>
                  <StarRow stars={simulationResult.stars} size="lg" />
                </div>

                <div className="flex items-center gap-2 bg-slate-950/75 border border-slate-800 rounded-xl px-3 py-1.5">
                  <WaterDropletSwatch colorHex={simulationResult.influentVisuals.waterColorHex} label="Vào" />
                  <ArrowRight className="h-4 w-4 text-sky-400" />
                  <WaterDropletSwatch colorHex={simulationResult.effluentVisuals.waterColorHex} label="Ra" />
                </div>
              </div>

              {/* 4 Ô Chi phí & Đất (100% tiếng Việt) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-tech">
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Vốn xây</div>
                  <div className="text-sm font-bold text-white mt-0.5">{formatBillion(simulationResult.totalCapexVnd)}</div>
                  <div className="text-[9px] text-slate-500">≤ {formatBillion(simulationResult.maxCapexVnd)}</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Vận hành/năm</div>
                  <div className="text-sm font-bold text-sky-300 mt-0.5">{formatBillion(simulationResult.annualOpexTotalVnd)}</div>
                  <div className="text-[9px] text-slate-500">Sửa chữa: {formatMillion(simulationResult.annualMaterialMaintVnd)}/y</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Diện tích đất</div>
                  <div className={`text-sm font-bold mt-0.5 ${simulationResult.landOverrunPenaltyVnd > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {simulationResult.totalFootprintM2} / {simulationResult.maxLandAreaM2} m²
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-amber-500/40 p-2.5">
                  <div className="text-[10px] text-amber-300">Tổng 3 năm</div>
                  <div className="text-sm font-bold text-amber-300 mt-0.5">{formatBillion(simulationResult.totalTco3YearsVnd)}</div>
                  <div className="text-[9px] text-slate-400">3★ ≤ {formatBillion(selectedLevel.tcoBenchmarks.threeStarMax)}</div>
                </div>
              </div>

              {/* Dây chuyền mô phỏng 100% tiếng Việt */}
              <div className="flex items-stretch gap-2 overflow-x-auto train-scroll pb-1">
                {simulationResult.moduleResults.map((mod, idx) => {
                  const corr = getCorrosionBadgeVi(mod.visualEffects.corrosionVisual, mod.visualEffects.corrosionLevel);
                  const isOver = mod.visualEffects.isOverflowing;
                  const isBad = !mod.canProceed || isOver || mod.visualEffects.waterQualityState === 'septic_black_dead';
                  return (
                    <div
                      key={`${mod.moduleType}-${idx}`}
                      className={`min-w-[126px] rounded-xl p-2 border flex flex-col gap-1 shrink-0 ${
                        isBad ? 'bg-rose-950/45 border-rose-500/55' : corr ? 'bg-amber-950/35 border-amber-500/45' : 'bg-slate-950/80 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white truncate">
                          {idx + 1}. {getModuleNameVi(mod.moduleType)}
                        </span>
                        <span
                          className="h-3 w-3 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: mod.visualEffects.waterColorHex }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {getMaterialNameVi(mod.params.materialId, true)} • {mod.footprintM2}m²
                      </div>
                      <div className="flex flex-wrap gap-1 mt-auto">
                        {isOver && <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200">🌊 Tràn bể</span>}
                        {corr && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200">{corr}</span>}
                        {mod.materialEval.status === 'over_spec_expensive' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200">💸 Quá đắt</span>
                        )}
                        {mod.calculatedMetrics.microbiologyState &&
                          mod.calculatedMetrics.microbiologyState !== 'healthy_vorticella_rotifer' && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200">
                              {getMicroStateBadgeVi(mod.calculatedMetrics.microbiologyState)}
                            </span>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Lưới chỉ tiêu QCVN siêu gọn */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 font-tech">
                {simulationResult.qcvn.checks.map((c) => (
                  <div
                    key={c.key}
                    className={`rounded-lg px-2.5 py-1.5 border ${
                      c.passed ? 'bg-slate-900/75 border-slate-800' : 'bg-rose-950/60 border-rose-500/70'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className={c.passed ? 'text-slate-400' : 'text-rose-200 font-bold'}>{c.label}</span>
                      <span className={`h-2 w-2 rounded-full ${c.passed ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                    </div>
                    <div className={`text-sm font-bold ${c.passed ? 'text-slate-100' : 'text-rose-200'}`}>{c.value}</div>
                    <div className="text-[9px] text-slate-500">{c.key === 'pH' ? c.limit : `≤ ${c.limit}`}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
