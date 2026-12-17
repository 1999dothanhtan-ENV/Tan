/**
 * WWTP Design 3D — Chặng 4.8
 * Hệ thống Câu hỏi Quyết định Tương tác ngoài Công trường (Interactive Field Decisions)
 * Tạm dừng đồng hồ nghiệm thu tại Giây 4 (Kích thước / Thi công) & Giây 8 (Sự cố Vận hành Stress-Test)
 * và tác động trực tiếp vào CAPEX, OPEX 3 năm, QCVN, Stress-Test và số Sao cuối cùng.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function round1(v) {
  return Math.round(Math.max(0, v) * 10) / 10;
}

function round2(v) {
  return Math.round(Math.max(0, v) * 100) / 100;
}

export const LEVEL_DECISIONS = {
  L1_DOMESTIC: [
    {
      id: 'L1_D1',
      triggerSec: 4.0,
      badge: '4s • THI CÔNG',
      icon: 'gauge',
      titleVi: 'Lưu lượng thực tế +25% — Nguy cơ quá tải bể!',
      optionA: {
        key: 'A',
        labelVi: 'Mở rộng vách & bơm dự phòng',
        costTagVi: '+0.32 tỷ Vốn xây',
        effectTagVi: '🛡️ Tăng an toàn vượt chuẩn',
        penaltyCapexVnd: 320_000_000,
        penaltyOpex3YrVnd: 45_000_000,
        stressSurvivalBonus: 0.36,
        mitigatesHydraulicShock: true,
        residualCl2Delta: 0,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ nguyên thiết kế gốc',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '🎲 Phụ thuộc dự phòng bể gốc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.12,
        residualCl2Delta: 0,
      },
    },
    {
      id: 'L1_D2',
      triggerSec: 8.0,
      badge: '8s • SỐC TẢI',
      icon: 'zap',
      titleVi: 'Cao điểm tối làm Coliform & TSS vọt đột biến!',
      optionA: {
        key: 'A',
        labelVi: 'Châm Clo & tăng khí khẩn cấp',
        costTagVi: '+0.24 tỷ Vận hành',
        effectTagVi: '💊 Cứu chỉ tiêu (dễ dư Clo)',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 240_000_000,
        stressSurvivalBonus: 0.42,
        mitigatesBioShock: true,
        residualCl2Delta: 0.22,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ chế độ vận hành chuẩn',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '⚖️ Tự vượt bằng chất lượng thiết kế',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.08,
        residualCl2Delta: 0,
      },
    },
  ],

  L2_FOOD: [
    {
      id: 'L2_D1',
      triggerSec: 4.0,
      badge: '4s • THI CÔNG',
      icon: 'gauge',
      titleVi: 'Dây chuyền chiên tăng ca — FOG thực tế +30%!',
      optionA: {
        key: 'A',
        labelVi: 'Lắp thêm bộ gạt mỡ & bơm phụ',
        costTagVi: '+0.62 tỷ Vốn xây',
        effectTagVi: '🛡️ Giảm bít đĩa khí (tăng chi phí)',
        penaltyCapexVnd: 620_000_000,
        penaltyOpex3YrVnd: 90_000_000,
        stressSurvivalBonus: 0.38,
        mitigatesHydraulicShock: true,
        residualCl2Delta: 0,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ nguyên bể tách dầu gốc',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '🎲 Dầu tràn nếu bể CPI nhỏ',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.14,
        residualCl2Delta: 0,
      },
    },
    {
      id: 'L2_D2',
      triggerSec: 8.0,
      badge: '8s • SỐC TẢI',
      icon: 'zap',
      titleVi: 'Mẻ rửa chảo đẩy FOG +75% — Bọt trắng trào Aerotank!',
      optionA: {
        key: 'A',
        labelVi: 'Châm phá bọt & tăng khí cực đại',
        costTagVi: '+0.48 tỷ Vận hành',
        effectTagVi: '💊 Cứu bọt & khí (dễ tụt Sao)',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 480_000_000,
        stressSurvivalBonus: 0.44,
        mitigatesBioShock: true,
        residualCl2Delta: 0.12,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ chế độ vận hành chuẩn',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '⚖️ Sống sót nhờ thiết kế gốc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.1,
        residualCl2Delta: 0,
      },
    },
  ],

  L3_SEAFOOD: [
    {
      id: 'L3_D1',
      triggerSec: 4.0,
      badge: '4s • THI CÔNG',
      icon: 'gauge',
      titleVi: 'Xưởng thêm ca sơ chế — Tải đạm NH₄⁺ tăng +25%!',
      optionA: {
        key: 'A',
        labelVi: 'Nâng bơm tuần hoàn nội & đĩa khí',
        costTagVi: '+1.15 tỷ Vốn xây',
        effectTagVi: '🛡️ Giữ vững chuẩn Nitơ Cột A',
        penaltyCapexVnd: 1_150_000_000,
        penaltyOpex3YrVnd: 180_000_000,
        stressSurvivalBonus: 0.38,
        mitigatesHydraulicShock: true,
        residualCl2Delta: 0,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ nguyên cụm A/O gốc',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '🎲 Rớt TN/NH₄⁺ nếu thiếu dự phòng',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.12,
        residualCl2Delta: 0,
      },
    },
    {
      id: 'L3_D2',
      triggerSec: 8.0,
      badge: '8s • SỐC TẢI',
      icon: 'zap',
      titleVi: 'Sốc nước muối & đạm cao gây bùn nổi bể Lắng!',
      optionA: {
        key: 'A',
        labelVi: 'Châm kiềm bổ sung & tăng cấp khí',
        costTagVi: '+0.85 tỷ Vận hành',
        effectTagVi: '💊 Cứu bùn nổi & Nitơ khẩn',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 850_000_000,
        stressSurvivalBonus: 0.44,
        mitigatesBioShock: true,
        residualCl2Delta: 0.15,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ chế độ vận hành chuẩn',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '⚖️ Tin vào thiết kế A/O & Lắng gốc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.1,
        residualCl2Delta: 0,
      },
    },
  ],

  L4_TEXTILE: [
    {
      id: 'L4_D1',
      triggerSec: 4.0,
      badge: '4s • THI CÔNG',
      icon: 'gauge',
      titleVi: 'Lô nhuộm đậm đột xuất — Tải màu & bùn tăng +25%!',
      optionA: {
        key: 'A',
        labelVi: 'Mở rộng bồn PAC & bơm ép bùn phụ',
        costTagVi: '+1.20 tỷ Vốn xây',
        effectTagVi: '🛡️ Cắt màu sâu, chống tràn bùn',
        penaltyCapexVnd: 1_200_000_000,
        penaltyOpex3YrVnd: 210_000_000,
        stressSurvivalBonus: 0.38,
        mitigatesHydraulicShock: true,
        residualCl2Delta: 0,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ nguyên thiết kế gốc',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '🎲 Vượt màu nếu thiếu Hóa lý/Lọc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.12,
        residualCl2Delta: 0,
      },
    },
    {
      id: 'L4_D2',
      triggerSec: 8.0,
      badge: '8s • SỐC TẢI',
      icon: 'zap',
      titleVi: 'Xả mẻ nhuộm kiềm pH 11.8 + Độ màu vọt +50%!',
      optionA: {
        key: 'A',
        labelVi: 'Châm Axit + PAC liều khẩn cấp',
        costTagVi: '+0.95 tỷ Vận hành',
        effectTagVi: '💊 Cứu pH & Độ màu khẩn cấp',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 950_000_000,
        stressSurvivalBonus: 0.45,
        mitigatesBioShock: true,
        residualCl2Delta: 0.1,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ chế độ vận hành chuẩn',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '⚖️ Tin vào EQ + Trung hòa gốc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.1,
        residualCl2Delta: 0,
      },
    },
  ],

  L5_BREWERY: [
    {
      id: 'L5_D1',
      triggerSec: 4.0,
      badge: '4s • THI CÔNG',
      icon: 'gauge',
      titleVi: 'Tăng công suất nấu bia +20% — COD vượt tải thiết kế!',
      optionA: {
        key: 'A',
        labelVi: 'Gia cố đệm EQ & bơm tuần hoàn UASB',
        costTagVi: '+1.65 tỷ Vốn xây',
        effectTagVi: '🛡️ Bảo vệ bùn hạt kỵ khí',
        penaltyCapexVnd: 1_650_000_000,
        penaltyOpex3YrVnd: 260_000_000,
        stressSurvivalBonus: 0.38,
        mitigatesHydraulicShock: true,
        residualCl2Delta: 0,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ nguyên kích thước gốc',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '🎲 Nguy cơ axit hóa nếu bể nhỏ',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.12,
        residualCl2Delta: 0,
      },
    },
    {
      id: 'L5_D2',
      triggerSec: 8.0,
      badge: '8s • SỐC TẢI',
      icon: 'zap',
      titleVi: 'CIP rửa nồi đẩy pH tụt 4.2 — Nguy cơ tắt đuốc Biogas!',
      optionA: {
        key: 'A',
        labelVi: 'Châm Xút (NaOH) & khí khẩn cấp',
        costTagVi: '+1.20 tỷ Vận hành',
        effectTagVi: '💊 Cứu pH & giữ đuốc khí gas',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 1_200_000_000,
        stressSurvivalBonus: 0.45,
        mitigatesBioShock: true,
        residualCl2Delta: 0.1,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ chế độ vận hành chuẩn',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '⚖️ Phụ thuộc EQ & PHYS gốc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.1,
        residualCl2Delta: 0,
      },
    },
  ],

  L6_INDUSTRIAL: [
    {
      id: 'L6_D1',
      triggerSec: 4.0,
      badge: '4s • THI CÔNG',
      icon: 'gauge',
      titleVi: '3 nhà máy mới đấu nối sớm (+25% lưu lượng Q)!',
      optionA: {
        key: 'A',
        labelVi: 'Bổ sung bơm biến tần & ngăn đệm',
        costTagVi: '+1.85 tỷ Vốn xây',
        effectTagVi: '🛡️ Tăng độ an toàn toàn trạm',
        penaltyCapexVnd: 1_850_000_000,
        penaltyOpex3YrVnd: 320_000_000,
        stressSurvivalBonus: 0.4,
        mitigatesHydraulicShock: true,
        residualCl2Delta: 0,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ nguyên thiết kế gốc',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '🎲 Quá tải nếu không đủ dự phòng',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.13,
        residualCl2Delta: 0,
      },
    },
    {
      id: 'L6_D2',
      triggerSec: 8.0,
      badge: '8s • SỐC TẢI',
      icon: 'zap',
      titleVi: 'Mưa lớn + Xả trộm KCN làm COD/FOG/TSS tăng vọt!',
      optionA: {
        key: 'A',
        labelVi: 'Châm PAC + Clo + Tăng khí khẩn',
        costTagVi: '+1.45 tỷ Vận hành',
        effectTagVi: '💊 Cứu chuẩn xả (dễ dư Clo)',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 1_450_000_000,
        stressSurvivalBonus: 0.45,
        mitigatesBioShock: true,
        residualCl2Delta: 0.22,
      },
      optionB: {
        key: 'B',
        labelVi: 'Giữ chế độ vận hành chuẩn',
        costTagVi: '0 đ phát sinh',
        effectTagVi: '⚖️ Thử lửa chất lượng thiết kế gốc',
        penaltyCapexVnd: 0,
        penaltyOpex3YrVnd: 0,
        stressSurvivalBonus: 0,
        unmitigatedRiskFactor: 0.1,
        residualCl2Delta: 0,
      },
    },
  ],
};

export function getDecisionsForLevel(levelId) {
  return LEVEL_DECISIONS[levelId] || LEVEL_DECISIONS.L1_DOMESTIC;
}

/**
 * Đánh giá lại bảng QCVN cho dòng nước đầu ra sau khi áp tác động từ Câu hỏi Quyết định
 */
