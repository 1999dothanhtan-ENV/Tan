/**
 * WWTP Design 3D — Academic Edition (v5.0)
 * Specifications for 12 3D Mechanical & Process Equipment Modules:
 * Core design parameters, defaults, ranges, footprint formulas, and academic metadata.
 */

export const MODULE_SPECS = {
  SCR: {
    code: 'SCR',
    nameVi: 'Song chắn rác',
    shortName: 'Song chắn rác',
    stage: 'pretreatment',
    defaultMaterialId: 'SUS304',
    recommendedMaterials: ['SUS304', 'SUS316', 'CT3_SON'],
    descriptionVi:
      'Giữ lại rác thô, nilon, giẻ lau bảo vệ bơm và đĩa khí. Phải tính vận tốc khe theo lưu lượng giờ cao điểm Q × Kh.',
    defaultParams: {
      gapMm: 12,
      channelWidthM: 0.45,
      operationMode: 'manual',
      materialId: 'SUS304',
    },
    paramSchema: {
      gapMm: { label: 'Khe hở thanh chắn (mm)', min: 5, max: 50, step: 1, unit: 'mm' },
      channelWidthM: { label: 'Bề rộng mương B (m)', min: 0.15, max: 1.5, step: 0.05, unit: 'm' },
      operationMode: {
        label: 'Chế độ vớt rác',
        options: [
          { value: 'manual', label: 'Thủ công (cào tay)' },
          { value: 'mechanical', label: 'Cơ giới tự động (cào xích đổ thùng)' },
        ],
      },
      materialId: { label: 'Vật liệu chế tạo' },
    },
  },

  OIL: {
    code: 'OIL',
    nameVi: 'Bể tách dầu mỡ CPI',
    shortName: 'Tách dầu CPI',
    stage: 'pretreatment',
    defaultMaterialId: 'SUS304',
    recommendedMaterials: ['SUS304', 'SUS316', 'BTCT_EPOXY', 'BTCT'],
    descriptionVi:
      'Tách váng dầu mỡ tự do (FOG) nhờ tấm sóng nghiêng CPI nhằm bảo vệ đĩa phân phối khí và vi sinh hiếu khí phía sau.',
    defaultParams: {
      hrtMin: 30,
      operationMode: 'mechanical',
      materialId: 'SUS304',
    },
    paramSchema: {
      hrtMin: { label: 'Thời gian lưu HRT (phút)', min: 10, max: 60, step: 2, unit: 'phút' },
      operationMode: {
        label: 'Cơ cấu gạt váng dầu',
        options: [
          { value: 'manual', label: 'Thủ công (vớt tay)' },
          { value: 'mechanical', label: 'Cơ giới (Skimmer tự động đổ phuy)' },
        ],
      },
      materialId: { label: 'Vật liệu bể & tấm CPI' },
    },
  },

  AER_TOWER: {
    code: 'AER_TOWER',
    nameVi: 'Tháp làm thoáng',
    shortName: 'Tháp làm thoáng',
    stage: 'pretreatment',
    defaultMaterialId: 'SUS304',
    recommendedMaterials: ['SUS304', 'SUS316', 'BTCT_EPOXY'],
    descriptionVi:
      'Phun mưa nước thải qua lớp đệm tiếp xúc gió ngược chiều giúp thổi bay khí độc (NH₃, H₂S), giải nhiệt và tăng oxy hòa tan sơ bộ (giảm 30–50% Amoni tự do).',
    defaultParams: {
      towerHeightM: 4.0,
      airToWaterRatio: 35,
      fanMode: 'top_blower',
      materialId: 'SUS304',
    },
    paramSchema: {
      towerHeightM: { label: 'Chiều cao tháp (m)', min: 2.5, max: 6.0, step: 0.5, unit: 'm' },
      airToWaterRatio: { label: 'Tỉ lệ gió / nước', min: 15, max: 60, step: 5, unit: 'lần' },
      fanMode: {
        label: 'Nguồn cấp gió',
        options: [
          { value: 'top_blower', label: 'Quạt hút đỉnh tháp (độc lập)' },
          { value: 'air_pipe', label: 'Cấp khí từ Trạm Thổi khí' },
        ],
      },
      materialId: { label: 'Vật liệu thân tháp' },
    },
  },

  EQ: {
    code: 'EQ',
    nameVi: 'Bể điều hòa',
    shortName: 'Bể Điều hòa',
    stage: 'pretreatment',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Ổn định lưu lượng và nồng độ nước thải qua chu kỳ ngày đêm, chống sốc tải thủy lực và sốc COD cho công trình sinh học.',
    defaultParams: {
      hrtHours: 6,
      mixingType: 'submersible_mixer',
      materialId: 'BTCT',
    },
    paramSchema: {
      hrtHours: { label: 'Thời gian lưu HRT (giờ)', min: 2, max: 12, step: 0.5, unit: 'giờ' },
      mixingType: {
        label: 'Hệ thống khuấy trộn',
        options: [
          { value: 'air', label: 'Sục khí thô (chống mùi, tốn điện hơn)' },
          { value: 'submersible_mixer', label: 'Máy khuấy chìm (tiết kiệm điện, không tạo bọt)' },
        ],
      },
      materialId: { label: 'Vật liệu kết cấu bể' },
    },
  },

  PHYS: {
    code: 'PHYS',
    nameVi: 'Cụm Hóa lý 3 ngăn (Trung hòa – Keo tụ – Tạo bông)',
    shortName: 'Hóa lý 3 ngăn',
    stage: 'physicochemical',
    defaultMaterialId: 'BTCT_EPOXY',
    recommendedMaterials: ['BTCT_EPOXY', 'SUS316'],
    descriptionVi:
      'Điều chỉnh pH bằng axit/xút tự động, châm phèn PAC keo tụ khử độ màu, TSS và COD khó phân hủy sinh học.',
    defaultParams: {
      pacDoseMgL: 120,
      neutralizeMode: 'auto_acid_base',
      hrtMin: 35,
      materialId: 'BTCT_EPOXY',
    },
    paramSchema: {
      pacDoseMgL: { label: 'Liều lượng PAC (mg/L)', min: 0, max: 250, step: 10, unit: 'mg/L' },
      neutralizeMode: {
        label: 'Chế độ trung hòa pH',
        options: [
          { value: 'none', label: 'Không trung hòa (bỏ qua bơm axit/xút)' },
          { value: 'auto_acid_base', label: 'Trung hòa pH tự động (pH → 7.2)' },
        ],
      },
      hrtMin: { label: 'Tổng HRT 3 ngăn (phút)', min: 20, max: 60, step: 5, unit: 'phút' },
      materialId: { label: 'Vật liệu bể hóa chất' },
    },
  },

  FENTON: {
    code: 'FENTON',
    nameVi: 'Bể Fenton khử màu',
    shortName: 'Fenton khử màu',
    stage: 'physicochemical',
    defaultMaterialId: 'BTCT_EPOXY',
    recommendedMaterials: ['BTCT_EPOXY', 'SUS316'],
    descriptionVi:
      'Oxy hóa nâng cao dùng H₂O₂ và xúc tác sắt (Fe²⁺) ở môi trường axit mạnh (pH 3.0–3.5) phá mạch màu thuốc nhuộm khó phân hủy (khử 75–92% màu, 45–65% COD trơ) và nâng tỷ lệ phân hủy sinh học cho bể Hiếu khí sau đó.',
    defaultParams: {
      hrtMin: 60,
      h2o2DoseMgL: 180,
      phTarget: 3.2,
      materialId: 'BTCT_EPOXY',
    },
    paramSchema: {
      hrtMin: { label: 'Thời gian phản ứng (phút)', min: 30, max: 120, step: 5, unit: 'phút' },
      h2o2DoseMgL: { label: 'Liều H₂O₂ (mg/L)', min: 50, max: 400, step: 10, unit: 'mg/L' },
      phTarget: { label: 'pH phản ứng', min: 2.5, max: 5.0, step: 0.1, unit: '' },
      materialId: { label: 'Vật liệu chịu axit mạnh' },
    },
  },

  UASB: {
    code: 'UASB',
    nameVi: 'Bể Kỵ khí UASB',
    shortName: 'Kỵ khí UASB',
    stage: 'anaerobic',
    defaultMaterialId: 'BTCT_EPOXY',
    recommendedMaterials: ['BTCT_EPOXY', 'SUS316'],
    descriptionVi:
      'Xử lý tải lượng hữu cơ cực cao (COD > 2.000 mg/L) không cần sục khí, sinh biogas thu hồi năng lượng và rất ít bùn dư.',
    defaultParams: {
      volumeM3: 450,
      hasFlare: true,
      materialId: 'BTCT_EPOXY',
    },
    paramSchema: {
      volumeM3: { label: 'Thể tích bể UASB (m³)', min: 80, max: 2000, step: 25, unit: 'm³' },
      hasFlare: {
        label: 'Đuốc đốt / thu hồi Biogas',
        options: [
          { value: true, label: 'Có đuốc đốt & tách khí an toàn' },
          { value: false, label: 'Không có đuốc đốt (xả trực tiếp)' },
        ],
      },
      materialId: { label: 'Vật liệu chịu khí H₂S' },
    },
  },

  ANOX: {
    code: 'ANOX',
    nameVi: 'Bể Thiếu khí Anoxic',
    shortName: 'Thiếu khí Anoxic',
    stage: 'biological',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Khử Nitrat (NO₃⁻ → N₂↑) nhờ vi khuẩn dị dưỡng thiếu khí sử dụng nguồn cacbon BOD đầu vào kết hợp bơm tuần hoàn nội từ Aerotank.',
    defaultParams: {
      hrtHours: 4,
      irRatioPct: 200,
      materialId: 'BTCT',
    },
    paramSchema: {
      hrtHours: { label: 'Thời gian lưu HRT (giờ)', min: 1.5, max: 8, step: 0.5, unit: 'giờ' },
      irRatioPct: { label: 'Tỉ lệ tuần hoàn nội IR (%)', min: 50, max: 300, step: 25, unit: '%' },
      materialId: { label: 'Vật liệu kết cấu bể' },
    },
  },

  AERO: {
    code: 'AERO',
    nameVi: 'Bể Hiếu khí Aerotank',
    shortName: 'Hiếu khí Aerotank',
    stage: 'biological',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Trái tim sinh học bùn hoạt tính oxy hóa BOD, COD và Nitrat hóa NH₄⁺ → NO₃⁻. Kiểm soát sát tỉ lệ F/M, DO và chỉ số lắng SVI.',
    defaultParams: {
      volumeM3: 180,
      mlssMgL: 3200,
      airSupplyFactor: 110,
      materialId: 'BTCT',
    },
    paramSchema: {
      volumeM3: { label: 'Thể tích bể hiếu khí (m³)', min: 25, max: 2500, step: 10, unit: 'm³' },
      mlssMgL: { label: 'Nồng độ bùn MLSS (mg/L)', min: 1500, max: 5500, step: 100, unit: 'mg/L' },
      airSupplyFactor: { label: 'Hệ số cấp khí (% nhu cầu)', min: 50, max: 180, step: 5, unit: '%' },
      materialId: { label: 'Vật liệu kết cấu bể' },
    },
  },

  OX_DITCH: {
    code: 'OX_DITCH',
    nameVi: 'Mương oxy hóa',
    shortName: 'Mương oxy hóa',
    stage: 'biological',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Bể vòng bầu dục khuấy bằng 2 guồng quay bề mặt, tốn đất hơn bể Hiếu khí nhưng chịu sốc tải cực tốt, khử sâu COD/BOD/Nitơ và sinh rất ít bùn dư.',
    defaultParams: {
      volumeM3: 260,
      rotorPowerFactor: 110,
      materialId: 'BTCT',
    },
    paramSchema: {
      volumeM3: { label: 'Thể tích mương (m³)', min: 60, max: 3200, step: 20, unit: 'm³' },
      rotorPowerFactor: { label: 'Công suất guồng sục khí (%)', min: 60, max: 160, step: 5, unit: '%' },
      materialId: { label: 'Vật liệu kết cấu mương' },
    },
  },

  SBR: {
    code: 'SBR',
    nameVi: 'Bể sinh học theo mẻ SBR',
    shortName: 'Sinh học SBR',
    stage: 'biological',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Gộp cả Hiếu khí + Lắng + Thu nước trong trong cùng 1 bể vận hành theo chu kỳ mẻ (không cần đặt thêm Bể lắng phía sau), tiết kiệm diện tích. Cần nối ống khí và ống xả bùn.',
    defaultParams: {
      volumeM3: 200,
      airSupplyFactor: 115,
      cycleHours: 6,
      materialId: 'BTCT',
    },
    paramSchema: {
      volumeM3: { label: 'Thể tích bể SBR (m³)', min: 40, max: 2500, step: 15, unit: 'm³' },
      airSupplyFactor: { label: 'Hệ số cấp khí (%)', min: 50, max: 180, step: 5, unit: '%' },
      cycleHours: { label: 'Chu kỳ 1 mẻ (giờ)', min: 4, max: 8, step: 0.5, unit: 'giờ' },
      materialId: { label: 'Vật liệu kết cấu bể' },
    },
  },

  MBBR: {
    code: 'MBBR',
    nameVi: 'Bể sinh học giá thể MBBR',
    shortName: 'Giá thể MBBR',
    stage: 'biological',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Chứa hàng triệu hạt giá thể nhựa di động cho vi sinh bám dày đặc, diện tích nhỏ gọn gấp đôi bể Hiếu khí thường mà vẫn gánh tải COD rất cao.',
    defaultParams: {
      volumeM3: 110,
      mediaFillPct: 45,
      airSupplyFactor: 115,
      materialId: 'BTCT',
    },
    paramSchema: {
      volumeM3: { label: 'Thể tích bể MBBR (m³)', min: 20, max: 1500, step: 10, unit: 'm³' },
      mediaFillPct: { label: 'Tỉ lệ giá thể nhựa (%)', min: 25, max: 60, step: 5, unit: '%' },
      airSupplyFactor: { label: 'Hệ số cấp khí (%)', min: 60, max: 180, step: 5, unit: '%' },
      materialId: { label: 'Vật liệu kết cấu bể' },
    },
  },

  MBR: {
    code: 'MBR',
    nameVi: 'Bể sinh học màng MBR',
    shortName: 'Màng sinh học MBR',
    stage: 'biological',
    defaultMaterialId: 'BTCT_EPOXY',
    recommendedMaterials: ['BTCT_EPOXY', 'SUS316', 'SUS304'],
    descriptionVi:
      'Gộp Sinh học mật độ cao + Màng lọc chìm (không cần Bể lắng lẫn Lọc áp lực), đầu ra TSS < 2 mg/L, khử Coliform cực mạnh. Bắt buộc có Chắn rác khe nhỏ (≤ 6 mm) phía trước kẻo rách màng!',
    defaultParams: {
      volumeM3: 120,
      fluxLmh: 18,
      airSupplyFactor: 120,
      materialId: 'BTCT_EPOXY',
    },
    paramSchema: {
      volumeM3: { label: 'Thể tích bể MBR (m³)', min: 20, max: 1600, step: 10, unit: 'm³' },
      fluxLmh: { label: 'Tốc độ rút nước màng (L/m²·giờ)', min: 10, max: 30, step: 2, unit: 'L/m²·h' },
      airSupplyFactor: { label: 'Khí sinh học & rửa màng (%)', min: 70, max: 180, step: 5, unit: '%' },
      materialId: { label: 'Vật liệu kết cấu bể' },
    },
  },

  CLAR: {
    code: 'CLAR',
    nameVi: 'Bể Lắng sinh học',
    shortName: 'Lắng Sinh học',
    stage: 'clarification',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Tách bùn hoạt tính khỏi nước trong bằng trọng lực và tuần hoàn bùn về Aerotank. Trạm công suất lớn (Q ≥ 400) cần cầu gạt bùn cơ giới.',
    defaultParams: {
      surfaceAreaM2: 30,
      operationMode: 'mechanical_scraper',
      materialId: 'BTCT',
    },
    paramSchema: {
      surfaceAreaM2: { label: 'Diện tích bề mặt lắng (m²)', min: 6, max: 220, step: 2, unit: 'm²' },
      operationMode: {
        label: 'Cơ cấu thu gom bùn đáy',
        options: [
          { value: 'manual_hopper', label: 'Phễu lắng đáy côn (thủ công)' },
          { value: 'mechanical_scraper', label: 'Cầu gạt bùn xoay cơ giới' },
        ],
      },
      materialId: { label: 'Vật liệu bể & máng răng cưa' },
    },
  },

  LAMELLA: {
    code: 'LAMELLA',
    nameVi: 'Bể Lắng Lamella',
    shortName: 'Lắng Lamella',
    stage: 'clarification',
    defaultMaterialId: 'BTCT_EPOXY',
    recommendedMaterials: ['BTCT_EPOXY', 'SUS304', 'SUS316'],
    descriptionVi:
      'Tích hợp khối tấm lắng nghiêng 45–60° giúp tăng gấp ~2.5 lần diện tích lắng hiệu dụng, tiết kiệm tới 60% quỹ đất so với bể lắng thường.',
    defaultParams: {
      surfaceAreaM2: 24,
      plateAngleDeg: 55,
      materialId: 'BTCT_EPOXY',
    },
    paramSchema: {
      surfaceAreaM2: { label: 'Diện tích mặt bằng bể (m²)', min: 4, max: 120, step: 2, unit: 'm²' },
      plateAngleDeg: { label: 'Góc nghiêng tấm lắng (°)', min: 45, max: 60, step: 1, unit: '°' },
      materialId: { label: 'Vật liệu thân bể & khung đỡ' },
    },
  },

  FILTER: {
    code: 'FILTER',
    nameVi: 'Lọc áp lực',
    shortName: 'Lọc áp lực',
    stage: 'tertiary',
    defaultMaterialId: 'SUS316',
    recommendedMaterials: ['SUS304', 'SUS316', 'CT3_SON'],
    descriptionVi:
      'Xử lý tinh bậc 3 loại bỏ cặn mịn TSS, màu nhuộm và COD trơ bằng lớp cát thạch anh kết hợp than hoạt tính. Yêu cầu TSS đầu vào ≤ 80 mg/L.',
    defaultParams: {
      filterMedia: 'sand_carbon',
      filtrationRateMh: 8,
      materialId: 'SUS316',
    },
    paramSchema: {
      filterMedia: {
        label: 'Vật liệu lọc bên trong',
        options: [
          { value: 'sand_only', label: 'Cát thạch anh – Sỏi đỡ (lọc cặn)' },
          { value: 'sand_carbon', label: 'Cát + Than hoạt tính (khử màu & COD trơ)' },
        ],
      },
      filtrationRateMh: { label: 'Tốc độ lọc (m/h)', min: 4, max: 15, step: 0.5, unit: 'm/h' },
      materialId: { label: 'Vật liệu vỏ bồn áp lực' },
    },
  },

  UF: {
    code: 'UF',
    nameVi: 'Màng siêu lọc UF',
    shortName: 'Siêu lọc UF',
    stage: 'tertiary',
    defaultMaterialId: 'SUS316',
    recommendedMaterials: ['SUS316', 'SUS304', 'CT3_SON'],
    descriptionVi:
      'Lọc bậc 3 qua sợi màng siêu mịn 0.02 µm chặn 99% TSS, vi khuẩn và keo lơ lửng; là lớp lá chắn tiền xử lý bắt buộc bảo vệ cho màng NF và RO.',
    defaultParams: {
      fluxLmh: 55,
      backwashMode: 'auto_cip',
      materialId: 'SUS316',
    },
    paramSchema: {
      fluxLmh: { label: 'Tốc độ lọc màng UF (L/m²·giờ)', min: 30, max: 80, step: 5, unit: 'L/m²·h' },
      backwashMode: {
        label: 'Chế độ rửa ngược màng',
        options: [
          { value: 'auto_cip', label: 'Rửa ngược tự động' },
          { value: 'manual', label: 'Rửa màng thủ công' },
        ],
      },
      materialId: { label: 'Vật liệu khung & đường ống' },
    },
  },

  NF: {
    code: 'NF',
    nameVi: 'Màng lọc Nano NF',
    shortName: 'Màng Nano NF',
    stage: 'tertiary',
    defaultMaterialId: 'SUS316',
    recommendedMaterials: ['SUS316', 'SUS304'],
    descriptionVi:
      'Màng lọc Nano áp suất trung bình khử mạnh 85–95% độ màu thuốc nhuộm, kim loại nặng và ion hóa trị 2. Bắt buộc có UF, Lọc áp lực hoặc MBR phía trước kẻo tắc màng!',
    defaultParams: {
      pressureBar: 8,
      recoveryPct: 78,
      materialId: 'SUS316',
    },
    paramSchema: {
      pressureBar: { label: 'Áp suất vận hành (bar)', min: 5, max: 12, step: 0.5, unit: 'bar' },
      recoveryPct: { label: 'Tỉ lệ thu hồi nước (%)', min: 65, max: 85, step: 5, unit: '%' },
      materialId: { label: 'Vật liệu giàn áp lực' },
    },
  },

  RO: {
    code: 'RO',
    nameVi: 'Màng thẩm thấu ngược RO',
    shortName: 'Màng RO',
    stage: 'tertiary',
    defaultMaterialId: 'SUS316',
    recommendedMaterials: ['SUS316', 'SUS304'],
    descriptionVi:
      'Lọc siêu tinh khiết khử >95% COD, độ màu, muối khoáng và Coliform đạt chuẩn tái sử dụng nước tuần hoàn. Bắt buộc có UF hoặc MBR bảo vệ phía trước kẻo hỏng màng tức thì!',
    defaultParams: {
      pressureBar: 16,
      recoveryPct: 80,
      materialId: 'SUS316',
    },
    paramSchema: {
      pressureBar: { label: 'Áp suất bơm cao áp (bar)', min: 10, max: 25, step: 1, unit: 'bar' },
      recoveryPct: { label: 'Tỉ lệ thu hồi nước (%)', min: 60, max: 85, step: 5, unit: '%' },
      materialId: { label: 'Vật liệu giàn cao áp' },
    },
  },

  DISINF: {
    code: 'DISINF',
    nameVi: 'Bể Khử trùng ziczac',
    shortName: 'Khử trùng Clo',
    stage: 'disinfection',
    defaultMaterialId: 'BTCT',
    recommendedMaterials: ['BTCT', 'BTCT_EPOXY'],
    descriptionVi:
      'Khử Coliform đạt QCVN bằng kênh ziczac tiếp xúc Clo (NaOCl). Tuyệt đối phải đặt ở cuối dây chuyền sau công trình sinh học.',
    defaultParams: {
      contactTimeMin: 30,
      cl2DoseMgL: 4,
      materialId: 'BTCT',
    },
    paramSchema: {
      contactTimeMin: { label: 'Thời gian tiếp xúc (phút)', min: 15, max: 60, step: 5, unit: 'phút' },
      cl2DoseMgL: { label: 'Liều châm Clo (mg/L)', min: 1, max: 15, step: 0.5, unit: 'mg/L' },
      materialId: { label: 'Vật liệu bể khử trùng' },
    },
  },

  SLUDGE: {
    code: 'SLUDGE',
    nameVi: 'Cụm Xử lý Bùn (Tách nước & Ép bùn)',
    shortName: 'Xử lý Bùn',
    stage: 'sludge',
    defaultMaterialId: 'SUS316',
    recommendedMaterials: ['SUS304', 'SUS316', 'CT3_SON'],
    descriptionVi:
      'Làm khô bùn hóa lý và bùn sinh học dư. Lựa chọn giữa Sân phơi rẻ nhưng chiếm đất cực lớn (~1.8 m²/(kg/ngày)) hay Máy ép băng tải/khung bản/trục vít gọn gàng.',
    defaultParams: {
      equipmentType: 'screw_press',
      capacityKgDay: 550,
      polymerDoseKgT: 5,
      materialId: 'SUS316',
    },
    paramSchema: {
      equipmentType: {
        label: 'Công nghệ tách nước bùn',
        options: [
          { value: 'drying_bed', label: 'Sân phơi bùn thủ công (~1.8 m²/(kg/ngày))' },
          { value: 'belt_press', label: 'Máy ép bùn băng tải (gọn, liên tục)' },
          { value: 'filter_press', label: 'Máy ép bùn khung bản (bánh bùn khô nhất)' },
          { value: 'screw_press', label: 'Máy ép bùn trục vít (siêu gọn, tiết kiệm điện)' },
        ],
      },
      capacityKgDay: { label: 'Công suất thiết kế (kg khô/ngày)', min: 50, max: 2500, step: 25, unit: 'kg/d' },
      polymerDoseKgT: { label: 'Liều Polymer keo tụ (kg/tấn bùn khô)', min: 2, max: 10, step: 0.5, unit: 'kg/tấn' },
      materialId: { label: 'Vật liệu khung & trục máy' },
    },
  },
};

