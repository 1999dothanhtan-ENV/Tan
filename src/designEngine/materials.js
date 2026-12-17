/**
 * WWTP Design 3D — Academic Edition (v5.0)
 * Material Engineering, PBR Visual Presets (for Three.js Stage 2),
 * and Realistic 3-Year Corrosion & Maintenance Model.
 */

export const MATERIALS = {
  BTCT: {
    id: 'BTCT',
    nameVi: 'Bê tông cốt thép thường (BTCT)',
    shortName: 'BTCT thường',
    category: 'civil',
    capexMultiplier: 1.0,
    baseAnnualMaintRate: 0.03,
    optimalPhRange: [6.0, 8.5],
    descriptionVi:
      'Kết cấu bê tông cốt thép M300 tiêu chuẩn. Giá thành xây dựng rẻ nhất cho bể chứa trung tính (pH 6.0–8.5), nhưng dễ nứt thấm và bong tróc cốt thép khi tiếp xúc axit, kiềm mạnh, khí H₂S, muối sunfat/clorua hoặc Clo đậm đặc.',
    pbrPreset: {
      baseColor: '#8d949e',
      roughness: 0.92,
      metalness: 0.04,
      rustColor: '#5c5346',
    },
  },
  BTCT_EPOXY: {
    id: 'BTCT_EPOXY',
    nameVi: 'BTCT phủ Epoxy / FRP chống ăn mòn',
    shortName: 'BTCT Epoxy/FRP',
    category: 'civil',
    capexMultiplier: 1.32,
    baseAnnualMaintRate: 0.03,
    optimalPhRange: [2.0, 12.5],
    descriptionVi:
      'Bê tông cốt thép bọc 3 lớp composite FRP hoặc sơn Epoxy gốc Novolac kháng hóa chất. Chịu xuất sắc axit, kiềm cao, khí H₂S kỵ khí, độ mặn và Clo khử trùng với bảo trì chỉ 3%/năm.',
    pbrPreset: {
      baseColor: '#2f6382',
      roughness: 0.34,
      metalness: 0.12,
      rustColor: '#23475e',
    },
  },
  CT3_SON: {
    id: 'CT3_SON',
    nameVi: 'Thép đen CT3 sơn Epoxy',
    shortName: 'Thép CT3 sơn',
    category: 'mechanical',
    capexMultiplier: 0.85,
    baseAnnualMaintRate: 0.08,
    optimalPhRange: [6.5, 8.2],
    descriptionVi:
      'Thép cacbon phổ thông phủ sơn chống rỉ. Đầu tư ban đầu thấp nhất cho cơ khí nhẹ ở nước sinh hoạt trung tính, nhưng rỉ sét cực nhanh khi gặp dầu mỡ, nước mặn, Clo hoặc pH khắc nghiệt (bảo trì/thay thế 25–32%/năm).',
    pbrPreset: {
      baseColor: '#475569',
      roughness: 0.56,
      metalness: 0.65,
      rustColor: '#9a3412',
    },
  },
  SUS304: {
    id: 'SUS304',
    nameVi: 'Thép không gỉ Inox 304',
    shortName: 'Inox 304',
    category: 'mechanical',
    capexMultiplier: 1.45,
    baseAnnualMaintRate: 0.025,
    optimalPhRange: [6.0, 8.5],
    descriptionVi:
      'Thép không gỉ Austenitic tiêu chuẩn cho thiết bị cơ khí ngành nước sinh hoạt và thực phẩm không mặn. Bền đẹp, bảo trì 2.5%/năm; tuy nhiên dễ bị ăn mòn điểm (pitting) trong môi trường ion Cl⁻ (mặn, Clo dư cao) hoặc pH cực đoan.',
    pbrPreset: {
      baseColor: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.88,
      rustColor: '#b45309',
    },
  },
  SUS316: {
    id: 'SUS316',
    nameVi: 'Inox 316L / Composite FRP cao cấp',
    shortName: 'Inox 316L / FRP',
    category: 'mechanical',
    capexMultiplier: 2.05,
    baseAnnualMaintRate: 0.015,
    optimalPhRange: [1.5, 13.0],
    descriptionVi:
      'Hợp kim Inox 316L bổ sung Molypden (2–3% Mo) hoặc Composite FRP cao cấp. Gần như miễn nhiễm ăn mòn mặn, axit, kiềm, H₂S và Clo (bảo trì 1.5%/năm), nhưng quá đắt đỏ nếu dùng lãng phí ở môi trường nhẹ.',
    pbrPreset: {
      baseColor: '#e2e8f0',
      roughness: 0.18,
      metalness: 0.94,
      rustColor: '#94a3b8',
    },
  },
};

