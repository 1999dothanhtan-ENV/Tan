/**
 * WWTP Design 3D — Academic Edition (v5.0)
 * Automated Verification Suite (9 Core Tests + Deep NaN / Negative Guard).
 * Run with: node src/designEngine/verifyDesignEngine.mjs
 */

import { LEVELS, LEVEL_LIST } from './levels.js';
import {
  createInitialStream,
  evaluateFullPlant,
  REFERENCE_DESIGNS,
  validateModuleDesign,
} from './designEvaluator.js';

let passedCount = 0;
let failedCount = 0;
const reportRows = [];

function fmtB(vnd) {
  return `${(vnd / 1e9).toFixed(2)} tỷ`;
}

function fmtM(vnd) {
  return `${Math.round(vnd / 1e6)} tr`;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

/**
 * Recursively verify no NaN, no Infinity, and no unexpected negative numbers exist in result objects.
 */
function assertNoInvalidNumbers(obj, path = 'root') {
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) {
      throw new Error(`Invalid non-finite number (${obj}) at ${path}`);
    }
    if (obj < 0) {
      throw new Error(`Unexpected negative number (${obj}) at ${path}`);
    }
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoInvalidNumbers(item, `${path}[${idx}]`));
    return;
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      // Allow negative hex/string or intentionally signed values if any (currently none expected)
      assertNoInvalidNumbers(v, `${path}.${k}`);
    }
  }
}

function runTest(id, title, fn) {
  try {
    const summary = fn();
    passedCount += 1;
    console.log(`✅ [PASS] Test ${id}: ${title}`);
    if (summary) console.log(`   ↳ ${summary}`);
  } catch (err) {
    failedCount += 1;
    console.error(`❌ [FAIL] Test ${id}: ${title}`);
    console.error(`   ↳ ${err.message}`);
  }
}

function cloneDesign(design) {
  return design.map((m) => ({ moduleType: m.moduleType, params: { ...m.params } }));
}

function addReportRow(label, res) {
  reportRows.push({
    scenario: label,
    capex: fmtB(res.totalCapexVnd),
    opexYr: fmtB(res.annualOpexTotalVnd),
    landPen: res.landOverrunPenaltyVnd > 0 ? fmtB(res.landOverrunPenaltyVnd) : '0',
    tco3y: fmtB(res.totalTco3YearsVnd),
    land: `${res.totalFootprintM2}/${res.maxLandAreaM2} m²`,
    status: res.passed ? `PASS (${res.stars}★)` : 'FAIL (0★)',
  });
}

console.log('=========================================================================');
console.log(' WWTP Design 3D — Academic Edition (v5.0) | Design Engine Verification');
console.log('=========================================================================\n');

// ---------------------------------------------------------------------------
// TEST 1: Màn 1 Sinh hoạt — Thủ công tối ưu 3 sao vs Dư thừa Inox 316L
// ---------------------------------------------------------------------------
runTest(1, 'Màn 1 Sinh hoạt — Thủ công tối ưu 3★ vs Dư thừa Cơ giới + Inox 316L', () => {
  const optimal = evaluateFullPlant('L1_DOMESTIC', REFERENCE_DESIGNS.L1_DOMESTIC);
  assertNoInvalidNumbers(optimal, 'T1.optimal');
  assert(optimal.passed === true, `Optimal L1 must pass QCVN (failed: ${JSON.stringify(optimal.qcvn.failedChecks)})`);
  assert(optimal.stars === 3, `Optimal L1 expected 3 stars, got ${optimal.stars} (TCO=${fmtB(optimal.totalTco3YearsVnd)})`);

  const overSpecDesign = cloneDesign(REFERENCE_DESIGNS.L1_DOMESTIC).map((m) => {
    const p = { ...m.params };
    if (m.moduleType === 'SCR') {
      p.operationMode = 'mechanical';
      p.materialId = 'SUS316';
    }
    if (m.moduleType === 'EQ') {
      p.mixingType = 'air';
    }
    if (m.moduleType === 'CLAR') {
      p.operationMode = 'mechanical_scraper';
    }
    return { moduleType: m.moduleType, params: p };
  });
  const overSpec = evaluateFullPlant('L1_DOMESTIC', overSpecDesign);
  assertNoInvalidNumbers(overSpec, 'T1.overSpec');
  assert(overSpec.overBudget === false, `Moderate over-spec L1 must fit CAPEX cap (${fmtB(overSpec.totalCapexVnd)}/${fmtB(overSpec.maxCapexVnd)})`);
  assert(overSpec.passed === true, 'Over-spec L1 within budget must still pass QCVN & Stress-Test');
  assert(overSpec.stars >= 1 && overSpec.stars <= 2, `Over-spec L1 expected 1–2 stars, got ${overSpec.stars}`);
  assert(overSpec.totalTco3YearsVnd > optimal.totalTco3YearsVnd * 1.25, 'Over-spec TCO must be significantly higher');
  assert(
    overSpec.moduleResults.some((m) => m.materialEval.status === 'over_spec_expensive'),
    'SUS316 in benign domestic water must be flagged over_spec_expensive'
  );

  addReportRow('T1a L1 Tối ưu (BTCT/Thủ công)', optimal);
  addReportRow('T1b L1 Dư thừa (SUS316/Cơ giới)', overSpec);

  return `Tối ưu: ${fmtB(optimal.totalTco3YearsVnd)} (${optimal.stars}★) vs Dư thừa SUS316: ${fmtB(overSpec.totalTco3YearsVnd)} (${overSpec.stars}★)`;
});

// ---------------------------------------------------------------------------
// TEST 2: Bẫy ăn mòn TCO 3 năm ở Màn 4 Dệt nhuộm & Màn 5 Bia
// ---------------------------------------------------------------------------
runTest(2, 'Bẫy ăn mòn TCO 3 năm — BTCT + CT3_SON rẻ CAPEX nhưng thua TCO 3 năm', () => {
  const mechSet = new Set(['SCR', 'FILTER', 'SLUDGE']);

  // Màn 4 Dệt nhuộm (pH 10.5, salinity 1)
  const l4Proper = evaluateFullPlant('L4_TEXTILE', REFERENCE_DESIGNS.L4_TEXTILE);
  const l4TrapDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).map((m) => ({
    moduleType: m.moduleType,
    params: { ...m.params, materialId: mechSet.has(m.moduleType) ? 'CT3_SON' : 'BTCT' },
  }));
  const l4Trap = evaluateFullPlant('L4_TEXTILE', l4TrapDesign);
  assertNoInvalidNumbers(l4Proper, 'T2.l4Proper');
  assertNoInvalidNumbers(l4Trap, 'T2.l4Trap');

  assert(l4Trap.totalCapexVnd < l4Proper.totalCapexVnd, 'L4 trap CAPEX must be cheaper initially');
  assert(
    l4Trap.totalTco3YearsVnd > l4Proper.totalTco3YearsVnd,
    `L4 trap TCO (${fmtB(l4Trap.totalTco3YearsVnd)}) must exceed proper TCO (${fmtB(l4Proper.totalTco3YearsVnd)})`
  );
  assert(
    l4Trap.moduleResults.some((m) => m.visualEffects.corrosionVisual !== 'none'),
    'L4 trap must display visible corrosion (spalling_cracks / heavy_rust)'
  );

  // Màn 5 Bia (pH 5.2, COD 4500, UASB H2S)
  const l5Proper = evaluateFullPlant('L5_BREWERY', REFERENCE_DESIGNS.L5_BREWERY);
  const l5TrapDesign = cloneDesign(REFERENCE_DESIGNS.L5_BREWERY).map((m) => ({
    moduleType: m.moduleType,
    params: { ...m.params, materialId: mechSet.has(m.moduleType) ? 'CT3_SON' : 'BTCT' },
  }));
  const l5Trap = evaluateFullPlant('L5_BREWERY', l5TrapDesign);
  assertNoInvalidNumbers(l5Proper, 'T2.l5Proper');
  assertNoInvalidNumbers(l5Trap, 'T2.l5Trap');

  assert(l5Trap.totalCapexVnd < l5Proper.totalCapexVnd, 'L5 trap CAPEX must be cheaper initially');
  assert(
    l5Trap.totalTco3YearsVnd > l5Proper.totalTco3YearsVnd,
    `L5 trap TCO (${fmtB(l5Trap.totalTco3YearsVnd)}) must exceed proper TCO (${fmtB(l5Proper.totalTco3YearsVnd)})`
  );
  assert(
    l5Trap.moduleResults.some((m) => m.visualEffects.corrosionVisual === 'spalling_cracks'),
    'L5 BTCT in acid/UASB H2S must show spalling_cracks'
  );
  assert(
    l5Trap.moduleResults.some((m) => m.visualEffects.corrosionVisual === 'heavy_rust'),
    'L5 CT3_SON in acid/H2S must show heavy_rust'
  );

  addReportRow('T2a L4 Chuẩn (Epoxy+SUS316)', l4Proper);
  addReportRow('T2b L4 Bẫy ăn mòn (BTCT+CT3)', l4Trap);
  addReportRow('T2c L5 Chuẩn (Epoxy+SUS316)', l5Proper);
  addReportRow('T2d L5 Bẫy ăn mòn (BTCT+CT3)', l5Trap);

  return `L4 CAPEX ${fmtB(l4Trap.totalCapexVnd)}<${fmtB(l4Proper.totalCapexVnd)} nhưng TCO ${fmtB(l4Trap.totalTco3YearsVnd)}>${fmtB(l4Proper.totalTco3YearsVnd)} | L5 TCO ${fmtB(l5Trap.totalTco3YearsVnd)}>${fmtB(l5Proper.totalTco3YearsVnd)}`;
});