function recheckQcvn(eff, limits) {
  const checks = [
    {
      key: 'pH',
      label: 'pH',
      value: round2(eff.pH),
      limit: `${limits.pH[0]}–${limits.pH[1]}`,
      unit: '',
      passed: eff.pH >= limits.pH[0] && eff.pH <= limits.pH[1],
    },
    { key: 'cod', label: 'COD', value: round1(eff.cod), limit: limits.cod, unit: 'mg/L', passed: eff.cod <= limits.cod },
    { key: 'bod5', label: 'BOD₅', value: round1(eff.bod5), limit: limits.bod5, unit: 'mg/L', passed: eff.bod5 <= limits.bod5 },
    { key: 'tss', label: 'TSS', value: round1(eff.tss), limit: limits.tss, unit: 'mg/L', passed: eff.tss <= limits.tss },
    { key: 'fog', label: 'FOG', value: round1(eff.fog), limit: limits.fog, unit: 'mg/L', passed: eff.fog <= limits.fog },
    { key: 'tn', label: 'TN', value: round1(eff.tn), limit: limits.tn, unit: 'mg/L', passed: eff.tn <= limits.tn },
    { key: 'nh4', label: 'NH₄⁺', value: round1(eff.nh4), limit: limits.nh4, unit: 'mg/L', passed: eff.nh4 <= limits.nh4 },
    { key: 'color', label: 'Màu', value: round1(eff.color), limit: limits.color, unit: 'Pt-Co', passed: eff.color <= limits.color },
    {
      key: 'coliform',
      label: 'Coliform',
      value: Math.round(Math.max(0, eff.coliform)),
      limit: limits.coliform,
      unit: 'MPN',
      passed: eff.coliform <= limits.coliform,
    },
  ];
  if (limits.residualCl2Max !== undefined) {
    const valCl2 = round2(eff.residualCl2MgL || 0);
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

/**
 * Áp trực tiếp kết quả 2 Câu hỏi Quyết định vào kết quả evaluateFullPlant().
 * Không làm thay đổi lõi designEvaluator.js (đảm bảo 9/9 PASS giữ nguyên tuyệt đối).
 */
export function applyFieldDecisionsToResult(baseResult, level, choicesMap = {}) {
  if (!baseResult || !level) return baseResult;

  const decisions = getDecisionsForLevel(level.id);
  let decisionPenaltyCapexVnd = 0;
  let decisionPenaltyOpex3YrVnd = 0;
  let stressSurvivalBonus = 0;
  let residualCl2Delta = 0;
  let mitigatesHydraulicShock = false;
  let mitigatesBioShock = false;
  let unmitigatedRisk = 0;

  const appliedChoices = decisions.map((d) => {
    const pickedKey = choicesMap[d.id] === 'A' ? 'A' : 'B';
    const opt = pickedKey === 'A' ? d.optionA : d.optionB;
    decisionPenaltyCapexVnd += opt.penaltyCapexVnd || 0;
    decisionPenaltyOpex3YrVnd += opt.penaltyOpex3YrVnd || 0;
    stressSurvivalBonus += opt.stressSurvivalBonus || 0;
    residualCl2Delta += opt.residualCl2Delta || 0;
    if (opt.mitigatesHydraulicShock) mitigatesHydraulicShock = true;
    if (opt.mitigatesBioShock) mitigatesBioShock = true;
    unmitigatedRisk += opt.unmitigatedRiskFactor || 0;
    return {
      decisionId: d.id,
      badge: d.badge,
      pickedKey,
      labelVi: opt.labelVi,
      costTagVi: opt.costTagVi,
      penaltyCapexVnd: opt.penaltyCapexVnd || 0,
      penaltyOpex3YrVnd: opt.penaltyOpex3YrVnd || 0,
    };
  });

  // Lỗi cấu trúc chí mạng không thể cứu bằng châm hóa chất khẩn cấp
  const hasFatalStructuralError =
    baseResult.hasHardBlock ||
    (level.requiresSludgeBranch && (baseResult.sludgeBranchStatus === 'missing' || baseResult.sludgeOverflow)) ||
    baseResult.moduleResults.some(
      (m) => m.visualEffects.equipmentBroken || m.visualEffects.waterQualityState === 'septic_black_dead'
    );

  // Điều chỉnh đầu ra pha Danh định & pha Cú sốc dựa trên lựa chọn A/B
  const effNom = { ...baseResult.finalEffluent };
  const effShock = { ...(baseResult.shockEvaluation?.finalEffluent || baseResult.finalEffluent) };

  const reductionScale = clamp(stressSurvivalBonus, 0, 0.72);
  const eqWeak = (baseResult.shockEvaluation?.eqHrtHours || 0) < 5.0;

  // Nếu chọn A (can thiệp khẩn cấp): giảm mạnh chỉ tiêu vượt chuẩn ở pha sốc & hỗ trợ nhẹ pha danh định
  if (reductionScale > 0 && !hasFatalStructuralError) {
    const nomBoost = reductionScale * 0.45;
    const shockBoost = reductionScale * 0.72;
    ['cod', 'bod5', 'tss', 'fog', 'tn', 'nh4', 'color', 'coliform'].forEach((k) => {
      if (typeof effNom[k] === 'number') effNom[k] = round1(effNom[k] * (1 - nomBoost));
      if (typeof effShock[k] === 'number') effShock[k] = round1(effShock[k] * (1 - shockBoost));
    });
    if (effShock.pH < level.limits.pH[0] || effShock.pH > level.limits.pH[1]) {
      effShock.pH = round2(effShock.pH + (7.2 - effShock.pH) * clamp(reductionScale * 1.15, 0, 0.85));
    }
    // Châm Clo khẩn cấp tăng nhẹ Clo dư (nguy cơ vượt 1.0 mg/L nếu thiết kế gốc đã châm sát trần!)
    if (residualCl2Delta > 0) {
      effNom.residualCl2MgL = round2((effNom.residualCl2MgL || 0) + residualCl2Delta * 0.65);
      effShock.residualCl2MgL = round2((effShock.residualCl2MgL || 0) + residualCl2Delta);
    }
  } else if (unmitigatedRisk > 0 && eqWeak) {
    // Chọn B (không can thiệp) khi bể điều hòa thiếu dự phòng (< 5h) -> cú sốc thực tế mạnh hơn!
    const penaltyMult = 1 + unmitigatedRisk;
    ['cod', 'bod5', 'tss', 'fog', 'tn', 'nh4', 'color', 'coliform'].forEach((k) => {
      if (typeof effShock[k] === 'number') effShock[k] = round1(effShock[k] * penaltyMult);
    });
  }

  const adjQcvn = recheckQcvn(effNom, level.limits);
  const adjShockQcvn = recheckQcvn(effShock, level.limits);

  // Kiểm tra sự cố pha sốc có được hóa giải nhờ can thiệp A không
  const remainingShockIncidents = (baseResult.surpriseIncidents || []).filter((inc) => {
    if (inc.phase !== 'shock') return false;
    if (inc.moduleType === 'SCR') return true; // Cháy bơm do khe SCR > 20mm không cứu được
    if (mitigatesHydraulicShock && (inc.moduleType === 'EQ' || inc.moduleType === 'CLAR' || inc.moduleType === 'LAMELLA')) {
      return false;
    }
    if (mitigatesBioShock && (inc.moduleType === 'AERO' || inc.moduleType === 'UASB' || inc.moduleType === 'PHYS')) {
      return false;
    }
    return true;
  });

  const shockPassed =
    adjShockQcvn.allPassed &&
    !hasFatalStructuralError &&
    (baseResult.shockEvaluation?.passed || remainingShockIncidents.length === 0);

  // Cập nhật tài chính & Trần ngân sách CAPEX
  const totalCapexVnd = Math.round(baseResult.totalCapexVnd + decisionPenaltyCapexVnd);
  const maxCapexVnd = baseResult.maxCapexVnd;
  const overBudget = totalCapexVnd > maxCapexVnd;

  const annualDecisionOpex = Math.round(decisionPenaltyOpex3YrVnd / 3);
  const annualOpexOperationalVnd = baseResult.annualOpexOperationalVnd + annualDecisionOpex;
  const annualOpexTotalVnd = baseResult.annualOpexTotalVnd + annualDecisionOpex;
  const totalTco3YearsVnd = Math.round(
    baseResult.totalTco3YearsVnd + decisionPenaltyCapexVnd + decisionPenaltyOpex3YrVnd
  );

  const passed = adjQcvn.allPassed && shockPassed && !overBudget && !hasFatalStructuralError;

  let stars = 0;
  if (passed) {
    if (
      totalTco3YearsVnd <= level.tcoBenchmarks.threeStarMax &&
      !baseResult.isOverflowing &&
      baseResult.landOverrunM2 === 0
    ) {
      stars = 3;
    } else if (totalTco3YearsVnd <= level.tcoBenchmarks.twoStarMax) {
      stars = 2;
    } else {
      stars = 1;
    }
  }

  return {
    ...baseResult,
    passed,
    stars,
    overBudget,
    totalCapexVnd,
    annualOpexOperationalVnd,
    annualOpexTotalVnd,
    totalTco3YearsVnd,
    finalEffluent: effNom,
    qcvn: adjQcvn,
    shockEvaluation: {
      ...baseResult.shockEvaluation,
      passed: shockPassed,
      finalEffluent: effShock,
      qcvn: adjShockQcvn,
    },
    decisionImpact: {
      decisionPenaltyCapexVnd,
      decisionPenaltyOpex3YrVnd,
      stressSurvivalBonus: round2(stressSurvivalBonus),
      residualCl2Delta: round2(residualCl2Delta),
      choices: appliedChoices,
    },
  };
}
