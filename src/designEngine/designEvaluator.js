/**
 * WWTP Design 3D — Academic Edition (v5.0)
 * Core Engineering Design Evaluator, 3D Water Visual Color Engine,
 * Hydraulic & Biological Process Simulator, Land Footprint & TCO Calculator,
 * and Acceptance Run Drama Timeline Generator.
 */

import { evaluateMaterialSuitability } from './materials.js';
import { getLevelById } from './levels.js';
import { calculateModuleFootprintM2, getModuleSpec } from './modules.js';

const LAND_OVERRUN_RATE_VND_PER_M2 = 5_500_000; // 5.5 triệu VND/m² thuê/mở rộng đất KCN (~$215/m²)
const ELECTRICITY_VND_PER_KWH = 2_400;
const DAYS_PER_YEAR = 365;

// ---------------------------------------------------------------------------
// Numeric & Color Helpers
// ---------------------------------------------------------------------------
function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function safePositive(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function round1(val) {
  return Math.round(safePositive(val, 0) * 10) / 10;
}

function round2(val) {
  return Math.round(safePositive(val, 0) * 100) / 100;
}

function hexToRgb(hex) {
  const clean = String(hex || '#38bdf8').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r, g, b) {
  const toHex = (c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgb(rgbA, rgbB, weightB) {
  const w = clamp(weightB, 0, 1);
  return [
    rgbA[0] * (1 - w) + rgbB[0] * w,
    rgbA[1] * (1 - w) + rgbB[1] * w,
    rgbA[2] * (1 - w) + rgbB[2] * w,
  ];
}

// ---------------------------------------------------------------------------
// 3D Water Color & Turbidity Visual Engine
// ---------------------------------------------------------------------------
/**
 * Compute realistic water color hex, turbidity (0..1), and clarity (%) for Three.js rendering.
 * Transitions smoothly from deep purple dye / golden oil / muddy brown / septic black -> crystal cyan (#38bdf8).
 */
export function computeWaterVisuals(stream = {}, microbiologyState = null, fogCarryover = 0) {
  const tss = safePositive(stream.tss, 0);
  const color = safePositive(stream.color, 0);
  const fog = safePositive(stream.fog, 0);
  const cod = safePositive(stream.cod, 0);
  const isDead =
    microbiologyState === 'shock_dead' ||
    microbiologyState === 'septic_black_dead' ||
    Boolean(stream.isSepticDead);

  const cleanCyan = hexToRgb('#38bdf8');
  const mudBrown = hexToRgb('#735f4a');
  const oilAmber = hexToRgb('#c2872b');
  const septicBlack = hexToRgb('#1b241e');
  const tintBase = hexToRgb(stream.tintHex || (color > 300 ? '#4c1d95' : '#6c5a49'));

  // Weighted pollutant optical factors
  const tssFactor = clamp((tss - 10) / 420, 0, 1);
  const colorFactor = clamp((color - 28) / 520, 0, 1);
  const oilFactor = clamp(Math.max(fogCarryover, (fog - 12) / 220), 0, 1);
  const organicFactor = clamp((cod - 50) / 2200, 0, 0.85);

  let rgb = [...cleanCyan];
  // 1) Suspended solids add muddy turbidity
  rgb = mixRgb(rgb, mudBrown, tssFactor * 0.72 + organicFactor * 0.22);
  // 2) Characteristic wastewater dye / color (purple textile, amber brewery, etc.)
  rgb = mixRgb(rgb, tintBase, colorFactor * 0.88);
  // 3) Free oil & grease sheen shifts water golden-brown
  rgb = mixRgb(rgb, oilAmber, oilFactor * 0.62);
  // 4) Septic / dead biomass turns water dark anoxic charcoal-green
  if (isDead) {
    rgb = mixRgb(rgb, septicBlack, 0.74);
  } else if (microbiologyState === 'bulking_filamentous') {
    rgb = mixRgb(rgb, hexToRgb('#8a7250'), 0.35);
  }

  const turbidity = clamp(
    0.04 +
      tssFactor * 0.56 +
      colorFactor * 0.36 +
      oilFactor * 0.22 +
      (isDead ? 0.32 : 0),
    0.03,
    0.98
  );
  const clarityPct = Math.round(clamp((1 - turbidity) * 100, 2, 98));

  return {
    waterColorHex: rgbToHex(rgb[0], rgb[1], rgb[2]),
    turbidity: round2(turbidity),
    clarityPct,
  };
}

// ---------------------------------------------------------------------------
// Stream Initialization Helper
// ---------------------------------------------------------------------------
export function createInitialStream(levelConfig) {
  const inf = levelConfig.influent;
  return {
    Q: safePositive(inf.Q, 150),
    Kh: safePositive(inf.Kh, 1.4),
    cod: safePositive(inf.cod, 450),
    bod5: safePositive(inf.bod5, 250),
    tss: safePositive(inf.tss, 250),
    fog: safePositive(inf.fog, 40),
    tn: safePositive(inf.tn, 45),
    nh4: safePositive(inf.nh4, 30),
    color: safePositive(inf.color, 80),
    pH: clamp(inf.pH, 1, 14),
    salinity: safePositive(inf.salinity, 0),
    coliform: safePositive(inf.coliform, 1_000_000),
    tintHex: levelConfig.influentColorHex || '#7c6a53',
    // Process state metadata propagated downstream
    shockLoadFactor: 1.0,
    debrisCarryoverFactor: 0,
    upstreamChlorineShock: false,
    cl2ResidualMgL: 0,
    hasScreened: false,
    scrGapMm: null,
    preAerated: false,
    hasNfPreTreatment: false,
    hasRoPreTreatment: false,
    hasAnoxicBeforeAero: false,
    anoxicDesign: null,
    aeroVisited: false,
    needsClarifier: false,
    clarifiedAfterAero: false,
    mlssCarryoverMgL: 0,
    pinFlocTssPenalty: 0,
    pinFlocOverAeration: false,
    isShockPhase: false,
    shockUnbuffered: false,
    svi: 110,
    microbiologyState: null,
    isSepticDead: false,
    sludgeLoadKgDay: 0,
    chemSludgeKgDay: 0,
    bioSludgeKgDay: 0,
    biogasNm3Day: 0,
    recalcitrantDye: levelConfig?.id === 'L4_TEXTILE',
    fentonTreated: false,
    upstreamH2o2Shock: false,
    h2o2ResidualMgL: 0,
  };
}

function hasUtilityLink(collection, moduleType) {
  if (!collection) return false;
  if (collection instanceof Set) return collection.has(moduleType);
  if (Array.isArray(collection)) return collection.includes(moduleType);
  return false;
}

// ---------------------------------------------------------------------------
// Single Module Design Validation & Process Simulation
// ---------------------------------------------------------------------------
export function validateModuleDesign(moduleType, rawParams = {}, incomingStream, levelConfig, utilityLinks = null) {
  const spec = getModuleSpec(moduleType);
  if (!spec) {
    throw new Error(`Unknown moduleType: ${moduleType}`);
  }

  const params = { ...spec.defaultParams, ...rawParams };
  const stream = { ...(incomingStream || createInitialStream(levelConfig)) };
  const Q = safePositive(stream.Q, levelConfig?.influent?.Q || 150);
  const Kh = safePositive(stream.Kh, levelConfig?.influent?.Kh || 1.4);
  const qM3h = Q / 24;
  const materialId = params.materialId || spec.defaultMaterialId;

  const blockReasons = [];
  const warnings = [];
  const downstreamImpacts = [];
  const calculatedMetrics = {};

  let capexBaseVnd = 0;
  let annualOpexOperationalVnd = 0;
  let mentorNote = '';

  // Visual effect state defaults
  let isOverflowing = false;
  let overflowIntensity = 0;
  let waterLevelRatio = 0.72;
  let waterQualityState = 'normal';
  let foamIntensity = 0.05;
  let sludgeCarryover = 0;
  let sandDeposition = false;
  let clogRisk = 0.05;
  let equipmentBroken = false;
  let sfxCue = 'water_flow_steady';

  // Material environment seen by this module
  const effectiveEnvPh =
    moduleType === 'FENTON'
      ? Math.min(stream.pH, clamp(params.phTarget ?? 3.2, 2.5, 5.0))
      : stream.pH;
  const waterEnv = {
    pH: effectiveEnvPh,
    salinity: stream.salinity,
    fog: stream.fog,
    cod: stream.cod,
    cl2DoseMgL: moduleType === 'DISINF' ? safePositive(params.cl2DoseMgL, 4) : stream.cl2ResidualMgL,
    hasH2S: moduleType === 'UASB' || (moduleType === 'EQ' && stream.cod >= 1800),
    concentratedCl2: moduleType === 'DISINF' && safePositive(params.cl2DoseMgL, 4) >= 6,
  };

  // Evaluate material first (may refine pH/env inside specific modules like PHYS/DISINF)
  const materialEval = evaluateMaterialSuitability(materialId, moduleType, waterEnv);

  // Outgoing stream (mutated below per module physics)
  const out = { ...stream };

  // Extra debris maintenance surcharge propagated from coarse/missing screen
  const debrisPenaltyVnd =
    stream.debrisCarryoverFactor > 0 && moduleType !== 'SCR' && moduleType !== 'SLUDGE'
      ? Math.round((32_000_000 + 85_000 * Q) * stream.debrisCarryoverFactor)
      : 0;

  if (debrisPenaltyVnd > 0) {
    annualOpexOperationalVnd += debrisPenaltyVnd;
    downstreamImpacts.push(
      `Rác thô lọt từ tuyến trước gây kẹt bơm/cánh khuấy (+${Math.round(debrisPenaltyVnd / 1e6)} tr/năm OPEX bảo trì).`
    );
  }

  // =========================================================================
  // MODULE PHYSICS
  // =========================================================================
  switch (moduleType) {
    case 'SCR': {
      const gapMm = clamp(params.gapMm, 5, 50);
      const channelWidthM = clamp(params.channelWidthM, 0.15, 1.5);
      const isMech = params.operationMode === 'mechanical';

      // Peak hourly wet-well pump surge hydraulics (scales linearly with Q * Kh)
      const qPeakM3s = (Q * Kh) / 86400;
      const surgeFactor = 3.0;
      const qDesignM3s = qPeakM3s * surgeFactor;
      const hDepthM = 0.05 + 0.00008 * Q; // shallow fine-screen channel depth (0.06–0.13 m)
      const barWidthMm = 10;
      const openRatio = gapMm / (gapMm + barWidthMm);
      const velocityMs = qDesignM3s / (channelWidthM * hDepthM * openRatio);

      calculatedMetrics.qPeakM3h = round2((Q * Kh) / 24);
      calculatedMetrics.channelDepthM = round2(hDepthM);
      calculatedMetrics.openRatio = round2(openRatio);
      calculatedMetrics.velocityMs = round2(velocityMs);
      calculatedMetrics.gapMm = gapMm;

      out.hasScreened = true;
      out.scrGapMm = gapMm;

      if (velocityMs > 1.5) {
        blockReasons.push(
          `Vận tốc qua khe v = ${velocityMs.toFixed(2)} m/s > 1.5 m/s ở giờ cao điểm (Kh = ${Kh}) — rác bị đẩy trôi và nước tràn bờ mương!`
        );
        isOverflowing = true;
        overflowIntensity = clamp((velocityMs - 1.5) / 1.2 + 0.35, 0.45, 1.0);
        waterLevelRatio = 1.05;
        sfxCue = 'water_overflow_alarm';
      } else if (velocityMs < 0.3) {
        blockReasons.push(
          `Vận tốc qua khe v = ${velocityMs.toFixed(2)} m/s < 0.3 m/s — cát và bùn nặng lắng đọng gây tắc mương dẫn!`
        );
        sandDeposition = true;
        waterLevelRatio = 0.48;
        sfxCue = 'grit_clog_scrape';
      }

      if (!isMech && Q >= 400) {
        clogRisk = clamp(0.76 + (Q - 400) / 2500, 0.76, 0.96);
        warnings.push(
          `Trạm công suất lớn (Q = ${Q} m³/ngày) nhưng dùng cào rác thủ công — nguy cơ nghẹt rác giờ cao điểm rất cao và tốn nặng nhân công trực 3 ca.`
        );
        sfxCue = isOverflowing ? sfxCue : 'metal_clog_warning';
      } else {
        clogRisk = isMech ? 0.08 : 0.22;
      }

      if (gapMm > 20) {
        const debrisFactor = clamp((gapMm - 20) / 25, 0.25, 1.0);
        out.debrisCarryoverFactor = Math.max(out.debrisCarryoverFactor, debrisFactor);
        // Coarse gap misses fine trash & increases fibrous solids load downstream
        out.tss = round1(stream.tss * (1 + 0.06 * debrisFactor));
        warnings.push(
          `Khe hở thanh chắn ${gapMm} mm > 20 mm làm lọt rác sợi, nilon sang bể sau — tăng TSS và tăng chi phí sửa bơm/đĩa khí tuyến sau.`
        );
        downstreamImpacts.push(
          `Lọt rác thô qua khe ${gapMm} mm làm tăng TSS vào bể sau và phát sinh phạt OPEX bảo trì bơm/khuấy.`
        );
      } else {
        // Fine screen cleanly removes 8–14% coarse suspended solids
        const removePct = clamp(0.14 - (gapMm - 5) * 0.004, 0.08, 0.14);
        out.tss = round1(stream.tss * (1 - removePct));
        out.cod = round1(stream.cod * (1 - removePct * 0.25));
      }

      // Economics
      capexBaseVnd = isMech
        ? 210_000_000 + 75_000_000 * channelWidthM
        : 55_000_000 + 25_000_000 * channelWidthM;

      if (isMech) {
        annualOpexOperationalVnd += 26_000_000 + 18_000 * Q;
      } else if (Q >= 400) {
        annualOpexOperationalVnd += 175_000_000 + 195_000 * Q;
      } else {
        annualOpexOperationalVnd += 26_000_000 + 35_000 * Q;
      }

      mentorNote =
        blockReasons.length > 0
          ? 'Điều chỉnh bề rộng mương B hoặc khe hở để giữ vận tốc qua khe trong dải vàng 0.6–1.0 m/s.'
          : !isMech && Q >= 400
            ? 'Với Q ≥ 400 m³/ngày, đầu tư máy cào rác xích tự động sẽ hoàn vốn chỉ sau 1–1.5 năm nhờ cắt giảm nhân công.'
            : 'Song chắn rác đạt thủy lực chuẩn giờ cao điểm, bảo vệ tốt bơm chìm phía sau.';
      break;
    }

    case 'OIL': {
      const hrtMin = clamp(params.hrtMin, 5, 60);
      const isMech = params.operationMode === 'mechanical';
      const volM3 = qM3h * (hrtMin / 60);

      calculatedMetrics.hrtMin = hrtMin;
      calculatedMetrics.volumeM3 = round1(volM3);

      if (hrtMin < 10) {
        blockReasons.push(
          `Thời gian lưu bể tách dầu HRT = ${hrtMin} phút < 10 phút — không đủ thời gian để giọt dầu nổi lên tấm CPI!`
        );
        waterLevelRatio = 0.96;
        isOverflowing = true;
        overflowIntensity = 0.55;
        sfxCue = 'water_overflow_alarm';
      }

      let fogRem = clamp(0.55 + (hrtMin - 10) * 0.011, 0.52, 0.91);
      if (!isMech && (stream.fog >= 150 || Q >= 400)) {
        fogRem = Math.max(0.45, fogRem - 0.16);
        clogRisk = 0.68;
        warnings.push(
          'Vớt váng dầu thủ công ở lưu lượng/dầu mỡ cao khiến dầu tích tụ tràn sang bể sau và tốn nhiều nhân công.'
        );
      } else {
        clogRisk = isMech ? 0.1 : 0.25;
      }

      const removedFog = stream.fog * fogRem;
      out.fog = round1(Math.max(2, stream.fog - removedFog));
      out.tss = round1(stream.tss * 0.82);
      out.cod = round1(Math.max(20, stream.cod - removedFog * 1.4));
      out.bod5 = round1(Math.max(10, stream.bod5 - removedFog * 0.7));
      calculatedMetrics.fogRemovalPct = Math.round(fogRem * 100);

      capexBaseVnd = 115_000_000 + 9_800_000 * volM3 + (isMech ? 95_000_000 : 0);
      annualOpexOperationalVnd += isMech
        ? 30_000_000 + 28_000 * Q
        : stream.fog >= 150 || Q >= 400
          ? 145_000_000 + 110_000 * Q
          : 34_000_000 + 38_000 * Q;

      mentorNote =
        out.fog > 60
          ? 'Dầu mỡ ra khỏi bể CPI vẫn > 60 mg/L — nên tăng HRT lên 30–40 phút và bật Skimmer tự động.'
          : `Bể CPI loại bỏ ${Math.round(fogRem * 100)}% dầu mỡ (còn ${out.fog} mg/L), bảo vệ tốt đĩa khí Aerotank.`;
      break;
    }

    case 'AER_TOWER': {
      const towerHeightM = clamp(params.towerHeightM, 2.5, 6.0);
      const airToWaterRatio = clamp(params.airToWaterRatio, 15, 60);
      const fanMode = params.fanMode || 'top_blower';
      const missingAirPipe =
        fanMode === 'air_pipe' && Boolean(utilityLinks && !hasUtilityLink(utilityLinks.airConnectedTypes, 'AER_TOWER'));

      calculatedMetrics.towerHeightM = towerHeightM;
      calculatedMetrics.airToWaterRatio = airToWaterRatio;
      calculatedMetrics.fanMode = fanMode;

      let nh4StripEff = 0;
      if (missingAirPipe) {
        blockReasons.push('⚠️ Chưa nối ống khí từ Trạm Thổi khí (hoặc đổi sang Quạt hút đỉnh tháp)!');
        sfxCue = 'process_warning_beep';
      } else {
        // Stripping efficiency 30–50% free NH3 + H2S odor removal + pre-oxygenation
        const heightFactor = clamp((towerHeightM - 2.0) / 3.5, 0.45, 1.0);
        const ratioFactor = clamp((airToWaterRatio - 10) / 45, 0.45, 1.0);
        const phBoost = stream.pH >= 8.0 ? 1.12 : stream.pH >= 7.0 ? 1.0 : 0.88;
        nh4StripEff = clamp((0.28 + 0.22 * heightFactor * ratioFactor) * phBoost, 0.3, 0.5);

        const removedNh4 = stream.nh4 * nh4StripEff;
        out.nh4 = round1(Math.max(1, stream.nh4 - removedNh4));
        out.tn = round1(Math.max(out.nh4 + 2, stream.tn - removedNh4 * 0.92));
        out.cod = round1(Math.max(20, stream.cod * 0.95));
        out.bod5 = round1(Math.max(10, stream.bod5 * 0.96));
        out.fog = round1(Math.max(2, stream.fog * 0.9));
        out.preAerated = true;
        foamIntensity = stream.fog > 120 ? 0.24 : 0.1;
        sfxCue = 'air_bubble_steady';
      }

      calculatedMetrics.nh4RemovalPct = Math.round(nh4StripEff * 100);
      calculatedMetrics.doBoostMgL = missingAirPipe ? 0 : round1(clamp(3.2 + clamp((towerHeightM - 2.0) / 3.5, 0.45, 1.0) * 2.4, 3.0, 5.8));

      capexBaseVnd = 135_000_000 + 28_000_000 * towerHeightM + 140_000 * Q + (fanMode === 'top_blower' ? 38_000_000 : 0);
      const fanKw = Math.max(0.8, (qM3h * airToWaterRatio * 0.0011) * (fanMode === 'top_blower' ? 1.0 : 0.85));
      annualOpexOperationalVnd += fanKw * 24 * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 18_000_000;
      calculatedMetrics.powerKw = round2(fanKw);

      mentorNote = missingAirPipe
        ? 'Hãy vuốt nối ống khí từ Trạm Thổi khí sang Tháp làm thoáng hoặc chọn chế độ Quạt hút đỉnh tháp!'
        : `Tháp làm thoáng khử ${Math.round(nh4StripEff * 100)}% Amoni tự do & khí H₂S, giải nhiệt và nâng oxy sơ bộ giúp cụm sinh học chạy nhẹ hơn.`;
      break;
    }

    case 'EQ': {
      const hrtHours = clamp(params.hrtHours, 1, 12);
      const isAir = params.mixingType === 'air';
      const volM3 = qM3h * hrtHours;

      calculatedMetrics.hrtHours = hrtHours;
      calculatedMetrics.volumeM3 = round1(volM3);

      if (hrtHours < 2) {
        blockReasons.push(
          `HRT bể điều hòa = ${hrtHours} giờ < 2 giờ — bể quá nhỏ để cắt đỉnh giờ cao điểm (Kh = ${Kh}), gây tràn bể!`
        );
        isOverflowing = true;
        overflowIntensity = 0.7;
        waterLevelRatio = 1.04;
        sfxCue = 'water_overflow_alarm';
      } else if (hrtHours < 4) {
        out.shockLoadFactor = round2(1.0 + (4 - hrtHours) * 0.28);
        warnings.push(
          `HRT bể điều hòa = ${hrtHours} giờ < 4 giờ gây hệ số sốc tải ${out.shockLoadFactor}x cho cụm sinh học phía sau.`
        );
        downstreamImpacts.push(
          `Sốc tải lưu lượng & nồng độ (${out.shockLoadFactor}x) làm giảm ổn định vi sinh và tăng nguy cơ bùn nở sợi.`
        );
      } else {
        out.shockLoadFactor = 1.0;
      }

      if (isAir) {
        const missingEqAir = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.airConnectedTypes, 'EQ'));
        if (missingEqAir) {
          blockReasons.push('⚠️ Chưa nối ống khí từ Nhà thổi khí!');
          waterQualityState = 'septic_black_dead';
          out.shockLoadFactor = round2(Math.max(out.shockLoadFactor, 1.45));
          foamIntensity = 0.02;
          sfxCue = 'septic_failure_alarm';
        } else {
          // Mild pre-aeration strips H2S and slightly oxidizes readily degradable COD
          out.cod = round1(stream.cod * 0.96);
          out.bod5 = round1(stream.bod5 * 0.96);
          out.fog = round1(stream.fog * 0.92);
          foamIntensity = stream.fog > 100 ? 0.35 : 0.14;
          sfxCue = isOverflowing ? sfxCue : 'air_bubble_low';
        }
      } else {
        out.fog = round1(stream.fog * 0.95);
        foamIntensity = 0.06;
        sfxCue = isOverflowing ? sfxCue : 'mixer_hum';
      }

      capexBaseVnd = 105_000_000 + 7_200_000 * volM3 + (isAir ? 48_000_000 : 62_000_000);
      // Submersible mixers use ~40% less electricity than coarse-bubble air mixing
      const mixingKw = isAir ? Math.max(1.5, volM3 * 0.022) : Math.max(0.8, volM3 * 0.011);
      const powerVnd = mixingKw * 24 * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH;
      annualOpexOperationalVnd += powerVnd + 18_000_000;
      calculatedMetrics.mixingPowerKw = round2(mixingKw);

      mentorNote =
        hrtHours < 4
          ? 'Tăng HRT bể điều hòa lên 4–6 giờ để triệt tiêu sốc tải thủy lực và ổn định pH/COD đầu vào.'
          : isAir
            ? 'Sục khí thô giúp chống mùi H₂S tốt nhưng tốn điện hơn máy khuấy chìm; cân nhắc khuấy chìm nếu cần tiết kiệm OPEX.'
            : 'Bể điều hòa vận hành êm, cắt đỉnh giờ cao điểm hiệu quả với điện năng khuấy chìm tối ưu.';
      break;
    }

    case 'PHYS': {
      const missingChem = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.chemConnectedTypes, 'PHYS'));
      const pacDose = missingChem ? 0 : clamp(params.pacDoseMgL, 0, 250);
      const hrtMin = clamp(params.hrtMin, 10, 60);
      const autoNeutralize = !missingChem && params.neutralizeMode === 'auto_acid_base';
      const volM3 = qM3h * (hrtMin / 60);

      calculatedMetrics.hrtMin = hrtMin;
      calculatedMetrics.volumeM3 = round1(volM3);
      calculatedMetrics.pacDoseMgL = pacDose;

      if (missingChem) {
        blockReasons.push('⚠️ Chưa nối ống hóa chất!');
        sfxCue = 'process_warning_beep';
      }

      if (hrtMin < 15) {
        blockReasons.push(
          `HRT cụm hóa lý = ${hrtMin} phút < 15 phút — không đủ thời gian phản ứng trung hòa và tạo bông cặn!`
        );
        isOverflowing = true;
        overflowIntensity = 0.5;
      } else if (hrtMin < 20) {
        warnings.push('HRT cụm hóa lý < 20 phút làm bông cặn nhỏ, giảm hiệu suất keo tụ độ màu và TSS.');
      }

      // 1. Neutralization
      const rawPh = stream.pH;
      const phDelta = Math.abs(rawPh - 7.2);
      if (autoNeutralize) {
        out.pH = 7.2;
      } else {
        out.pH = rawPh;
        if (!missingChem && (rawPh < 6.0 || rawPh > 8.5)) {
          warnings.push(
            `Không bật trung hòa pH (pH hiện tại = ${rawPh.toFixed(1)}) — hiệu suất keo tụ PAC giảm mạnh và vi sinh tuyến sau sẽ bị sốc pH!`
          );
          downstreamImpacts.push(`pH cực đoan (${rawPh.toFixed(1)}) tiếp tục đi vào bể sinh học/UASB phía sau.`);
        }
      }

      // 2. Coagulation-flocculation efficiency depends on working pH and PAC dose
      const workingPh = out.pH;
      const phCoagFactor = workingPh >= 6.2 && workingPh <= 8.2 ? 1.0 : workingPh >= 5.5 && workingPh <= 9.0 ? 0.65 : 0.3;
      const hrtFactor = clamp((hrtMin - 10) / 25, 0.45, 1.0);
      const doseSaturation = pacDose > 0 ? 1 - Math.exp(-pacDose / 85) : 0;
      const effScale = phCoagFactor * hrtFactor * doseSaturation;

      const tssRem = clamp(0.78 * effScale, 0, 0.8);
      // On textile recalcitrant reactive dye (before Fenton), conventional coagulation maxes out at ~55% color removal
      const maxPhysColor = stream.recalcitrantDye && !stream.fentonTreated ? 0.55 : 0.78;
      const colorRem = clamp((stream.recalcitrantDye && !stream.fentonTreated ? 0.58 : 0.76) * effScale, 0, maxPhysColor);
      const codRem = clamp(0.52 * effScale, 0, 0.54);
      const bodRem = clamp(0.32 * effScale, 0, 0.35);
      const fogRem = clamp(0.65 * effScale, 0, 0.68);

      const removedTss = stream.tss * tssRem;
      const removedCod = stream.cod * codRem;

      out.tss = round1(Math.max(25, stream.tss - removedTss));
      out.color = round1(Math.max(20, stream.color * (1 - colorRem)));
      out.cod = round1(Math.max(40, stream.cod - removedCod));
      out.bod5 = round1(Math.max(20, stream.bod5 * (1 - bodRem)));
      out.fog = round1(Math.max(3, stream.fog * (1 - fogRem)));

      // 3. Chemical sludge mass generated (kg dry/day) & PAC Overdose Trap (> 180 mg/L)
      let chemSludgeKgDay = round1((Q * (removedTss + 0.55 * pacDose + 0.08 * removedCod)) / 1000);
      if (pacDose > 180) {
        const phDrop = round2(clamp(1.15 + ((pacDose - 180) / 70) * 1.35, 1.15, 2.5));
        out.pH = round2(clamp(out.pH - phDrop, 3.8, 12.0));
        chemSludgeKgDay = round1(chemSludgeKgDay * 1.6);
        calculatedMetrics.pacOverdose = true;
        warnings.push(
          `BẪY QUÁ LIỀU PAC (${pacDose} mg/L > 180 mg/L): Thủy phân axit của phèn làm tụt pH đầu ra xuống ${out.pH.toFixed(1)} và tăng 1.6× lượng bùn hóa lý (${chemSludgeKgDay} kg/ngày) dồn xuống nhánh SLUDGE!`
        );
        downstreamImpacts.push(
          `Quá liều PAC làm tụt pH còn ${out.pH.toFixed(1)} và đội gấp 1.6 lần tải bùn hóa lý sang cụm Xử lý bùn.`
        );
        sfxCue = 'process_warning_beep';
      }
      out.chemSludgeKgDay = round1(stream.chemSludgeKgDay + chemSludgeKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + chemSludgeKgDay);

      calculatedMetrics.chemSludgeKgDay = chemSludgeKgDay;
      calculatedMetrics.colorRemovalPct = Math.round(colorRem * 100);
      calculatedMetrics.tssRemovalPct = Math.round(tssRem * 100);

      // Economics
      capexBaseVnd = 165_000_000 + 9_500_000 * volM3 + (autoNeutralize ? 78_000_000 : 0);
      const pacCostYr = (Q * pacDose * 1e-6) * DAYS_PER_YEAR * 13_500_000; // 13.5M VND/ton PAC
      const neutCostYr = autoNeutralize ? Q * phDelta * 0.032 * DAYS_PER_YEAR * 11_500 : 0;
      const mixerCostYr = 28_000_000 + 20_000 * Q;
      annualOpexOperationalVnd += pacCostYr + neutCostYr + mixerCostYr;

      if (pacDose <= 180) sfxCue = 'chemical_dosing_mix';
      mentorNote =
        pacDose > 180
          ? `Giảm liều PAC xuống ≤ 180 mg/L (tối ưu 80–160 mg/L) để tránh tụt pH đầu ra và tránh tăng 1.6× lượng bùn hóa lý!`
          : !autoNeutralize && phDelta > 1.3
            ? 'Nước thải có pH lệch chuẩn mạnh — bắt buộc bật Trung hòa pH tự động để bảo vệ PAC và vi sinh phía sau.'
            : `Cụm hóa lý khử ${Math.round(colorRem * 100)}% màu, ${Math.round(tssRem * 100)}% TSS và sinh thêm ${chemSludgeKgDay} kg bùn hóa lý khô/ngày.`;
      break;
    }

    case 'FENTON': {
      const missingChem = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.chemConnectedTypes, 'FENTON'));
      const hrtMin = clamp(params.hrtMin, 20, 120);
      const h2o2DoseMgL = missingChem ? 0 : clamp(params.h2o2DoseMgL, 50, 400);
      const phTarget = clamp(params.phTarget, 2.5, 5.0);
      const volM3 = qM3h * (hrtMin / 60);

      calculatedMetrics.hrtMin = hrtMin;
      calculatedMetrics.h2o2DoseMgL = h2o2DoseMgL;
      calculatedMetrics.phTarget = phTarget;
      calculatedMetrics.volumeM3 = round1(volM3);

      let colorRem = 0;
      let codRem = 0;
      let tssRem = 0;
      let fentonSludgeKgDay = 0;

      if (missingChem) {
        blockReasons.push('⚠️ Chưa nối ống hóa chất!');
        out.pH = stream.pH;
        sfxCue = 'process_warning_beep';
      } else {
        if (hrtMin < 30) {
          blockReasons.push(
            `Thời gian phản ứng Fenton = ${hrtMin} phút < 30 phút — không đủ phá mạch màu thuốc nhuộm!`
          );
          isOverflowing = true;
          overflowIntensity = 0.5;
        }

        // Optimal Fenton pH window: 2.8–3.6; above 4.2 iron precipitates and reaction collapses
        let phFactor = 1.0;
        if (phTarget >= 2.8 && phTarget <= 3.6) {
          phFactor = 1.0;
        } else if (phTarget > 3.6 && phTarget <= 4.2) {
          phFactor = clamp(1.0 - ((phTarget - 3.6) / 0.6) * 0.42, 0.58, 1.0);
          warnings.push(
            `pH phản ứng Fenton = ${phTarget.toFixed(1)} hơi cao (tối ưu 3.0–3.5) — hiệu suất phá màu giảm đáng kể.`
          );
        } else if (phTarget > 4.2) {
          phFactor = clamp(0.28 - (phTarget - 4.2) * 0.22, 0.1, 0.28);
          warnings.push(
            `pH phản ứng Fenton = ${phTarget.toFixed(1)} > 4.2 — sắt kết tủa, phản ứng Fenton suy yếu mạnh!`
          );
          downstreamImpacts.push('Mạch màu nhuộm không bị phá vỡ do pH Fenton > 4.2, đầu ra vượt chuẩn Độ màu.');
        } else {
          phFactor = 0.86;
          warnings.push(`pH Fenton = ${phTarget.toFixed(1)} quá axit (< 2.8), gây tốn axit và kìm hãm gốc tự do.`);
        }

        const hrtFactor = clamp((hrtMin - 15) / 45, 0.45, 1.0);
        const doseFactor = 1 - Math.exp(-h2o2DoseMgL / 95);

        colorRem = clamp(0.96 * phFactor * hrtFactor * (0.24 + 0.76 * doseFactor), 0.1, 0.92);
        codRem = clamp(0.68 * phFactor * hrtFactor * (0.22 + 0.78 * doseFactor), 0.08, 0.65);
        tssRem = clamp(0.42 * phFactor * hrtFactor, 0.06, 0.45);

        const removedCod = stream.cod * codRem;
        const removedTss = stream.tss * tssRem;

        out.color = round1(Math.max(12, stream.color * (1 - colorRem)));
        out.cod = round1(Math.max(35, stream.cod - removedCod));
        out.tss = round1(Math.max(20, stream.tss - removedTss));
        out.fog = round1(Math.max(3, stream.fog * (1 - 0.38 * phFactor)));
        // Fenton breaks azo-dye (-N=N-) bonds, slightly reducing organic TN
        out.tn = round1(Math.max(10, stream.tn * (1 - 0.16 * phFactor)));
        // Compartment 3 neutralizes acidic effluent back to safe pH 7.2 for downstream biology
        out.pH = 7.2;

        // Ring cleavage raises biodegradability (BOD/COD) for downstream AERO!
        if (phTarget <= 4.2 && h2o2DoseMgL >= 100 && hrtMin >= 40) {
          out.fentonTreated = true;
          out.bod5 = round1(Math.max(stream.bod5 * (1 - codRem * 0.48), out.cod * 0.54));
        } else {
          out.bod5 = round1(Math.max(18, stream.bod5 * (1 - codRem * 0.35)));
        }

        // Iron hydroxide chemical sludge
        fentonSludgeKgDay = round1((Q * (removedTss + 0.32 * h2o2DoseMgL + 0.06 * removedCod)) / 1000);
        out.chemSludgeKgDay = round1(stream.chemSludgeKgDay + fentonSludgeKgDay);
        out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + fentonSludgeKgDay);

        // Excess H2O2 trap (> 320 mg/L): residual peroxide poisons downstream aerobic microbes & spikes OPEX!
        if (h2o2DoseMgL > 320) {
          const excess = round1(h2o2DoseMgL - 320);
          out.upstreamH2o2Shock = true;
          out.h2o2ResidualMgL = excess;
          calculatedMetrics.h2o2Overdose = true;
          warnings.push(
            `BẪY DƯ H₂O₂ (${h2o2DoseMgL} mg/L > 320 mg/L): Tồn dư H₂O₂ gây độc vi sinh ở bể Hiếu khí sau đó và đội mạnh chi phí hóa chất!`
          );
          downstreamImpacts.push(
            `Tồn dư ${excess} mg/L H₂O₂ từ bể Fenton tiêu diệt vi sinh bể Hiếu khí phía sau.`
          );
          sfxCue = 'septic_failure_alarm';
        } else {
          sfxCue = 'chemical_dosing_mix';
        }
      }

      calculatedMetrics.colorRemovalPct = Math.round(colorRem * 100);
      calculatedMetrics.codRemovalPct = Math.round(codRem * 100);
      calculatedMetrics.fentonSludgeKgDay = fentonSludgeKgDay;

      capexBaseVnd = 175_000_000 + 8_000_000 * volM3;
      const h2o2CostYr = (Q * h2o2DoseMgL * 1e-6) * DAYS_PER_YEAR * 18_500_000;
      const h2o2ExcessPenaltyYr =
        h2o2DoseMgL > 320 ? (Q * (h2o2DoseMgL - 320) * 1e-6) * DAYS_PER_YEAR * 55_000_000 : 0;
      const phAdjustCostYr = missingChem
        ? 0
        : Q * (Math.abs(stream.pH - phTarget) + Math.abs(7.2 - phTarget)) * 0.015 * DAYS_PER_YEAR * 8_500;
      const mixerCostYr = 22_000_000 + 16_000 * Q;
      annualOpexOperationalVnd += h2o2CostYr + h2o2ExcessPenaltyYr + phAdjustCostYr + mixerCostYr;

      mentorNote = missingChem
        ? 'Hãy vuốt nối ống hóa chất màu vàng từ Trạm Hóa chất sang bể Fenton!'
        : h2o2DoseMgL > 320
          ? 'Hạ liều H₂O₂ về 160–260 mg/L để tránh tồn dư H₂O₂ gây độc vi sinh bể Hiếu khí và tiết kiệm hóa chất!'
          : phTarget > 4.2
            ? 'Hạ pH phản ứng Fenton xuống dải vàng 3.0–3.5 để phá sạch mạch màu nhuộm khó phân hủy!'
            : `Bể Fenton phá ${Math.round(colorRem * 100)}% độ màu, cắt ${Math.round(codRem * 100)}% COD trơ và nâng khả năng phân hủy sinh học.`;
      break;
    }

    case 'UASB': {
      const volM3 = clamp(params.volumeM3, 30, 3000);
      const hasFlare = Boolean(params.hasFlare);
      const heightM = 5.5;
      const areaM2 = volM3 / heightM;
      const olr = (Q * stream.cod) / 1000 / volM3; // kg COD / m3.d
      const vUp = qM3h / areaM2; // m/h

      calculatedMetrics.olrKgCodM3d = round2(olr);
      calculatedMetrics.vUpMh = round2(vUp);
      calculatedMetrics.hrtHours = round1(volM3 / qM3h);

      if (olr > 15 || vUp > 1.5) {
        if (olr > 15) {
          blockReasons.push(
            `Tải trọng hữu cơ OLR = ${olr.toFixed(1)} kg COD/m³·ngày > 15 — quá tải axit hóa bể kỵ khí UASB!`
          );
        }
        if (vUp > 1.5) {
          blockReasons.push(
            `Vận tốc dâng vUp = ${vUp.toFixed(2)} m/h > 1.5 m/h — rửa trôi toàn bộ bùn hạt kỵ khí và tràn máng 3 pha!`
          );
        }
        isOverflowing = true;
        overflowIntensity = 0.85;
        waterLevelRatio = 1.06;
        sfxCue = 'water_overflow_alarm';
      }

      // Anaerobic inhibition check: pH < 6.0 or pH > 8.5 or chlorine shock kills methanogens
      const isPhKill = stream.pH < 6.0 || stream.pH > 8.5;
      const isCl2Kill = stream.upstreamChlorineShock;
      let codRem = 0;

      if (isPhKill || isCl2Kill) {
        codRem = 0.12;
        waterQualityState = 'septic_black_dead';
        out.isSepticDead = true;
        out.microbiologyState = 'shock_dead';
        warnings.push(
          isPhKill
            ? `pH đầu vào UASB = ${stream.pH.toFixed(1)} nằm ngoài dải 6.0–8.5 (chưa trung hòa) — vi sinh vật sinh metan bị ức chế/chết hàng loạt!`
            : 'Clo dư từ bể khử trùng đặt phía trước giết chết hoàn toàn bùn hạt kỵ khí UASB!'
        );
        downstreamImpacts.push('Hiệu suất UASB sụp đổ (chỉ còn ~12%), xả tải COD cực lớn và mùi thối sang bể sau.');
        sfxCue = 'septic_failure_alarm';
      } else {
        // Optimal OLR 3–10 kg COD/m3.d yields ~78–83% COD removal on biodegradable wastewater
        const biodegRatio = clamp(stream.bod5 / Math.max(1, stream.cod), 0.25, 0.75);
        const olrFactor = olr > 10 ? clamp(1 - (olr - 10) * 0.08, 0.5, 1.0) : olr < 1.0 ? 0.72 : 1.0;
        const shockPenalty = stream.shockLoadFactor > 1.05 ? 0.88 : 1.0;
        codRem = clamp((0.68 + biodegRatio * 0.25) * olrFactor * shockPenalty, 0.35, 0.83);
        sfxCue = isOverflowing ? sfxCue : 'biogas_bubble_rumble';
      }

      const removedCod = stream.cod * codRem;
      const removedBod = stream.bod5 * Math.min(0.86, codRem * 1.04);
      const biogasNm3Day = round1(0.35 * ((Q * removedCod) / 1000));
      const uasbSludgeKgDay = round1(0.08 * ((Q * removedCod) / 1000));

      out.cod = round1(Math.max(60, stream.cod - removedCod));
      out.bod5 = round1(Math.max(30, stream.bod5 - removedBod));
      out.tss = round1(Math.max(40, stream.tss * (isPhKill ? 0.95 : 0.62)));
      out.fog = round1(Math.max(5, stream.fog * 0.75));
      out.color = round1(Math.max(30, stream.color * (isPhKill ? 0.95 : 0.72)));
      out.biogasNm3Day = round1(stream.biogasNm3Day + biogasNm3Day);
      out.bioSludgeKgDay = round1(stream.bioSludgeKgDay + uasbSludgeKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + uasbSludgeKgDay);

      calculatedMetrics.codRemovalPct = Math.round(codRem * 100);
      calculatedMetrics.biogasNm3Day = biogasNm3Day;
      calculatedMetrics.uasbSludgeKgDay = uasbSludgeKgDay;

      if (!hasFlare && biogasNm3Day > 20) {
        warnings.push(
          `UASB sinh ${biogasNm3Day} Nm³ biogas/ngày nhưng không lắp đuốc đốt — nguy cơ cháy nổ CH₄ và phạt môi trường khí H₂S!`
        );
      }

      capexBaseVnd = 285_000_000 + 8_800_000 * volM3 + (hasFlare ? 120_000_000 : 0);
      let opexUasb = 62_000_000 + 42_000 * Q;
      if (!hasFlare) {
        opexUasb += 260_000_000; // safety/odor environmental surcharge
      } else {
        // Minor energy recovery credit from biogas
        opexUasb = Math.max(35_000_000, opexUasb - biogasNm3Day * 25_000);
      }
      annualOpexOperationalVnd += opexUasb;

      mentorNote = isPhKill
        ? 'Hãy đặt Cụm Hóa lý trung hòa pH về 7.0–7.2 TRƯỚC bể UASB để vi sinh kỵ khí phát triển khỏe mạnh.'
        : `UASB cắt giảm ${Math.round(codRem * 100)}% tải COD (OLR = ${olr.toFixed(1)} kg/m³·d) và thu ${biogasNm3Day} Nm³ biogas/ngày, giảm mạnh điện sục khí cho Aerotank.`;
      break;
    }

    case 'ANOX': {
      const hrtHours = clamp(params.hrtHours, 0.5, 8);
      const irRatioPct = clamp(params.irRatioPct, 50, 300);
      const volM3 = qM3h * hrtHours;

      calculatedMetrics.hrtHours = hrtHours;
      calculatedMetrics.irRatioPct = irRatioPct;
      calculatedMetrics.volumeM3 = round1(volM3);

      if (hrtHours < 1.0) {
        blockReasons.push(`HRT bể thiếu khí = ${hrtHours} giờ < 1.0 giờ — không đủ thời gian khử Nitrat!`);
      } else if (hrtHours < 2.0) {
        warnings.push('HRT bể Anoxic < 2.0 giờ làm hiệu suất khử tổng Nitơ (TN) thấp.');
      }

      if (stream.upstreamChlorineShock) {
        out.microbiologyState = 'shock_dead';
        waterQualityState = 'septic_black_dead';
        warnings.push('Clo dư đầu vào tiêu diệt vi khuẩn khử Nitrat trong bể Anoxic!');
      } else if (stream.aeroVisited) {
        // ANOX placed AFTER AERO without carbon source -> severe penalty!
        warnings.push(
          'Sai thứ tự công nghệ: Đặt bể Anoxic SAU Aerotank khiến cạn kiệt nguồn cacbon (BOD) cho phản ứng khử Nitrat!'
        );
        downstreamImpacts.push(
          'Hiệu suất khử TN sụt giảm mạnh (chỉ đạt ~15%) do thiếu nguồn cacbon dễ phân hủy sinh học.'
        );
        out.tn = round1(stream.tn * 0.88);
        sfxCue = 'process_warning_beep';
      } else {
        // Properly placed BEFORE AERO — registers denitrification capability with AERO
        out.hasAnoxicBeforeAero = true;
        out.anoxicDesign = { hrtHours, irRatioPct, bodAvailable: stream.bod5 };
        // Anoxic denitrification consumes ~3 mg BOD per mg NO3-N reduced
        const anoxBodUptake = clamp(0.14 + stream.tn / 900, 0.14, 0.24);
        out.bod5 = round1(stream.bod5 * (1 - anoxBodUptake));
        out.cod = round1(stream.cod * (1 - anoxBodUptake * 0.88));
        sfxCue = 'mixer_hum';
      }

      capexBaseVnd = 95_000_000 + 7_400_000 * volM3 + 42_000_000 * (irRatioPct / 180);
      const mixerKw = Math.max(0.8, volM3 * 0.012);
      const irPumpKw = Math.max(0.4, (qM3h * (irRatioPct / 100) * 6) / 367 / 0.65);
      annualOpexOperationalVnd += (mixerKw + irPumpKw) * 24 * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 18_000_000;
      calculatedMetrics.powerKw = round2(mixerKw + irPumpKw);

      mentorNote = stream.aeroVisited
        ? 'Hãy chuyển bể Anoxic lên TRƯỚC bể Aerotank để tận dụng nguồn BOD đầu vào cho quá trình khử Nitrat (quy trình A/O).'
        : `Bể Anoxic chuẩn quy trình A/O (HRT ${hrtHours}h, tuần hoàn nội IR = ${irRatioPct}%) sẵn sàng khử sâu Nitơ cùng Aerotank.`;
      break;
    }

    case 'AERO': {
      const missingAeroAir = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.airConnectedTypes, 'AERO'));
      const volM3 = clamp(params.volumeM3, 15, 3500);
      const mlssMgL = clamp(params.mlssMgL, 1500, 5500);
      const airSupplyFactor = missingAeroAir ? 0 : clamp(params.airSupplyFactor, 50, 180);

      const hrtHours = volM3 / qM3h;
      const bodLoadKgDay = (Q * stream.bod5) / 1000;
      const biomassKg = (volM3 * mlssMgL) / 1000;
      const fmRatio = bodLoadKgDay / Math.max(0.1, biomassKg);

      // Dissolved Oxygen (DO) responds to air supply, F/M demand, and FOG diffuser fouling (alpha factor)
      const loadStress = clamp(fmRatio / 0.28, 0.55, 2.2);
      const fogAlpha = stream.fog > 60 ? clamp(1 - (stream.fog - 60) / 220, 0.42, 0.95) : 1.0;
      const excessAirBoost = airSupplyFactor > 125 ? (airSupplyFactor - 125) * 0.04 : 0;
      const doMgL = missingAeroAir
        ? 0
        : clamp(
            (2.45 * (airSupplyFactor / 100) * fogAlpha) / Math.pow(loadStress, 0.35) + excessAirBoost * fogAlpha,
            0.1,
            6.8
          );

      calculatedMetrics.hrtHours = round2(hrtHours);
      calculatedMetrics.fmRatio = round2(fmRatio);
      calculatedMetrics.doMgL = round2(doMgL);
      calculatedMetrics.mlssMgL = mlssMgL;
      calculatedMetrics.airSupplyFactor = airSupplyFactor;

      if (missingAeroAir) {
        blockReasons.push('⚠️ Chưa nối ống khí từ Nhà thổi khí!');
      }
      if (hrtHours < 2.5) {
        blockReasons.push(
          `HRT bể Aerotank = ${hrtHours.toFixed(1)} giờ < 2.5 giờ — quá ngắn để vi sinh hiếu khí kịp hấp thụ và oxy hóa chất hữu cơ!`
        );
      }
      if (fmRatio > 1.2) {
        blockReasons.push(
          `Tải trọng bùn F/M = ${fmRatio.toFixed(2)} kg BOD/kg MLSS·ngày > 1.2 — quá tải sinh học nghiêm trọng (cần tăng thể tích bể hoặc tiền xử lý UASB/Hóa lý)!`
        );
      }

      // Determine microbiology state, SVI, SV30, and foam
      let microbiologyState = 'healthy_vorticella_rotifer';
      let svi = 105;
      let foam = 0.08;

      const isToxicShock =
        missingAeroAir ||
        stream.upstreamChlorineShock ||
        stream.upstreamH2o2Shock ||
        stream.pH < 5.5 ||
        stream.pH > 9.3;
      const isBulking = !isToxicShock && (doMgL < 1.2 || stream.fog > 80 || stream.shockLoadFactor > 1.25);

      if (isToxicShock) {
        microbiologyState = 'shock_dead';
        svi = 45;
        foam = missingAeroAir ? 0.04 : 0.85;
        waterQualityState = 'septic_black_dead';
        out.isSepticDead = true;
        warnings.push(
          missingAeroAir
            ? '⚠️ Chưa nối ống khí từ Nhà thổi khí! DO = 0 mg/L, vi sinh chết ngạt toàn bộ, rớt COD/BOD!'
            : stream.upstreamH2o2Shock
              ? `SỐC ĐỘC H₂O₂ DƯ (${stream.h2o2ResidualMgL} mg/L) từ bể Fenton làm chết hàng loạt vi sinh bể Hiếu khí!`
              : stream.upstreamChlorineShock
                ? 'SỐC ĐỘC CLO! Bể Khử trùng đặt trước Aerotank đã tiêu diệt hoàn toàn hệ vi sinh vật bùn hoạt tính!'
                : `SỐC pH (${stream.pH.toFixed(1)})! Vi sinh vật hiếu khí chết hàng loạt, nước chuyển màu xám đen và nổi bọt trắng.`
        );
        sfxCue = 'septic_failure_alarm';
      } else if (isBulking) {
        microbiologyState = 'bulking_filamentous';
        svi = clamp(
          225 +
            Math.max(0, 1.2 - doMgL) * 95 +
            Math.max(0, stream.fog - 80) * 0.55 +
            Math.max(0, stream.shockLoadFactor - 1.0) * 60,
          215,
          390
        );
        foam = clamp(
          0.66 + Math.max(0, 1.2 - doMgL) * 0.22 + (stream.fog > 80 ? 0.18 : 0),
          0.66,
          0.96
        );
        waterQualityState = 'bulking_brown_foam';
        const causes = [];
        if (doMgL < 1.2) causes.push(`thiếu khí DO = ${doMgL.toFixed(2)} mg/L (< 1.2)`);
        if (stream.fog > 80) causes.push(`lọt dầu mỡ FOG = ${Math.round(stream.fog)} mg/L bám đĩa khí`);
        if (stream.shockLoadFactor > 1.25) causes.push('sốc tải từ bể điều hòa nhỏ');
        warnings.push(
          `BÙNG PHÁT VI KHUẨN DẠNG SỢI (Bulking)! Do ${causes.join(', ')} → SVI = ${Math.round(svi)} mL/g (> 200), bọt nâu dày đặc và kéo trôi bùn ở bể lắng sau.`
        );
        downstreamImpacts.push(`Bùn nở sợi (SVI = ${Math.round(svi)} mL/g) làm bể lắng phía sau bị tràn bùn mạnh, vọt TSS đầu ra.`);
        sfxCue = 'foam_bulking_bubble';
      } else if (fmRatio > 0.55) {
        microbiologyState = 'young_flagellates';
        svi = clamp(155 + (fmRatio - 0.55) * 95, 155, 210);
        foam = 0.54;
        waterQualityState = 'young_turbid_foam';
        warnings.push(
          `Bùn non (F/M = ${fmRatio.toFixed(2)} > 0.55) — xuất hiện nhiều trùng roi (Flagellates), bọt trắng và hiệu suất xử lý chưa tối đa.`
        );
        sfxCue = 'air_bubble_strong';
      } else if (fmRatio < 0.08 || doMgL > 4.2) {
        microbiologyState = 'old_pinfloc';
        svi = 78;
        foam = doMgL > 4.8 ? 0.62 : 0.42;
        waterQualityState = 'old_pinfloc_haze';
        if (doMgL > 4.8) {
          const pinFlocTss = round1(clamp(25 + (doMgL - 4.8) * 14, 25, 45));
          out.pinFlocOverAeration = true;
          out.pinFlocTssPenalty = pinFlocTss;
          calculatedMetrics.pinFlocTssPenalty = pinFlocTss;
          warnings.push(
            `BẪY QUÁ LIỀU KHÍ (DO = ${doMgL.toFixed(1)} mg/L > 4.8 mg/L): Lực cắt dòng khí xé vỡ bông bùn (pin-floc), làm vọt +${pinFlocTss} mg/L TSS sau lắng và đốt điện máy thổi khí!`
          );
          downstreamImpacts.push(
            `Bông bùn bị xé vụn pin-floc do DO = ${doMgL.toFixed(1)} mg/L làm tăng mạnh +${pinFlocTss} mg/L TSS đầu ra bể lắng.`
          );
        } else {
          warnings.push(
            doMgL > 4.2
              ? `Sục khí dư thừa (DO = ${doMgL.toFixed(1)} mg/L) gây xé vỡ bông bùn (pin-floc) và lãng phí điện máy thổi khí!`
              : `Bùn quá già (F/M = ${fmRatio.toFixed(2)} < 0.08) gây vỡ bông mịn pin-floc làm đục nước sau lắng.`
          );
        }
        sfxCue = 'air_bubble_strong';
      } else {
        microbiologyState = 'healthy_vorticella_rotifer';
        svi = clamp(95 + Math.abs(fmRatio - 0.24) * 75, 85, 130);
        foam = 0.07;
        waterQualityState = 'healthy_biofloc';
        sfxCue = 'air_bubble_steady';
      }
      if (doMgL <= 4.8) {
        out.pinFlocOverAeration = false;
        out.pinFlocTssPenalty = 0;
      }

      const sv30 = clamp((mlssMgL * svi) / 10000, 12, 99);
      calculatedMetrics.svi = Math.round(svi);
      calculatedMetrics.sv30Pct = round1(sv30);
      calculatedMetrics.microbiologyState = microbiologyState;
      foamIntensity = round2(foam);

      // Biological removal kinetics
      let bodEff = 0;
      let codEff = 0;
      let nh4Eff = 0;
      let fogEff = 0;
      let colorEff = 0;

      if (isToxicShock) {
        bodEff = 0.08;
        codEff = 0.06;
        nh4Eff = 0.05;
        fogEff = 0.1;
        colorEff = 0.05;
      } else {
        // Textbook Monod kinetics (K_O2 = 0.08 mg/L for aerobic heterotrophs)
        const hrtKinetic = 1 - Math.exp(-hrtHours / 1.9);
        const doKinetic = clamp(doMgL / (doMgL + 0.08), 0.3, 0.988);
        const fmFactor = fmRatio > 0.55 ? clamp(1 - (fmRatio - 0.55) * 0.45, 0.5, 0.95) : 1.0;
        const bulkingPenalty = microbiologyState === 'bulking_filamentous' ? 0.76 : 1.0;
        const shockPenalty = stream.shockLoadFactor > 1.05 ? 0.9 : 1.0;

        // Hard-to-biodegrade wastewater (low BOD/COD like Textile) caps biological COD removal unless Fenton cleaved rings
        const bodCodRatio = clamp(stream.bod5 / Math.max(1, stream.cod), 0.25, 0.75);
        const fentonBoost = stream.fentonTreated ? 0.1 : 0;
        const maxBioCod = clamp(0.76 + (bodCodRatio - 0.3) * 0.72 + fentonBoost, 0.76, 0.978);

        bodEff = clamp(0.994 * hrtKinetic * doKinetic * fmFactor * bulkingPenalty * shockPenalty, 0.25, 0.988);
        codEff = clamp(maxBioCod * hrtKinetic * doKinetic * fmFactor * bulkingPenalty * shockPenalty, 0.22, 0.972);
        fogEff = clamp(0.91 * doKinetic * bulkingPenalty, 0.2, 0.92);
        const colorBase =
          stream.recalcitrantDye && !stream.fentonTreated
            ? 0.15
            : stream.fentonTreated
              ? 0.62
              : bodCodRatio >= 0.52
                ? 0.78
                : 0.46;
        colorEff = clamp(colorBase * hrtKinetic * doKinetic, 0.05, 0.8);

        // Nitrification (NH4 -> NO3) requires DO >= 1.8 and sufficient SRT/HRT
        const nitrifDo = clamp((doMgL - 0.5) / 1.4, 0, 1.0);
        const nitrifHrt = clamp((hrtHours - 2.2) / 3.2, 0.2, 1.0);
        const nitrifFm = fmRatio <= 0.45 ? 1.0 : clamp(1 - (fmRatio - 0.45) * 1.1, 0.2, 1.0);
        nh4Eff = clamp(0.978 * nitrifDo * nitrifHrt * nitrifFm * bulkingPenalty, 0.1, 0.978);
      }

      const removedBod = stream.bod5 * bodEff;
      const removedCod = stream.cod * codEff;
      const removedNh4 = stream.nh4 * nh4Eff;

      // Nitrogen balance: microbial assimilation (0.05 * dBOD) + A/O denitrification if ANOX preceded AERO
      const assimN = Math.min(stream.tn * 0.65, removedBod * 0.048);
      let denitrifiedN = 0;
      if (stream.hasAnoxicBeforeAero && stream.anoxicDesign && !isToxicShock) {
        const ir = stream.anoxicDesign.irRatioPct / 100;
        const theoDenit = ir / (1 + ir); // e.g., IR 250% -> 71.4%
        const anoxHrtFactor = clamp(stream.anoxicDesign.hrtHours / 3.5, 0.45, 1.0);
        const cnRatioFactor = clamp(stream.anoxicDesign.bodAvailable / Math.max(1, stream.tn * 3.2), 0.55, 1.0);
        const nitrifiedN = Math.max(0, removedNh4);
        // Combined assimilation + anoxic denitrification
        const remainingN = Math.max(0, stream.tn - assimN);
        denitrifiedN = Math.min(remainingN * 0.92, (nitrifiedN + remainingN * 0.35) * theoDenit * anoxHrtFactor * cnRatioFactor * 1.08);
        if (utilityLinks && !utilityLinks.rasConnected) {
          denitrifiedN *= 0.5;
          warnings.push(
            '⚠️ Chưa nối ống tuần hoàn nội bộ từ Hiếu khí về Thiếu khí — hiệu suất khử Nitơ giảm một nửa!'
          );
          downstreamImpacts.push('Thiếu ống tuần hoàn nội bộ làm Tổng Nitơ (TN) dễ vượt chuẩn QCVN.');
        }
      }

      out.bod5 = round1(Math.max(4, stream.bod5 - removedBod));
      out.cod = round1(Math.max(18, stream.cod - removedCod));
      out.nh4 = round1(Math.max(0.5, stream.nh4 - removedNh4));
      out.tn = round1(Math.max(out.nh4 + 1.5, stream.tn - assimN - denitrifiedN));
      out.fog = round1(Math.max(1.2, stream.fog * (1 - fogEff)));
      out.color = round1(Math.max(14, stream.color * (1 - colorEff)));

      // Mixed liquor leaving AERO carries suspended MLSS until CLAR / LAMELLA separates it!
      out.aeroVisited = true;
      out.needsClarifier = true;
      out.clarifiedAfterAero = false;
      out.mlssCarryoverMgL = mlssMgL;
      out.tss = round1(mlssMgL * 0.65); // high suspended MLSS if discharged directly without clarifier!
      out.svi = Math.round(svi);
      out.microbiologyState = microbiologyState;

      // Waste Activated Sludge (WAS) generated
      const wasKgDay = round1(0.45 * ((Q * removedBod) / 1000));
      out.bioSludgeKgDay = round1(stream.bioSludgeKgDay + wasKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + wasKgDay);

      calculatedMetrics.bodRemovalPct = Math.round(bodEff * 100);
      calculatedMetrics.nh4RemovalPct = Math.round(nh4Eff * 100);
      calculatedMetrics.wasKgDay = wasKgDay;

      // Economics
      capexBaseVnd = 155_000_000 + 8_250_000 * volM3;
      const o2DemandKgDay = 1.25 * ((Q * removedBod) / 1000) + 4.57 * ((Q * removedNh4) / 1000) + 0.05 * biomassKg;
      const blowerKwhDay = Math.max(18, o2DemandKgDay * 0.85 * (airSupplyFactor / 100));
      const blowerPowerVnd = blowerKwhDay * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH;
      annualOpexOperationalVnd += blowerPowerVnd + 26_000_000;
      calculatedMetrics.blowerKwhDay = round1(blowerKwhDay);

      mentorNote =
        microbiologyState === 'healthy_vorticella_rotifer'
          ? `Hệ sinh thái Aerotank cân bằng tuyệt vời (F/M = ${fmRatio.toFixed(2)}, DO = ${doMgL.toFixed(1)} mg/L, SVI = ${Math.round(svi)} mL/g — Vorticella & Rotifer ưu thế).`
          : microbiologyState === 'bulking_filamentous'
            ? 'Tăng hệ số cấp khí (DO ≥ 2.0 mg/L) và chắn sạch dầu mỡ đầu vào để dập tắt vi khuẩn dạng sợi!'
            : 'Kiểm soát F/M trong vùng 0.15–0.40 và DO khoảng 2.0–3.0 mg/L để tiết kiệm điện mà bông bùn vẫn lắng nhanh.';
      break;
    }

    case 'OX_DITCH': {
      const volM3 = clamp(params.volumeM3, 40, 3600);
      const rotorPowerFactor = clamp(params.rotorPowerFactor, 60, 160);
      const mlssMgL = 3600;
      const hrtHours = volM3 / qM3h;
      const bodLoadKgDay = (Q * stream.bod5) / 1000;
      const biomassKg = (volM3 * mlssMgL) / 1000;
      const fmRatio = bodLoadKgDay / Math.max(0.1, biomassKg);
      const doMgL = clamp((2.35 * (rotorPowerFactor / 100)) / Math.pow(clamp(fmRatio / 0.22, 0.55, 1.9), 0.3), 0.2, 5.4);

      calculatedMetrics.hrtHours = round2(hrtHours);
      calculatedMetrics.fmRatio = round2(fmRatio);
      calculatedMetrics.doMgL = round2(doMgL);
      calculatedMetrics.rotorPowerFactor = rotorPowerFactor;

      if (hrtHours < 4.0) {
        blockReasons.push(`HRT mương oxy hóa = ${hrtHours.toFixed(1)} giờ < 4.0 giờ — mương quá nhỏ, không kịp tuần hoàn khử COD & Nitơ!`);
      }
      if (fmRatio > 1.0) {
        blockReasons.push(`Tải trọng bùn mương oxy hóa F/M = ${fmRatio.toFixed(2)} > 1.0 — cần mở rộng thể tích mương!`);
      }

      const isToxicShock =
        stream.upstreamChlorineShock || stream.upstreamH2o2Shock || stream.pH < 5.4 || stream.pH > 9.4;
      const isBulking = !isToxicShock && (doMgL < 1.1 || stream.fog > 120);

      let microbiologyState = 'healthy_vorticella_rotifer';
      let svi = 98;
      let bodEff = 0.08;
      let codEff = 0.06;
      let nh4Eff = 0.05;
      let tnEff = 0.05;
      let fogEff = 0.1;
      let colorEff = 0.05;

      if (isToxicShock) {
        microbiologyState = 'shock_dead';
        svi = 45;
        foamIntensity = 0.78;
        waterQualityState = 'septic_black_dead';
        out.isSepticDead = true;
        warnings.push('Sốc độc pH hoặc Clo/H₂O₂ dư làm chết vi sinh trong Mương oxy hóa!');
        sfxCue = 'septic_failure_alarm';
      } else {
        if (isBulking) {
          microbiologyState = 'bulking_filamentous';
          svi = 235;
          foamIntensity = 0.65;
          waterQualityState = 'bulking_brown_foam';
          warnings.push('Guồng quay yếu hoặc lọt dầu mỡ nhiều làm phát sinh bùn nở sợi trong Mương oxy hóa.');
          sfxCue = 'foam_bulking_bubble';
        } else {
          svi = 96;
          foamIntensity = 0.08;
          waterQualityState = 'healthy_biofloc';
          sfxCue = 'air_bubble_steady';
        }
        // Oxidation ditch absorbs shock loads very well and performs simultaneous nitrification-denitrification!
        const hrtKinetic = 1 - Math.exp(-hrtHours / 2.2);
        const doKinetic = clamp(doMgL / (doMgL + 0.1), 0.35, 0.985);
        const fmFactor = fmRatio > 0.45 ? clamp(1 - (fmRatio - 0.45) * 0.42, 0.55, 0.96) : 1.0;
        const bulkPen = isBulking ? 0.78 : 1.0;
        const bodCodRatio = clamp(stream.bod5 / Math.max(1, stream.cod), 0.25, 0.75);
        const fentonBoost = stream.fentonTreated ? 0.1 : 0;
        const maxBioCod = clamp(0.8 + (bodCodRatio - 0.3) * 0.66 + fentonBoost, 0.78, 0.975);

        bodEff = clamp(0.985 * hrtKinetic * doKinetic * fmFactor * bulkPen, 0.3, 0.978);
        codEff = clamp(maxBioCod * hrtKinetic * doKinetic * fmFactor * bulkPen, 0.28, 0.962);
        nh4Eff = clamp(0.955 * clamp((doMgL - 0.4) / 1.4, 0.1, 1.0) * hrtKinetic * bulkPen, 0.12, 0.96);
        // Simultaneous anoxic/aerobic zones around the racetrack remove 65–82% TN naturally
        tnEff = clamp((stream.hasAnoxicBeforeAero ? 0.86 : 0.76) * hrtKinetic * fmFactor * bulkPen, 0.2, 0.86);
        fogEff = clamp(0.9 * doKinetic * bulkPen, 0.2, 0.91);
        colorEff = clamp((stream.recalcitrantDye && !stream.fentonTreated ? 0.16 : 0.62) * hrtKinetic, 0.06, 0.78);
      }

      const removedBod = stream.bod5 * bodEff;
      const removedCod = stream.cod * codEff;
      const removedNh4 = stream.nh4 * nh4Eff;

      out.bod5 = round1(Math.max(4, stream.bod5 - removedBod));
      out.cod = round1(Math.max(18, stream.cod - removedCod));
      out.nh4 = round1(Math.max(0.5, stream.nh4 - removedNh4));
      out.tn = round1(Math.max(out.nh4 + 1.5, stream.tn * (1 - tnEff)));
      out.fog = round1(Math.max(1.2, stream.fog * (1 - fogEff)));
      out.color = round1(Math.max(14, stream.color * (1 - colorEff)));

      out.aeroVisited = true;
      out.needsClarifier = true;
      out.clarifiedAfterAero = false;
      out.mlssCarryoverMgL = mlssMgL;
      out.tss = round1(mlssMgL * 0.62);
      out.svi = Math.round(svi);
      out.microbiologyState = microbiologyState;

      // Extended aeration in oxidation ditch generates ~38% less waste sludge than standard AERO
      const wasKgDay = round1(0.28 * ((Q * removedBod) / 1000));
      out.bioSludgeKgDay = round1(stream.bioSludgeKgDay + wasKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + wasKgDay);

      calculatedMetrics.bodRemovalPct = Math.round(bodEff * 100);
      calculatedMetrics.nh4RemovalPct = Math.round(nh4Eff * 100);
      calculatedMetrics.tnRemovalPct = Math.round(tnEff * 100);
      calculatedMetrics.svi = Math.round(svi);
      calculatedMetrics.microbiologyState = microbiologyState;
      calculatedMetrics.wasKgDay = wasKgDay;

      capexBaseVnd = 180_000_000 + 7_600_000 * volM3;
      const o2DemandKgDay = 1.2 * ((Q * removedBod) / 1000) + 4.3 * ((Q * removedNh4) / 1000) + 0.04 * biomassKg;
      const rotorKwhDay = Math.max(16, o2DemandKgDay * 0.92 * (rotorPowerFactor / 100));
      annualOpexOperationalVnd += rotorKwhDay * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 22_000_000;
      calculatedMetrics.blowerKwhDay = round1(rotorKwhDay);

      mentorNote = `Mương oxy hóa chịu sốc tải tốt, tự khử ${Math.round(tnEff * 100)}% Tổng Nitơ và giảm gần 40% bùn dư (nhưng chiếm đất rộng hơn Aerotank).`;
      break;
    }

    case 'SBR': {
      const missingSbrAir = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.airConnectedTypes, 'SBR'));
      const volM3 = clamp(params.volumeM3, 30, 3200);
      const airSupplyFactor = missingSbrAir ? 0 : clamp(params.airSupplyFactor, 50, 180);
      const cycleHours = clamp(params.cycleHours, 4, 8);
      const mlssMgL = 3800;
      const hrtHours = volM3 / qM3h;
      const bodLoadKgDay = (Q * stream.bod5) / 1000;
      const biomassKg = (volM3 * mlssMgL) / 1000;
      const fmRatio = bodLoadKgDay / Math.max(0.1, biomassKg);
      const fogAlpha = stream.fog > 65 ? clamp(1 - (stream.fog - 65) / 220, 0.45, 0.95) : 1.0;
      const doMgL = missingSbrAir
        ? 0
        : clamp((2.5 * (airSupplyFactor / 100) * fogAlpha) / Math.pow(clamp(fmRatio / 0.28, 0.55, 2.0), 0.32), 0.1, 6.2);

      calculatedMetrics.hrtHours = round2(hrtHours);
      calculatedMetrics.fmRatio = round2(fmRatio);
      calculatedMetrics.doMgL = round2(doMgL);
      calculatedMetrics.cycleHours = cycleHours;

      if (missingSbrAir) {
        blockReasons.push('⚠️ Chưa nối ống khí từ Trạm Thổi khí cho bể SBR!');
      }
      if (hrtHours < 3.0) {
        blockReasons.push(`HRT bể SBR = ${hrtHours.toFixed(1)} giờ < 3.0 giờ — không đủ thời gian sục khí & lắng trong mẻ!`);
      }
      if (fmRatio > 1.15) {
        blockReasons.push(`Tải trọng bùn SBR F/M = ${fmRatio.toFixed(2)} > 1.15 — bể quá tải, cần tăng thể tích!`);
      }

      const isToxicShock =
        missingSbrAir ||
        stream.upstreamChlorineShock ||
        stream.upstreamH2o2Shock ||
        stream.pH < 5.5 ||
        stream.pH > 9.3;
      const isBulking = !isToxicShock && (doMgL < 1.2 || stream.fog > 85);

      let microbiologyState = 'healthy_vorticella_rotifer';
      let svi = 102;
      let bodEff = 0.08;
      let codEff = 0.06;
      let nh4Eff = 0.05;
      let tnEff = 0.05;
      let fogEff = 0.1;
      let colorEff = 0.05;

      if (isToxicShock) {
        microbiologyState = 'shock_dead';
        svi = 45;
        foamIntensity = missingSbrAir ? 0.05 : 0.8;
        waterQualityState = 'septic_black_dead';
        out.isSepticDead = true;
        warnings.push(
          missingSbrAir
            ? '⚠️ Chưa nối ống khí từ Trạm Thổi khí! Vi sinh bể SBR chết ngạt, rớt toàn bộ chỉ tiêu!'
            : 'Sốc độc pH hoặc Clo/H₂O₂ dư làm chết vi sinh bể SBR!'
        );
        sfxCue = 'septic_failure_alarm';
      } else {
        if (isBulking) {
          microbiologyState = 'bulking_filamentous';
          svi = 240;
          foamIntensity = 0.72;
          waterQualityState = 'bulking_brown_foam';
          warnings.push('Thiếu khí hoặc dầu mỡ cao gây bùn nở sợi khiến máng thu nước SBR cuốn theo bùn!');
          sfxCue = 'foam_bulking_bubble';
        } else {
          foamIntensity = 0.08;
          waterQualityState = 'healthy_biofloc';
          sfxCue = 'air_bubble_steady';
        }
        const hrtKinetic = 1 - Math.exp(-hrtHours / 2.1);
        const doKinetic = clamp(doMgL / (doMgL + 0.09), 0.35, 0.985);
        const cycleFactor = cycleHours >= 5.0 ? 1.0 : 0.88;
        const fmFactor = fmRatio > 0.5 ? clamp(1 - (fmRatio - 0.5) * 0.45, 0.52, 0.95) : 1.0;
        const bulkPen = isBulking ? 0.75 : 1.0;
        const bodCodRatio = clamp(stream.bod5 / Math.max(1, stream.cod), 0.25, 0.75);
        const fentonBoost = stream.fentonTreated ? 0.1 : 0;
        const maxBioCod = clamp(0.78 + (bodCodRatio - 0.3) * 0.68 + fentonBoost, 0.76, 0.972);

        bodEff = clamp(0.985 * hrtKinetic * doKinetic * fmFactor * cycleFactor * bulkPen, 0.28, 0.978);
        codEff = clamp(maxBioCod * hrtKinetic * doKinetic * fmFactor * cycleFactor * bulkPen, 0.25, 0.962);
        nh4Eff = clamp(0.95 * clamp((doMgL - 0.5) / 1.4, 0.1, 1.0) * hrtKinetic * bulkPen, 0.1, 0.955);
        tnEff = clamp((stream.hasAnoxicBeforeAero ? 0.84 : 0.72) * hrtKinetic * cycleFactor * bulkPen, 0.18, 0.85);
        fogEff = clamp(0.9 * doKinetic * bulkPen, 0.2, 0.91);
        colorEff = clamp((stream.recalcitrantDye && !stream.fentonTreated ? 0.15 : 0.6) * hrtKinetic, 0.06, 0.76);
      }

      const removedBod = stream.bod5 * bodEff;
      const removedCod = stream.cod * codEff;
      const removedNh4 = stream.nh4 * nh4Eff;

      out.bod5 = round1(Math.max(5, stream.bod5 - removedBod));
      out.cod = round1(Math.max(20, stream.cod - removedCod));
      out.nh4 = round1(Math.max(0.6, stream.nh4 - removedNh4));
      out.tn = round1(Math.max(out.nh4 + 1.5, stream.tn * (1 - tnEff)));
      out.fog = round1(Math.max(1.2, stream.fog * (1 - fogEff)));
      out.color = round1(Math.max(14, stream.color * (1 - colorEff)));

      // Built-in settling + decanter phase -> NO separate CLAR required!
      out.aeroVisited = true;
      out.needsClarifier = false;
      out.clarifiedAfterAero = true;
      out.mlssCarryoverMgL = 0;
      const decantBaseTss = isToxicShock ? 180 : isBulking ? 135 : cycleHours < 4.5 ? 42 : 19;
      out.tss = round1(decantBaseTss + (doMgL > 4.8 ? 22 : 0));
      out.svi = Math.round(svi);
      out.microbiologyState = microbiologyState;

      const wasKgDay = round1(0.4 * ((Q * removedBod) / 1000));
      out.bioSludgeKgDay = round1(stream.bioSludgeKgDay + wasKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + wasKgDay);

      calculatedMetrics.bodRemovalPct = Math.round(bodEff * 100);
      calculatedMetrics.nh4RemovalPct = Math.round(nh4Eff * 100);
      calculatedMetrics.tnRemovalPct = Math.round(tnEff * 100);
      calculatedMetrics.svi = Math.round(svi);
      calculatedMetrics.microbiologyState = microbiologyState;
      calculatedMetrics.wasKgDay = wasKgDay;

      capexBaseVnd = 235_000_000 + 8_700_000 * volM3;
      const o2DemandKgDay = 1.25 * ((Q * removedBod) / 1000) + 4.4 * ((Q * removedNh4) / 1000) + 0.045 * biomassKg;
      const blowerKwhDay = Math.max(16, o2DemandKgDay * 0.82 * (airSupplyFactor / 100));
      annualOpexOperationalVnd += blowerKwhDay * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 30_000_000;
      calculatedMetrics.blowerKwhDay = round1(blowerKwhDay);

      mentorNote = missingSbrAir
        ? 'Vuốt nối ống khí từ Trạm Thổi khí sang bể SBR và nối ống xả bùn sang Xử lý bùn!'
        : `Bể SBR gộp Hiếu khí + Lắng gọn trong 1 bể (TSS đầu ra ${out.tss} mg/L), không cần xây thêm Bể lắng phía sau!`;
      break;
    }

    case 'MBBR': {
      const missingMbbrAir = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.airConnectedTypes, 'MBBR'));
      const volM3 = clamp(params.volumeM3, 15, 2000);
      const mediaFillPct = clamp(params.mediaFillPct, 25, 60);
      const airSupplyFactor = missingMbbrAir ? 0 : clamp(params.airSupplyFactor, 60, 180);

      const hrtHours = volM3 / qM3h;
      const bodLoadKgDay = (Q * stream.bod5) / 1000;
      // Moving biofilm carriers provide ~2.2x effective biomass density at 45% fill
      const eqMlss = 2800 + mediaFillPct * 95;
      const biomassKg = (volM3 * eqMlss) / 1000;
      const fmRatio = bodLoadKgDay / Math.max(0.1, biomassKg);
      const fogAlpha = stream.fog > 70 ? clamp(1 - (stream.fog - 70) / 220, 0.45, 0.95) : 1.0;
      const doMgL = missingMbbrAir
        ? 0
        : clamp((2.6 * (airSupplyFactor / 100) * fogAlpha) / Math.pow(clamp(fmRatio / 0.32, 0.55, 2.0), 0.3), 0.1, 6.4);

      calculatedMetrics.hrtHours = round2(hrtHours);
      calculatedMetrics.mediaFillPct = mediaFillPct;
      calculatedMetrics.fmRatio = round2(fmRatio);
      calculatedMetrics.doMgL = round2(doMgL);

      if (missingMbbrAir) {
        blockReasons.push('⚠️ Chưa nối ống khí từ Trạm Thổi khí cho bể MBBR!');
      }
      if (hrtHours < 1.5) {
        blockReasons.push(`HRT bể MBBR = ${hrtHours.toFixed(1)} giờ < 1.5 giờ — nước chảy quá nhanh, màng sinh học không kịp xử lý!`);
      }
      if (fmRatio > 1.35) {
        blockReasons.push(`Bể MBBR quá tải sinh học (F/M = ${fmRatio.toFixed(2)} > 1.35) — hãy tăng thể tích hoặc tỉ lệ giá thể nhựa!`);
      }

      const isToxicShock =
        missingMbbrAir ||
        stream.upstreamChlorineShock ||
        stream.upstreamH2o2Shock ||
        stream.pH < 5.4 ||
        stream.pH > 9.4;

      let microbiologyState = 'healthy_vorticella_rotifer';
      let svi = 95;
      let bodEff = 0.08;
      let codEff = 0.06;
      let nh4Eff = 0.05;
      let fogEff = 0.1;
      let colorEff = 0.05;

      if (isToxicShock) {
        microbiologyState = 'shock_dead';
        svi = 50;
        waterQualityState = 'septic_black_dead';
        out.isSepticDead = true;
        warnings.push(
          missingMbbrAir
            ? '⚠️ Chưa nối ống khí! Giá thể nhựa không thể đảo trộn, màng vi sinh chết ngạt!'
            : 'Sốc độc hóa chất/pH làm bong tróc màng vi sinh trên giá thể MBBR!'
        );
        sfxCue = 'septic_failure_alarm';
      } else {
        const mediaFactor = clamp(0.74 + (mediaFillPct / 60) * 0.26, 0.74, 1.0);
        const hrtKinetic = 1 - Math.exp(-hrtHours / 1.25);
        const doKinetic = clamp(doMgL / (doMgL + 0.09), 0.35, 0.985);
        const fmFactor = fmRatio > 0.62 ? clamp(1 - (fmRatio - 0.62) * 0.4, 0.55, 0.96) : 1.0;
        const bodCodRatio = clamp(stream.bod5 / Math.max(1, stream.cod), 0.25, 0.75);
        const fentonBoost = stream.fentonTreated ? 0.1 : 0;
        const maxBioCod = clamp(0.78 + (bodCodRatio - 0.3) * 0.68 + fentonBoost, 0.76, 0.974);

        bodEff = clamp(0.99 * hrtKinetic * doKinetic * fmFactor * mediaFactor, 0.28, 0.982);
        codEff = clamp(maxBioCod * hrtKinetic * doKinetic * fmFactor * mediaFactor, 0.25, 0.965);
        nh4Eff = clamp(0.965 * clamp((doMgL - 0.5) / 1.35, 0.1, 1.0) * hrtKinetic * mediaFactor, 0.12, 0.97);
        fogEff = clamp(0.88 * doKinetic, 0.2, 0.9);
        colorEff = clamp((stream.recalcitrantDye && !stream.fentonTreated ? 0.15 : 0.6) * hrtKinetic, 0.05, 0.76);
        foamIntensity = 0.09;
        waterQualityState = 'healthy_biofloc';
        sfxCue = 'air_bubble_steady';
      }

      const removedBod = stream.bod5 * bodEff;
      const removedCod = stream.cod * codEff;
      const removedNh4 = stream.nh4 * nh4Eff;
      const assimN = Math.min(stream.tn * 0.65, removedBod * 0.048);
      let denitrifiedN = 0;
      if (stream.hasAnoxicBeforeAero && stream.anoxicDesign && !isToxicShock) {
        const ir = stream.anoxicDesign.irRatioPct / 100;
        const theoDenit = ir / (1 + ir);
        const remainingN = Math.max(0, stream.tn - assimN);
        denitrifiedN = Math.min(remainingN * 0.9, (removedNh4 + remainingN * 0.35) * theoDenit * 1.05);
        if (utilityLinks && !utilityLinks.rasConnected) denitrifiedN *= 0.5;
      }

      out.bod5 = round1(Math.max(4, stream.bod5 - removedBod));
      out.cod = round1(Math.max(18, stream.cod - removedCod));
      out.nh4 = round1(Math.max(0.5, stream.nh4 - removedNh4));
      out.tn = round1(Math.max(out.nh4 + 1.5, stream.tn - assimN - denitrifiedN));
      out.fog = round1(Math.max(1.2, stream.fog * (1 - fogEff)));
      out.color = round1(Math.max(14, stream.color * (1 - colorEff)));

      out.aeroVisited = true;
      out.needsClarifier = true;
      out.clarifiedAfterAero = false;
      out.mlssCarryoverMgL = 1800;
      out.tss = 1050;
      out.svi = svi;
      out.microbiologyState = microbiologyState;

      const wasKgDay = round1(0.36 * ((Q * removedBod) / 1000));
      out.bioSludgeKgDay = round1(stream.bioSludgeKgDay + wasKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + wasKgDay);

      calculatedMetrics.bodRemovalPct = Math.round(bodEff * 100);
      calculatedMetrics.nh4RemovalPct = Math.round(nh4Eff * 100);
      calculatedMetrics.svi = svi;
      calculatedMetrics.microbiologyState = microbiologyState;
      calculatedMetrics.wasKgDay = wasKgDay;

      // Media purchase cost (~12M VND/m3 of plastic carriers)
      const mediaCostVnd = volM3 * (mediaFillPct / 100) * 12_000_000;
      capexBaseVnd = 165_000_000 + 8_500_000 * volM3 + mediaCostVnd;
      const o2DemandKgDay = 1.25 * ((Q * removedBod) / 1000) + 4.5 * ((Q * removedNh4) / 1000) + 0.04 * biomassKg;
      const blowerKwhDay = Math.max(18, o2DemandKgDay * 0.9 * (airSupplyFactor / 100));
      annualOpexOperationalVnd += blowerKwhDay * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 24_000_000;
      calculatedMetrics.blowerKwhDay = round1(blowerKwhDay);

      mentorNote = `Bể MBBR (${mediaFillPct}% giá thể nhựa) gánh tải COD cao gấp đôi Aerotank trong nửa diện tích đất (cần bể Lắng phía sau).`;
      break;
    }

    case 'MBR': {
      const missingMbrAir = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.airConnectedTypes, 'MBR'));
      const volM3 = clamp(params.volumeM3, 15, 2000);
      const fluxLmh = clamp(params.fluxLmh, 10, 30);
      const airSupplyFactor = missingMbrAir ? 0 : clamp(params.airSupplyFactor, 70, 180);
      const mlssMgL = 9000;
      const hrtHours = volM3 / qM3h;
      const bodLoadKgDay = (Q * stream.bod5) / 1000;
      const biomassKg = (volM3 * mlssMgL) / 1000;
      const fmRatio = bodLoadKgDay / Math.max(0.1, biomassKg);
      const doMgL = missingMbrAir
        ? 0
        : clamp((2.6 * (airSupplyFactor / 100)) / Math.pow(clamp(fmRatio / 0.18, 0.55, 2.0), 0.28), 0.1, 6.2);

      calculatedMetrics.hrtHours = round2(hrtHours);
      calculatedMetrics.fluxLmh = fluxLmh;
      calculatedMetrics.fmRatio = round2(fmRatio);
      calculatedMetrics.doMgL = round2(doMgL);

      // Trap: Mandatory fine screen (SCR gapMm <= 6 mm) before MBR to prevent hair/trash tearing membranes!
      const coarseOrMissingScr = !stream.hasScreened || stream.scrGapMm === null || stream.scrGapMm > 6;
      if (coarseOrMissingScr) {
        clogRisk = 0.98;
        equipmentBroken = true;
        isOverflowing = true;
        overflowIntensity = 0.85;
        waterQualityState = 'clogged_overflow';
        blockReasons.push(
          stream.hasScreened
            ? `RÁCH & TẮC MÀNG MBR! Khe song chắn rác (${stream.scrGapMm} mm > 6 mm) để lọt tóc/rác quấn rách sợi màng — hãy chỉnh khe Chắn rác ≤ 6 mm!`
            : 'RÁCH & TẮC MÀNG MBR! Bắt buộc đặt Song chắn rác tinh (khe ≤ 6 mm) phía trước bể MBR!'
        );
        annualOpexOperationalVnd += 620_000_000;
        sfxCue = 'pressure_blowout_alarm';
      }
      if (missingMbrAir) {
        blockReasons.push('⚠️ Chưa nối ống khí sinh học & sục rửa màng từ Trạm Thổi khí cho bể MBR!');
      }
      if (hrtHours < 1.8) {
        blockReasons.push(`HRT bể MBR = ${hrtHours.toFixed(1)} giờ < 1.8 giờ — quá nhỏ để xử lý sinh học!`);
      }
      if (fluxLmh > 24 && !coarseOrMissingScr) {
        clogRisk = 0.65;
        warnings.push(`Thông lượng màng MBR (${fluxLmh} LMH > 24 LMH) quá cao — dễ nghẹt màng nhanh và tăng chi phí hóa chất rửa CIP.`);
      }

      const isToxicShock =
        missingMbrAir ||
        stream.upstreamChlorineShock ||
        stream.upstreamH2o2Shock ||
        stream.pH < 5.5 ||
        stream.pH > 9.3;

      let microbiologyState = 'healthy_vorticella_rotifer';
      let bodEff = 0.1;
      let codEff = 0.08;
      let nh4Eff = 0.06;
      let fogEff = 0.15;
      let colorEff = 0.1;

      if (isToxicShock) {
        microbiologyState = 'shock_dead';
        waterQualityState = 'septic_black_dead';
        out.isSepticDead = true;
        warnings.push('Sốc độc pH/Clo hoặc mất khí sục màng làm chết vi sinh bể MBR!');
        sfxCue = 'septic_failure_alarm';
      } else {
        const hrtKinetic = 1 - Math.exp(-hrtHours / 1.35);
        const doKinetic = clamp(doMgL / (doMgL + 0.08), 0.35, 0.99);
        const membraneIntact = coarseOrMissingScr ? 0.55 : 1.0;
        const bodCodRatio = clamp(stream.bod5 / Math.max(1, stream.cod), 0.25, 0.75);
        const fentonBoost = stream.fentonTreated ? 0.1 : 0;
        const maxBioCod = clamp(0.84 + (bodCodRatio - 0.3) * 0.55 + fentonBoost, 0.82, 0.98);

        bodEff = clamp(0.992 * hrtKinetic * doKinetic * membraneIntact, 0.35, 0.985);
        codEff = clamp(maxBioCod * hrtKinetic * doKinetic * membraneIntact, 0.3, 0.972);
        nh4Eff = clamp(0.975 * clamp((doMgL - 0.5) / 1.3, 0.1, 1.0) * hrtKinetic, 0.15, 0.978);
        fogEff = clamp(0.95 * membraneIntact, 0.3, 0.96);
        colorEff = clamp((stream.recalcitrantDye && !stream.fentonTreated ? 0.25 : 0.7) * hrtKinetic, 0.1, 0.82);
        if (!coarseOrMissingScr) {
          foamIntensity = 0.1;
          waterQualityState = 'healthy_biofloc';
          sfxCue = 'air_bubble_steady';
        }
      }

      const removedBod = stream.bod5 * bodEff;
      const removedCod = stream.cod * codEff;
      const removedNh4 = stream.nh4 * nh4Eff;
      const assimN = Math.min(stream.tn * 0.65, removedBod * 0.048);
      let denitrifiedN = 0;
      if (stream.hasAnoxicBeforeAero && stream.anoxicDesign && !isToxicShock) {
        const ir = stream.anoxicDesign.irRatioPct / 100;
        const remainingN = Math.max(0, stream.tn - assimN);
        denitrifiedN = Math.min(remainingN * 0.92, (removedNh4 + remainingN * 0.35) * (ir / (1 + ir)) * 1.1);
        if (utilityLinks && !utilityLinks.rasConnected) denitrifiedN *= 0.5;
      }

      out.bod5 = round1(Math.max(3, stream.bod5 - removedBod));
      out.cod = round1(Math.max(14, stream.cod - removedCod));
      out.nh4 = round1(Math.max(0.4, stream.nh4 - removedNh4));
      out.tn = round1(Math.max(out.nh4 + 1.2, stream.tn - assimN - denitrifiedN));
      out.fog = round1(Math.max(0.5, stream.fog * (1 - fogEff)));
      out.color = round1(Math.max(10, stream.color * (1 - colorEff)));

      // Submerged UF membrane achieves TSS < 2 mg/L and 99.9%+ Coliform removal, skipping CLAR & FILTER!
      out.aeroVisited = true;
      out.needsClarifier = false;
      out.clarifiedAfterAero = true;
      out.mlssCarryoverMgL = 0;
      out.tss = coarseOrMissingScr ? round1(Math.max(85, stream.tss * 0.5)) : round1(clamp(1.2 + (fluxLmh - 10) * 0.035, 1.1, 1.9));
      out.coliform = coarseOrMissingScr
        ? Math.round(stream.coliform * 0.4)
        : Math.max(150, Math.round(stream.coliform * 0.0005));
      if (!coarseOrMissingScr && !isToxicShock) {
        out.hasNfPreTreatment = true;
        out.hasRoPreTreatment = true;
      }
      out.svi = 90;
      out.microbiologyState = microbiologyState;

      const wasKgDay = round1(0.32 * ((Q * removedBod) / 1000));
      out.bioSludgeKgDay = round1(stream.bioSludgeKgDay + wasKgDay);
      out.sludgeLoadKgDay = round1(stream.sludgeLoadKgDay + wasKgDay);

      calculatedMetrics.bodRemovalPct = Math.round(bodEff * 100);
      calculatedMetrics.nh4RemovalPct = Math.round(nh4Eff * 100);
      calculatedMetrics.microbiologyState = microbiologyState;
      calculatedMetrics.wasKgDay = wasKgDay;

      // High CAPEX for membrane cassettes + high air-scour electricity OPEX
      const membraneAreaM2 = Math.max(40, (qM3h * 1000) / Math.max(10, fluxLmh));
      capexBaseVnd = 360_000_000 + 8_800_000 * volM3 + 1_350_000 * membraneAreaM2;
      const o2DemandKgDay = 1.25 * ((Q * removedBod) / 1000) + 4.5 * ((Q * removedNh4) / 1000) + 0.05 * biomassKg;
      const airScourKwhDay = membraneAreaM2 * 0.34;
      const totalKwhDay = Math.max(28, (o2DemandKgDay * 0.88 + airScourKwhDay) * (airSupplyFactor / 100));
      const membraneReplYr = membraneAreaM2 * 195_000;
      annualOpexOperationalVnd += totalKwhDay * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + membraneReplYr + 35_000_000;
      calculatedMetrics.blowerKwhDay = round1(totalKwhDay);
      calculatedMetrics.membraneAreaM2 = round1(membraneAreaM2);

      mentorNote = coarseOrMissingScr
        ? 'Hãy đặt Song chắn rác phía trước và kéo Khe hở xuống ≤ 6 mm để không rách màng MBR!'
        : `Bể MBR cho nước siêu trong (TSS = ${out.tss} mg/L < 2 mg/L, diệt >99.9% Coliform) — bỏ được cả Bể lắng lẫn Lọc áp lực và bảo vệ tốt cho NF/RO!`;
      break;
    }

    case 'CLAR': {
      const surfaceAreaM2 = clamp(params.surfaceAreaM2, 4, 260);
      const isMech = params.operationMode === 'mechanical_scraper';
      const slr = qM3h / surfaceAreaM2; // m3/m2.h
      const slrPeak = (qM3h * Kh) / surfaceAreaM2;

      calculatedMetrics.surfaceAreaM2 = surfaceAreaM2;
      calculatedMetrics.slrMh = round2(slr);
      calculatedMetrics.slrPeakMh = round2(slrPeak);

      if (slr > 2.2) {
        blockReasons.push(
          `Tải trọng bề mặt SLR = ${slr.toFixed(2)} m³/m²·h > 2.2 — nước chảy quá xiết làm bùn cuốn trôi tràn máng V-notch!`
        );
        isOverflowing = true;
        overflowIntensity = clamp((slr - 2.2) / 1.5 + 0.45, 0.5, 1.0);
        waterLevelRatio = 1.05;
        sfxCue = 'water_overflow_alarm';
      }

      // Compute sludge carryover over V-notch weir
      let carryover = 0.04;
      if (stream.svi > 200) {
        carryover += clamp((stream.svi - 200) / 180, 0.25, 0.72);
        warnings.push(
          `Bùn nở sợi từ Aerotank (SVI = ${stream.svi} mL/g > 200) nổi thành đám và tràn qua máng răng cưa V-notch!`
        );
      }
      if (slr > 1.2) {
        carryover += clamp((slr - 1.2) / 1.2, 0.22, 0.65);
        warnings.push(
          `Tải trọng bề mặt SLR = ${slr.toFixed(2)} m³/m²·h > 1.2 vượt ngưỡng tối ưu bể lắng sinh học — gây cuốn trôi bông bùn!`
        );
      }
      if (!isMech && Q >= 400) {
        carryover += 0.36;
        warnings.push(
          `Trạm lớn (Q = ${Q} m³/ngày) nhưng dùng bể lắng phễu đáy thủ công — bùn lưu lâu bị yếm khí nổi tảng tràn máng và tốn nặng nhân công hút bùn!`
        );
      }
      if (stream.microbiologyState === 'old_pinfloc') {
        carryover += stream.pinFlocOverAeration ? 0.26 : 0.14;
      }
      if (stream.microbiologyState === 'shock_dead') {
        carryover += 0.45;
      }

      // Rising sludge check when high Nitrate (NO3-N) enters clarifier under shock/unbuffered conditions
      const estimatedNo3 = Math.max(0, safePositive(stream.tn, 0) - safePositive(stream.nh4, 0));
      let risingSludgeTss = 0;
      if (
        stream.needsClarifier &&
        stream.isShockPhase &&
        ((stream.shockUnbuffered && estimatedNo3 > 16) || estimatedNo3 > 42 || (!isMech && Q >= 380 && estimatedNo3 > 25))
      ) {
        risingSludgeTss = round1(clamp(32 + (estimatedNo3 - 15) * 1.4, 32, 85));
        carryover += 0.34;
        waterQualityState = 'rising_sludge';
        calculatedMetrics.risingSludge = true;
        warnings.push(
          `BÙN NỔI (RISING SLUDGE)! Nitrat dư cao (~${round1(estimatedNo3)} mg/L NO₃⁻-N) khử thành khí N₂ trong lớp bùn đáy làm từng tảng bùn nổi phềnh tràn máng V-notch (+${risingSludgeTss} mg/L TSS)!`
        );
      }

      sludgeCarryover = round2(clamp(carryover, 0.02, 0.98));
      calculatedMetrics.sludgeCarryoverPct = Math.round(sludgeCarryover * 100);

      if (stream.needsClarifier) {
        out.clarifiedAfterAero = true;
        out.needsClarifier = false;
        out.mlssCarryoverMgL = 0;
        // Healthy clarifier reduces TSS to ~14–28 mg/L; severe carryover spikes TSS to 120–350+ mg/L!
        const baseCleanTss = isMech ? 16 : 22;
        const pinFlocTss = safePositive(stream.pinFlocTssPenalty, 0);
        const addedTss = (sludgeCarryover > 0.1 ? Math.pow(sludgeCarryover, 1.35) * 320 : 0) + pinFlocTss + risingSludgeTss;
        out.tss = round1(baseCleanTss + addedTss);
        if (pinFlocTss > 0) {
          warnings.push(
            `Bông bùn vỡ vụn (pin-floc do DO > 4.8 mg/L ở Aerotank) không lắng được, đẩy TSS sau lắng tăng thêm +${pinFlocTss} mg/L!`
          );
        }
        // Carried-over biomass also adds particulate BOD5 & COD
        if (addedTss > 15) {
          out.bod5 = round1(out.bod5 + addedTss * 0.28);
          out.cod = round1(out.cod + addedTss * 0.55);
          if (waterQualityState !== 'rising_sludge') waterQualityState = 'sludge_washout';
          sfxCue = isOverflowing ? sfxCue : 'sludge_carryover_splash';
        }
      } else {
        // Primary settling (e.g. if player placed CLAR before AERO!)
        out.tss = round1(stream.tss * 0.52);
        out.cod = round1(stream.cod * 0.78);
        out.bod5 = round1(stream.bod5 * 0.78);
        if (!stream.aeroVisited) {
          warnings.push(
            'Bể Lắng sinh học đang đặt TRƯỚC Aerotank (chỉ lắng sơ cấp) — bạn vẫn cần tách bùn SAU Aerotank nếu không muốn TSS đầu ra vượt 1.000 mg/L!'
          );
        }
      }

      // Economics
      capexBaseVnd = 92_000_000 + 11_500_000 * surfaceAreaM2 + (isMech ? 185_000_000 + 1_800_000 * surfaceAreaM2 : 0);
      if (isMech) {
        annualOpexOperationalVnd += 28_000_000 + 22_000 * Q;
      } else if (Q >= 400) {
        annualOpexOperationalVnd += 195_000_000 + 225_000 * Q;
      } else {
        annualOpexOperationalVnd += 24_000_000 + 28_000 * Q;
      }

      mentorNote =
        sludgeCarryover > 0.25
          ? 'Giảm SLR xuống ≤ 1.0 m³/m²·h, dùng cầu gạt bùn cơ giới cho trạm lớn và xử lý dứt điểm SVI ở Aerotank.'
          : `Bể lắng tách bùn êm ái (SLR = ${slr.toFixed(2)} m³/m²·h), nước trong vắt qua máng răng cưa V-notch (TSS còn ${out.tss} mg/L).`;
      break;
    }

    case 'LAMELLA': {
      const surfaceAreaM2 = clamp(params.surfaceAreaM2, 3, 140);
      const plateAngleDeg = clamp(params.plateAngleDeg, 45, 60);
      // Inclined plate multiplier (~2.5x settling surface in compact footprint)
      const angleEff = 1 - Math.abs(plateAngleDeg - 55) * 0.015;
      const effectiveAreaM2 = surfaceAreaM2 * 2.5 * angleEff;
      const slrEff = qM3h / effectiveAreaM2;

      calculatedMetrics.surfaceAreaM2 = surfaceAreaM2;
      calculatedMetrics.effectiveAreaM2 = round1(effectiveAreaM2);
      calculatedMetrics.plateAngleDeg = plateAngleDeg;
      calculatedMetrics.slrEffMh = round2(slrEff);

      if (slrEff > 2.2) {
        blockReasons.push(
          `Tải trọng hiệu dụng Lamella SLR_eff = ${slrEff.toFixed(2)} m³/m²·h > 2.2 — tràn cặn qua khối tấm lắng nghiêng!`
        );
        isOverflowing = true;
        overflowIntensity = 0.7;
        waterLevelRatio = 1.04;
        sfxCue = 'water_overflow_alarm';
      }

      let carryover = 0.04;
      if (stream.svi > 200) {
        carryover += clamp((stream.svi - 200) / 200, 0.22, 0.65);
        warnings.push(`Bùn nở sợi (SVI = ${stream.svi}) bám kẹt trên các tấm nghiêng Lamella gây trôi cặn!`);
      }
      if (slrEff > 1.2) {
        carryover += clamp((slrEff - 1.2) / 1.2, 0.2, 0.55);
        warnings.push(`SLR hiệu dụng = ${slrEff.toFixed(2)} > 1.2 m³/m²·h — nên mở rộng diện tích bể Lamella.`);
      }
      if (plateAngleDeg < 50) {
        clogRisk = 0.35;
        warnings.push(`Góc nghiêng tấm ${plateAngleDeg}° hơi thoải, bùn dễ bám tấm cần xịt rửa thường xuyên hơn.`);
      }

      if (stream.microbiologyState === 'old_pinfloc') {
        carryover += stream.pinFlocOverAeration ? 0.24 : 0.12;
      }
      const lamellaNo3 = Math.max(0, safePositive(stream.tn, 0) - safePositive(stream.nh4, 0));
      let lamellaRisingTss = 0;
      if (
        stream.needsClarifier &&
        stream.isShockPhase &&
        ((stream.shockUnbuffered && lamellaNo3 > 18) || lamellaNo3 > 45)
      ) {
        lamellaRisingTss = round1(clamp(28 + (lamellaNo3 - 16) * 1.2, 28, 75));
        carryover += 0.3;
        waterQualityState = 'rising_sludge';
        calculatedMetrics.risingSludge = true;
        warnings.push(
          `BÙN NỔI (RISING SLUDGE) tại Lamella! Nitrat dư cao (~${round1(lamellaNo3)} mg/L) gây nổi mảng bùn qua cụm tấm nghiêng (+${lamellaRisingTss} mg/L TSS)!`
        );
      }

      sludgeCarryover = round2(clamp(carryover, 0.02, 0.95));
      calculatedMetrics.sludgeCarryoverPct = Math.round(sludgeCarryover * 100);

      if (stream.needsClarifier) {
        out.clarifiedAfterAero = true;
        out.needsClarifier = false;
        out.mlssCarryoverMgL = 0;
        const pinFlocTss = safePositive(stream.pinFlocTssPenalty, 0);
        const addedTss = (sludgeCarryover > 0.1 ? Math.pow(sludgeCarryover, 1.35) * 280 : 0) + pinFlocTss + lamellaRisingTss;
        out.tss = round1(15 + addedTss);
        if (pinFlocTss > 0) {
          warnings.push(
            `Bông bùn vỡ mịn (pin-floc từ Aerotank DO > 4.8 mg/L) trôi qua tấm nghiêng Lamella (+${pinFlocTss} mg/L TSS)!`
          );
        }
        if (addedTss > 15) {
          out.bod5 = round1(out.bod5 + addedTss * 0.25);
          out.cod = round1(out.cod + addedTss * 0.5);
          if (waterQualityState !== 'rising_sludge') waterQualityState = 'sludge_washout';
        }
      } else {
        out.tss = round1(stream.tss * 0.45);
        out.cod = round1(stream.cod * 0.78);
        out.bod5 = round1(stream.bod5 * 0.78);
      }

      capexBaseVnd = 145_000_000 + 19_500_000 * surfaceAreaM2;
      const foulingExtra = stream.fog > 40 || stream.svi > 180 ? 45_000_000 : 0;
      annualOpexOperationalVnd += 34_000_000 + 32_000 * Q + foulingExtra;

      mentorNote = `Bể lắng Lamella (${plateAngleDeg}°) đạt diện tích lắng hiệu dụng ${round1(effectiveAreaM2)} m² trong mặt bằng siêu gọn, tiết kiệm ~60% quỹ đất so với bể lắng tròn thường!`;
      break;
    }

    case 'FILTER': {
      const filtrationRateMh = clamp(params.filtrationRateMh, 2, 25);
      const isCarbon = params.filterMedia === 'sand_carbon';
      const filterAreaM2 = qM3h / filtrationRateMh;

      calculatedMetrics.filtrationRateMh = filtrationRateMh;
      calculatedMetrics.filterAreaM2 = round2(filterAreaM2);
      calculatedMetrics.filterMedia = params.filterMedia;

      if (filtrationRateMh > 15) {
        blockReasons.push(
          `Tốc độ lọc áp lực v = ${filtrationRateMh} m/h > 15 m/h — phá vỡ tầng vật liệu lọc và đẩy cặn xuyên qua bồn!`
        );
        isOverflowing = true;
        overflowIntensity = 0.75;
        sfxCue = 'water_overflow_alarm';
      }

      // Critical clogging trap when TSS > 80 (e.g., placed before clarifier or after clarifier failure!)
      if (stream.tss > 80) {
        isOverflowing = true;
        overflowIntensity = 0.95;
        clogRisk = 1.0;
        equipmentBroken = true;
        waterLevelRatio = 1.08;
        waterQualityState = 'clogged_overflow';
        warnings.push(
          `NGHẸT CỨNG BỒN LỌC ÁP LỰC! TSS đầu vào = ${Math.round(stream.tss)} mg/L (> 80 mg/L) làm bít tắc tầng cát/than, tăng áp quá mức và tràn ngược!`
        );
        downstreamImpacts.push('Bồn lọc bị bít tắc phải thay toàn bộ vật liệu lọc và mất tác dụng xử lý tinh.');
        sfxCue = 'pressure_blowout_alarm';
        // Very poor removal when blinded/bypassed
        out.tss = round1(stream.tss * 0.82);
        annualOpexOperationalVnd += 480_000_000;
      } else {
        clogRisk = clamp(stream.tss / 160, 0.05, 0.45);
        const ratePenalty = filtrationRateMh > 11 ? 0.85 : 1.0;
        if (isCarbon) {
          const dyeFilterColorEff = stream.recalcitrantDye && !stream.fentonTreated ? 0.48 : 0.8;
          out.tss = round1(Math.max(3, stream.tss * (1 - 0.76 * ratePenalty)));
          out.cod = round1(Math.max(12, stream.cod * (1 - 0.52 * ratePenalty)));
          out.bod5 = round1(Math.max(5, stream.bod5 * (1 - 0.38 * ratePenalty)));
          out.color = round1(Math.max(8, stream.color * (1 - dyeFilterColorEff * ratePenalty)));
          out.fog = round1(Math.max(0.5, stream.fog * (1 - 0.55 * ratePenalty)));
        } else {
          out.tss = round1(Math.max(5, stream.tss * (1 - 0.65 * ratePenalty)));
          out.cod = round1(Math.max(15, stream.cod * (1 - 0.16 * ratePenalty)));
          out.bod5 = round1(Math.max(6, stream.bod5 * (1 - 0.14 * ratePenalty)));
          out.color = round1(Math.max(12, stream.color * (1 - 0.18 * ratePenalty)));
        }
        out.hasNfPreTreatment = true;
        sfxCue = 'pressure_filter_hum';
      }

      capexBaseVnd =
        145_000_000 +
        18_500_000 * filterAreaM2 +
        (isCarbon ? 68_000_000 + 5_500_000 * filterAreaM2 : 0);
      annualOpexOperationalVnd += isCarbon
        ? 65_000_000 + 92_000 * Q
        : 32_000_000 + 36_000 * Q;

      mentorNote =
        stream.tss > 80
          ? 'Tuyệt đối đặt Lọc áp lực SAU bể Lắng (TSS ≤ 80 mg/L) để không bị bít tắc và tràn áp!'
          : isCarbon
            ? `Lớp than hoạt tính hấp phụ sâu độ màu (còn ${out.color} Pt-Co) và COD trơ (còn ${out.cod} mg/L), đạt chuẩn Cột A sắc nét.`
            : 'Lọc áp lực khử tốt cặn TSS mịn; nếu cần khử độ màu nhuộm/COD khó phân hủy hãy chuyển sang lõi Cát + Than hoạt tính.';
      break;
    }

    case 'UF': {
      const fluxLmh = clamp(params.fluxLmh, 30, 80);
      const isAutoCip = (params.backwashMode || 'auto_cip') === 'auto_cip';
      const memAreaM2 = Math.max(25, (qM3h * 1000) / fluxLmh);

      calculatedMetrics.fluxLmh = fluxLmh;
      calculatedMetrics.membraneAreaM2 = round1(memAreaM2);
      calculatedMetrics.backwashMode = isAutoCip ? 'auto_cip' : 'manual';

      if (stream.tss > 100) {
        isOverflowing = true;
        overflowIntensity = 0.9;
        clogRisk = 1.0;
        equipmentBroken = true;
        waterQualityState = 'clogged_overflow';
        blockReasons.push(
          `NGHẸT MÀNG SIÊU LỌC UF! TSS đầu vào = ${Math.round(stream.tss)} mg/L (> 100 mg/L) làm bít sợi màng — hãy đặt UF SAU Bể lắng hoặc SBR!`
        );
        out.tss = round1(stream.tss * 0.72);
        annualOpexOperationalVnd += 460_000_000;
        sfxCue = 'pressure_blowout_alarm';
      } else {
        clogRisk = clamp(stream.tss / 180 + (fluxLmh > 70 ? 0.25 : 0), 0.05, 0.55);
        if (!isAutoCip && Q >= 400) {
          warnings.push('Trạm công suất lớn nên bật rửa ngược CIP tự động để tránh tắc màng UF.');
        }
        // Blocks 99% TSS, 99.9% bacteria/Coliform, colloidal COD & FOG
        out.tss = round1(Math.max(0.5, stream.tss * 0.01));
        out.coliform = Math.max(60, Math.round(stream.coliform * 0.001));
        out.cod = round1(Math.max(10, stream.cod * 0.72));
        out.bod5 = round1(Math.max(4, stream.bod5 * 0.74));
        out.fog = round1(Math.max(0.3, stream.fog * 0.35));
        out.color = round1(Math.max(8, stream.color * 0.8));
        out.hasNfPreTreatment = true;
        out.hasRoPreTreatment = true;
        sfxCue = 'pressure_filter_hum';
      }

      calculatedMetrics.tssRemovalPct = stream.tss > 100 ? 28 : 99;

      capexBaseVnd = 220_000_000 + 1_150_000 * memAreaM2 + (isAutoCip ? 65_000_000 : 0);
      const ufPumpKw = Math.max(1.2, (qM3h * 2.2 * 100) / (3600 * 0.7));
      annualOpexOperationalVnd +=
        ufPumpKw * 24 * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH +
        memAreaM2 * 135_000 +
        (isAutoCip ? 24_000_000 : 88_000_000);
      calculatedMetrics.powerKw = round2(ufPumpKw);

      mentorNote =
        stream.tss > 100
          ? 'Đặt Màng siêu lọc UF SAU Bể lắng để bảo vệ sợi màng (TSS ≤ 100 mg/L).'
          : `Màng siêu lọc UF chặn 99% TSS (còn ${out.tss} mg/L) và vi khuẩn — sẵn sàng làm lá chắn bảo vệ cho màng NF / RO!`;
      break;
    }

    case 'NF': {
      const pressureBar = clamp(params.pressureBar, 5, 12);
      const recoveryPct = clamp(params.recoveryPct, 65, 85);
      const hasPre = Boolean(stream.hasNfPreTreatment);

      calculatedMetrics.pressureBar = pressureBar;
      calculatedMetrics.recoveryPct = recoveryPct;
      calculatedMetrics.hasPreTreatment = hasPre;

      if (!hasPre) {
        // Fouling trap! NF without UF / FILTER / MBR -> severe fouling & failure
        clogRisk = 1.0;
        equipmentBroken = true;
        isOverflowing = true;
        overflowIntensity = 0.92;
        waterQualityState = 'clogged_overflow';
        blockReasons.push(
          'TẮC MÀNG NANO (NF) NGHIÊM TRỌNG (FOULING)! Phải đặt Màng UF, Lọc áp lực hoặc MBR phía trước để chặn cặn bảo vệ màng NF!'
        );
        warnings.push('Màng Nano NF bị bít tắc hoàn toàn do thiếu tiền xử lý UF / Lọc áp lực / MBR!');
        out.color = round1(stream.color * 0.78);
        out.cod = round1(stream.cod * 0.85);
        out.tss = round1(stream.tss * 0.75);
        calculatedMetrics.colorRemovalPct = 22;
        annualOpexOperationalVnd += 720_000_000;
        sfxCue = 'pressure_blowout_alarm';
      } else {
        const pFactor = clamp(0.85 + ((pressureBar - 5) / 7) * 0.15, 0.85, 1.0);
        // Removes 85–95% textile dye color, divalent ions, heavy metals & colloidal COD
        const colorRem = clamp(0.85 + ((pressureBar - 5) / 7) * 0.1, 0.85, 0.95);
        const codRem = clamp(0.76 * pFactor, 0.65, 0.82);
        const bodRem = clamp(0.65 * pFactor, 0.55, 0.72);
        out.color = round1(Math.max(4, stream.color * (1 - colorRem)));
        out.cod = round1(Math.max(8, stream.cod * (1 - codRem)));
        out.bod5 = round1(Math.max(3, stream.bod5 * (1 - bodRem)));
        out.tss = round1(Math.max(0.4, stream.tss * 0.05));
        out.fog = round1(Math.max(0.2, stream.fog * 0.25));
        out.nh4 = round1(Math.max(0.4, stream.nh4 * 0.58));
        out.tn = round1(Math.max(out.nh4 + 0.8, stream.tn * 0.58));
        out.salinity = Math.max(0, Math.round(stream.salinity * 0.4));
        out.coliform = Math.max(30, Math.round(stream.coliform * 0.0005));
        calculatedMetrics.colorRemovalPct = Math.round(colorRem * 100);
        calculatedMetrics.codRemovalPct = Math.round(codRem * 100);
        clogRisk = 0.08;
        sfxCue = 'pressure_filter_hum';
      }

      capexBaseVnd = 320_000_000 + 620_000 * Q + pressureBar * 12_000_000;
      const nfPumpKw = Math.max(2.2, (qM3h * pressureBar * 100) / (3600 * 0.72) * 1.15);
      annualOpexOperationalVnd +=
        nfPumpKw * 24 * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 85_000_000 + 115_000 * Q;
      calculatedMetrics.powerKw = round2(nfPumpKw);

      mentorNote = !hasPre
        ? 'Hãy đặt Màng siêu lọc UF, Lọc áp lực hoặc MBR ngay TRƯỚC màng Nano NF để chống tắc màng!'
        : `Màng Nano NF khử sạch ${calculatedMetrics.colorRemovalPct}% độ màu (còn ${out.color} Pt-Co) & kim loại nặng — đạt chuẩn tái sử dụng!`;
      break;
    }

    case 'RO': {
      const pressureBar = clamp(params.pressureBar, 10, 25);
      const recoveryPct = clamp(params.recoveryPct, 60, 85);
      const hasRoPre = Boolean(stream.hasRoPreTreatment);

      calculatedMetrics.pressureBar = pressureBar;
      calculatedMetrics.recoveryPct = recoveryPct;
      calculatedMetrics.hasRoPreTreatment = hasRoPre;

      if (!hasRoPre) {
        // Instant catastrophic RO fouling without UF or MBR!
        clogRisk = 1.0;
        equipmentBroken = true;
        isOverflowing = true;
        overflowIntensity = 0.96;
        waterQualityState = 'clogged_overflow';
        blockReasons.push(
          'HỎNG & TẮC MÀNG RO TỨC THÌ! Bắt buộc đặt Màng siêu lọc UF hoặc Bể màng MBR bảo vệ phía trước màng RO!'
        );
        warnings.push('Màng thẩm thấu ngược RO hỏng tức thì do thiếu lá chắn UF hoặc MBR phía trước!');
        out.cod = round1(stream.cod * 0.88);
        out.color = round1(stream.color * 0.88);
        out.tss = round1(stream.tss * 0.85);
        calculatedMetrics.codRemovalPct = 12;
        calculatedMetrics.colorRemovalPct = 12;
        annualOpexOperationalVnd += 980_000_000;
        sfxCue = 'pressure_blowout_alarm';
      } else {
        const pFactor = clamp(0.95 + ((pressureBar - 10) / 15) * 0.035, 0.95, 0.985);
        // Ultra-pure permeate: >95% COD, BOD, Color, TDS/Salinity, NH4, Coliform!
        out.cod = round1(Math.max(2.5, stream.cod * (1 - pFactor)));
        out.bod5 = round1(Math.max(1.2, stream.bod5 * (1 - Math.min(0.985, pFactor + 0.005))));
        out.color = round1(Math.max(1.0, stream.color * (1 - Math.min(0.985, pFactor + 0.008))));
        out.tss = round1(Math.max(0.2, stream.tss * 0.02));
        out.fog = round1(Math.max(0.1, stream.fog * 0.04));
        out.nh4 = round1(Math.max(0.15, stream.nh4 * (1 - 0.95)));
        out.tn = round1(Math.max(0.5, stream.tn * (1 - 0.94)));
        out.salinity = 0;
        out.coliform = Math.max(10, Math.round(stream.coliform * 0.00005));
        calculatedMetrics.codRemovalPct = Math.round(pFactor * 100);
        calculatedMetrics.colorRemovalPct = Math.round(Math.min(0.985, pFactor + 0.008) * 100);
        calculatedMetrics.tdsRemovalPct = 97;
        clogRisk = 0.08;
        sfxCue = 'pressure_filter_hum';
      }

      // Highest CAPEX & high-pressure pumping electricity OPEX
      capexBaseVnd = 460_000_000 + 920_000 * Q + pressureBar * 16_000_000;
      const roPumpKw = Math.max(4.5, (qM3h * pressureBar * 100) / (3600 * 0.7) * 1.32);
      annualOpexOperationalVnd +=
        roPumpKw * 24 * DAYS_PER_YEAR * ELECTRICITY_VND_PER_KWH + 145_000_000 + 185_000 * Q;
      calculatedMetrics.powerKw = round2(roPumpKw);

      mentorNote = !hasRoPre
        ? 'Bắt buộc lắp Màng siêu lọc UF hoặc MBR ngay TRƯỚC màng RO để nước đạt SDI < 3, tránh hỏng màng tức thì!'
        : `Màng RO lọc siêu tinh khiết (>95% COD, màu, muối — COD còn ${out.cod} mg/L), tái sử dụng tới ${recoveryPct}% nước sạch tuần hoàn!`;
      break;
    }

    case 'DISINF': {
      const missingChem = Boolean(utilityLinks && !hasUtilityLink(utilityLinks.chemConnectedTypes, 'DISINF'));
      const contactTimeMin = clamp(params.contactTimeMin, 5, 60);
      const cl2DoseMgL = missingChem ? 0 : clamp(params.cl2DoseMgL, 1, 15);
      const volM3 = qM3h * (contactTimeMin / 60);

      calculatedMetrics.contactTimeMin = contactTimeMin;
      calculatedMetrics.cl2DoseMgL = cl2DoseMgL;
      calculatedMetrics.volumeM3 = round1(volM3);

      if (missingChem) {
        blockReasons.push('⚠️ Chưa nối ống hóa chất!');
      }
      if (contactTimeMin < 15) {
        blockReasons.push(
          `Thời gian tiếp xúc khử trùng = ${contactTimeMin} phút < 15 phút — không đủ diệt Coliform đạt QCVN!`
        );
      }

      // Effective CT (Concentration * Time) hindered by high COD/TSS chlorine demand
      const cl2Demand = clamp(stream.tss * 0.02 + stream.cod * 0.008, 0.5, 8.0);
      const effectiveCl2 = missingChem ? 0 : Math.max(0.2, cl2DoseMgL - cl2Demand * 0.45);
      const ctValue = effectiveCl2 * contactTimeMin;
      const logKill = missingChem ? 0 : clamp(ctValue / 22, 0.5, 4.2);

      // Realistic breakpoint chlorine residual after organic, ammonia & contact-time decay
      const totalCl2Decay = clamp(
        2.3 + stream.tss * 0.025 + stream.cod * 0.014 + stream.nh4 * 0.12 + contactTimeMin * 0.032,
        2.5,
        9.0
      );
      const residualCl2MgL = missingChem ? 0 : round2(Math.max(0.12, cl2DoseMgL - totalCl2Decay));
      const residualLimit = levelConfig?.limits?.residualCl2Max ?? 1.0;

      out.coliform = missingChem
        ? Math.round(stream.coliform)
        : Math.max(120, Math.round(stream.coliform / Math.pow(10, logKill)));
      out.color = missingChem
        ? stream.color
        : round1(Math.max(8, stream.color * (1 - clamp(cl2DoseMgL * 0.025, 0.04, 0.22))));
      out.cl2ResidualMgL = residualCl2MgL;
      calculatedMetrics.residualCl2MgL = residualCl2MgL;
      // Propagate chlorine shock warning if any biological unit appears AFTER DISINF!
      if (!missingChem) {
        out.upstreamChlorineShock = true;
      }

      if (residualCl2MgL > residualLimit) {
        warnings.push(
          `BẪY QUÁ LIỀU CLO! Clo dư đầu ra = ${residualCl2MgL.toFixed(2)} mg/L > ${residualLimit.toFixed(1)} mg/L (độc thủy sinh nguồn tiếp nhận) → VƯỢT QCVN (0★)!`
        );
        sfxCue = 'septic_failure_alarm';
      } else if (cl2DoseMgL > 10) {
        warnings.push(
          `Châm Clo quá cao (${cl2DoseMgL} mg/L) gây dư Clo độc hại cho thủy sinh nguồn tiếp nhận và ăn mòn mạnh vật liệu bể.`
        );
      }
      if (out.coliform > (levelConfig?.limits?.coliform || 5000)) {
        warnings.push(
          `Coliform sau khử trùng còn ${out.coliform.toLocaleString('en-US')} MPN/100mL — cần tăng liều Clo hoặc thời gian tiếp xúc (≥ 25 phút).`
        );
      }

      capexBaseVnd = 65_000_000 + 8_500_000 * volM3 + 35_000_000;
      const cl2CostYr = Q * cl2DoseMgL * 1e-6 * DAYS_PER_YEAR * 18_000_000;
      annualOpexOperationalVnd += cl2CostYr + 16_000_000;

      if (residualCl2MgL <= residualLimit) sfxCue = 'chlorine_zigzag_flow';
      mentorNote =
        residualCl2MgL > residualLimit
          ? `Clo dư = ${residualCl2MgL.toFixed(2)} mg/L vượt giới hạn ${residualLimit.toFixed(1)} mg/L! Hãy giảm liều châm Clo xuống khoảng 3.5–5.0 mg/L kết hợp tăng thời gian tiếp xúc 25–35 phút.`
          : out.coliform <= (levelConfig?.limits?.coliform || 5000)
            ? `Kênh khử trùng ziczac đạt Coliform ${out.coliform.toLocaleString('en-US')} MPN/100mL, Clo dư an toàn ${residualCl2MgL.toFixed(2)} mg/L (≤ ${residualLimit.toFixed(1)}).`
            : 'Tăng thời gian tiếp xúc lên 30 phút và liều Clo lên 4–5 mg/L (sau khi giảm sạch TSS/COD) để đạt QCVN Coliform mà không dư Clo.';
      break;
    }

    case 'SLUDGE': {
      const equipmentType = params.equipmentType || 'screw_press';
      const capacityKgDay = clamp(params.capacityKgDay, 20, 3000);
      const polymerDoseKgT = clamp(params.polymerDoseKgT, 2, 10);

      // Total plant dry sludge load (minimum floor for realistic sizing)
      const incomingSludgeKgDay = Math.max(
        round1(stream.sludgeLoadKgDay),
        round1((Q * 0.12)) // baseline primary/maintenance solids
      );
      const loadRatio = incomingSludgeKgDay / Math.max(1, capacityKgDay);

      calculatedMetrics.sludgeGeneratedKgDay = incomingSludgeKgDay;
      calculatedMetrics.capacityKgDay = capacityKgDay;
      calculatedMetrics.loadRatioPct = Math.round(loadRatio * 100);
      calculatedMetrics.equipmentType = equipmentType;

      // Cake dry solids (%) and unit economics by equipment type
      const techConfig = {
        drying_bed: {
          labelVi: 'Sân phơi bùn thủ công',
          baseCapex: 48_000_000,
          capexPerKg: 420_000,
          baseDsPct: 24,
          powerAndLaborPerKgYr: 620_000,
        },
        belt_press: {
          labelVi: 'Máy ép bùn băng tải',
          baseCapex: 255_000_000,
          capexPerKg: 680_000,
          baseDsPct: 21,
          powerAndLaborPerKgYr: 420_000,
        },
        filter_press: {
          labelVi: 'Máy ép bùn khung bản',
          baseCapex: 305_000_000,
          capexPerKg: 760_000,
          baseDsPct: 30,
          powerAndLaborPerKgYr: 460_000,
        },
        screw_press: {
          labelVi: 'Máy ép bùn trục vít',
          baseCapex: 355_000_000,
          capexPerKg: 820_000,
          baseDsPct: 23,
          powerAndLaborPerKgYr: 310_000,
        },
      }[equipmentType] || {
        labelVi: 'Máy ép bùn trục vít',
        baseCapex: 355_000_000,
        capexPerKg: 820_000,
        baseDsPct: 23,
        powerAndLaborPerKgYr: 310_000,
      };

      // Polymer effect on cake dryness
      const polymerEff = polymerDoseKgT < 3.5 ? 0.78 : polymerDoseKgT <= 7 ? 1.0 : 1.02;
      const cakeDsPct = round1(techConfig.baseDsPct * polymerEff);
      calculatedMetrics.cakeDrySolidsPct = cakeDsPct;

      // Capacity overload check!
      const processedKgDay = Math.min(incomingSludgeKgDay, capacityKgDay);
      const overflowKgDay = Math.max(0, incomingSludgeKgDay - capacityKgDay);

      if (loadRatio > 1.1) {
        isOverflowing = true;
        overflowIntensity = clamp((loadRatio - 1.0) * 0.85, 0.45, 1.0);
        waterLevelRatio = 1.06;
        waterQualityState = 'sludge_overflow';
        clogRisk = 0.85;
        warnings.push(
          `QUÁ TẢI NHÁNH BÙN! Lượng bùn phát sinh ${incomingSludgeKgDay} kg khô/ngày vượt công suất máy (${capacityKgDay} kg/ngày) → Tràn bể chứa bùn và phải thuê xe hút bùn lỏng tốn gấp 4 lần chi phí!`
        );
        sfxCue = 'sludge_overflow_alarm';
      } else {
        sfxCue = equipmentType === 'drying_bed' ? 'ambient_wind_yard' : 'sludge_press_hum';
      }

      if (polymerDoseKgT < 3) {
        warnings.push('Liều Polymer < 3 kg/tấn bùn khô làm bánh bùn nhão ướt, tăng trọng lượng & chi phí chở đổ thải.');
      } else if (polymerDoseKgT > 8) {
        warnings.push('Liều Polymer > 8 kg/tấn bùn khô gây lãng phí hóa chất mà không làm bánh bùn khô thêm đáng kể.');
      }

      // Cost of properly dewatered cake disposal (~600 VND / kg wet cake)
      const wetCakeKgDay = processedKgDay / (cakeDsPct / 100);
      const dewateredDisposalYr = wetCakeKgDay * DAYS_PER_YEAR * 600;
      // Polymer chemical cost (~95,000 VND / kg polymer)
      const polymerCostYr =
        equipmentType === 'drying_bed'
          ? 0
          : (processedKgDay / 1000) * polymerDoseKgT * DAYS_PER_YEAR * 95_000;
      const operationCostYr = processedKgDay * techConfig.powerAndLaborPerKgYr;

      // Excess un-dewatered liquid sludge hauled by vacuum tanker at 4x normal unit disposal cost!
      const normalUnitCostPerKgDayYr = (1 / 0.22) * DAYS_PER_YEAR * 600; // ~995,454 VND/(kg dry/day)/yr
      const emergencyLiquidHaulingYr = overflowKgDay * normalUnitCostPerKgDayYr * 4.0;

      capexBaseVnd = techConfig.baseCapex + techConfig.capexPerKg * capacityKgDay;
      annualOpexOperationalVnd += dewateredDisposalYr + polymerCostYr + operationCostYr + emergencyLiquidHaulingYr;
      calculatedMetrics.emergencyLiquidHaulingVnd = Math.round(emergencyLiquidHaulingYr);

      mentorNote = isOverflowing
        ? `Nâng công suất cụm xử lý bùn lên ít nhất ${Math.ceil(incomingSludgeKgDay * 1.15)} kg khô/ngày để chấm dứt tràn bùn và cắt giảm 4 lần phí xe hút bùn lỏng!`
        : `${techConfig.labelVi} xử lý gọn ${incomingSludgeKgDay} kg bùn khô/ngày (độ khô bánh bùn ${cakeDsPct}%).`;
      break;
    }

    default:
      break;
  }

  // =========================================================================
  // MATERIAL COST, CORROSION & FOOTPRINT
  // =========================================================================
  const footprintM2 = calculateModuleFootprintM2(moduleType, params, Q);
  const capexVnd = Math.round(safePositive(capexBaseVnd) * materialEval.capexMultiplier);
  const annualMaterialMaintVnd = Math.round(capexVnd * materialEval.annualMaintRate);
  const corrosionDowntimeOpexVnd = Math.round(safePositive(capexBaseVnd) * (materialEval.corrosionDowntimeRate || 0));

  annualOpexOperationalVnd = Math.round(safePositive(annualOpexOperationalVnd) + corrosionDowntimeOpexVnd);
  const annualOpexVnd = annualOpexOperationalVnd + annualMaterialMaintVnd;
  const tco3YearsVnd = capexVnd + 3 * annualOpexVnd;

  if (materialEval.status === 'severe_corrosion') {
    warnings.push(`[Ăn mòn nghiêm trọng] ${materialEval.reasonVi}`);
  } else if (materialEval.status === 'moderate_corrosion') {
    warnings.push(`[Ăn mòn vật liệu] ${materialEval.reasonVi}`);
  } else if (materialEval.status === 'over_spec_expensive') {
    warnings.push(`[Dư thừa vật liệu] ${materialEval.reasonVi}`);
  }

  // Compute 3D water visuals for this module's outgoing water
  const fogCarryover = clamp(out.fog / 180, 0, 1);
  const waterVisuals = computeWaterVisuals(out, out.microbiologyState, fogCarryover);

  const canProceed = blockReasons.length === 0;
  const status = !canProceed ? 'blocked' : warnings.length > 0 ? 'warning' : 'ok';

  return {
    moduleType,
    nameVi: spec.nameVi,
    params,
    status,
    canProceed,
    calculatedMetrics,
    footprintM2,
    blockReasons,
    warnings,
    downstreamImpacts,
    materialEval,
    capexVnd,
    annualOpexOperationalVnd,
    annualMaterialMaintVnd,
    annualOpexVnd,
    tco3YearsVnd,
    mentorNote,
    effluentStream: out,
    visualEffects: {
      isOverflowing,
      overflowIntensity: round2(overflowIntensity),
      waterLevelRatio: round2(waterLevelRatio),
      waterQualityState,
      waterColorHex: waterVisuals.waterColorHex,
      turbidity: waterVisuals.turbidity,
      clarityPct: waterVisuals.clarityPct,
      foamIntensity: round2(foamIntensity),
      sludgeCarryover: round2(sludgeCarryover),
      sandDeposition,
      clogRisk: round2(clogRisk),
      corrosionVisual: materialEval.corrosionVisual,
      corrosionLevel: materialEval.corrosionLevel,
      equipmentBroken,
      sfxCue,
    },
  };
}