// ---------------------------------------------------------------------------
// TEST 3: Chặn lỗi thủy lực & Tràn bể ở SCR theo Q cao điểm Kh
// ---------------------------------------------------------------------------
runTest(3, 'Chặn lỗi thủy lực & Tràn bể ở SCR theo giờ cao điểm Kh (v>1.5, v<0.3, gap=40)', () => {
  const lvl = LEVELS.L1_DOMESTIC;
  const inf = createInitialStream(lvl);

  // High velocity -> blocked + overflow
  const fastScr = validateModuleDesign(
    'SCR',
    { gapMm: 10, channelWidthM: 0.15, operationMode: 'manual', materialId: 'SUS304' },
    inf,
    lvl
  );
  assertNoInvalidNumbers(fastScr, 'T3.fastScr');
  assert(fastScr.calculatedMetrics.velocityMs > 1.5, `Expected v > 1.5, got ${fastScr.calculatedMetrics.velocityMs}`);
  assert(fastScr.canProceed === false, 'v > 1.5 must set canProceed = false');
  assert(fastScr.visualEffects.isOverflowing === true, 'v > 1.5 must trigger isOverflowing = true');

  // Low velocity -> blocked + sand deposition
  const slowScr = validateModuleDesign(
    'SCR',
    { gapMm: 12, channelWidthM: 1.2, operationMode: 'manual', materialId: 'SUS304' },
    inf,
    lvl
  );
  assertNoInvalidNumbers(slowScr, 'T3.slowScr');
  assert(slowScr.calculatedMetrics.velocityMs < 0.3, `Expected v < 0.3, got ${slowScr.calculatedMetrics.velocityMs}`);
  assert(slowScr.canProceed === false, 'v < 0.3 must set canProceed = false');
  assert(slowScr.visualEffects.sandDeposition === true, 'v < 0.3 must trigger sandDeposition = true');

  // Coarse gapMm = 40 vs gapMm = 12
  const fineScr = validateModuleDesign(
    'SCR',
    { gapMm: 12, channelWidthM: 0.3, operationMode: 'manual', materialId: 'SUS304' },
    inf,
    lvl
  );
  const coarseScr = validateModuleDesign(
    'SCR',
    { gapMm: 40, channelWidthM: 0.22, operationMode: 'manual', materialId: 'SUS304' },
    inf,
    lvl
  );
  assertNoInvalidNumbers(coarseScr, 'T3.coarseScr');
  assert(coarseScr.canProceed === true, `gap=40 valid velocity expected canProceed=true (v=${coarseScr.calculatedMetrics.velocityMs})`);
  assert(coarseScr.status === 'warning', 'gap=40 must emit warning');
  assert(
    coarseScr.effluentStream.tss > fineScr.effluentStream.tss,
    `gap=40 TSS (${coarseScr.effluentStream.tss}) must exceed gap=12 TSS (${fineScr.effluentStream.tss})`
  );

  // Full plant downstream OPEX comparison
  const plantFine = evaluateFullPlant('L1_DOMESTIC', REFERENCE_DESIGNS.L1_DOMESTIC);
  const designCoarse = cloneDesign(REFERENCE_DESIGNS.L1_DOMESTIC);
  designCoarse[0].params.gapMm = 40;
  designCoarse[0].params.channelWidthM = 0.22;
  const plantCoarse = evaluateFullPlant('L1_DOMESTIC', designCoarse);
  assertNoInvalidNumbers(plantCoarse, 'T3.plantCoarse');
  assert(
    plantCoarse.annualOpexOperationalVnd > plantFine.annualOpexOperationalVnd,
    'gap=40 must increase downstream operational OPEX'
  );

  return `v_fast=${fastScr.calculatedMetrics.velocityMs} m/s (Overflow), v_slow=${slowScr.calculatedMetrics.velocityMs} m/s (Sand), gap40 TSS=${coarseScr.effluentStream.tss}>${fineScr.effluentStream.tss} & OPEX +${fmtM(plantCoarse.annualOpexOperationalVnd - plantFine.annualOpexOperationalVnd)}/năm`;
});

// ---------------------------------------------------------------------------
// TEST 4: Thủ công vs Cơ giới ở trạm lớn (Màn 3 & Màn 6)
// ---------------------------------------------------------------------------
runTest(4, 'Thủ công vs Cơ giới ở trạm lớn Màn 3 (Q=500) — clogRisk, sludgeCarryover & OPEX 3 năm', () => {
  const mechPlant = evaluateFullPlant('L3_SEAFOOD', REFERENCE_DESIGNS.L3_SEAFOOD);
  const manualDesign = cloneDesign(REFERENCE_DESIGNS.L3_SEAFOOD).map((m) => {
    if (m.moduleType === 'SCR') return { moduleType: 'SCR', params: { ...m.params, operationMode: 'manual' } };
    if (m.moduleType === 'CLAR') return { moduleType: 'CLAR', params: { ...m.params, operationMode: 'manual_hopper' } };
    return m;
  });
  const manualPlant = evaluateFullPlant('L3_SEAFOOD', manualDesign);
  assertNoInvalidNumbers(mechPlant, 'T4.mechPlant');
  assertNoInvalidNumbers(manualPlant, 'T4.manualPlant');

  const scrManual = manualPlant.moduleResults.find((m) => m.moduleType === 'SCR');
  const scrMech = mechPlant.moduleResults.find((m) => m.moduleType === 'SCR');
  const clarManual = manualPlant.moduleResults.find((m) => m.moduleType === 'CLAR');
  const clarMech = mechPlant.moduleResults.find((m) => m.moduleType === 'CLAR');

  assert(scrManual.visualEffects.clogRisk >= 0.75, `Manual SCR clogRisk (${scrManual.visualEffects.clogRisk}) must be >= 0.75`);
  assert(
    scrManual.annualOpexOperationalVnd * 3 > scrMech.annualOpexOperationalVnd * 3 * 2.5,
    'Manual SCR 3-year OPEX must far exceed Mechanical SCR at Q=500'
  );
  assert(
    clarManual.visualEffects.sludgeCarryover > clarMech.visualEffects.sludgeCarryover + 0.25,
    `Manual CLAR carryover (${clarManual.visualEffects.sludgeCarryover}) must be much higher than scraper (${clarMech.visualEffects.sludgeCarryover})`
  );
  assert(
    clarManual.annualOpexOperationalVnd * 3 > clarMech.annualOpexOperationalVnd * 3 * 2.5,
    'Manual CLAR 3-year OPEX must far exceed Mechanical scraper at Q=500'
  );

  addReportRow('T4a L3 Cơ giới hóa (3★)', mechPlant);
  addReportRow('T4b L3 Thủ công SCR+CLAR', manualPlant);

  return `SCR clogRisk=${scrManual.visualEffects.clogRisk}, CLAR carryover=${clarManual.visualEffects.sludgeCarryover} (TSS ${clarManual.effluentStream.tss} vs ${clarMech.effluentStream.tss}), OPEX/năm ${fmtB(manualPlant.annualOpexTotalVnd)} vs ${fmtB(mechPlant.annualOpexTotalVnd)}`;
});

