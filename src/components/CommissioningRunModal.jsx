import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Box,
  Clock,
  FastForward,
  Flame,
  Gauge,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { evaluateFullPlant } from '../designEngine/designEvaluator.js';
import { applyFieldDecisionsToResult, getDecisionsForLevel } from '../designEngine/decisions.js';
import { getModuleNameVi, shortenAlertVi } from '../utils/viLabels.js';
import FullPlantScene3D from './three/FullPlantScene3D.jsx';

const TOTAL_RUN_SEC = 15.0;

function formatBillion(vnd) {
  return `${((vnd || 0) / 1e9).toFixed(2)} tỷ`;
}

function formatMillion(vnd) {
  return `${Math.round((vnd || 0) / 1e6).toLocaleString('vi-VN')} tr`;
}

/**
 * Bộ âm thanh Web Audio kịch tính:
 *  - Tiếng nước chảy nhẹ
 *  - Còi hụ báo động (Siren) khi sốc tải
 *  - Tiếng nổ "BÙM" trầm vui tai khi bể nổ / vỡ tràn
 *  - Hợp âm chiến thắng & tiếng pháo hoa nổ lách tách
 */
function createSoundFX() {
  let ctx = null;
  let flowNodes = null;

  const ensureCtx = () => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };

  const playTone = (freq, dur = 0.14, type = 'sine', gainVal = 0.08, delay = 0) => {
    const c = ensureCtx();
    if (!c) return;
    try {
      const now = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore autoplay errors
    }
  };

  const startWaterFlow = () => {
    const c = ensureCtx();
    if (!c || flowNodes) return;
    try {
      const bufLen = c.sampleRate * 2;
      const buf = c.createBuffer(1, bufLen, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      filter.Q.value = 1.4;
      const gain = c.createGain();
      gain.gain.value = 0.022;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start();
      flowNodes = { src, gain };
    } catch {
      // ignore
    }
  };

  const stopWaterFlow = () => {
    if (!flowNodes) return;
    try {
      flowNodes.src.stop();
      flowNodes.src.disconnect();
      flowNodes.gain.disconnect();
    } catch {
      // ignore
    }
    flowNodes = null;
  };

  // Tiếng còi hụ cảnh báo (Siren)
  const playSiren = () => {
    const c = ensureCtx();
    if (!c) return;
    try {
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(920, now + 0.28);
      osc.frequency.linearRampToValueAtTime(500, now + 0.56);
      osc.frequency.linearRampToValueAtTime(920, now + 0.84);
      osc.frequency.linearRampToValueAtTime(480, now + 1.12);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.04);
      gain.gain.setValueAtTime(0.065, now + 1.0);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.18);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    } catch {
      // ignore
    }
  };

  // Tiếng nổ "BÙM" trầm vui tai khi bể vỡ/nổ
  const playBoom = () => {
    const c = ensureCtx();
    if (!c) return;
    try {
      const now = c.currentTime;
      // Sub-bass punch
      const osc = c.createOscillator();
      const g1 = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.42);
      g1.gain.setValueAtTime(0.24, now);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      osc.connect(g1);
      g1.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.5);

      // Noise blast
      const bufLen = Math.floor(c.sampleRate * 0.45);
      const buf = c.createBuffer(1, bufLen, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
      const src = c.createBufferSource();
      src.buffer = buf;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(780, now);
      lp.frequency.exponentialRampToValueAtTime(120, now + 0.42);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(0.22, now);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
      src.connect(lp);
      lp.connect(g2);
      g2.connect(c.destination);
      src.start(now);
    } catch {
      // ignore
    }
  };

  // Pháo hoa + Hợp âm chiến thắng vui tươi
  const playVictoryFireworks = (stars = 3) => {
    const notes = stars === 3 ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => playTone(f, 0.34, 'triangle', 0.085, idx * 0.095));
    // 3 tiếng pháo hoa nổ lách tách nhẹ
    [0.18, 0.55, 0.92].forEach((d) => {
      playTone(1150, 0.06, 'square', 0.03, d);
      playTone(880, 0.08, 'triangle', 0.035, d + 0.04);
    });
  };

  const playCue = (severity) => {
    if (severity === 'decision') {
      playTone(660, 0.12, 'triangle', 0.08, 0);
      playTone(880, 0.15, 'triangle', 0.08, 0.1);
    } else if (severity === 'explosion') {
      playBoom();
      playSiren();
    } else if (severity === 'warn') {
      playTone(540, 0.12, 'triangle', 0.055, 0);
    } else {
      playTone(587.33, 0.09, 'sine', 0.045, 0);
      playTone(783.99, 0.11, 'sine', 0.04, 0.07);
    }
  };

  const playFinal = (passed, stars) => {
    stopWaterFlow();
    if (passed) {
      playVictoryFireworks(stars);
    } else {
      playBoom();
      playTone(230, 0.28, 'sawtooth', 0.06, 0.12);
      playTone(170, 0.36, 'sawtooth', 0.06, 0.35);
    }
  };

  const dispose = () => {
    stopWaterFlow();
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  };

  return { startWaterFlow, stopWaterFlow, playCue, playFinal, playVictoryFireworks, dispose };
}