// ---------------------------------------------------------------------------
// QCVN Effluent Compliance Checker
// ---------------------------------------------------------------------------
function evaluateQcvnCompliance(effluent, limits) {
  const checks = [];

  const addRangeCheck = (key, label, value, [minV, maxV], unit = '') => {
    const ok = value >= minV && value <= maxV;
    checks.push({ key, label, value: round2(value), limit: `${minV}–${maxV}`, unit, passed: ok });
  };
  const addMaxCheck = (key, label, value, maxV, unit = 'mg/L') => {
    const ok = value <= maxV;
    checks.push({ key, label, value: round1(value), limit: maxV, unit, passed: ok });
  };

  addRangeCheck('pH', 'pH', effluent.pH, limits.pH, '');
  addMaxCheck('cod', 'COD', effluent.cod, limits.cod, 'mg/L');
  addMaxCheck('bod5', 'BOD₅', effluent.bod5, limits.bod5, 'mg/L');
  addMaxCheck('tss', 'TSS', effluent.tss, limits.tss, 'mg/L');
  addMaxCheck('fog', 'Dầu mỡ (FOG)', effluent.fog, limits.fog, 'mg/L');
  addMaxCheck('tn', 'Tổng Nitơ (TN)', effluent.tn, limits.tn, 'mg/L');
  addMaxCheck('nh4', 'Amoni (NH₄⁺-N)', effluent.nh4, limits.nh4, 'mg/L');
  addMaxCheck('color', 'Độ màu', effluent.color, limits.color, 'Pt-Co');
  addMaxCheck('coliform', 'Coliform', Math.round(effluent.coliform), limits.coliform, 'MPN/100mL');
  if (limits.residualCl2Max !== undefined) {
    const valCl2 = round2(safePositive(effluent.residualCl2MgL, 0));
    checks.push({
      key: 'residualCl2MgL',
      label: 'Clo dư',
      value: valCl2,
      limit: limits.residualCl2Max,
      unit: 'mg/L',
      passed: valCl2 <= limits.residualCl2Max,
    });
  }

  const failedChecks = checks.filter((c) => !c.passed);
  return {
    allPassed: failedChecks.length === 0,
    passedCount: checks.length - failedChecks.length,
    totalCount: checks.length,
    checks,
    failedChecks,
  };
}