// ---------------------------------------------------------------------------
// TEST 5: Hư nước, Vi sinh SV30 & Bùn nở sợi
// ---------------------------------------------------------------------------
runTest(5, 'Hư nước, Vi sinh SV30 & Bùn nở sợi (thiếu khí DO < 1.2 & lọt dầu mỡ FOG)', () => {
  const healthyPlant = evaluateFullPlant('L2_FOOD', REFERENCE_DESIGNS.L2_FOOD);

  // 5a: Low air supply in AERO -> DO < 1.2 -> bulking_filamentous -> TSS after CLAR spikes!
  const lowAirDesign = cloneDesign(REFERENCE_DESIGNS.L2_FOOD);
  const aeroIdx = lowAirDesign.findIndex((m) => m.moduleType === 'AERO');
  lowAirDesign[aeroIdx].params.airSupplyFactor = 50;
  const lowAirPlant = evaluateFullPlant('L2_FOOD', lowAirDesign);
  assertNoInvalidNumbers(lowAirPlant, 'T5.lowAirPlant');

  const lowAirAero = lowAirPlant.moduleResults.find((m) => m.moduleType === 'AERO');
  const lowAirClar = lowAirPlant.moduleResults.find((m) => m.moduleType === 'CLAR');
  const healthyClar = healthyPlant.moduleResults.find((m) => m.moduleType === 'CLAR');

  assert(lowAirAero.calculatedMetrics.doMgL < 1.2, `Expected DO < 1.2, got ${lowAirAero.calculatedMetrics.doMgL}`);
  assert(lowAirAero.calculatedMetrics.svi > 200, `Expected SVI > 200, got ${lowAirAero.calculatedMetrics.svi}`);
  assert(
    lowAirAero.calculatedMetrics.microbiologyState === 'bulking_filamentous',
    `Expected bulking_filamentous, got ${lowAirAero.calculatedMetrics.microbiologyState}`
  );
  assert(lowAirAero.visualEffects.foamIntensity > 0.6, `Expected foam > 0.6, got ${lowAirAero.visualEffects.foamIntensity}`);
  assert(
    lowAirClar.effluentStream.tss > healthyClar.effluentStream.tss * 3,
    `Bulking must spike CLAR TSS (${lowAirClar.effluentStream.tss} vs healthy ${healthyClar.effluentStream.tss})`
  );

  // 5b: Oil breakthrough (omit OIL on L2_FOOD so FOG=320 hits AERO!)
  const noOilDesign = cloneDesign(REFERENCE_DESIGNS.L2_FOOD).filter((m) => m.moduleType !== 'OIL');
  const noOilPlant = evaluateFullPlant('L2_FOOD', noOilDesign);
  assertNoInvalidNumbers(noOilPlant, 'T5.noOilPlant');
  const noOilAero = noOilPlant.moduleResults.find((m) => m.moduleType === 'AERO');
  const noOilClar = noOilPlant.moduleResults.find((m) => m.moduleType === 'CLAR');

  assert(noOilAero.calculatedMetrics.svi > 200, `Oil breakthrough expected SVI > 200, got ${noOilAero.calculatedMetrics.svi}`);
  assert(
    noOilAero.calculatedMetrics.microbiologyState === 'bulking_filamentous',
    `Oil breakthrough expected bulking_filamentous, got ${noOilAero.calculatedMetrics.microbiologyState}`
  );
  assert(noOilAero.visualEffects.foamIntensity > 0.6, 'Oil breakthrough must raise foamIntensity > 0.6');
  assert(noOilClar.effluentStream.tss > healthyClar.effluentStream.tss * 3, 'Oil breakthrough must spike CLAR TSS');

  return `Thiếu khí: DO=${lowAirAero.calculatedMetrics.doMgL}, SVI=${lowAirAero.calculatedMetrics.svi}, foam=${lowAirAero.visualEffects.foamIntensity}, TSS_sau_CLAR=${lowAirClar.effluentStream.tss} | Lọt dầu: SVI=${noOilAero.calculatedMetrics.svi}, TSS=${noOilClar.effluentStream.tss}`;
});

// ---------------------------------------------------------------------------
// TEST 6: Màn 6 Xếp sai thứ tự tự do 100% (a, b, c, d)
// ---------------------------------------------------------------------------
runTest(6, 'Màn 6 Xếp thứ tự tự do 100% — 3 kịch bản sai thứ tự + kịch bản chuẩn KCN 3★', () => {
  // (a) DISINF placed BEFORE AERO -> shock_dead, fails QCVN
  const designA = cloneDesign(REFERENCE_DESIGNS.L6_INDUSTRIAL);
  const disinfIdx = designA.findIndex((m) => m.moduleType === 'DISINF');
  const [disinfMod] = designA.splice(disinfIdx, 1);
  designA.splice(3, 0, disinfMod); // right before ANOX/AERO
  const resA = evaluateFullPlant('L6_INDUSTRIAL', designA);
  assertNoInvalidNumbers(resA, 'T6.a');
  const aeroA = resA.moduleResults.find((m) => m.moduleType === 'AERO');
  assert(aeroA.calculatedMetrics.microbiologyState === 'shock_dead', `6a expected shock_dead, got ${aeroA.calculatedMetrics.microbiologyState}`);
  assert(resA.passed === false, '6a DISINF before AERO must fail QCVN');

  // (b) CLAR placed BEFORE AERO (and remove LAMELLA) -> TSS > 1000 mg/L
  const designB = cloneDesign(REFERENCE_DESIGNS.L6_INDUSTRIAL).filter(
    (m) => m.moduleType !== 'LAMELLA' && m.moduleType !== 'FILTER'
  );
  const aeroIdxB = designB.findIndex((m) => m.moduleType === 'AERO');
  designB.splice(aeroIdxB, 0, {
    moduleType: 'CLAR',
    params: { surfaceAreaM2: 65, operationMode: 'mechanical_scraper', materialId: 'BTCT_EPOXY' },
  });
  const resB = evaluateFullPlant('L6_INDUSTRIAL', designB);
  assertNoInvalidNumbers(resB, 'T6.b');
  assert(resB.finalEffluent.tss > 1000, `6b expected TSS > 1000 mg/L, got ${resB.finalEffluent.tss}`);
  assert(resB.passed === false, '6b CLAR before AERO must fail QCVN');

  // (c) FILTER placed BEFORE LAMELLA (incoming TSS > 80) -> isOverflowing === true, clogRisk === 1
  const designC = cloneDesign(REFERENCE_DESIGNS.L6_INDUSTRIAL);
  const filterIdx = designC.findIndex((m) => m.moduleType === 'FILTER');
  const [filterMod] = designC.splice(filterIdx, 1);
  const lamellaIdx = designC.findIndex((m) => m.moduleType === 'LAMELLA');
  designC.splice(lamellaIdx, 0, filterMod); // directly after AERO, before LAMELLA!
  const resC = evaluateFullPlant('L6_INDUSTRIAL', designC);
  assertNoInvalidNumbers(resC, 'T6.c');
  const filterResC = resC.moduleResults.find((m) => m.moduleType === 'FILTER');
  assert(filterResC.visualEffects.isOverflowing === true, '6c FILTER before clarifier must overflow');
  assert(filterResC.visualEffects.clogRisk === 1, `6c expected clogRisk === 1, got ${filterResC.visualEffects.clogRisk}`);
  assert(resC.passed === false, '6c clogged FILTER must fail acceptance');

  // (d) Optimal KCN chain + SLUDGE -> passes QCVN 40 Col A (Kq = 0.9) & 3 stars
  const resD = evaluateFullPlant('L6_INDUSTRIAL', REFERENCE_DESIGNS.L6_INDUSTRIAL);
  assertNoInvalidNumbers(resD, 'T6.d');
  assert(resD.passed === true, `6d optimal L6 must pass QCVN Kq=0.9 (failed: ${JSON.stringify(resD.qcvn.failedChecks)})`);
  assert(resD.stars === 3, `6d optimal L6 expected 3 stars, got ${resD.stars} (TCO=${fmtB(resD.totalTco3YearsVnd)})`);

  addReportRow('T6a L6 Sai: DISINF trước AERO', resA);
  addReportRow('T6b L6 Sai: CLAR trước AERO', resB);
  addReportRow('T6c L6 Sai: FILTER trước Lắng', resC);
  addReportRow('T6d L6 Chuẩn KCN (Kq=0.9)', resD);

  return `(a) shock_dead FAIL | (b) TSS=${resB.finalEffluent.tss} mg/L FAIL | (c) FILTER clogRisk=${filterResC.visualEffects.clogRisk} Overflow | (d) PASS ${resD.stars}★ (${fmtB(resD.totalTco3YearsVnd)})`;
});