export const MODULE_LIST = Object.values(MODULE_SPECS);

export function getModuleSpec(moduleType) {
  return MODULE_SPECS[moduleType] || null;
}

/**
 * Compute land footprint (m²) of a module including realistic wall thickness & maintenance walkway.
 */
export function calculateModuleFootprintM2(moduleType, params, Q = 150) {
  const safeQ = Math.max(10, Number(Q) || 150);
  const qM3h = safeQ / 24;

  switch (moduleType) {
    case 'SCR': {
      const width = Math.max(0.15, Number(params.channelWidthM) || 0.45);
      const length = params.operationMode === 'mechanical' ? 3.8 : 2.8;
      return Number(((width + 1.4) * length).toFixed(1));
    }
    case 'OIL': {
      const hrtMin = Math.max(5, Number(params.hrtMin) || 30);
      const vol = qM3h * (hrtMin / 60);
      const depth = 2.0;
      const baseArea = Math.max(4.5, vol / depth);
      return Number((baseArea * 1.25).toFixed(1));
    }
    case 'AER_TOWER': {
      const h = Math.max(2.5, Number(params.towerHeightM) || 4.0);
      const crossArea = Math.max(2.2, qM3h / (12 + h * 1.5));
      return Number((crossArea * 2.2 + 5.5).toFixed(1));
    }
    case 'EQ': {
      const hrtHours = Math.max(1, Number(params.hrtHours) || 6);
      const vol = qM3h * hrtHours;
      const depth = safeQ >= 500 ? 4.0 : 3.4;
      return Number((Math.max(10, vol / depth) * 1.45).toFixed(1));
    }
    case 'PHYS': {
      const hrtMin = Math.max(10, Number(params.hrtMin) || 35);
      const vol = qM3h * (hrtMin / 60);
      const depth = 2.6;
      // 3 compartments + chemical tanks & dosing house
      return Number(((Math.max(8, vol / depth) + 22) * 1.35).toFixed(1));
    }
    case 'FENTON': {
      const hrtMin = Math.max(20, Number(params.hrtMin) || 60);
      const vol = qM3h * (hrtMin / 60);
      const depth = 2.8;
      // 3 compartments (pH acid + Fenton reactor + neutralization/floc) + corridor
      return Number(((Math.max(10, vol / depth) + 14) * 1.32).toFixed(1));
    }
    case 'UASB': {
      const vol = Math.max(30, Number(params.volumeM3) || 400);
      const height = 5.5; // Tall anaerobic reactor with GLSS
      return Number(((vol / height) * 1.45 + (params.hasFlare ? 16 : 0)).toFixed(1));
    }
    case 'ANOX': {
      const hrtHours = Math.max(0.5, Number(params.hrtHours) || 4);
      const vol = qM3h * hrtHours;
      const depth = safeQ >= 500 ? 4.2 : 3.6;
      return Number((Math.max(8, vol / depth) * 1.42).toFixed(1));
    }
    case 'AERO': {
      const vol = Math.max(15, Number(params.volumeM3) || 180);
      const depth = safeQ >= 500 ? 4.5 : 3.8;
      // Includes blower house & maintenance corridor (~22 m²)
      return Number(((vol / depth) * 1.42 + 22).toFixed(1));
    }
    case 'OX_DITCH': {
      const vol = Math.max(40, Number(params.volumeM3) || 260);
      // Shallow racetrack channel (~3.0m) + center island -> larger land footprint than AERO
      const depth = 3.0;
      return Number(((vol / depth) * 1.82 + 24).toFixed(1));
    }
    case 'SBR': {
      const vol = Math.max(30, Number(params.volumeM3) || 200);
      const depth = safeQ >= 500 ? 4.6 : 4.0;
      // Combined aeration + settling saves clarifier land
      return Number(((vol / depth) * 1.38 + 16).toFixed(1));
    }
    case 'MBBR': {
      const vol = Math.max(15, Number(params.volumeM3) || 110);
      const depth = safeQ >= 500 ? 4.6 : 4.2;
      // ~50% smaller footprint than conventional AERO
      return Number(((vol / depth) * 1.3 + 12).toFixed(1));
    }
    case 'MBR': {
      const vol = Math.max(15, Number(params.volumeM3) || 120);
      const depth = 4.4;
      // Ultra-compact: combines high-MLSS biology + submerged membrane cassette room
      return Number(((vol / depth) * 1.32 + 14).toFixed(1));
    }
    case 'CLAR': {
      const area = Math.max(4, Number(params.surfaceAreaM2) || 30);
      return Number((area * 1.55).toFixed(1));
    }
    case 'LAMELLA': {
      const area = Math.max(3, Number(params.surfaceAreaM2) || 20);
      // Compact inclined settler block (~60% smaller footprint than CLAR for same Q)
      return Number((area * 1.32).toFixed(1));
    }
    case 'FILTER': {
      const rate = Math.max(2, Number(params.filtrationRateMh) || 8);
      const filterArea = qM3h / rate;
      // Pressure vessel skid + backwash tank & pump pad
      return Number(Math.max(14, filterArea * 2.6 + 12).toFixed(1));
    }
    case 'UF': {
      const flux = Math.max(25, Number(params.fluxLmh) || 55);
      const rackUnits = Math.max(1, Math.ceil((qM3h * 1000) / (flux * 45)));
      return Number(Math.max(10, 8 + rackUnits * 2.4).toFixed(1));
    }
    case 'NF': {
      const rec = Math.max(55, Number(params.recoveryPct) || 78);
      const vessels = Math.max(2, Math.ceil(qM3h / (5.5 * (rec / 100))));
      return Number(Math.max(12, 10 + vessels * 2.2).toFixed(1));
    }
    case 'RO': {
      const rec = Math.max(55, Number(params.recoveryPct) || 80);
      const vessels = Math.max(2, Math.ceil(qM3h / (4.8 * (rec / 100))));
      return Number(Math.max(14, 12 + vessels * 2.5).toFixed(1));
    }
    case 'DISINF': {
      const contactMin = Math.max(5, Number(params.contactTimeMin) || 30);
      const vol = qM3h * (contactMin / 60);
      const depth = 2.0;
      return Number(((Math.max(5, vol / depth) + 8) * 1.35).toFixed(1));
    }
    case 'SLUDGE': {
      const cap = Math.max(20, Number(params.capacityKgDay) || 400);
      const type = params.equipmentType || 'screw_press';
      if (type === 'drying_bed') {
        // Manual sludge drying bed consumes huge land (~1.8 m² per kg dry sludge/day)
        return Number((cap * 1.8).toFixed(1));
      }
      if (type === 'belt_press') {
        return Number((18 + cap * 0.085).toFixed(1));
      }
      if (type === 'filter_press') {
        return Number((16 + cap * 0.075).toFixed(1));
      }
      // screw_press — ultra compact
      return Number((12 + cap * 0.05).toFixed(1));
    }
    default:
      return 12;
  }
}