export const MATERIAL_LIST = Object.values(MATERIALS);

const MECHANICAL_MODULES = new Set(['SCR', 'OIL', 'AER_TOWER', 'FILTER', 'UF', 'NF', 'RO', 'SLUDGE', 'LAMELLA']);
const CIVIL_TANK_MODULES = new Set(['EQ', 'PHYS', 'FENTON', 'UASB', 'ANOX', 'AERO', 'OX_DITCH', 'SBR', 'MBBR', 'MBR', 'CLAR', 'DISINF']);

/**
 * Evaluate material suitability, corrosion damage, visual cue, and economic factors.
 *
 * @param {string} materialId - 'BTCT' | 'BTCT_EPOXY' | 'CT3_SON' | 'SUS304' | 'SUS316'
 * @param {string} moduleType - One of the 12 module codes
 * @param {object} waterEnv - { pH, salinity, fog, cod, cl2DoseMgL, hasH2S, isDisinfection }
 * @returns {{
 *   materialId: string,
 *   status: 'optimal' | 'acceptable' | 'moderate_corrosion' | 'severe_corrosion' | 'over_spec_expensive',
 *   capexMultiplier: number,
 *   annualMaintRate: number,
 *   corrosionDowntimeRate: number,
 *   corrosionVisual: 'none' | 'light_rust' | 'pitting_rust' | 'heavy_rust' | 'spalling_cracks',
 *   corrosionLevel: number,
 *   pbrPreset: { baseColor: string, roughness: number, metalness: number, rustColor: string },
 *   reasonVi: string,
 *   mentorTip: string
 * }}
 */