// ---------------------------------------------------------------------------
// TEST 7: Cân bằng bùn & Quá tải SLUDGE ở Màn 4–6
// ---------------------------------------------------------------------------
runTest(7, 'Cân bằng bùn & Quá tải SLUDGE ở Màn 4–6 (thiếu SLUDGE & công suất quá nhỏ)', () => {
  const proper = evaluateFullPlant('L4_TEXTILE', REFERENCE_DESIGNS.L4_TEXTILE);
  const properSludgeMod = proper.moduleResults.find((m) => m.moduleType === 'SLUDGE');

  // Missing SLUDGE entirely
  const missingDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).filter((m) => m.moduleType !== 'SLUDGE');
  const missingRes = evaluateFullPlant('L4_TEXTILE', missingDesign);
  assertNoInvalidNumbers(missingRes, 'T7.missing');
  assert(missingRes.isOverflowing === true, 'Missing SLUDGE on L4 must flag isOverflowing = true');
  assert(missingRes.sludgeOverflow === true, 'Missing SLUDGE on L4 must flag sludgeOverflow = true');
  assert(missingRes.passed === false, 'Missing required SLUDGE on L4 must fail acceptance');
  assert(
    missingRes.sludgeMissingPenaltyOpexVnd > properSludgeMod.annualOpexOperationalVnd * 2.5,
    'Missing SLUDGE OPEX penalty must surge dramatically (~4x)'
  );

  // Undersized SLUDGE (capacityKgDay = 120 when generated > 400 kg/d)
  const underDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE);
  const sludgeIdx = underDesign.findIndex((m) => m.moduleType === 'SLUDGE');
  underDesign[sludgeIdx].params.capacityKgDay = 120;
  const underRes = evaluateFullPlant('L4_TEXTILE', underDesign);
  assertNoInvalidNumbers(underRes, 'T7.under');
  const underSludgeMod = underRes.moduleResults.find((m) => m.moduleType === 'SLUDGE');

  assert(underSludgeMod.visualEffects.isOverflowing === true, 'Undersized SLUDGE must overflow');
  assert(underRes.passed === false, 'Overloaded SLUDGE must fail acceptance');
  assert(
    underSludgeMod.annualOpexOperationalVnd > properSludgeMod.annualOpexOperationalVnd * 2.0,
    `Undersized SLUDGE OPEX (${fmtB(underSludgeMod.annualOpexOperationalVnd)}) must jump vs proper (${fmtB(properSludgeMod.annualOpexOperationalVnd)})`
  );

  addReportRow('T7a L4 Thiếu nhánh SLUDGE', missingRes);
  addReportRow('T7b L4 SLUDGE quá tải (120kg)', underRes);

  return `Phát sinh ${proper.totalSludgeGeneratedKgDay} kg/d | Thiếu SLUDGE phạt +${fmtB(missingRes.sludgeMissingPenaltyOpexVnd)}/năm | Quá tải 120kg OPEX bùn ${fmtB(underSludgeMod.annualOpexOperationalVnd)} vs chuẩn ${fmtB(properSludgeMod.annualOpexOperationalVnd)}`;
});

// ---------------------------------------------------------------------------
// TEST 8: Quỹ đất công trình & Động cơ Màu nước / Drama Events
// ---------------------------------------------------------------------------
runTest(8, 'Quỹ đất công trình (Sân phơi vượt 720 m² vs Máy ép gọn) & Động cơ Màu nước / Drama', () => {
  const compact = evaluateFullPlant('L4_TEXTILE', REFERENCE_DESIGNS.L4_TEXTILE);
  assertNoInvalidNumbers(compact, 'T8.compact');
  assert(compact.totalFootprintM2 <= compact.maxLandAreaM2, `Compact L4 footprint (${compact.totalFootprintM2}) must fit <= ${compact.maxLandAreaM2}`);
  assert(compact.landOverrunPenaltyVnd === 0, 'Compact L4 must incur 0 land penalty');

  // Switch SLUDGE to drying_bed (1.8 m2 / kg/d -> 990 m2 alone!)
  const dryingDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE);
  const sIdx = dryingDesign.findIndex((m) => m.moduleType === 'SLUDGE');
  dryingDesign[sIdx].params.equipmentType = 'drying_bed';
  dryingDesign[sIdx].params.materialId = 'BTCT_EPOXY';
  const dryingRes = evaluateFullPlant('L4_TEXTILE', dryingDesign);
  assertNoInvalidNumbers(dryingRes, 'T8.dryingRes');

  assert(
    dryingRes.totalFootprintM2 > dryingRes.maxLandAreaM2,
    `Drying bed footprint (${dryingRes.totalFootprintM2}) must exceed maxLandAreaM2 (${dryingRes.maxLandAreaM2})`
  );
  assert(dryingRes.landOverrunPenaltyVnd > 0, 'Exceeding maxLandAreaM2 must incur landOverrunPenaltyVnd > 0');
  assert(
    dryingRes.totalTco3YearsVnd > compact.totalTco3YearsVnd + 1_500_000_000,
    'Land overrun penalty must sharply inflate TCO vs compact screw press'
  );

  // Water color transformation & drama events check
  assert(
    compact.influentVisuals.waterColorHex !== compact.effluentVisuals.waterColorHex,
    'Water color must transform from influent to effluent'
  );
  assert(
    compact.effluentVisuals.clarityPct >= 80 && compact.influentVisuals.clarityPct <= 25,
    `Expected clarity shift from <=25% to >=80%, got ${compact.influentVisuals.clarityPct}% -> ${compact.effluentVisuals.clarityPct}%`
  );
  assert(compact.dramaEvents.length >= 6, `Expected rich dramaEvents timeline, got ${compact.dramaEvents.length}`);

  addReportRow('T8a L4 Gọn (Lamella+Screw)', compact);
  addReportRow('T8b L4 Sân phơi vượt đất', dryingRes);

  return `Đất gọn ${compact.totalFootprintM2} m² (Phạt 0) vs Sân phơi ${dryingRes.totalFootprintM2} m² (Phạt ${fmtB(dryingRes.landOverrunPenaltyVnd)}) | Màu ${compact.influentVisuals.waterColorHex}→${compact.effluentVisuals.waterColorHex} (${compact.influentVisuals.clarityPct}%→${compact.effluentVisuals.clarityPct}%) | ${compact.dramaEvents.length} drama events`;
});