function StarBadgeRow({ stars = 0 }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={`h-6 w-6 sm:h-7 sm:w-7 transition-all duration-500 ${
            n <= stars
              ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.85)] scale-105'
              : 'text-slate-700'
          }`}
        />
      ))}
    </div>
  );
}

export default function CommissioningRunModal({
  level,
  placedModules = [],
  onClose,
  onJumpToModule,
  onSaveProgress,
  onNextLevel,
  hasNextLevel = false,
}) {
  const [muted, setMuted] = useState(false);
  const [runState, setRunState] = useState('running'); // 'running' | 'results'
  const [resultsTab, setResultsTab] = useState('report'); // 'report' | 'plant3d'
  const [inspectPhase, setInspectPhase] = useState('shock');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [runKey, setRunKey] = useState(0);

  const levelDecisions = useMemo(() => getDecisionsForLevel(level.id), [level.id]);
  const [decisionChoices, setDecisionChoices] = useState({});
  const [activeDecision, setActiveDecision] = useState(null);

  const sfxRef = useRef(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const savedKeyRef = useRef(-1);
  const activeDecisionRef = useRef(null);
  activeDecisionRef.current = activeDecision;
  const triggeredDecisionsRef = useRef(new Set());
  const elapsedRef = useRef(0);

  const baseResult = useMemo(() => {
    try {
      return evaluateFullPlant(level.id, placedModules);
    } catch (e) {
      console.error('[CommissioningRunModal] evaluateFullPlant error:', e);
      return null;
    }
  }, [level.id, placedModules]);

  const result = useMemo(() => {
    if (!baseResult) return null;
    return applyFieldDecisionsToResult(baseResult, level, decisionChoices);
  }, [baseResult, level, decisionChoices]);

  const resultRef = useRef(result);
  resultRef.current = result;

  useEffect(() => {
    sfxRef.current = createSoundFX();
    return () => {
      sfxRef.current?.dispose();
      sfxRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (muted || activeDecision) sfxRef.current?.stopWaterFlow();
    else if (runState === 'running') sfxRef.current?.startWaterFlow();
  }, [muted, runState, activeDecision]);

  useEffect(() => {
    if (runState === 'results' && result && savedKeyRef.current !== runKey) {
      savedKeyRef.current = runKey;
      onSaveProgress?.(level.id, {
        stars: result.stars,
        bestTcoVnd: result.totalTco3YearsVnd,
        passed: result.passed,
      });
    }
  }, [runState, result, runKey, level.id, onSaveProgress]);

  // Đồng hồ chạy thử 15 giây (dừng ở Giây 4 & Giây 8 để chọn quyết định; nổ BÙM ở Giây 5 nếu sự cố; bắn Pháo hoa 3D ở Giây 12.5 nếu Đạt)
  useEffect(() => {
    if (!baseResult || runState !== 'running') return undefined;
    if (!mutedRef.current) {
      sfxRef.current?.startWaterFlow();
      sfxRef.current?.playCue('ok');
    }

    elapsedRef.current = 0;
    triggeredDecisionsRef.current = new Set();
    let prevNow = performance.now();
    let firedShock = false;
    let firedYear3 = false;
    let firedFireworks = false;
    let raf = 0;

    const tick = (now) => {
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;

      if (!activeDecisionRef.current) {
        const nextSec = Math.min(TOTAL_RUN_SEC, elapsedRef.current + dt);
        elapsedRef.current = nextSec;
        setElapsedSec(nextSec);

        for (const dec of levelDecisions) {
          if (nextSec >= dec.triggerSec && !triggeredDecisionsRef.current.has(dec.id)) {
            triggeredDecisionsRef.current.add(dec.id);
            activeDecisionRef.current = dec;
            setActiveDecision(dec);
            sfxRef.current?.stopWaterFlow();
            if (!mutedRef.current) sfxRef.current?.playCue('decision');
            break;
          }
        }

        // Giây 5: Kích hoạt Sốc tải — nếu có sự cố thì NỔ BÙM + CÒI HỤ!
        if (nextSec >= 5.0 && !firedShock) {
          firedShock = true;
          const curRes = resultRef.current || baseResult;
          const hasShockBlast =
            (curRes.surpriseIncidents || []).some((x) => x.phase === 'shock') || !curRes.shockEvaluation?.passed;
          if (!mutedRef.current) {
            sfxRef.current?.playCue(hasShockBlast ? 'explosion' : 'warn');
          }
        }

        // Giây 10: Tua nhanh 3 năm
        if (nextSec >= 10.0 && !firedYear3) {
          firedYear3 = true;
          if (!mutedRef.current) {
            const hasY3 = (baseResult.surpriseIncidents || []).some((x) => x.phase === 'year3');
            sfxRef.current?.playCue(hasY3 ? 'warn' : 'ok');
          }
        }

        // Giây 12.5: Nếu đạt chuẩn -> Bắn Pháo hoa 3D rực rỡ ngay trên bầu trời nhà máy!
        if (nextSec >= 12.5 && !firedFireworks) {
          firedFireworks = true;
          const curRes = resultRef.current || baseResult;
          if (curRes.passed && !mutedRef.current) {
            sfxRef.current?.playVictoryFireworks(curRes.stars);
          }
        }

        if (nextSec >= TOTAL_RUN_SEC) {
          sfxRef.current?.stopWaterFlow();
          const finalRes = resultRef.current || baseResult;
          if (!mutedRef.current && !finalRes.passed) {
            sfxRef.current?.playFinal(false, 0);
          }
          setRunState('results');
          setResultsTab('report');
          return;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      sfxRef.current?.stopWaterFlow();
    };
  }, [baseResult, runState, runKey, levelDecisions]);

  const handlePickDecision = (decisionId, choiceKey) => {
    setDecisionChoices((prev) => ({ ...prev, [decisionId]: choiceKey }));
    activeDecisionRef.current = null;
    setActiveDecision(null);
    if (!mutedRef.current) {
      sfxRef.current?.playCue(choiceKey === 'A' ? 'warn' : 'ok');
      sfxRef.current?.startWaterFlow();
    }
  };

  const handleSkip = () => {
    activeDecisionRef.current = null;
    setActiveDecision(null);
    sfxRef.current?.stopWaterFlow();
    const finalRes = resultRef.current || baseResult;
    if (!mutedRef.current && finalRes) sfxRef.current?.playFinal(finalRes.passed, finalRes.stars);
    elapsedRef.current = TOTAL_RUN_SEC;
    setElapsedSec(TOTAL_RUN_SEC);
    setRunState('results');
    setResultsTab('report');
  };

  const handleReplay = () => {
    setDecisionChoices({});
    setActiveDecision(null);
    activeDecisionRef.current = null;
    elapsedRef.current = 0;
    setElapsedSec(0);
    setRunState('running');
    setResultsTab('report');
    setRunKey((k) => k + 1);
  };

  if (!result) return null;

  const activeSimPhase =
    runState === 'running'
      ? elapsedSec < 5.0
        ? 'nominal'
        : elapsedSec < 10.0
          ? 'shock'
          : 'year3'
      : inspectPhase;

  const sceneProgress =
    runState === 'running'
      ? Math.min(1, elapsedSec / TOTAL_RUN_SEC)
      : inspectPhase === 'nominal'
        ? 0.33
        : inspectPhase === 'shock'
          ? 0.58
          : 0.98;

  const shockIncidents = useMemo(
    () => (result.surpriseIncidents || []).filter((x) => x.phase === 'shock'),
    [result.surpriseIncidents]
  );
  const year3Incidents = useMemo(
    () => (result.surpriseIncidents || []).filter((x) => x.phase === 'year3'),
    [result.surpriseIncidents]
  );

  // Kích hoạt viền chớp đỏ báo động khi có bể nổ / sự cố sốc tải
  const isRedAlertNow =
    !activeDecision &&
    activeSimPhase === 'shock' &&
    (shockIncidents.length > 0 || !result.shockEvaluation?.passed);

  // Kích hoạt Pháo hoa 3D khi Đạt chuẩn (từ giây 12.5 lúc chạy hoặc khi xem lại 3D Trạm)
  const celebrateFireworks =
    result.passed && ((runState === 'running' && elapsedSec >= 12.5) || (runState === 'results' && resultsTab === 'plant3d'));

  const liveStream = useMemo(() => {
    const liquidMods = result.moduleResults.filter((m) => m.moduleType !== 'SLUDGE');
    if (activeSimPhase === 'shock') return result.shockEvaluation?.finalEffluent || result.finalEffluent;
    if (activeSimPhase === 'year3' || runState === 'results') return result.finalEffluent;
    if (liquidMods.length === 0) return level.influent;
    const waveIdx = Math.floor((Math.min(elapsedSec, 4.99) / 5.0) * (liquidMods.length + 1));
    if (waveIdx <= 0) return { ...level.influent, residualCl2MgL: 0 };
    const mod = liquidMods[Math.min(waveIdx - 1, liquidMods.length - 1)];
    return { ...mod.effluentStream, residualCl2MgL: mod.effluentStream.cl2ResidualMgL ?? 0 };
  }, [activeSimPhase, runState, elapsedSec, result, level.influent]);

  const coreLiveMetrics = [
    { key: 'cod', label: 'COD', val: liveStream.cod, lim: level.limits.cod, unit: 'mg/L' },
    { key: 'tss', label: 'TSS', val: liveStream.tss, lim: level.limits.tss, unit: 'mg/L' },
    { key: 'residualCl2MgL', label: 'Clo dư', val: liveStream.residualCl2MgL ?? 0, lim: level.limits.residualCl2Max ?? 1.0, unit: 'mg/L' },
    { key: 'capex', label: 'Vốn xây', val: result.totalCapexVnd, lim: result.maxCapexVnd, isMoney: true },
  ];

  // Thẻ trạng thái 100% tiếng Việt tối đa 5–8 từ
  const statusChips = useMemo(() => {
    const chips = [];
    if (result.overBudget) {
      chips.push({ tone: 'bad', text: `💸 Vốn xây ${formatBillion(result.totalCapexVnd)} > ${formatBillion(result.maxCapexVnd)}` });
    } else {
      chips.push({ tone: 'ok', text: `✅ Vốn xây: ${formatBillion(result.totalCapexVnd)} / ${formatBillion(result.maxCapexVnd)}` });
    }

    const failedQ = result.qcvn.failedChecks[0] || result.shockEvaluation?.qcvn?.failedChecks?.[0];
    if (failedQ) {
      chips.push({
        tone: 'bad',
        text: `⚠️ ${failedQ.label} ${typeof failedQ.value === 'number' ? failedQ.value.toLocaleString('vi-VN') : failedQ.value} > ${typeof failedQ.limit === 'number' ? failedQ.limit.toLocaleString('vi-VN') : failedQ.limit}`,
      });
    } else {
      chips.push({ tone: 'ok', text: `💧 Nước xả: Đạt ${result.qcvn.passedCount}/${result.qcvn.totalCount}` });
    }

    if (result.shockEvaluation?.passed) {
      chips.push({ tone: 'ok', text: `⚡ Cú sốc tải: Vượt qua an toàn` });
    } else {
      const inc = shockIncidents[0];
      chips.push({ tone: 'bad', text: `💥 Cú sốc tải: ${inc ? getModuleNameVi(inc.moduleType) + ' bị nổ!' : 'Vượt chuẩn xả'}` });
    }

    if (year3Incidents.length > 0) {
      chips.push({ tone: 'warn', text: `🧱 Năm 3: ${year3Incidents.length} bể bị ăn mòn` });
    } else {
      chips.push({ tone: 'ok', text: `🛡️ Vật liệu bền tốt 3 năm` });
    }
    return chips;
  }, [result, shockIncidents, year3Incidents]);

  const handleFixModule = (moduleType, explicitIdx = null) => {
    if (typeof explicitIdx === 'number' && explicitIdx >= 0 && explicitIdx < placedModules.length) {
      onJumpToModule?.(explicitIdx, moduleType);
      return;
    }
    const idx = placedModules.findIndex((m) => m.moduleType === moduleType);
    onJumpToModule?.(idx, moduleType);
  };

  const progressPct = Math.min(100, Math.round((elapsedSec / TOTAL_RUN_SEC) * 100));
  const show3DStage = runState === 'running' || resultsTab === 'plant3d';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-1 sm:p-4">
      <div className="relative cad-panel rounded-2xl w-full max-w-[98vw] xl:max-w-[1520px] h-[98dvh] sm:h-[94vh] flex flex-col overflow-hidden border border-sky-400/45 shadow-[0_24px_90px_-20px_rgba(0,0,0,0.95)]">
        {/* Viền màn hình chớp đỏ báo động cực gắt khi bể nổ/vỡ */}
        {isRedAlertNow && <div className="absolute inset-0 z-40 pointer-events-none red-alert-vignette rounded-2xl" />}

        {/* ================= HEADER SIÊU GỌN ================= */}
        <div className="shrink-0 bg-[#081224] border-b border-slate-800 px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className="font-tech text-[10px] font-bold px-2 py-0.5 rounded border shrink-0"
              style={{
                color: level.themeAccent,
                borderColor: `${level.themeAccent}55`,
                backgroundColor: `${level.themeAccent}18`,
              }}
            >
              Màn {level.order}
            </span>
            <h3 className="text-sm sm:text-base font-bold text-white truncate">{level.nameVi}</h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {runState === 'results' && (
              <div className="flex items-center bg-slate-950/90 border border-slate-700 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => setResultsTab('report')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                    resultsTab === 'report' ? 'bg-sky-500/25 text-sky-100 border border-sky-400/60' : 'text-slate-400 border border-transparent'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Kết quả</span>
                </button>
                <button
                  type="button"
                  onClick={() => setResultsTab('plant3d')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                    resultsTab === 'plant3d' ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/60' : 'text-slate-400 border border-transparent'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>3D Trạm</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              aria-label="Âm thanh"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-sky-400" />}
            </button>

            {runState === 'running' && (
              <button
                type="button"
                onClick={handleSkip}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/60 text-sky-100 cursor-pointer"
              >
                <FastForward className="h-3.5 w-3.5" />
                <span>Xem luôn</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ================= BODY ================= */}
        {show3DStage ? (
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5 p-2.5 sm:p-4 overflow-y-auto lg:overflow-hidden">
            {/* KHUNG 3D TOÀN TRẠM */}
            <div className="relative lg:col-span-8 flex flex-col gap-2 min-h-0">
              <div className="relative h-[48vh] min-h-[270px] sm:h-[54vh] lg:h-full lg:flex-1 rounded-2xl border border-sky-400/35 overflow-hidden bg-[#162233]">
                <FullPlantScene3D
                  levelId={level.id}
                  stageResults={result.stageResults}
                  influentColorHex={result.influentVisuals.waterColorHex}
                  effluentColorHex={result.effluentVisuals.waterColorHex}
                  shockEffluentColorHex={result.shockEvaluation?.effluentVisuals?.waterColorHex || result.effluentVisuals.waterColorHex}
                  qcvnPassed={result.qcvn?.allPassed}
                  shockQcvnPassed={result.shockEvaluation?.qcvn?.allPassed ?? result.shockEvaluation?.passed}
                  progress={sceneProgress}
                  phase={activeSimPhase}
                  celebrate={celebrateFireworks}
                />

                {/* Banner báo động gắt khi bể nổ ở pha Sốc tải */}
                {isRedAlertNow && (
                  <div className="absolute top-10 sm:top-3 right-2.5 z-10 pointer-events-none flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/95 border-2 border-yellow-300 text-white text-xs font-extrabold shadow-[0_0_24px_rgba(239,68,68,0.9)] animate-bounce">
                    <Flame className="h-4 w-4 text-yellow-200 shrink-0" />
                    <span>💥 CẢNH BÁO SỰ CỐ!</span>
                  </div>
                )}

                {/* Banner Pháo hoa Chiến thắng khi đạt QCVN ở cuối 15s */}
                {celebrateFireworks && !activeDecision && (
                  <div className="absolute top-10 sm:top-3 right-2.5 z-10 pointer-events-none flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/95 border-2 border-amber-300 text-white text-xs font-extrabold shadow-[0_0_24px_rgba(16,185,129,0.9)]">
                    <Sparkles className="h-4 w-4 text-amber-200 shrink-0" />
                    <span>🎆 ĐẠT CHUẨN {result.stars}★!</span>
                  </div>
                )}

                {/* POPUP CÂU HỎI QUYẾT ĐỊNH TƯƠNG TÁC (GIÂY 4 & GIÂY 8) */}
                {activeDecision && (
                  <div className="absolute inset-0 z-30 bg-slate-950/78 backdrop-blur-sm flex items-center justify-center p-3">
                    <div className="w-full max-w-md rounded-2xl bg-[#0a1528] border-2 border-amber-400/85 shadow-[0_0_40px_-8px_rgba(251,191,36,0.75)] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-tech text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                          {activeDecision.icon === 'zap' ? <Zap className="h-3 w-3" /> : <Gauge className="h-3 w-3" />}
                          {activeDecision.badge}
                        </span>
                        <span className="font-tech text-[10px] text-rose-300 animate-pulse">⏸ CHỌN NGAY</span>
                      </div>

                      <h4 className="text-sm sm:text-base font-bold text-white leading-snug">{activeDecision.titleVi}</h4>

                      <div className="grid grid-cols-1 gap-2">
                        <button
                          type="button"
                          onClick={() => handlePickDecision(activeDecision.id, 'A')}
                          className="w-full min-h-[60px] text-left rounded-xl p-3 bg-amber-500/15 hover:bg-amber-500/25 active:scale-[0.99] border border-amber-400/75 transition-all cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-bold text-amber-100">A. {activeDecision.optionA.labelVi}</span>
                            <span className="font-tech text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-400/40 shrink-0">
                              {activeDecision.optionA.costTagVi}
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-200/90 mt-1">{activeDecision.optionA.effectTagVi}</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePickDecision(activeDecision.id, 'B')}
                          className="w-full min-h-[60px] text-left rounded-xl p-3 bg-sky-500/12 hover:bg-sky-500/22 active:scale-[0.99] border border-sky-400/65 transition-all cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-bold text-sky-100">B. {activeDecision.optionB.labelVi}</span>
                            <span className="font-tech text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 shrink-0">
                              {activeDecision.optionB.costTagVi}
                            </span>
                          </div>
                          <div className="text-[11px] text-sky-200/90 mt-1">{activeDecision.optionB.effectTagVi}</div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* PHẦN DƯỚI (MOBILE) / CỘT PHẢI (DESKTOP) */}
            <div className="lg:col-span-4 flex flex-col gap-2 min-h-0">
              {/* Thanh tiến trình 3 pha */}
              <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-2.5 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-1.5 font-tech text-[10px]">
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'nominal', label: '💧 Bình thường' },
                      { id: 'shock', label: '⚡ Sốc tải' },
                      { id: 'year3', label: '⏩ 3 Năm' },
                    ].map((ph) => {
                      const active = activeSimPhase === ph.id;
                      const clickable = runState === 'results';
                      return (
                        <button
                          key={ph.id}
                          type="button"
                          disabled={!clickable}
                          onClick={() => clickable && setInspectPhase(ph.id)}
                          className={`px-2 py-1 rounded-lg border font-bold ${
                            active
                              ? ph.id === 'shock'
                                ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                                : ph.id === 'year3'
                                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                  : 'bg-sky-500/25 border-sky-400 text-sky-100'
                              : 'bg-slate-900/70 border-slate-800 text-slate-400'
                          } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          {ph.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="inline-flex items-center gap-1 text-sky-300 font-bold tabular-nums">
                    <Clock className="h-3 w-3" />
                    {elapsedSec.toFixed(1)}s
                  </span>
                </div>

                <div className="relative h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      activeSimPhase === 'shock'
                        ? 'bg-gradient-to-r from-sky-500 via-rose-500 to-orange-400'
                        : activeSimPhase === 'year3'
                          ? 'bg-gradient-to-r from-sky-500 via-rose-500 to-amber-400'
                          : 'bg-gradient-to-r from-sky-500 to-cyan-400'
                    }`}
                    style={{ width: `${runState === 'running' ? progressPct : sceneProgress * 100}%` }}
                  />
                  <div className="absolute inset-y-0 left-[26.6%] w-0.5 bg-amber-300" />
                  <div className="absolute inset-y-0 left-[53.3%] w-0.5 bg-amber-300" />
                </div>
              </div>

              {/* 4 Chỉ tiêu chính (COD, TSS, Clo dư, Vốn xây) */}
              <div className="grid grid-cols-2 gap-1.5 font-tech shrink-0">
                {coreLiveMetrics.map((m) => {
                  const ok = m.val <= m.lim;
                  const valTxt = m.isMoney
                    ? formatBillion(m.val)
                    : m.key === 'residualCl2MgL'
                      ? Number(m.val).toFixed(2)
                      : Math.round(m.val);
                  const limTxt = m.isMoney ? `≤${formatBillion(m.lim)}` : `≤${m.lim}`;
                  return (
                    <div
                      key={m.key}
                      className={`rounded-xl px-2.5 py-1.5 border ${
                        ok ? 'bg-emerald-950/30 border-emerald-500/35' : 'bg-rose-950/55 border-rose-500/65'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <span className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                          {m.label}
                        </span>
                        <span className="text-[9px] text-slate-500">{limTxt}</span>
                      </div>
                      <div className={`text-sm sm:text-base font-bold tabular-nums ${ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {valTxt} {!m.isMoney && <span className="text-[10px] font-normal text-slate-400">{m.unit}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quyết định đã chọn & Trạng thái 1 dòng */}
              <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-2 space-y-1.5 flex-1 overflow-y-auto">
                {levelDecisions.map((d) => {
                  const picked = decisionChoices[d.id];
                  const opt = picked === 'A' ? d.optionA : picked === 'B' ? d.optionB : null;
                  return (
                    <div
                      key={d.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 border text-[11px] ${
                        picked === 'A'
                          ? 'bg-amber-950/40 border-amber-500/45 text-amber-100'
                          : picked === 'B'
                            ? 'bg-sky-950/35 border-sky-500/40 text-sky-100'
                            : 'bg-slate-900/60 border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="truncate font-medium">
                        {picked ? `${picked === 'A' ? '🛠️' : '🎯'} ${opt.labelVi}` : `⏳ ${d.badge}`}
                      </span>
                      {opt && <span className="font-tech text-[10px] shrink-0 font-bold">{opt.costTagVi}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* ================= BẢNG KẾT QUẢ 100% TIẾNG VIỆT ================= */
          <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3.5">
            {/* Banner Đạt / Rớt + Sao + 4 Thẻ Icon */}
            <div
              className={`rounded-2xl p-3.5 sm:p-4 border space-y-3 ${
                result.passed
                  ? 'bg-gradient-to-r from-emerald-950/60 to-cyan-950/40 border-emerald-400/60'
                  : 'bg-gradient-to-r from-rose-950/65 to-slate-950/80 border-rose-500/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  {result.passed ? (
                    <Award className="h-6 w-6 text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-6 w-6 text-rose-400 shrink-0" />
                  )}
                  <span className={`text-sm sm:text-base font-extrabold ${result.passed ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {result.passed
                      ? '🎆 CHÚC MỪNG! ĐẠT CHUẨN QCVN'
                      : result.overBudget
                        ? '💸 RỚT — VƯỢT TRẦN VỐN XÂY'
                        : !result.shockEvaluation?.passed
                          ? '💥 RỚT — BỂ NỔ KHI SỐC TẢI'
                          : '⚠️ RỚT — NƯỚC XẢ CHƯA ĐẠT'}
                  </span>
                  <StarBadgeRow stars={result.stars} />
                </div>

                {/* Màu nước Vào -> Ra */}
                <div className="flex items-center gap-2 bg-slate-950/75 border border-slate-800 rounded-xl px-3 py-1.5">
                  <span className="h-6 w-6 rounded-full border border-white/25" style={{ backgroundColor: result.influentVisuals.waterColorHex }} />
                  <ArrowRight className="h-3.5 w-3.5 text-sky-400" />
                  <span className="h-6 w-6 rounded-full border border-white/30" style={{ backgroundColor: result.effluentVisuals.waterColorHex }} />
                  <span className="font-tech text-[11px] font-bold text-emerald-300">Trong {result.effluentVisuals.clarityPct}%</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {statusChips.map((ch, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl px-3 py-2 border text-xs font-semibold truncate ${
                      ch.tone === 'bad'
                        ? 'bg-rose-950/60 border-rose-500/55 text-rose-100'
                        : ch.tone === 'warn'
                          ? 'bg-amber-950/45 border-amber-500/45 text-amber-100'
                          : 'bg-slate-950/65 border-emerald-500/35 text-emerald-200'
                    }`}
                  >
                    {ch.text}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {/* Lưới chỉ tiêu QCVN siêu gọn */}
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-sky-300">Chỉ tiêu nước xả QCVN</span>
                  <span className={result.qcvn.allPassed && result.shockEvaluation?.passed ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                    {result.qcvn.passedCount}/{result.qcvn.totalCount} Đạt
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 font-tech">
                  {result.qcvn.checks.map((c) => {
                    const shockC = result.shockEvaluation?.qcvn?.checks?.find((s) => s.key === c.key);
                    const fail = !c.passed || (shockC && !shockC.passed);
                    const worstVal = shockC && !shockC.passed ? shockC.value : c.value;
                    return (
                      <div
                        key={c.key}
                        className={`rounded-lg px-2 py-1.5 border ${
                          fail
                            ? 'bg-rose-950/65 border-rose-500/75 shadow-[0_0_12px_-4px_rgba(244,63,94,0.7)]'
                            : 'bg-slate-900/75 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px]">
                          <span className={fail ? 'text-rose-200 font-bold' : 'text-slate-400'}>{c.label}</span>
                          <span className={`h-2 w-2 rounded-full ${fail ? 'bg-rose-500' : 'bg-emerald-400'}`} />
                        </div>
                        <div className={`text-sm font-bold tabular-nums mt-0.5 ${fail ? 'text-rose-200' : 'text-slate-100'}`}>
                          {typeof worstVal === 'number' ? worstVal.toLocaleString('vi-VN') : worstVal}
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {typeof c.limit === 'number' ? `≤ ${c.limit.toLocaleString('vi-VN')}` : c.limit}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tài chính 100% tiếng Việt */}
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-2.5 font-tech">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5" /> Chi phí 3 năm
                  </span>
                  <span className="text-slate-400 text-[11px]">
                    Đất: {result.totalFootprintM2}/{result.maxLandAreaM2}m²
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className={`rounded-lg p-2 border ${result.overBudget ? 'bg-rose-950/55 border-rose-500/65' : 'bg-slate-900/80 border-slate-800'}`}>
                    <div className="text-[10px] text-slate-400">Vốn xây</div>
                    <div className={`text-sm font-bold ${result.overBudget ? 'text-rose-300' : 'text-white'}`}>
                      {formatBillion(result.totalCapexVnd)}
                    </div>
                    <div className="text-[9px] text-slate-500">≤ {formatBillion(result.maxCapexVnd)}</div>
                  </div>
                  <div className="rounded-lg p-2 border bg-slate-900/80 border-slate-800">
                    <div className="text-[10px] text-slate-400">Vận hành 3 năm</div>
                    <div className="text-sm font-bold text-sky-300">{formatBillion(result.annualOpexTotalVnd * 3)}</div>
                    <div className="text-[9px] text-slate-500">{formatMillion(result.annualOpexTotalVnd)}/năm</div>
                  </div>
                  <div className="rounded-lg p-2 border bg-slate-900/80 border-slate-800">
                    <div className="text-[10px] text-slate-400">Phạt xử lý</div>
                    <div
                      className={`text-sm font-bold ${
                        (result.decisionImpact?.decisionPenaltyCapexVnd || 0) + (result.decisionImpact?.decisionPenaltyOpex3YrVnd || 0) > 0
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      +
                      {formatBillion(
                        (result.decisionImpact?.decisionPenaltyCapexVnd || 0) +
                          (result.decisionImpact?.decisionPenaltyOpex3YrVnd || 0)
                      )}
                    </div>
                    <div className="text-[9px] text-slate-500">
                      An toàn +{Math.round((result.decisionImpact?.stressSurvivalBonus || 0) * 100)}%
                    </div>
                  </div>
                  <div className="rounded-lg p-2 border bg-amber-500/12 border-amber-400/45">
                    <div className="text-[10px] text-amber-200">Tổng 3 năm</div>
                    <div className="text-sm font-extrabold text-amber-300">{formatBillion(result.totalTco3YearsVnd)}</div>
                    <div className="text-[9px] text-amber-200/80">3★ ≤ {formatBillion(level.tcoBenchmarks.threeStarMax)}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Danh sách lỗi ngắn 1 dòng + Nút Sửa nhanh */}
            {(result.bottlenecks.length > 0 || (result.surpriseIncidents || []).length > 0) && (
              <div className="rounded-xl bg-slate-950/80 border border-rose-500/35 p-3 space-y-2">
                <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Cần sửa ngay
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {[
                    ...(result.surpriseIncidents || []).slice(0, 3).map((inc) => ({
                      key: `inc-${inc.phase}-${inc.moduleType}-${inc.titleVi}`,
                      moduleType: inc.moduleType,
                      idx: inc.moduleIndex,
                      text: shortenAlertVi(inc.titleVi),
                      bad: inc.phase === 'shock',
                    })),
                    ...result.bottlenecks.slice(0, 3).map((b, i) => ({
                      key: `bn-${b.moduleType}-${i}`,
                      moduleType: b.moduleType,
                      idx: null,
                      text: shortenAlertVi(b.messageVi),
                      bad: b.severity === 'critical',
                    })),
                  ]
                    .slice(0, 4)
                    .map((item) => (
                      <div
                        key={item.key}
                        className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 ${
                          item.bad ? 'bg-rose-950/45 border-rose-500/45 text-rose-100' : 'bg-amber-950/30 border-amber-500/40 text-amber-100'
                        }`}
                      >
                        <div className="text-xs font-medium truncate">
                          <span className="font-bold px-1.5 py-0.5 rounded bg-slate-950/80 text-sky-300 mr-1.5">
                            {getModuleNameVi(item.moduleType)}
                          </span>
                          {item.text}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleFixModule(item.moduleType, item.idx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/60 text-sky-100 shrink-0 cursor-pointer"
                        >
                          <Wrench className="h-3 w-3" /> Sửa
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= FOOTER ================= */}
        <div className="shrink-0 bg-[#081224] border-t border-slate-800 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
          >
            <Wrench className="h-3.5 w-3.5" /> Chỉnh lại bể
          </button>

          <div className="flex items-center gap-2">
            {runState === 'results' && (
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-sky-400/40 text-sky-200 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Chạy lại
              </button>
            )}
            {runState === 'results' && result.passed && hasNextLevel && (
              <button
                type="button"
                onClick={onNextLevel}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 cursor-pointer"
              >
                <span>Màn tiếp theo</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