// ---------------------------------------------------------------------------
// Full Plant Sequential Simulation & Acceptance Run Evaluator
// ---------------------------------------------------------------------------
export function evaluateFullPlant(levelId, placedModules = [], options = {}) {
  const level = getLevelById(levelId);
  if (!level) {
    throw new Error(`Unknown levelId: ${levelId}`);
  }
  const utilityLinks = options?.utilityLinks || null;

  const normalized = (placedModules || []).map((item, idx) => ({
    index: idx,
    moduleType: item.moduleType || item.type,
    params: item.params || {},
  }));

  let currentStream = createInitialStream(level);
  const initialVisuals = computeWaterVisuals(currentStream, null, clamp(currentStream.fog / 180, 0, 1));

  const moduleResults = [];
  const bottlenecks = [];
  const dramaEvents = [];

  // Opening intake event for the 15-second acceptance run
  dramaEvents.push({
    stepIndex: 0,
    moduleType: 'INFLUENT',
    severity: 'ok',
    headlineVi: `Khởi động bơm nạp ${level.influent.Q} m³/ngày — ${level.nameVi}`,
    detailVi: `Nước đầu vào COD ${level.influent.cod} mg/L, TSS ${level.influent.tss} mg/L, pH ${level.influent.pH}, độ màu ${level.influent.color} Pt-Co (Kh = ${level.influent.Kh}).`,
    sfxCue: 'pump_startup',
  });

  // Check missing SCR (chain rule #1)
  const hasScr = normalized.some((m) => m.moduleType === 'SCR');
  let extraPlantOpexVnd = 0;

  if (!hasScr && normalized.length > 0) {
    currentStream.debrisCarryoverFactor = 0.85;
    currentStream.tss = round1(currentStream.tss * 1.12);
    const missingScrPenalty = Math.round(145_000_000 + 180_000 * level.influent.Q);
    extraPlantOpexVnd += missingScrPenalty;
    bottlenecks.push({
      moduleType: 'SCR',
      severity: 'critical',
      messageVi: `Thiếu Song chắn rác (SCR) đầu tuyến — rác thô kẹt cánh bơm & đĩa khí (+${Math.round(missingScrPenalty / 1e6)} tr/năm OPEX).`,
    });
    dramaEvents.push({
      stepIndex: 0,
      moduleType: 'SCR',
      severity: 'critical',
      headlineVi: 'CẢNH BÁO: Thiếu Song chắn rác đầu tuyến!',
      detailVi: 'Rác thô, nilon lao thẳng vào hố bơm làm kẹt cánh bơm và tăng vọt chi phí bảo trì toàn trạm.',
      sfxCue: 'metal_clog_warning',
    });
  }

  // Pre-scan order mistakes for richer diagnostics while still simulating strictly sequentially!
  const BIO_TYPES = new Set(['AERO', 'OX_DITCH', 'SBR', 'MBBR', 'MBR']);
  const idxDisinf = normalized.findIndex((m) => m.moduleType === 'DISINF');
  const idxAero = normalized.findIndex((m) => BIO_TYPES.has(m.moduleType));
  const idxOil = normalized.findIndex((m) => m.moduleType === 'OIL');
  const idxAnox = normalized.findIndex((m) => m.moduleType === 'ANOX');
  const idxSludge = normalized.findIndex((m) => m.moduleType === 'SLUDGE');

  // Evaluate modules strictly in placed order (SLUDGE runs on accumulated sludge branch at its slot)
  let sludgeModuleResult = null;
  let plantHasOverflow = false;
  let hasHardBlock = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const { moduleType, params } = normalized[i];

    // If AERO placed before OIL when FOG > 100 (chain rule #4)
    if (moduleType === 'AERO' && currentStream.fog > 100 && (idxOil === -1 || idxOil > i)) {
      bottlenecks.push({
        moduleType: 'AERO',
        severity: 'critical',
        messageVi: `Đặt Aerotank trước khi tách dầu mỡ (FOG = ${Math.round(currentStream.fog)} mg/L > 100) — dầu mỡ bám bít đĩa khí gây bùn nở sợi nặng!`,
      });
    }

    const res = validateModuleDesign(moduleType, params, currentStream, level, utilityLinks);
    moduleResults.push(res);

    if (!res.canProceed) hasHardBlock = true;
    if (res.visualEffects.isOverflowing) plantHasOverflow = true;

    if (moduleType === 'SLUDGE') {
      sludgeModuleResult = res;
    } else {
      // Advance main liquid stream sequentially
      currentStream = res.effluentStream;
    }

    // Record bottlenecks and drama timeline event for this module
    let severity = 'ok';
    let headlineVi = `${res.nameVi}: Vận hành ổn định`;
    let detailVi = res.mentorNote;

    if (!res.canProceed) {
      severity = 'critical';
      headlineVi = `LỖI CHẶN THỦY LỰC tại ${res.nameVi}!`;
      detailVi = res.blockReasons[0];
      bottlenecks.push({ moduleType, severity: 'critical', messageVi: res.blockReasons[0] });
    } else if (
      res.visualEffects.isOverflowing ||
      res.visualEffects.equipmentBroken ||
      res.visualEffects.waterQualityState === 'septic_black_dead' ||
      res.visualEffects.waterQualityState === 'bulking_brown_foam'
    ) {
      severity = 'critical';
      headlineVi =
        res.visualEffects.waterQualityState === 'septic_black_dead'
          ? `SỐC CHẾT VI SINH tại ${res.nameVi}!`
          : res.visualEffects.waterQualityState === 'bulking_brown_foam'
            ? `BÙNG PHÁT BÙN NỞ SỢI tại ${res.nameVi}!`
            : `SỰ CỐ TRÀN / NGHẸT tại ${res.nameVi}!`;
      detailVi = res.warnings[0] || res.mentorNote;
      bottlenecks.push({ moduleType, severity: 'critical', messageVi: detailVi });
    } else if (res.warnings.length > 0) {
      severity = 'warn';
      headlineVi = `Cảnh báo kỹ thuật tại ${res.nameVi}`;
      detailVi = res.warnings[0];
      bottlenecks.push({ moduleType, severity: 'warn', messageVi: res.warnings[0] });
    }

    dramaEvents.push({
      stepIndex: i + 1,
      moduleType,
      severity,
      headlineVi,
      detailVi,
      sfxCue: res.visualEffects.sfxCue,
    });
  }

  // Chain rule #2: DISINF placed before biological AERO/UASB/ANOX
  if (idxDisinf !== -1 && idxAero !== -1 && idxDisinf < idxAero) {
    bottlenecks.push({
      moduleType: 'DISINF',
      severity: 'critical',
      messageVi: 'Sai thứ tự nghiêm trọng: Đặt Bể Khử trùng Clo TRƯỚC Bể Sinh học làm chết toàn bộ vi sinh (shock_dead)!',
    });
  }

  // Chain rule #6: ANOX placed after AERO
  if (idxAnox !== -1 && idxAero !== -1 && idxAnox > idxAero) {
    bottlenecks.push({
      moduleType: 'ANOX',
      severity: 'critical',
      messageVi: 'Sai thứ tự: Đặt Bể Thiếu khí Anoxic SAU Aerotank làm cạn nguồn cacbon BOD, không khử được Nitơ!',
    });
  }

  // Chain rule #3: Missing CLAR / LAMELLA after AERO -> mixed liquor MLSS (> 1000 mg/L) discharges out!
  if (currentStream.needsClarifier && !currentStream.clarifiedAfterAero) {
    const washoutTss = Math.max(1250, round1(currentStream.mlssCarryoverMgL * 0.72));
    currentStream.tss = washoutTss;
    currentStream.bod5 = round1(currentStream.bod5 + washoutTss * 0.25);
    currentStream.cod = round1(currentStream.cod + washoutTss * 0.52);
    bottlenecks.push({
      moduleType: 'CLAR',
      severity: 'critical',
      messageVi: `Thiếu Bể Lắng (CLAR / LAMELLA) phía SAU Aerotank — toàn bộ bùn hoạt tính trôi thẳng ra nguồn tiếp nhận (TSS = ${washoutTss} mg/L > 1.000)!`,
    });
    dramaEvents.push({
      stepIndex: normalized.length + 1,
      moduleType: 'CLAR',
      severity: 'critical',
      headlineVi: 'THẢM HỌA TRÔI BÙN SINH HỌC!',
      detailVi: `Không có bể lắng sau Aerotank — nước xả đục ngầu bùn hoạt tính với TSS lên tới ${washoutTss} mg/L.`,
      sfxCue: 'sludge_carryover_splash',
    });
  }

  // Chain rule #7: Required Sludge Branch on Levels 4–6
  const totalSludgeGeneratedKgDay = round1(
    Math.max(currentStream.sludgeLoadKgDay, level.influent.Q * 0.12)
  );
  let sludgeMissingPenaltyOpexVnd = 0;
  let sludgeBranchStatus = 'not_required';
  let sludgeOverflow = false;

  if (level.requiresSludgeBranch) {
    if (idxSludge === -1) {
      sludgeBranchStatus = 'missing';
      sludgeOverflow = true;
      plantHasOverflow = true;
      const normalUnitCostPerKgDayYr = (1 / 0.22) * DAYS_PER_YEAR * 600;
      sludgeMissingPenaltyOpexVnd = Math.round(totalSludgeGeneratedKgDay * normalUnitCostPerKgDayYr * 4.0);
      extraPlantOpexVnd += sludgeMissingPenaltyOpexVnd;

      bottlenecks.push({
        moduleType: 'SLUDGE',
        severity: 'critical',
        messageVi: `Thiếu Cụm Xử lý Bùn (SLUDGE) cho ${totalSludgeGeneratedKgDay} kg bùn khô/ngày — bùn tràn bể chứa và phải thuê xe hút bùn lỏng gấp 4 lần OPEX (+${(sludgeMissingPenaltyOpexVnd / 1e9).toFixed(2)} tỷ/năm)!`,
      });
      dramaEvents.push({
        stepIndex: normalized.length + 2,
        moduleType: 'SLUDGE',
        severity: 'critical',
        headlineVi: 'TRÀN BỂ BÙN — THIẾU NHÁNH XỬ LÝ BÙN!',
        detailVi: `Trạm phát sinh ${totalSludgeGeneratedKgDay} kg bùn khô/ngày nhưng không có máy ép/sân phơi bùn; chi phí hút bùn lỏng tăng vọt gấp 4 lần.`,
        sfxCue: 'sludge_overflow_alarm',
      });
    } else if (sludgeModuleResult) {
      // Re-validate SLUDGE against FINAL total sludge load of the whole plant (in case SLUDGE was placed early!)
      const finalSludgeStream = { ...currentStream, sludgeLoadKgDay: totalSludgeGeneratedKgDay };
      const finalSludgeEval = validateModuleDesign('SLUDGE', sludgeModuleResult.params, finalSludgeStream, level);
      moduleResults[idxSludge] = finalSludgeEval;
      sludgeModuleResult = finalSludgeEval;
      sludgeOverflow = finalSludgeEval.visualEffects.isOverflowing;
      if (sludgeOverflow) {
        plantHasOverflow = true;
        sludgeBranchStatus = 'overloaded';
      } else {
        sludgeBranchStatus = 'ok';
      }
    }
  } else if (sludgeModuleResult) {
    const finalSludgeStream = { ...currentStream, sludgeLoadKgDay: totalSludgeGeneratedKgDay };
    const finalSludgeEval = validateModuleDesign('SLUDGE', sludgeModuleResult.params, finalSludgeStream, level, utilityLinks);
    moduleResults[idxSludge] = finalSludgeEval;
    sludgeModuleResult = finalSludgeEval;
    sludgeOverflow = finalSludgeEval.visualEffects.isOverflowing;
    if (sludgeOverflow) plantHasOverflow = true;
    sludgeBranchStatus = sludgeOverflow ? 'overloaded' : 'ok';
  }

  // Sandbox Utility Rule: Từ Màn 2 trở đi, nếu có bể lắng/hóa lý/SBR/MBR mà KHÔNG nối ống bùn sang Xử lý bùn
  const hasSludgeGenerator = normalized.some((m) =>
    ['CLAR', 'LAMELLA', 'PHYS', 'UASB', 'FENTON', 'SBR', 'MBR', 'OX_DITCH'].includes(m.moduleType)
  );
  if (utilityLinks && level.order >= 2 && hasSludgeGenerator && !utilityLinks.sludgeConnected) {
    sludgeBranchStatus = 'missing';
    sludgeOverflow = true;
    plantHasOverflow = true;
    hasHardBlock = true;
    currentStream.tss = round1(currentStream.tss + 180);
    bottlenecks.push({
      moduleType: 'SLUDGE',
      severity: 'critical',
      messageVi: '⚠️ Chưa nối ống xả bùn! Bùn dâng tràn bể lắng do chưa nối sang cụm Xử lý bùn.',
    });
    dramaEvents.push({
      stepIndex: normalized.length + 2,
      moduleType: 'SLUDGE',
      severity: 'critical',
      headlineVi: '⚠️ CHƯA NỐI ỐNG XẢ BÙN!',
      detailVi: 'Bùn không được xả sang cụm Xử lý bùn khiến bùn dâng tràn bể lắng.',
      sfxCue: 'sludge_overflow_alarm',
    });
  }

  // Land Footprint & Overrun Penalty Check
  const totalFootprintM2 = round1(moduleResults.reduce((acc, m) => acc + safePositive(m.footprintM2), 0));
  const landOverrunM2 = round1(Math.max(0, totalFootprintM2 - level.maxLandAreaM2));
  const landOverrunPenaltyVnd = Math.round(landOverrunM2 * LAND_OVERRUN_RATE_VND_PER_M2);

  if (landOverrunM2 > 0) {
    bottlenecks.push({
      moduleType: 'LAND',
      severity: 'warn',
      messageVi: `Vượt quỹ đất cho phép ${landOverrunM2} m² (${totalFootprintM2} / ${level.maxLandAreaM2} m²) — phát sinh phạt thuê/mở rộng mặt bằng +${(landOverrunPenaltyVnd / 1e9).toFixed(2)} tỷ VND vào CAPEX! Hãy cân nhắc Lắng Lamella hoặc Máy ép bùn gọn.`,
    });
    dramaEvents.push({
      stepIndex: normalized.length + 3,
      moduleType: 'LAND',
      severity: 'warn',
      headlineVi: `VƯỢT QUỸ ĐẤT ${landOverrunM2} m²!`,
      detailVi: `Tổng mặt bằng chiếm ${totalFootprintM2} m² (giới hạn ${level.maxLandAreaM2} m²), đội thêm ${(landOverrunPenaltyVnd / 1e9).toFixed(2)} tỷ VND tiền đất.`,
      sfxCue: 'budget_penalty_thud',
    });
  }

  // Final Effluent Visuals & QCVN Compliance (Nominal Phase)
  const finalEffluent = {
    pH: round2(currentStream.pH),
    cod: round1(currentStream.cod),
    bod5: round1(currentStream.bod5),
    tss: round1(currentStream.tss),
    fog: round1(currentStream.fog),
    tn: round1(currentStream.tn),
    nh4: round1(currentStream.nh4),
    color: round1(currentStream.color),
    coliform: Math.round(safePositive(currentStream.coliform, 0)),
    residualCl2MgL: round2(safePositive(currentStream.cl2ResidualMgL, 0)),
    salinity: currentStream.salinity,
  };
  const finalVisuals = computeWaterVisuals(
    currentStream,
    currentStream.microbiologyState,
    clamp(currentStream.fog / 180, 0, 1)
  );
  const qcvn = evaluateQcvnCompliance(finalEffluent, level.limits);

  // =========================================================================
  // PHASE 2: STRESS-TEST (Cú sốc vận hành bất ngờ tại Giây 6) & YEAR 3 AGING
  // =========================================================================
  const stressEvent = level.stressEvent || {
    id: 'DEFAULT_SHOCK',
    triggerSec: 6,
    titleVi: 'Sốc tải lưu lượng giờ cao điểm',
    summaryVi: 'Lưu lượng +35%',
    detailVi: 'Lưu lượng tăng đột biến +35% vào giờ cao điểm.',
    multipliers: { Q: 1.35 },
    overrides: {},
  };

  const idxEq = normalized.findIndex((m) => m.moduleType === 'EQ');
  const eqHrtHours =
    idxEq !== -1 ? clamp(normalized[idxEq].params.hrtHours ?? 6, 1, 12) : 0;
  let shockAbsorption = 0;
  if (idxEq !== -1 && eqHrtHours >= 5.5) {
    shockAbsorption = 0.65;
  } else if (idxEq !== -1 && eqHrtHours >= 4.0) {
    shockAbsorption = round2(0.25 + ((eqHrtHours - 4.0) / 1.5) * 0.3);
  }
  const shockUnbuffered = shockAbsorption === 0;

  const nominalBase = createInitialStream(level);
  const shockStreamInit = { ...nominalBase, isShockPhase: true, shockUnbuffered };
  const mults = stressEvent.multipliers || {};
  const overs = stressEvent.overrides || {};
  for (const [k, mult] of Object.entries(mults)) {
    if (typeof shockStreamInit[k] === 'number') {
      shockStreamInit[k] = round1(shockStreamInit[k] * mult);
    }
  }
  for (const [k, val] of Object.entries(overs)) {
    shockStreamInit[k] = val;
  }

  let shockStream = { ...shockStreamInit };
  if (!hasScr && normalized.length > 0) {
    shockStream.debrisCarryoverFactor = 0.95;
    shockStream.tss = round1(shockStream.tss * 1.18);
  }

  const shockModuleResults = [];
  const surpriseIncidents = [];
  let shockCriticalFailure = false;

  const pushIncident = (inc) => {
    // Avoid duplicate incident with same phase + moduleIndex + titleVi
    if (
      !surpriseIncidents.some(
        (x) => x.phase === inc.phase && x.moduleIndex === inc.moduleIndex && x.titleVi === inc.titleVi
      )
    ) {
      surpriseIncidents.push(inc);
    }
  };

  const eqNominalEff = idxEq !== -1 && moduleResults[idxEq] ? moduleResults[idxEq].effluentStream : null;

  for (let i = 0; i < normalized.length; i += 1) {
    const { moduleType, params } = normalized[i];
    const shockRes = validateModuleDesign(moduleType, params, shockStream, level, utilityLinks);
    const nomRes = moduleResults[i];

    // Special shock failure #1: Pump burnout when SCR has gapMm > 20mm (or missing SCR) during shock surge
    if (moduleType === 'SCR' && clamp(params.gapMm ?? 12, 5, 50) > 20) {
      shockRes.visualEffects.equipmentBroken = true;
      shockRes.visualEffects.clogRisk = 1.0;
      shockRes.visualEffects.sfxCue = 'metal_clog_warning';
      shockCriticalFailure = true;
      pushIncident({
        phase: 'shock',
        moduleIndex: i,
        moduleType: 'SCR',
        titleVi: 'CHÁY BƠM CHÌM DO RÁC LỌT KHE SCR!',
        causeVi: `Khe hở thanh chắn ${params.gapMm} mm (> 20 mm) để lọt giẻ lau & túi nilon khi xảy ra "${stressEvent.titleVi}".`,
        impactVi: 'Kẹt cứng cánh bơm trạm bơm tiếp nhận, dừng tuyến xử lý và hư hỏng thiết bị cơ khí.',
        sfxCue: 'pressure_blowout_alarm',
      });
    }

    // Special shock failure #2: EQ too small (< 4h) under shock surge -> EQ overflows & fails to buffer downstream
    if (moduleType === 'EQ' && eqHrtHours < 4.0) {
      const flowSurge = shockStream.Q > nominalBase.Q * 1.15;
      if (flowSurge || shockRes.visualEffects.isOverflowing) {
        shockRes.visualEffects.isOverflowing = true;
        shockRes.visualEffects.overflowIntensity = Math.max(shockRes.visualEffects.overflowIntensity, 0.78);
        shockRes.visualEffects.waterLevelRatio = 1.06;
        shockCriticalFailure = true;
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType: 'EQ',
          titleVi: 'TRÀN BỂ ĐIỀU HÒA KHI SỐC TẢI!',
          causeVi: `HRT bể Điều hòa chỉ ${eqHrtHours}h (< 4h) không đủ dung tích đệm khi gặp "${stressEvent.titleVi}".`,
          impactVi: 'Nước thải tràn thành bể và toàn bộ cú sốc lưu lượng/nồng độ đánh thẳng vào tuyến sinh học phía sau.',
          sfxCue: 'water_overflow_alarm',
        });
      } else {
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType: 'EQ',
          titleVi: 'BỂ ĐIỀU HÒA QUÁ NHỎ — KHÔNG HẤP THỤ ĐƯỢC CÚ SỐC!',
          causeVi: `HRT bể Điều hòa ${eqHrtHours}h (< 4h) chỉ đệm được 0% tải sốc từ "${stressEvent.titleVi}".`,
          impactVi: 'Cú sốc nồng độ/pH lao thẳng sang cụm hóa lý & sinh học phía sau (cần HRT ≥ 5.5h để hấp thụ 65% cú sốc).',
          sfxCue: 'process_warning_beep',
        });
      }
    }

    // Special shock failure #3: AERO white foam / diffuser fouling / septic shock under stress
    if (moduleType === 'AERO') {
      const shockDo = shockRes.calculatedMetrics.doMgL ?? 2.0;
      const shockState = shockRes.calculatedMetrics.microbiologyState;
      if (shockState === 'shock_dead') {
        shockCriticalFailure = true;
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType: 'AERO',
          titleVi: 'SỐC CHẾT VI SINH HIẾU KHÍ!',
          causeVi: `pH cực đoan (${shockStream.pH.toFixed(1)}) hoặc Clo dư từ "${stressEvent.titleVi}" đánh sập bùn hoạt tính.`,
          impactVi: 'Nước bể Aerotank chuyển đen kịt, bốc mùi hôi và mất hoàn toàn khả năng xử lý BOD/COD.',
          sfxCue: 'septic_failure_alarm',
        });
      } else if (
        shockState === 'bulking_filamentous' ||
        (shockUnbuffered && (shockDo < 1.35 || shockStream.fog > 70 || shockStream.cod > nominalBase.cod * 1.15))
      ) {
        shockRes.visualEffects.foamIntensity = Math.max(shockRes.visualEffects.foamIntensity, 0.88);
        shockRes.visualEffects.waterQualityState = 'bulking_brown_foam';
        if (shockState === 'bulking_filamentous' || shockDo < 1.2 || shockStream.fog > 85) {
          shockCriticalFailure = true;
        }
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType: 'AERO',
          titleVi: 'BỌT TRẮNG TRÀO BỂ & BÍT ĐĨA KHÍ AEROTANK!',
          causeVi: `Cú sốc "${stressEvent.titleVi}" đánh thẳng vào Aerotank (DO tụt còn ${shockDo.toFixed(2)} mg/L, FOG ${Math.round(shockStream.fog)} mg/L).`,
          impactVi: 'Đĩa phân phối khí bị bám bẩn, bọt trào phủ kín mặt bể và vi khuẩn dạng sợi bùng phát kéo trôi bùn.',
          sfxCue: 'foam_bulking_bubble',
        });
      }
    }

    // Special shock failure #4: CLAR / LAMELLA rising sludge or hydraulic overflow
    if (moduleType === 'CLAR' || moduleType === 'LAMELLA') {
      if (shockRes.calculatedMetrics.risingSludge) {
        shockCriticalFailure = true;
        shockRes.visualEffects.foamIntensity = Math.max(shockRes.visualEffects.foamIntensity, 0.72);
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType,
          titleVi: 'BÙN NỔI (RISING SLUDGE) TẠI BỂ LẮNG!',
          causeVi: `Nitrat cao kết hợp sốc tải "${stressEvent.titleVi}" gây khử Nitrat tự phát trong lớp bùn đáy sinh bọt khí N₂.`,
          impactVi: `Các mảng bùn lớn nổi phềnh tràn qua máng răng cưa V-notch, đẩy TSS vọt lên ${shockRes.effluentStream.tss} mg/L!`,
          sfxCue: 'sludge_carryover_splash',
        });
      } else if (shockRes.visualEffects.isOverflowing || shockRes.visualEffects.sludgeCarryover > 0.38) {
        shockCriticalFailure = true;
        shockRes.visualEffects.isOverflowing = true;
        shockRes.visualEffects.overflowIntensity = Math.max(shockRes.visualEffects.overflowIntensity, 0.72);
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType,
          titleVi: `TRÀN BÙN & QUÁ TẢI BỀ MẶT ${shockRes.nameVi.toUpperCase()}!`,
          causeVi: `Lưu lượng đỉnh / bùn nở sợi khi gặp "${stressEvent.titleVi}" vượt khả năng tách pha của bể lắng.`,
          impactVi: `Bông bùn bị cuốn trôi ồ ạt ra đầu ra (TSS = ${shockRes.effluentStream.tss} mg/L).`,
          sfxCue: 'water_overflow_alarm',
        });
      }
    }

    // Special shock failure #5: UASB flare extinguishes / acid shock / washout
    if (moduleType === 'UASB') {
      if (
        shockRes.visualEffects.waterQualityState === 'septic_black_dead' ||
        shockRes.visualEffects.isOverflowing ||
        !params.hasFlare
      ) {
        shockCriticalFailure = true;
        shockRes.visualEffects.flareExtinguished = true;
        pushIncident({
          phase: 'shock',
          moduleIndex: i,
          moduleType: 'UASB',
          titleVi: 'TẮT ĐUỐC FLARE & AXIT HÓA BỂ KỴ KHÍ UASB!',
          causeVi: `Cú sốc "${stressEvent.titleVi}" (pH ${shockStream.pH.toFixed(1)}, OLR ${shockRes.calculatedMetrics.olrKgCodM3d} kg/m³·d) làm chết bùn hạt sinh metan.`,
          impactVi: 'Ngọn lửa đuốc Biogas tắt lịm, hiệu suất xử lý COD tụt còn 12% và xả tải nặng sang bể hiếu khí.',
          sfxCue: 'septic_failure_alarm',
        });
      }
    }

    // Special shock failure #6: Generic overflow / filter blowout during shock
    if (
      moduleType !== 'EQ' &&
      moduleType !== 'CLAR' &&
      moduleType !== 'LAMELLA' &&
      moduleType !== 'UASB' &&
      (shockRes.visualEffects.isOverflowing || shockRes.visualEffects.equipmentBroken)
    ) {
      shockCriticalFailure = true;
      pushIncident({
        phase: 'shock',
        moduleIndex: i,
        moduleType,
        titleVi: `SỰ CỐ TRÀN / NGHẸT ${shockRes.nameVi.toUpperCase()} KHI SỐC TẢI!`,
        causeVi: `Công trình không chịu nổi đỉnh sốc của "${stressEvent.titleVi}".`,
        impactVi: shockRes.blockReasons[0] || shockRes.warnings[0] || 'Nước thải tràn bờ & thiết bị ngưng hoạt động.',
        sfxCue: shockRes.visualEffects.sfxCue || 'water_overflow_alarm',
      });
    }

    // Year 3 aging incidents for corroded materials
    if (
      nomRes &&
      (nomRes.materialEval.status === 'severe_corrosion' || nomRes.materialEval.status === 'moderate_corrosion')
    ) {
      pushIncident({
        phase: 'year3',
        moduleIndex: i,
        moduleType,
        titleVi:
          nomRes.materialEval.corrosionVisual === 'spalling_cracks'
            ? `NỨT VỠ & BONG TRÓC BÊ TÔNG tại ${nomRes.nameVi} (Năm 3)`
            : `RỈ SÉT ĂN MÒN NẶNG tại ${nomRes.nameVi} (Năm 3)`,
        causeVi: nomRes.materialEval.reasonVi,
        impactVi: `Đội chi phí bảo trì vật liệu thêm ${Math.round((nomRes.annualMaterialMaintVnd * 3) / 1e6)} tr/3 năm và làm suy giảm kết cấu bể.`,
        sfxCue: 'grit_clog_scrape',
      });
    }

    shockModuleResults.push(shockRes);

    if (moduleType !== 'SLUDGE') {
      shockStream = { ...shockRes.effluentStream, isShockPhase: true, shockUnbuffered };
      // Apply EQ shock absorption right after EQ processes the surge!
      if (moduleType === 'EQ' && shockAbsorption > 0 && eqNominalEff) {
        const blend = (shockVal, nomVal) => round2(nomVal + (shockVal - nomVal) * (1 - shockAbsorption));
        shockStream.Q = round1(blend(shockStream.Q, eqNominalEff.Q));
        shockStream.cod = round1(blend(shockStream.cod, eqNominalEff.cod));
        shockStream.bod5 = round1(blend(shockStream.bod5, eqNominalEff.bod5));
        shockStream.tss = round1(blend(shockStream.tss, eqNominalEff.tss));
        shockStream.fog = round1(blend(shockStream.fog, eqNominalEff.fog));
        shockStream.tn = round1(blend(shockStream.tn, eqNominalEff.tn));
        shockStream.nh4 = round1(blend(shockStream.nh4, eqNominalEff.nh4));
        shockStream.color = round1(blend(shockStream.color, eqNominalEff.color));
        shockStream.pH = round2(blend(shockStream.pH, eqNominalEff.pH));
        shockStream.shockUnbuffered = false;
      }
    }
  }

  // Missing SCR causes pump burnout during shock too
  if (!hasScr && normalized.length > 0) {
    shockCriticalFailure = true;
    pushIncident({
      phase: 'shock',
      moduleIndex: 0,
      moduleType: 'SCR',
      titleVi: 'CHÁY BƠM ĐẦU VÀO DO THIẾU SONG CHẮN RÁC!',
      causeVi: `Dòng lũ "${stressEvent.titleVi}" cuốn rác thô lao thẳng vào trạm bơm không có SCR.`,
      impactVi: 'Bơm chìm cháy cuộn dây, toàn hệ thống phải dừng khẩn cấp.',
      sfxCue: 'pressure_blowout_alarm',
    });
  }

  // Missing EQ on any level during shock
  if (idxEq === -1 && normalized.length > 0) {
    pushIncident({
      phase: 'shock',
      moduleIndex: 0,
      moduleType: 'EQ',
      titleVi: 'THIẾU BỂ ĐIỀU HÒA — SỐC TẢI ĐÁNH TRỰC DIỆN!',
      causeVi: `Không có bể Điều hòa (EQ) để giảm chấn cho sự cố "${stressEvent.titleVi}".`,
      impactVi: '100% cú sốc lưu lượng và nồng độ đánh thẳng vào cụm sinh học & lắng.',
      sfxCue: 'water_overflow_alarm',
    });
  }

  // Missing clarifier washout in shock pass too
  if (shockStream.needsClarifier && !shockStream.clarifiedAfterAero) {
    const washoutTss = Math.max(1250, round1(shockStream.mlssCarryoverMgL * 0.72));
    shockStream.tss = washoutTss;
    shockStream.bod5 = round1(shockStream.bod5 + washoutTss * 0.25);
    shockStream.cod = round1(shockStream.cod + washoutTss * 0.52);
  }

  const shockFinalEffluent = {
    pH: round2(shockStream.pH),
    cod: round1(shockStream.cod),
    bod5: round1(shockStream.bod5),
    tss: round1(shockStream.tss),
    fog: round1(shockStream.fog),
    tn: round1(shockStream.tn),
    nh4: round1(shockStream.nh4),
    color: round1(shockStream.color),
    coliform: Math.round(safePositive(shockStream.coliform, 0)),
    residualCl2MgL: round2(safePositive(shockStream.cl2ResidualMgL, 0)),
    salinity: shockStream.salinity,
  };
  const shockFinalVisuals = computeWaterVisuals(
    shockStream,
    shockStream.microbiologyState,
    clamp(shockStream.fog / 180, 0, 1)
  );
  const shockQcvn = evaluateQcvnCompliance(shockFinalEffluent, level.limits);
  const shockPassed = shockQcvn.allPassed && !shockCriticalFailure;

  if (!shockPassed) {
    const firstShockInc = surpriseIncidents.find((x) => x.phase === 'shock');
    const shockMsg = firstShockInc
      ? `[Stress-Test: ${stressEvent.titleVi}] ${firstShockInc.titleVi} — ${firstShockInc.causeVi}`
      : `[Stress-Test: ${stressEvent.titleVi}] Đầu ra vượt QCVN khi gặp cú sốc (${shockQcvn.failedChecks
          .map((f) => `${f.label} ${f.value}>${f.limit}`)
          .join(', ')}). Hãy nâng HRT bể Điều hòa ≥ 5.5h và dự phòng công suất bể!`;
    bottlenecks.push({
      moduleType: firstShockInc?.moduleType || 'EQ',
      severity: 'critical',
      messageVi: shockMsg,
    });
    dramaEvents.push({
      stepIndex: normalized.length + 2,
      moduleType: firstShockInc?.moduleType || 'EQ',
      severity: 'critical',
      headlineVi: `⚡ THẤT BẠI STRESS-TEST: ${stressEvent.titleVi.toUpperCase()}!`,
      detailVi: shockMsg,
      sfxCue: firstShockInc?.sfxCue || 'water_overflow_alarm',
    });
  } else {
    dramaEvents.push({
      stepIndex: normalized.length + 2,
      moduleType: 'EQ',
      severity: 'ok',
      headlineVi: `⚡ VƯỢT QUA STRESS-TEST: ${stressEvent.titleVi}`,
      detailVi: `Bể Điều hòa (HRT ${eqHrtHours}h) hấp thụ ${Math.round(shockAbsorption * 100)}% cú sốc — nước xả vẫn giữ vững 100% chuẩn QCVN!`,
      sfxCue: 'water_flow_steady',
    });
  }

  // Totals & 3-Year TCO
  const totalCapexVnd = Math.round(moduleResults.reduce((acc, m) => acc + safePositive(m.capexVnd), 0));
  const maxCapexVnd = level.maxCapexVnd || 999_000_000_000;
  const overBudget = totalCapexVnd > maxCapexVnd;

  if (overBudget) {
    const excessVnd = totalCapexVnd - maxCapexVnd;
    bottlenecks.push({
      moduleType: 'BUDGET',
      severity: 'critical',
      messageVi: `Vượt trần Ngân sách Đầu tư CAPEX của Chủ đầu tư (+${(excessVnd / 1e9).toFixed(2)} tỷ: ${(totalCapexVnd / 1e9).toFixed(2)} / ${(maxCapexVnd / 1e9).toFixed(2)} tỷ VND)! Hãy tối ưu thể tích bể và chỉ dùng vật liệu cao cấp ở nơi bị ăn mòn.`,
    });
    dramaEvents.push({
      stepIndex: normalized.length + 3,
      moduleType: 'BUDGET',
      severity: 'critical',
      headlineVi: `VƯỢT TRẦN NGÂN SÁCH CAPEX (${(totalCapexVnd / 1e9).toFixed(2)} / ${(maxCapexVnd / 1e9).toFixed(2)} TỶ)!`,
      detailVi: 'Hồ sơ dự toán bị Chủ đầu tư bác bỏ do đầu tư quá dư thừa kích thước/vật liệu đắt đỏ không cần thiết.',
      sfxCue: 'budget_penalty_thud',
    });
  }

  const annualOpexOperationalVnd = Math.round(
    moduleResults.reduce((acc, m) => acc + safePositive(m.annualOpexOperationalVnd), 0) + extraPlantOpexVnd
  );
  const annualMaterialMaintVnd = Math.round(
    moduleResults.reduce((acc, m) => acc + safePositive(m.annualMaterialMaintVnd), 0)
  );
  const annualOpexTotalVnd = annualOpexOperationalVnd + annualMaterialMaintVnd;
  const totalTco3YearsVnd = totalCapexVnd + landOverrunPenaltyVnd + 3 * annualOpexTotalVnd;

  // Overall Pass / Fail & Star Rating (0–3)
  const passed =
    qcvn.allPassed &&
    shockPassed &&
    !overBudget &&
    !hasHardBlock &&
    !(level.requiresSludgeBranch && (sludgeBranchStatus === 'missing' || sludgeOverflow)) &&
    !moduleResults.some((m) => m.visualEffects.equipmentBroken);

  let stars = 0;
  if (passed) {
    if (totalTco3YearsVnd <= level.tcoBenchmarks.threeStarMax && !plantHasOverflow && landOverrunM2 === 0) {
      stars = 3;
    } else if (totalTco3YearsVnd <= level.tcoBenchmarks.twoStarMax) {
      stars = 2;
    } else {
      stars = 1;
    }
  }

  // Water Reuse Percentage & Environmental Impact Summary (v8.0)
  const workingMod = (code) =>
    moduleResults.find((m) => m.moduleType === code && m.canProceed && !m.visualEffects?.equipmentBroken);
  const workingRo = workingMod('RO');
  const workingNf = workingMod('NF');
  const workingUf = workingMod('UF');
  const workingMbr = workingMod('MBR');

  let waterReusePct = 0;
  if (qcvn.allPassed && !hasHardBlock) {
    if (workingRo) {
      waterReusePct = Math.round(clamp((workingRo.params?.recoveryPct ?? 80) + 5, 75, 90));
    } else if (workingNf) {
      waterReusePct = Math.round(clamp(workingNf.params?.recoveryPct ?? 78, 75, 90));
    } else if (workingUf && workingMbr) {
      waterReusePct = 60;
    } else if (workingMbr) {
      waterReusePct = 55;
    } else if (workingUf) {
      waterReusePct = 45;
    }
  }

  let envImpactVi = '';
  if (!passed) {
    envImpactVi = 'Nước xả chưa đạt chuẩn — cần khắc phục sự cố để bảo vệ hệ sinh thái dòng sông.';
  } else if (waterReusePct >= 75) {
    envImpactVi = `Tái sử dụng ${waterReusePct}% nước sạch tuần hoàn cho nhà máy, giảm tối đa xả thải ra sông.`;
  } else if (waterReusePct >= 40) {
    envImpactVi = `Tái sử dụng ${waterReusePct}% nước sau lọc màng cho tưới cây & vệ sinh xưởng, tiết kiệm nguồn nước.`;
  } else if (currentStream.biogasNm3Day >= 30) {
    envImpactVi = `Xả nước trong đạt chuẩn ${level.standardName} và thu hồi ${Math.round(currentStream.biogasNm3Day)} Nm³ khí sinh học sạch mỗi ngày.`;
  } else {
    envImpactVi = `Nước đầu ra đạt chuẩn ${level.standardName}, giữ dòng sông trong xanh và bảo vệ thủy sinh.`;
  }

  // Stage Results payload optimized for FullPlantScene3D
  const stageResults = moduleResults.map((nomRes, idx) => {
    const shRes = shockModuleResults[idx] || nomRes;
    const modShockInc = surpriseIncidents.filter((x) => x.phase === 'shock' && x.moduleIndex === idx);
    const modYear3Inc = surpriseIncidents.filter((x) => x.phase === 'year3' && x.moduleIndex === idx);
    return {
      index: idx,
      moduleType: nomRes.moduleType,
      nameVi: nomRes.nameVi,
      params: nomRes.params,
      footprintM2: nomRes.footprintM2,
      waterColorHex: nomRes.visualEffects.waterColorHex,
      shockWaterColorHex: shRes.visualEffects.waterColorHex,
      visualEffects: nomRes.visualEffects,
      shockVisualEffects: shRes.visualEffects,
      nominalStatus: nomRes.status,
      shockStatus: modShockInc.length > 0 ? 'blocked' : shRes.status,
      corrosionVisual: nomRes.visualEffects.corrosionVisual,
      corrosionLevel: nomRes.visualEffects.corrosionLevel,
      hasShockIncident: modShockInc.length > 0,
      hasYear3Incident: modYear3Inc.length > 0,
      calculatedMetrics: nomRes.calculatedMetrics,
      shockMetrics: shRes.calculatedMetrics,
    };
  });

  // Final verdict drama event
  dramaEvents.push({
    stepIndex: normalized.length + 4,
    moduleType: 'DISCHARGE',
    severity: passed ? 'ok' : 'critical',
    headlineVi: passed
      ? `NGHIỆM THU ĐẠT ${level.standardName} & STRESS-TEST (${stars}★)`
      : overBudget
        ? `KHÔNG ĐẠT — VƯỢT TRẦN NGÂN SÁCH CAPEX (${(totalCapexVnd / 1e9).toFixed(2)}/${(maxCapexVnd / 1e9).toFixed(2)} TỶ)`
        : !shockPassed
          ? `KHÔNG ĐẠT — SỤP ĐỔ KHI GẶP CÚ SỐC "${stressEvent.titleVi}"`
          : `KHÔNG ĐẠT NGHIỆM THU — RỚT ${qcvn.failedChecks.length} CHỈ TIÊU / SỰ CỐ HỆ THỐNG`,
    detailVi: passed
      ? `Nước đầu ra trong xanh (${finalVisuals.clarityPct}% độ trong), COD ${finalEffluent.cod} mg/L, TSS ${finalEffluent.tss} mg/L, Clo dư ${finalEffluent.residualCl2MgL} mg/L. TCO 3 năm: ${(totalTco3YearsVnd / 1e9).toFixed(2)} tỷ VND.`
      : overBudget
        ? `CAPEX vượt ngân sách Chủ đầu tư cho phép (${(maxCapexVnd / 1e9).toFixed(2)} tỷ VND). Hãy cân đối lại kích thước bể & vật liệu.`
        : qcvn.failedChecks.length > 0
          ? `Chỉ tiêu danh định vượt ngưỡng: ${qcvn.failedChecks.map((f) => `${f.label} (${f.value} > ${f.limit})`).join(', ')}.`
          : !shockPassed
            ? `Hệ thống không chịu được cú sốc "${stressEvent.titleVi}" (${surpriseIncidents.filter((x) => x.phase === 'shock').length} sự cố bất ngờ).`
            : 'Hệ thống vẫn còn sự cố chặn thủy lực, nghẹt thiết bị hoặc quá tải/thiếu cụm xử lý bùn.',
    sfxCue: passed ? 'victory_fanfare' : 'inspection_fail_buzzer',
  });

  // Chief Engineer Summary (Nhận xét của Kỹ sư Trưởng)
  let chiefEngineerSummary = '';
  if (!passed) {
    const firstIssue =
      overBudget
        ? `Vượt trần ngân sách CAPEX (${(totalCapexVnd / 1e9).toFixed(2)} / ${(maxCapexVnd / 1e9).toFixed(2)} tỷ VND).`
        : bottlenecks.find((b) => b.severity === 'critical')?.messageVi ||
          (qcvn.failedChecks[0]
            ? `Chỉ tiêu ${qcvn.failedChecks[0].label} đạt ${qcvn.failedChecks[0].value} vượt chuẩn ${qcvn.failedChecks[0].limit}.`
            : 'Cần khắc phục các lỗi thủy lực và công nghệ.');
    chiefEngineerSummary = `Kỹ sư Trưởng: Hồ sơ thiết kế CHƯA ĐẠT nghiệm thu. Điểm nghẽn lớn nhất: ${firstIssue} Hãy tối ưu lại kích thước bể, bộ đệm Điều hòa (HRT ≥ 5.5h), liều hóa chất/khí và ngân sách CAPEX trước khi chạy lại.`;
  } else if (stars === 3) {
    chiefEngineerSummary = `Kỹ sư Trưởng: Xuất sắc đạt 3 SAO! Trạm đạt 100% chỉ tiêu ${level.standardName} cả ở pha Danh định lẫn cú sốc "${stressEvent.titleVi}", nằm gọn trong ngân sách CAPEX (${(totalCapexVnd / 1e9).toFixed(2)}/${(maxCapexVnd / 1e9).toFixed(2)} tỷ) & quỹ đất (${totalFootprintM2}/${level.maxLandAreaM2} m²), TCO 3 năm chỉ ${(totalTco3YearsVnd / 1e9).toFixed(2)} tỷ VND.`;
  } else if (stars === 2) {
    chiefEngineerSummary = `Kỹ sư Trưởng: Đạt chuẩn QCVN & Stress-Test (2 SAO)! Hệ thống vận hành vững vàng nhưng tổng TCO 3 năm (${(totalTco3YearsVnd / 1e9).toFixed(2)} tỷ VND) vẫn cao hơn mốc tối ưu ${(level.tcoBenchmarks.threeStarMax / 1e9).toFixed(2)} tỷ. Hãy rà lại vật liệu tránh over-spec/ăn mòn, điện sục khí và quỹ đất mặt bằng.`;
  } else {
    chiefEngineerSummary = `Kỹ sư Trưởng: Đạt chuẩn xả thải (1 SAO) nhưng chi phí vòng đời TCO 3 năm (${(totalTco3YearsVnd / 1e9).toFixed(2)} tỷ VND) còn quá cao. Xem lại cảnh báo dư thừa vật liệu (Inox 316L không cần thiết), phạt vượt mặt bằng hoặc chi phí bảo trì ăn mòn.`;
  }

  return {
    levelId: level.id,
    levelNameVi: level.nameVi,
    standardName: level.standardName,
    passed,
    stars,
    waterReusePct,
    envImpactVi,
    overBudget,
    maxCapexVnd,
    hasHardBlock,
    isOverflowing: plantHasOverflow,
    sludgeBranchStatus,
    sludgeOverflow,
    totalSludgeGeneratedKgDay,
    sludgeMissingPenaltyOpexVnd,
    totalFootprintM2,
    maxLandAreaM2: level.maxLandAreaM2,
    landOverrunM2,
    landOverrunPenaltyVnd,
    totalCapexVnd,
    annualOpexOperationalVnd,
    annualMaterialMaintVnd,
    annualOpexTotalVnd,
    totalTco3YearsVnd,
    influentVisuals: initialVisuals,
    effluentVisuals: finalVisuals,
    finalEffluent,
    qcvn,
    shockEvaluation: {
      event: stressEvent,
      eqHrtHours,
      shockAbsorptionPct: Math.round(shockAbsorption * 100),
      passed: shockPassed,
      finalEffluent: shockFinalEffluent,
      effluentVisuals: shockFinalVisuals,
      qcvn: shockQcvn,
      moduleResults: shockModuleResults,
    },
    surpriseIncidents,
    stageResults,
    moduleResults,
    bottlenecks,
    dramaEvents,
    chiefEngineerSummary,
  };
}