// ---------------------------------------------------------------------------
// TEST 9: Bẫy Quá liều Clo/DO/PAC, Trần Ngân sách CAPEX & Cú sốc Stress-Test
// ---------------------------------------------------------------------------
runTest(9, 'Bẫy Quá liều Clo/DO/PAC, Trần CAPEX & Cú sốc Stress-Test (2 pha + stageResults)', () => {
  // 9a: Kiểm tra mọi màn đều có maxCapexVnd, residualCl2Max = 1.0, và stressEvent
  for (const lvl of LEVEL_LIST) {
    assert(lvl.maxCapexVnd > 0, `${lvl.id} missing maxCapexVnd`);
    assert(lvl.limits.residualCl2Max === 1.0, `${lvl.id} must enforce residualCl2Max = 1.0`);
    assert(lvl.stressEvent && lvl.stressEvent.titleVi, `${lvl.id} missing stressEvent`);
  }

  // 9b: Bẫy Quá liều Clo (DISINF cl2DoseMgL = 10 -> residualCl2 > 1.0 -> FAIL 0★)
  const cl2OverDesign = cloneDesign(REFERENCE_DESIGNS.L1_DOMESTIC).map((m) =>
    m.moduleType === 'DISINF' ? { ...m, params: { ...m.params, cl2DoseMgL: 10 } } : m
  );
  const cl2Over = evaluateFullPlant('L1_DOMESTIC', cl2OverDesign);
  assertNoInvalidNumbers(cl2Over, 'T9.cl2Over');
  assert(cl2Over.finalEffluent.residualCl2MgL > 1.0, `Expected residualCl2 > 1.0, got ${cl2Over.finalEffluent.residualCl2MgL}`);
  assert(cl2Over.qcvn.allPassed === false, 'Clo dư > 1.0 must fail QCVN');
  assert(cl2Over.passed === false && cl2Over.stars === 0, 'Clo overdose must fail with 0 stars');

  // 9c: Bẫy Quá liều khí DO > 4.8 (AERO airSupplyFactor = 180 -> pin-floc +25..45 mg/L TSS sau lắng)
  const baseL1 = evaluateFullPlant('L1_DOMESTIC', REFERENCE_DESIGNS.L1_DOMESTIC);
  const doOverDesign = cloneDesign(REFERENCE_DESIGNS.L1_DOMESTIC).map((m) =>
    m.moduleType === 'AERO' ? { ...m, params: { ...m.params, airSupplyFactor: 180 } } : m
  );
  const doOver = evaluateFullPlant('L1_DOMESTIC', doOverDesign);
  assertNoInvalidNumbers(doOver, 'T9.doOver');
  const doAero = doOver.moduleResults.find((m) => m.moduleType === 'AERO');
  const doClar = doOver.moduleResults.find((m) => m.moduleType === 'CLAR');
  const baseClar = baseL1.moduleResults.find((m) => m.moduleType === 'CLAR');
  assert(doAero.calculatedMetrics.doMgL > 4.8, `Expected DO > 4.8, got ${doAero.calculatedMetrics.doMgL}`);
  assert(
    doClar.effluentStream.tss >= baseClar.effluentStream.tss + 25,
    `Pin-floc DO > 4.8 must spike CLAR TSS by >= 25 mg/L (${doClar.effluentStream.tss} vs ${baseClar.effluentStream.tss})`
  );

  // 9d: Bẫy Quá liều phèn PAC > 180 mg/L (tụt pH & tăng 1.6x bùn hóa lý)
  const baseL4 = evaluateFullPlant('L4_TEXTILE', REFERENCE_DESIGNS.L4_TEXTILE);
  const basePhys = baseL4.moduleResults.find((m) => m.moduleType === 'PHYS');
  const pacOverDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).map((m) =>
    m.moduleType === 'PHYS' ? { ...m, params: { ...m.params, pacDoseMgL: 240 } } : m
  );
  const pacOver = evaluateFullPlant('L4_TEXTILE', pacOverDesign);
  assertNoInvalidNumbers(pacOver, 'T9.pacOver');
  const overPhys = pacOver.moduleResults.find((m) => m.moduleType === 'PHYS');
  assert(overPhys.effluentStream.pH < 6.0, `PAC overdose must drop effluent pH < 6.0, got ${overPhys.effluentStream.pH}`);
  assert(
    overPhys.calculatedMetrics.chemSludgeKgDay > basePhys.calculatedMetrics.chemSludgeKgDay * 1.45,
    `PAC overdose must multiply chemical sludge ~1.6x (${overPhys.calculatedMetrics.chemSludgeKgDay} vs ${basePhys.calculatedMetrics.chemSludgeKgDay})`
  );

  // 9e: Trần Ngân sách CAPEX (kéo toàn bộ bể lên SUS316 + cơ giới -> overBudget = true, 0★)
  const budgetBlastDesign = cloneDesign(REFERENCE_DESIGNS.L1_DOMESTIC).map((m) => {
    const p = { ...m.params, materialId: 'SUS316' };
    if (m.moduleType === 'SCR') p.operationMode = 'mechanical';
    if (m.moduleType === 'CLAR') p.operationMode = 'mechanical_scraper';
    return { moduleType: m.moduleType, params: p };
  });
  const budgetBlast = evaluateFullPlant('L1_DOMESTIC', budgetBlastDesign);
  assertNoInvalidNumbers(budgetBlast, 'T9.budgetBlast');
  assert(budgetBlast.overBudget === true, 'All-SUS316 L1 must trigger overBudget = true');
  assert(budgetBlast.passed === false && budgetBlast.stars === 0, 'overBudget must fail with 0 stars');

  // 9f: Cú sốc Stress-Test (EQ nhỏ < 4h -> 0% hấp thụ, surpriseIncidents nổ & rớt; SCR gap > 20 -> cháy bơm)
  const smallEqDesign = cloneDesign(REFERENCE_DESIGNS.L1_DOMESTIC).map((m) => {
    if (m.moduleType === 'EQ') return { ...m, params: { ...m.params, hrtHours: 3 } };
    if (m.moduleType === 'SCR') return { ...m, params: { ...m.params, gapMm: 28 } };
    return m;
  });
  const shockFail = evaluateFullPlant('L1_DOMESTIC', smallEqDesign);
  assertNoInvalidNumbers(shockFail, 'T9.shockFail');
  assert(shockFail.shockEvaluation.shockAbsorptionPct === 0, 'EQ < 4h must absorb 0% of shock');
  assert(shockFail.shockEvaluation.passed === false, 'Small EQ + coarse SCR must fail Stress-Test');
  assert(
    shockFail.surpriseIncidents.some((x) => x.phase === 'shock' && x.moduleType === 'SCR'),
    'Coarse SCR > 20mm during shock must trigger pump-burnout incident'
  );
  assert(
    shockFail.surpriseIncidents.some((x) => x.phase === 'shock' && x.moduleType === 'EQ'),
    'Small EQ < 4h during flow shock must trigger EQ overflow incident'
  );
  assert(shockFail.passed === false && shockFail.stars === 0, 'Failed Stress-Test must fail overall acceptance');
  assert(
    baseL1.stageResults.length === REFERENCE_DESIGNS.L1_DOMESTIC.length &&
      baseL1.stageResults.every((s) => s.waterColorHex && s.shockWaterColorHex && s.visualEffects),
    'stageResults must supply waterColorHex & visualEffects for FullPlantScene3D'
  );

  addReportRow('T9a L1 Quá liều Clo (10 mg/L)', cl2Over);
  addReportRow('T9b L1 Vượt trần CAPEX (SUS316)', budgetBlast);
  addReportRow('T9c L1 Sốc tải (EQ 3h + SCR 28mm)', shockFail);

  return `Clo dư=${cl2Over.finalEffluent.residualCl2MgL} (FAIL) | DO=${doAero.calculatedMetrics.doMgL} (TSS ${baseClar.effluentStream.tss}→${doClar.effluentStream.tss}) | PAC 240 pH=${overPhys.effluentStream.pH} | CAPEX ${fmtB(budgetBlast.totalCapexVnd)}>${fmtB(budgetBlast.maxCapexVnd)} (0★) | Stress-Test ${shockFail.surpriseIncidents.length} sự cố`;
});