export function evaluateMaterialSuitability(materialId, moduleType, waterEnv = {}) {
  const mat = MATERIALS[materialId] || MATERIALS.BTCT;
  const pH = Number.isFinite(waterEnv.pH) ? waterEnv.pH : 7.0;
  const salinity = Number.isFinite(waterEnv.salinity) ? waterEnv.salinity : 0;
  const fog = Number.isFinite(waterEnv.fog) ? waterEnv.fog : 0;
  const cod = Number.isFinite(waterEnv.cod) ? waterEnv.cod : 0;
  const cl2DoseMgL = Number.isFinite(waterEnv.cl2DoseMgL) ? waterEnv.cl2DoseMgL : 0;

  const isAcidSevere = pH < 5.5;
  const isAlkaliSevere = pH > 9.5;
  const isPhMildHarsh = (pH >= 5.5 && pH < 6.0) || (pH > 8.5 && pH <= 9.5);
  const isPhSevere = isAcidSevere || isAlkaliSevere;

  const hasH2S =
    Boolean(waterEnv.hasH2S) ||
    moduleType === 'UASB' ||
    (moduleType === 'EQ' && cod >= 1800) ||
    (moduleType === 'SLUDGE' && cod >= 2000);

  const isHighCl2 =
    (moduleType === 'DISINF' && cl2DoseMgL >= 6) || Boolean(waterEnv.concentratedCl2);
  const isModerateCl2 = moduleType === 'DISINF' && cl2DoseMgL >= 3 && cl2DoseMgL < 6;
  const isSaline = salinity >= 1;
  const isHighFog = fog >= 100;

  const isHarshEnvironment = isPhSevere || hasH2S || isHighCl2 || isSaline;
  const isMechanicalUnit = MECHANICAL_MODULES.has(moduleType);
  const isCivilTank = CIVIL_TANK_MODULES.has(moduleType);

  let status = 'optimal';
  let annualMaintRate = mat.baseAnnualMaintRate;
  let corrosionDowntimeRate = 0; // extra operational disruption/overhaul factor on base asset
  let corrosionVisual = 'none';
  let corrosionLevel = 0.02;
  let reasonVi = '';
  let mentorTip = '';

  if (mat.id === 'BTCT') {
    if (isPhSevere || hasH2S || isHighCl2) {
      status = 'severe_corrosion';
      const triggers = [];
      if (isAcidSevere) triggers.push(`axit mạnh (pH ${pH.toFixed(1)})`);
      if (isAlkaliSevere) triggers.push(`kiềm cao (pH ${pH.toFixed(1)})`);
      if (hasH2S) triggers.push('khí H₂S sinh axit sunfuric trên thành bể');
      if (isHighCl2) triggers.push(`Clo đậm đặc (${cl2DoseMgL} mg/L)`);
      const severityBoost =
        (isPhSevere ? 0.03 : 0) + (hasH2S ? 0.03 : 0) + (isSaline ? 0.02 : 0) + (isHighCl2 ? 0.02 : 0);
      annualMaintRate = Math.min(0.28, Number((0.22 + severityBoost).toFixed(3)));
      corrosionDowntimeRate = 0.12;
      corrosionVisual = 'spalling_cracks';
      corrosionLevel = 0.85;
      reasonVi = `BTCT thường bị nứt thấm, bong tróc bê tông bảo vệ cốt thép do ${triggers.join(', ')} (bảo trì ${(annualMaintRate * 100).toFixed(0)}%/năm).`;
      mentorTip =
        'Nâng cấp lên BTCT phủ Epoxy/FRP (1.32x CAPEX) để bảo trì giảm về 3%/năm và tiết kiệm mạnh tổng TCO 3 năm.';
    } else if (isSaline || isPhMildHarsh) {
      status = 'moderate_corrosion';
      annualMaintRate = isSaline && isPhMildHarsh ? 0.22 : isSaline ? 0.18 : 0.14;
      corrosionDowntimeRate = isSaline ? 0.08 : 0.04;
      corrosionVisual = 'spalling_cracks';
      corrosionLevel = isSaline ? 0.65 : 0.45;
      reasonVi = isSaline
        ? `Nước thải chứa muối/ion Cl⁻ và sunfat (mặn cấp ${salinity}) thấm vào BTCT gây rỉ cốt thép và nứt chân chim (${(annualMaintRate * 100).toFixed(0)}%/năm).`
        : `pH ${pH.toFixed(1)} ngoài dải an toàn 6.0–8.5 làm mòn bề mặt vữa xi măng BTCT (${(annualMaintRate * 100).toFixed(0)}%/năm).`;
      mentorTip =
        'Với nước thải công nghiệp có độ mặn hoặc pH lệch chuẩn, nên phủ lớp Epoxy/FRP chống thấm cho bể BTCT.';
    } else if (isMechanicalUnit && moduleType !== 'OIL' && moduleType !== 'LAMELLA') {
      status = 'acceptable';
      annualMaintRate = 0.06;
      corrosionVisual = 'none';
      corrosionLevel = 0.08;
      reasonVi = 'Kết cấu mương/bệ BTCT ổn định nhưng chi tiết cơ khí đi kèm cần vật liệu kim loại phù hợp.';
      mentorTip = 'Các cụm thiết bị cơ khí như Song chắn rác, Lọc áp lực, Máy ép bùn nên ưu tiên Inox 304/316L.';
    } else {
      status = 'optimal';
      annualMaintRate = 0.03;
      corrosionVisual = 'none';
      corrosionLevel = 0.04;
      reasonVi = `Môi trường trung tính (pH ${pH.toFixed(1)}), không H₂S/mặn — BTCT thường đạt độ bền cao với chi phí tối ưu nhất.`;
      mentorTip = 'Lựa chọn chuẩn mực cho công trình dân dụng & nước thải nhẹ; không cần tốn kém nâng cấp vật liệu.';
    }
  } else if (mat.id === 'BTCT_EPOXY') {
    annualMaintRate = 0.03;
    corrosionVisual = 'none';
    corrosionLevel = 0.02;
    if (isHarshEnvironment || isPhMildHarsh) {
      status = 'optimal';
      reasonVi =
        'Lớp phủ Epoxy/FRP kháng hóa chất bảo vệ hoàn hảo kết cấu bể trước axit, kiềm, H₂S, độ mặn và Clo (bảo trì chỉ 3%/năm).';
      mentorTip = 'Quyết định kinh tế – kỹ thuật tối ưu cho bể hóa lý, UASB, bể điều hòa tải cao và nước thải mặn.';
    } else {
      status = 'acceptable';
      reasonVi =
        'Độ bền rất cao (bảo trì 3%/năm) nhưng ở nước thải trung tính nhẹ sẽ tốn thêm 32% CAPEX so với BTCT thường.';
      mentorTip = 'Nếu nước thải sinh hoạt trung tính (pH 6.0–8.5, không H₂S/mặn), dùng BTCT thường sẽ tối ưu TCO 3 năm hơn.';
    }
  } else if (mat.id === 'CT3_SON') {
    if (isPhSevere || isSaline || isHighFog || isHighCl2 || isModerateCl2 || hasH2S) {
      status = 'severe_corrosion';
      const triggers = [];
      if (isSaline) triggers.push('độ mặn ion Cl⁻');
      if (isHighFog) triggers.push(`dầu mỡ bám dính (${Math.round(fog)} mg/L)`);
      if (isPhSevere) triggers.push(`pH khắc nghiệt (${pH.toFixed(1)})`);
      if (isHighCl2 || isModerateCl2) triggers.push('hơi Clo oxy hóa mạnh');
      if (hasH2S) triggers.push('khí H₂S ăn mòn thép');
      const severityBoost =
        (isSaline ? 0.03 : 0) + (isPhSevere ? 0.03 : 0) + (isHighFog ? 0.02 : 0) + (hasH2S ? 0.02 : 0);
      annualMaintRate = Math.min(0.32, Number((0.25 + severityBoost).toFixed(3)));
      corrosionDowntimeRate = 0.22;
      corrosionVisual = 'heavy_rust';
      corrosionLevel = 0.9;
      reasonVi = `Thép đen CT3 bong sơn và rỉ sét nặng do ${triggers.join(', ')} — phải thay thế/đại tu liên tục (${(annualMaintRate * 100).toFixed(0)}%/năm + dừng máy).`;
      mentorTip =
        'Bẫy CAPEX rẻ! Trong môi trường mặn/axit/kiềm/Clo, hãy nâng lên Inox 316L (cho cơ khí) hoặc BTCT Epoxy (cho bể) để tránh nổ TCO 3 năm.';
    } else if (isCivilTank) {
      status = 'moderate_corrosion';
      annualMaintRate = 0.15;
      corrosionDowntimeRate = 0.06;
      corrosionVisual = 'light_rust';
      corrosionLevel = 0.4;
      reasonVi = 'Dùng thép CT3 sơn cho bể chứa ngập nước liên tục dễ rỉ mối hàn sau 1–2 năm, bảo trì cao (15%/năm).';
      mentorTip = 'Các bể dung tích lớn nên đúc bằng BTCT hoặc BTCT phủ Epoxy thay vì chế tạo bằng thép CT3.';
    } else {
      status = 'acceptable';
      annualMaintRate = 0.08;
      corrosionVisual = 'light_rust';
      corrosionLevel = 0.18;
      reasonVi =
        'Thép CT3 sơn Epoxy chấp nhận được cho cơ khí nhẹ ở nước sinh hoạt trung tính, chi phí đầu tư thấp nhưng cần sơn dặm định kỳ (8%/năm).';
      mentorTip = 'Phù hợp ngân sách eo hẹp ở trạm nhỏ; nâng lên Inox 304 sẽ bền đẹp và ít công bảo trì hơn.';
    }
  } else if (mat.id === 'SUS304') {
    if (isSaline || isHighCl2 || isPhSevere || hasH2S) {
      status = 'moderate_corrosion';
      annualMaintRate = 0.13;
      corrosionDowntimeRate = 0.05;
      corrosionVisual = 'pitting_rust';
      corrosionLevel = 0.45;
      const triggers = [];
      if (isSaline) triggers.push('ion Cl⁻ từ nước mặn');
      if (isHighCl2) triggers.push('Clo dư cao');
      if (isPhSevere) triggers.push(`pH ${pH.toFixed(1)}`);
      if (hasH2S) triggers.push('khí H₂S');
      reasonVi = `Inox 304 xuất hiện rỗ ăn mòn điểm (pitting corrosion) do ${triggers.join(', ')} (bảo trì tăng lên 13%/năm).`;
      mentorTip =
        'Inox 304 không chứa Molypden chống Cl⁻; hãy đổi sang Inox 316L (cơ khí) hoặc BTCT phủ Epoxy (bể chứa).';
    } else if (isCivilTank) {
      status = 'acceptable';
      annualMaintRate = 0.025;
      corrosionVisual = 'none';
      corrosionLevel = 0.03;
      reasonVi = 'Inox 304 rất bền ở nước trung tính (2.5%/năm), nhưng dùng bọc/đóng bể lớn đắt hơn 45% so với BTCT.';
      mentorTip = 'Tiết kiệm CAPEX bằng cách dùng BTCT cho thân bể và dành Inox 304 cho song chắn rác, máng tràn, thiết bị cơ khí.';
    } else {
      status = 'optimal';
      annualMaintRate = 0.025;
      corrosionVisual = 'none';
      corrosionLevel = 0.02;
      reasonVi = 'Inox 304 bền đẹp, chống bám rỉ xuất sắc cho thiết bị cơ khí ở môi trường trung tính không mặn (2.5%/năm).';
      mentorTip = 'Vật liệu chuẩn mực cho Song chắn rác, Tách dầu, Lọc áp lực và Máy ép bùn ở nước sinh hoạt / thực phẩm.';
    }
  } else if (mat.id === 'SUS316') {
    annualMaintRate = 0.015;
    corrosionVisual = 'none';
    corrosionLevel = 0.0;
    if (!isHarshEnvironment && !isPhMildHarsh && !isModerateCl2) {
      status = 'over_spec_expensive';
      reasonVi =
        'Dư thừa kỹ thuật (Over-spec): Môi trường nước trung tính nhẹ nhưng dùng Inox 316L/FRP đắt gấp 2.05 lần làm đội vốn CAPEX và kéo tụt điểm TCO.';
      mentorTip =
        'Ở môi trường không mặn, pH trung tính, hãy hạ xuống BTCT (cho bể) hoặc Inox 304 (cho cơ khí) để đạt 3 sao TCO!';
    } else if (isCivilTank) {
      status = 'acceptable';
      reasonVi =
        'Chống ăn mòn tuyệt đối (1.5%/năm), nhưng xây toàn bộ bể lớn bằng Inox 316L/FRP tốn 2.05x CAPEX — đắt hơn BTCT Epoxy (1.32x).';
      mentorTip = 'Dành Inox 316L cho cụm cơ khí (SCR, Lọc, Máy ép bùn) và dùng BTCT Epoxy cho bể lớn để tối ưu TCO 3 năm.';
    } else {
      status = 'optimal';
      reasonVi =
        'Inox 316L / Composite FRP gần như miễn nhiễm hoàn toàn trước nước mặn, axit, kiềm, H₂S và Clo (bảo trì chỉ 1.5%/năm).';
      mentorTip = 'Lựa chọn hàng đầu cho thiết bị cơ khí làm việc trong môi trường hóa chất & nước mặn công nghiệp.';
    }
  }

  return {
    materialId: mat.id,
    nameVi: mat.nameVi,
    shortName: mat.shortName,
    status,
    capexMultiplier: mat.capexMultiplier,
    annualMaintRate,
    corrosionDowntimeRate,
    corrosionVisual,
    corrosionLevel,
    pbrPreset: { ...mat.pbrPreset },
    reasonVi,
    mentorTip,
  };
}