// ---------------------------------------------------------------------------
// Reference Presets (for Quick Simulation Preview in Campaign Hub & Tests)
// ---------------------------------------------------------------------------
export const REFERENCE_DESIGNS = {
  L1_DOMESTIC: [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.3, operationMode: 'manual', materialId: 'SUS304' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT' } },
    { moduleType: 'AERO', params: { volumeM3: 65, mlssMgL: 3000, airSupplyFactor: 110, materialId: 'BTCT' } },
    { moduleType: 'CLAR', params: { surfaceAreaM2: 14, operationMode: 'manual_hopper', materialId: 'BTCT' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 25, cl2DoseMgL: 4, materialId: 'BTCT' } },
  ],
  L2_FOOD: [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.45, operationMode: 'manual', materialId: 'SUS304' } },
    { moduleType: 'OIL', params: { hrtMin: 35, operationMode: 'mechanical', materialId: 'SUS304' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT' } },
    { moduleType: 'AERO', params: { volumeM3: 240, mlssMgL: 3500, airSupplyFactor: 115, materialId: 'BTCT' } },
    { moduleType: 'CLAR', params: { surfaceAreaM2: 24, operationMode: 'manual_hopper', materialId: 'BTCT' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 25, cl2DoseMgL: 4.5, materialId: 'BTCT' } },
  ],
  L3_SEAFOOD: [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.65, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'OIL', params: { hrtMin: 30, operationMode: 'mechanical', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'ANOX', params: { hrtHours: 4.5, irRatioPct: 250, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 420, mlssMgL: 3800, airSupplyFactor: 120, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'CLAR', params: { surfaceAreaM2: 34, operationMode: 'mechanical_scraper', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 30, cl2DoseMgL: 4.5, materialId: 'BTCT_EPOXY' } },
  ],
  L4_TEXTILE: [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.7, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 120, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'FENTON', params: { hrtMin: 60, h2o2DoseMgL: 180, phTarget: 3.2, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'ANOX', params: { hrtHours: 3.5, irRatioPct: 250, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 180, mlssMgL: 3400, airSupplyFactor: 115, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 18, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'FILTER', params: { filterMedia: 'sand_carbon', filtrationRateMh: 8, materialId: 'SUS316' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 25, cl2DoseMgL: 4, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 550, polymerDoseKgT: 5, materialId: 'SUS316' } },
  ],
  L5_BREWERY: [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.75, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 70, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'UASB', params: { volumeM3: 460, hasFlare: true, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'ANOX', params: { hrtHours: 4.0, irRatioPct: 250, materialId: 'BTCT' } },
    { moduleType: 'AERO', params: { volumeM3: 320, mlssMgL: 3600, airSupplyFactor: 115, materialId: 'BTCT' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 24, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'FILTER', params: { filterMedia: 'sand_carbon', filtrationRateMh: 9, materialId: 'SUS304' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 25, cl2DoseMgL: 4, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 1100, polymerDoseKgT: 5, materialId: 'SUS304' } },
  ],
  L6_INDUSTRIAL: [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.85, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'OIL', params: { hrtMin: 30, operationMode: 'mechanical', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 120, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'ANOX', params: { hrtHours: 4.5, irRatioPct: 250, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 520, mlssMgL: 3800, airSupplyFactor: 120, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 32, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'FILTER', params: { filterMedia: 'sand_carbon', filtrationRateMh: 8, materialId: 'SUS316' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 30, cl2DoseMgL: 4, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 1250, polymerDoseKgT: 5, materialId: 'SUS316' } },
  ],
};