// ---------------------------------------------------------------------------
// TEST 10: Công nghệ Fenton Màn 4 & Kiểm tra thiếu ống Khí / Hóa chất / Bùn / Tuần hoàn
// ---------------------------------------------------------------------------
runTest(10, 'Công nghệ Fenton Màn 4 (khử màu, bẫy pH/H₂O₂/axit) & Kiểm tra thiếu ống Khí / Hóa chất / Bùn / Tuần hoàn', () => {
  // 10a: Màn 4 thiếu FENTON -> PHYS thường hạ tối đa ~55% màu -> vượt QCVN màu (> 70 Pt-Co) -> FAIL
  const noFentonDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).filter((m) => m.moduleType !== 'FENTON');
  const noFenton = evaluateFullPlant('L4_TEXTILE', noFentonDesign);
  assertNoInvalidNumbers(noFenton, 'T10.noFenton');
  const physNoFenton = noFenton.moduleResults.find((m) => m.moduleType === 'PHYS');
  assert(physNoFenton.calculatedMetrics.colorRemovalPct <= 55, `PHYS without Fenton must cap color removal <= 55%, got ${physNoFenton.calculatedMetrics.colorRemovalPct}%`);
  assert(noFenton.finalEffluent.color > 70, `L4 without FENTON must fail color (>70 Pt-Co), got ${noFenton.finalEffluent.color}`);
  assert(noFenton.passed === false, 'L4 without FENTON must FAIL');

  // 10b: Màn 4 có FENTON chuẩn -> khử màu 75–92%, COD 45–65%, đạt QCVN màu <= 70 & 3★
  const withFenton = evaluateFullPlant('L4_TEXTILE', REFERENCE_DESIGNS.L4_TEXTILE);
  assertNoInvalidNumbers(withFenton, 'T10.withFenton');
  const fentonMod = withFenton.moduleResults.find((m) => m.moduleType === 'FENTON');
  assert(
    fentonMod.calculatedMetrics.colorRemovalPct >= 75 && fentonMod.calculatedMetrics.colorRemovalPct <= 92,
    `FENTON color removal expected 75–92%, got ${fentonMod.calculatedMetrics.colorRemovalPct}%`
  );
  assert(
    fentonMod.calculatedMetrics.codRemovalPct >= 45 && fentonMod.calculatedMetrics.codRemovalPct <= 65,
    `FENTON COD removal expected 45–65%, got ${fentonMod.calculatedMetrics.codRemovalPct}%`
  );
  assert(withFenton.finalEffluent.color <= 70, `L4 with FENTON must pass color <= 70, got ${withFenton.finalEffluent.color}`);
  assert(withFenton.passed === true && withFenton.stars === 3, `L4 with FENTON expected PASS 3★, got passed=${withFenton.passed} stars=${withFenton.stars}`);

  // 10c: Bẫy Fenton pH > 4.2 -> phản ứng suy yếu mạnh -> vượt màu
  const highPhDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).map((m) =>
    m.moduleType === 'FENTON' ? { ...m, params: { ...m.params, phTarget: 4.6 } } : m
  );
  const highPhRes = evaluateFullPlant('L4_TEXTILE', highPhDesign);
  assertNoInvalidNumbers(highPhRes, 'T10.highPh');
  const highPhFenton = highPhRes.moduleResults.find((m) => m.moduleType === 'FENTON');
  assert(highPhFenton.calculatedMetrics.colorRemovalPct < 35, `Fenton pH 4.6 should weaken sharply, got ${highPhFenton.calculatedMetrics.colorRemovalPct}%`);
  assert(highPhRes.finalEffluent.color > 70 && highPhRes.passed === false, 'Fenton pH > 4.2 must fail color');

  // 10d: Bẫy dư H2O2 > 320 mg/L -> tồn dư gây độc vi sinh AERO + đội mạnh chi phí hóa chất
  const highH2o2Design = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).map((m) =>
    m.moduleType === 'FENTON' ? { ...m, params: { ...m.params, h2o2DoseMgL: 380 } } : m
  );
  const highH2o2Res = evaluateFullPlant('L4_TEXTILE', highH2o2Design);
  assertNoInvalidNumbers(highH2o2Res, 'T10.highH2o2');
  const h2o2Aero = highH2o2Res.moduleResults.find((m) => m.moduleType === 'AERO');
  const h2o2Fenton = highH2o2Res.moduleResults.find((m) => m.moduleType === 'FENTON');
  assert(h2o2Aero.calculatedMetrics.microbiologyState === 'shock_dead', 'Excess H2O2 > 320 must kill AERO microbes');
  assert(h2o2Fenton.annualOpexOperationalVnd > fentonMod.annualOpexOperationalVnd * 1.5, 'Excess H2O2 must spike chemical OPEX');
  assert(highH2o2Res.passed === false, 'Excess H2O2 must fail acceptance');

  // 10e: Bẫy ăn mòn axit Fenton khi chọn BTCT thường
  const acidMatDesign = cloneDesign(REFERENCE_DESIGNS.L4_TEXTILE).map((m) =>
    m.moduleType === 'FENTON' ? { ...m, params: { ...m.params, materialId: 'BTCT' } } : m
  );
  const acidMatRes = evaluateFullPlant('L4_TEXTILE', acidMatDesign);
  const acidFenton = acidMatRes.moduleResults.find((m) => m.moduleType === 'FENTON');
  assert(acidFenton.materialEval.status === 'severe_corrosion', 'BTCT in Fenton acid must trigger severe_corrosion');

  // 10f: Kiểm tra utilityLinks — Thiếu ống Khí nén -> DO = 0, báo lỗi chí mạng, vi sinh chết ngạt
  const noAirRes = evaluateFullPlant('L1_DOMESTIC', REFERENCE_DESIGNS.L1_DOMESTIC, {
    utilityLinks: {
      airConnectedTypes: [],
      chemConnectedTypes: ['DISINF'],
      sludgeConnected: false,
      rasConnected: false,
    },
  });
  assertNoInvalidNumbers(noAirRes, 'T10.noAir');
  const noAirAero = noAirRes.moduleResults.find((m) => m.moduleType === 'AERO');
  assert(noAirAero.calculatedMetrics.doMgL === 0, `Missing air pipe must set DO = 0, got ${noAirAero.calculatedMetrics.doMgL}`);
  assert(
    noAirAero.blockReasons.some((r) => r.includes('Chưa nối ống khí')),
    'Missing air pipe must report critical error'
  );
  assert(noAirRes.passed === false, 'Missing air pipe must fail acceptance');

  // 10g: Kiểm tra utilityLinks — Thiếu ống Hóa chất (DISINF / FENTON)
  const noChemRes = evaluateFullPlant('L1_DOMESTIC', REFERENCE_DESIGNS.L1_DOMESTIC, {
    utilityLinks: {
      airConnectedTypes: ['AERO'],
      chemConnectedTypes: [],
      sludgeConnected: false,
      rasConnected: false,
    },
  });
  assertNoInvalidNumbers(noChemRes, 'T10.noChem');
  const noChemDisinf = noChemRes.moduleResults.find((m) => m.moduleType === 'DISINF');
  assert(
    noChemDisinf.blockReasons.some((r) => r.includes('Chưa nối ống hóa chất')),
    'Missing chemical pipe on DISINF must report critical error'
  );
  assert(noChemRes.finalEffluent.coliform > 50000, 'Missing chemical pipe must leave Coliform untreated');
  assert(noChemRes.passed === false, 'Missing chemical pipe must fail acceptance');

  // 10h: Kiểm tra utilityLinks — Màn 2 thiếu ống xả bùn
  const noSludgeL2 = evaluateFullPlant('L2_FOOD', REFERENCE_DESIGNS.L2_FOOD, {
    utilityLinks: {
      airConnectedTypes: ['AERO'],
      chemConnectedTypes: ['DISINF'],
      sludgeConnected: false,
      rasConnected: false,
    },
  });
  assertNoInvalidNumbers(noSludgeL2, 'T10.noSludgeL2');
  assert(noSludgeL2.sludgeOverflow === true && noSludgeL2.passed === false, 'L2 missing sludge pipe must overflow & fail');
  assert(
    noSludgeL2.bottlenecks.some((b) => b.messageVi.includes('Chưa nối ống xả bùn')),
    'L2 missing sludge pipe must report sludge error'
  );

  // 10i: Kiểm tra utilityLinks — Màn 3 thiếu ống tuần hoàn AERO -> ANOX làm giảm nửa hiệu suất khử Nitơ
  const l3WithRas = evaluateFullPlant('L3_SEAFOOD', REFERENCE_DESIGNS.L3_SEAFOOD, {
    utilityLinks: {
      airConnectedTypes: ['AERO'],
      chemConnectedTypes: ['DISINF'],
      sludgeConnected: true,
      rasConnected: true,
    },
  });
  const l3NoRas = evaluateFullPlant('L3_SEAFOOD', REFERENCE_DESIGNS.L3_SEAFOOD, {
    utilityLinks: {
      airConnectedTypes: ['AERO'],
      chemConnectedTypes: ['DISINF'],
      sludgeConnected: true,
      rasConnected: false,
    },
  });
  assertNoInvalidNumbers(l3NoRas, 'T10.l3NoRas');
  assert(l3WithRas.passed === true, 'L3 with full utility links + RAS must PASS');
  assert(
    l3NoRas.finalEffluent.tn > l3WithRas.finalEffluent.tn * 2 && l3NoRas.finalEffluent.tn > 20,
    `L3 without RAS must spike TN (${l3NoRas.finalEffluent.tn} vs ${l3WithRas.finalEffluent.tn})`
  );
  assert(l3NoRas.passed === false, 'L3 without RAS must fail QCVN TN');

  addReportRow('T10a L4 Thiếu Fenton (Rớt màu)', noFenton);
  addReportRow('T10b L4 Dư H₂O₂ 380 (Độc vi sinh)', highH2o2Res);
  addReportRow('T10c L1 Thiếu ống Khí (DO=0)', noAirRes);
  addReportRow('T10d L3 Thiếu tuần hoàn Nitơ', l3NoRas);

  return `Thiếu Fenton màu=${noFenton.finalEffluent.color}>70 | Có Fenton khử ${fentonMod.calculatedMetrics.colorRemovalPct}% màu (3★) | Dư H₂O₂ shock_dead | Thiếu khí DO=0 | L3 thiếu RAS TN=${l3NoRas.finalEffluent.tn}>20`;
});

// ---------------------------------------------------------------------------
// TEST 11: 8 Công nghệ chuyên sâu v8.0 (AER_TOWER, OX_DITCH, SBR, MBBR, MBR, UF, NF, RO)
// ---------------------------------------------------------------------------
runTest(11, '8 Công nghệ v8.0 (AER_TOWER, OX_DITCH, SBR, MBBR, MBR, UF, NF, RO) — bẫy tắc màng & tái sử dụng nước', () => {
  const l1 = LEVELS.L1_DOMESTIC;
  const l3 = LEVELS.L3_SEAFOOD;
  const l4 = LEVELS.L4_TEXTILE;

  // 11a: AER_TOWER khử 30–50% NH4 tự do & giải phóng khí độc
  const infL3 = createInitialStream(l3);
  const aerTower = validateModuleDesign(
    'AER_TOWER',
    { towerHeightM: 4.5, airToWaterRatio: 40, fanMode: 'top_blower', materialId: 'SUS316' },
    infL3,
    l3
  );
  assertNoInvalidNumbers(aerTower, 'T11.aerTower');
  assert(
    aerTower.calculatedMetrics.nh4RemovalPct >= 30 && aerTower.calculatedMetrics.nh4RemovalPct <= 50,
    `AER_TOWER NH4 removal expected 30–50%, got ${aerTower.calculatedMetrics.nh4RemovalPct}%`
  );
  assert(aerTower.effluentStream.nh4 < infL3.nh4 * 0.72, 'AER_TOWER must significantly strip NH4');

  // 11b: OX_DITCH tốn đất hơn AERO nhưng khử COD/BOD/TN cao & sinh ít bùn dư hơn
  const infL1 = createInitialStream(l1);
  const aeroRef = validateModuleDesign('AERO', { volumeM3: 180, mlssMgL: 3200, airSupplyFactor: 110, materialId: 'BTCT' }, infL1, l1);
  const oxDitch = validateModuleDesign('OX_DITCH', { volumeM3: 240, rotorPowerFactor: 110, materialId: 'BTCT' }, infL1, l1);
  assertNoInvalidNumbers(oxDitch, 'T11.oxDitch');
  assert(oxDitch.footprintM2 > aeroRef.footprintM2, `OX_DITCH footprint (${oxDitch.footprintM2}) must exceed AERO (${aeroRef.footprintM2})`);
  assert(oxDitch.calculatedMetrics.wasKgDay < aeroRef.calculatedMetrics.wasKgDay, 'OX_DITCH must produce less waste sludge than AERO');
  assert(oxDitch.calculatedMetrics.tnRemovalPct >= 60, `OX_DITCH must remove TN strongly, got ${oxDitch.calculatedMetrics.tnRemovalPct}%`);

  // 11c: SBR gộp Hiếu khí + Lắng — KHÔNG cần CLAR phía sau vẫn đạt QCVN TSS!
  const sbrPlant = evaluateFullPlant('L1_DOMESTIC', [
    { moduleType: 'SCR', params: { gapMm: 10, channelWidthM: 0.3, operationMode: 'manual', materialId: 'SUS304' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT' } },
    { moduleType: 'SBR', params: { volumeM3: 95, airSupplyFactor: 115, cycleHours: 6, materialId: 'BTCT' } },
    { moduleType: 'DISINF', params: { contactTimeMin: 25, cl2DoseMgL: 4, materialId: 'BTCT' } },
  ]);
  assertNoInvalidNumbers(sbrPlant, 'T11.sbrPlant');
  assert(sbrPlant.qcvn.allPassed === true, `SBR plant without CLAR must pass QCVN (failed: ${JSON.stringify(sbrPlant.qcvn.failedChecks)})`);
  assert(sbrPlant.finalEffluent.tss <= 30, `SBR effluent TSS expected <= 30, got ${sbrPlant.finalEffluent.tss}`);

  // 11d: MBBR nhỏ gọn gấp đôi AERO thường mà vẫn gánh tải COD cao
  const mbbrSmall = validateModuleDesign('MBBR', { volumeM3: 90, mediaFillPct: 50, airSupplyFactor: 115, materialId: 'BTCT' }, infL1, l1);
  assertNoInvalidNumbers(mbbrSmall, 'T11.mbbrSmall');
  assert(mbbrSmall.footprintM2 < aeroRef.footprintM2 * 0.65, `MBBR footprint (${mbbrSmall.footprintM2}) should be ~half of AERO (${aeroRef.footprintM2})`);
  assert(mbbrSmall.calculatedMetrics.bodRemovalPct >= 88, `MBBR BOD removal expected >= 88%, got ${mbbrSmall.calculatedMetrics.bodRemovalPct}%`);

  // 11e: MBR cho TSS < 2 mg/L & bẫy rách màng khi SCR khe > 6 mm
  const mbrCoarseScr = evaluateFullPlant('L1_DOMESTIC', [
    { moduleType: 'SCR', params: { gapMm: 12, channelWidthM: 0.3, operationMode: 'manual', materialId: 'SUS304' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT' } },
    { moduleType: 'MBR', params: { volumeM3: 60, fluxLmh: 18, airSupplyFactor: 120, materialId: 'BTCT_EPOXY' } },
  ]);
  const mbrCoarseMod = mbrCoarseScr.moduleResults.find((m) => m.moduleType === 'MBR');
  assert(mbrCoarseMod.visualEffects.equipmentBroken === true, 'MBR with SCR gap > 6mm must break/tear membranes');
  assert(mbrCoarseScr.passed === false, 'MBR without fine screen <= 6mm must FAIL');

  const mbrFineScr = evaluateFullPlant('L1_DOMESTIC', [
    { moduleType: 'SCR', params: { gapMm: 6, channelWidthM: 0.35, operationMode: 'manual', materialId: 'SUS304' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT' } },
    { moduleType: 'MBR', params: { volumeM3: 60, fluxLmh: 18, airSupplyFactor: 120, materialId: 'BTCT_EPOXY' } },
  ]);
  assertNoInvalidNumbers(mbrFineScr, 'T11.mbrFineScr');
  assert(mbrFineScr.finalEffluent.tss < 2, `MBR with fine SCR <= 6mm must achieve TSS < 2 mg/L, got ${mbrFineScr.finalEffluent.tss}`);
  assert(mbrFineScr.waterReusePct >= 40 && mbrFineScr.waterReusePct <= 60, `MBR reuse expected 40–60%, got ${mbrFineScr.waterReusePct}%`);

  // 11f: NF khử mạnh 85–95% độ màu Dệt nhuộm khi có UF bảo vệ vs tắc màng (fouling) khi thiếu UF/FILTER/MBR
  const nfNoPre = evaluateFullPlant('L4_TEXTILE', [
    { moduleType: 'SCR', params: { gapMm: 10, channelWidthM: 0.7, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 120, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 200, mlssMgL: 3400, airSupplyFactor: 115, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 20, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'NF', params: { pressureBar: 9, recoveryPct: 78, materialId: 'SUS316' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 550, polymerDoseKgT: 5, materialId: 'SUS316' } },
  ]);
  const nfBroken = nfNoPre.moduleResults.find((m) => m.moduleType === 'NF');
  assert(nfBroken.visualEffects.equipmentBroken === true && nfBroken.visualEffects.clogRisk === 1, 'NF without UF/FILTER/MBR must severely foul');
  assert(nfNoPre.passed === false, 'NF fouling must FAIL acceptance');

  const nfWithUf = evaluateFullPlant('L4_TEXTILE', [
    { moduleType: 'SCR', params: { gapMm: 10, channelWidthM: 0.7, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 120, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'ANOX', params: { hrtHours: 3.5, irRatioPct: 250, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 200, mlssMgL: 3400, airSupplyFactor: 115, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 20, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'UF', params: { fluxLmh: 55, backwashMode: 'auto_cip', materialId: 'SUS316' } },
    { moduleType: 'NF', params: { pressureBar: 9, recoveryPct: 80, materialId: 'SUS316' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 550, polymerDoseKgT: 5, materialId: 'SUS316' } },
  ]);
  assertNoInvalidNumbers(nfWithUf, 'T11.nfWithUf');
  const ufMod = nfWithUf.moduleResults.find((m) => m.moduleType === 'UF');
  const nfOk = nfWithUf.moduleResults.find((m) => m.moduleType === 'NF');
  assert(ufMod.calculatedMetrics.tssRemovalPct === 99, 'UF must block 99% TSS');
  assert(nfOk.calculatedMetrics.colorRemovalPct >= 85 && nfOk.calculatedMetrics.colorRemovalPct <= 95, `NF color removal expected 85–95%, got ${nfOk.calculatedMetrics.colorRemovalPct}%`);
  assert(nfWithUf.finalEffluent.color <= 30, `NF on L4 textile must slash color <= 30 Pt-Co, got ${nfWithUf.finalEffluent.color}`);
  assert(nfWithUf.waterReusePct >= 75 && nfWithUf.waterReusePct <= 90, `NF waterReusePct expected 75–90%, got ${nfWithUf.waterReusePct}%`);

  // 11g: Bẫy tắc màng RO khi thiếu UF/MBR vs RO siêu tinh khiết (>95% COD/Màu/Muối) + Tái sử dụng 75–90%
  const roNoUf = evaluateFullPlant('L4_TEXTILE', [
    { moduleType: 'SCR', params: { gapMm: 10, channelWidthM: 0.7, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 120, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 200, mlssMgL: 3400, airSupplyFactor: 115, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 20, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'FILTER', params: { filterMedia: 'sand_carbon', filtrationRateMh: 8, materialId: 'SUS316' } },
    { moduleType: 'RO', params: { pressureBar: 16, recoveryPct: 80, materialId: 'SUS316' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 550, polymerDoseKgT: 5, materialId: 'SUS316' } },
  ]);
  const roBroken = roNoUf.moduleResults.find((m) => m.moduleType === 'RO');
  assert(roBroken.canProceed === false && roBroken.visualEffects.equipmentBroken === true, 'RO without UF/MBR must fail immediately');
  assert(roNoUf.passed === false, 'RO without UF/MBR must FAIL');

  const roWithUf = evaluateFullPlant('L4_TEXTILE', [
    { moduleType: 'SCR', params: { gapMm: 10, channelWidthM: 0.7, operationMode: 'mechanical', materialId: 'SUS316' } },
    { moduleType: 'EQ', params: { hrtHours: 6, mixingType: 'submersible_mixer', materialId: 'BTCT_EPOXY' } },
    { moduleType: 'PHYS', params: { pacDoseMgL: 120, neutralizeMode: 'auto_acid_base', hrtMin: 30, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'ANOX', params: { hrtHours: 3.5, irRatioPct: 250, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'AERO', params: { volumeM3: 200, mlssMgL: 3400, airSupplyFactor: 115, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'LAMELLA', params: { surfaceAreaM2: 20, plateAngleDeg: 55, materialId: 'BTCT_EPOXY' } },
    { moduleType: 'UF', params: { fluxLmh: 55, backwashMode: 'auto_cip', materialId: 'SUS316' } },
    { moduleType: 'RO', params: { pressureBar: 16, recoveryPct: 80, materialId: 'SUS316' } },
    { moduleType: 'SLUDGE', params: { equipmentType: 'screw_press', capacityKgDay: 550, polymerDoseKgT: 5, materialId: 'SUS316' } },
  ]);
  assertNoInvalidNumbers(roWithUf, 'T11.roWithUf');
  const roOk = roWithUf.moduleResults.find((m) => m.moduleType === 'RO');
  assert(roOk.calculatedMetrics.codRemovalPct >= 95, `RO COD removal expected >= 95%, got ${roOk.calculatedMetrics.codRemovalPct}%`);
  assert(roWithUf.finalEffluent.salinity === 0, 'RO must eliminate salinity/TDS');
  assert(roWithUf.finalEffluent.cod <= 10 && roWithUf.finalEffluent.color <= 10, 'RO must yield ultra-pure water');
  assert(roWithUf.waterReusePct >= 75 && roWithUf.waterReusePct <= 90, `RO waterReusePct expected 75–90%, got ${roWithUf.waterReusePct}%`);
  assert(roWithUf.envImpactVi.includes(`${roWithUf.waterReusePct}%`), 'envImpactVi must describe water reuse percentage');

  addReportRow('T11a L4 UF+NF (Khử màu 91%)', nfWithUf);
  addReportRow('T11b L4 RO thiếu UF (Hỏng màng)', roNoUf);
  addReportRow('T11c L4 UF+RO (Tái sử dụng 85%)', roWithUf);

  return `AER -${aerTower.calculatedMetrics.nh4RemovalPct}% NH4 | SBR TSS=${sbrPlant.finalEffluent.tss} | MBR TSS=${mbrFineScr.finalEffluent.tss} | NF màu -${nfOk.calculatedMetrics.colorRemovalPct}% (còn ${nfWithUf.finalEffluent.color}) | RO thiếu UF hỏng tức thì | UF+RO tái sử dụng ${roWithUf.waterReusePct}%`;
});

// ---------------------------------------------------------------------------
// Bonus: Sanity check all 6 reference presets (L1–L6) for 3★ & benchmark alignment
// ---------------------------------------------------------------------------
console.log('\n--- Kiểm chứng Nhanh Cấu hình Chuẩn 3★ toàn bộ 6 Màn chơi (L1–L6) ---');
let refErrors = 0;
for (const lvl of LEVEL_LIST) {
  const res = evaluateFullPlant(lvl.id, REFERENCE_DESIGNS[lvl.id]);
  assertNoInvalidNumbers(res, `REF.${lvl.id}`);
  const ok = res.passed && res.stars === 3;
  if (!ok) refErrors += 1;
  console.log(
    `${ok ? '★' : '!'} ${lvl.code} ${lvl.nameVi.padEnd(40)} | CAPEX: ${fmtB(res.totalCapexVnd).padStart(9)} | OPEX/y: ${fmtB(res.annualOpexTotalVnd).padStart(8)} | TCO3y: ${fmtB(res.totalTco3YearsVnd).padStart(9)} (≤ ${fmtB(lvl.tcoBenchmarks.threeStarMax)}) | Đất: ${String(res.totalFootprintM2).padStart(5)}/${lvl.maxLandAreaM2} m² | ${res.passed ? `PASS ${res.stars}★` : 'FAIL'}`
  );
}

console.log('\n--- Bảng Tổng hợp Số liệu Thực Các Kịch bản Test ---');
console.table(reportRows);

console.log('=========================================================================');
console.log(` KẾT QUẢ KIỂM THỬ: ${passedCount}/${passedCount + failedCount} PASS | ${failedCount} FAIL | Reference presets issues: ${refErrors}`);
console.log('=========================================================================');

if (failedCount > 0 || refErrors > 0) {
  process.exit(1);
}
