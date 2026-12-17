/**
 * WWTP Design 3D — Chặng 4.9
 * Bộ chuẩn hóa 100% Tiếng Việt dễ hiểu, không lọt mã biến/tiếng Anh ra giao diện.
 */

export const MATERIAL_VI = {
  BTCT: { name: 'Bê tông', short: 'Bê tông' },
  BTCT_EPOXY: { name: 'Bê tông chống thấm', short: 'BT chống thấm' },
  CT3_SON: { name: 'Thép sơn', short: 'Thép sơn' },
  SUS304: { name: 'Inox 304', short: 'Inox 304' },
  SUS316: { name: 'Inox 316', short: 'Inox 316' },
};

export function getMaterialNameVi(materialId, short = false) {
  const item = MATERIAL_VI[materialId];
  if (!item) return 'Bê tông';
  return short ? item.short : item.name;
}

export const MODULE_VI = {
  SCR: { name: 'Chắn rác', full: 'Song chắn rác' },
  OIL: { name: 'Tách dầu', full: 'Bể tách dầu mỡ' },
  AER_TOWER: { name: 'Tháp thoáng', full: 'Tháp làm thoáng' },
  EQ: { name: 'Điều hòa', full: 'Bể điều hòa' },
  PHYS: { name: 'Hóa lý', full: 'Cụm hóa lý' },
  FENTON: { name: 'Fenton', full: 'Bể Fenton khử màu' },
  UASB: { name: 'Kỵ khí', full: 'Bể kỵ khí' },
  ANOX: { name: 'Thiếu khí', full: 'Bể thiếu khí' },
  AERO: { name: 'Hiếu khí', full: 'Bể hiếu khí' },
  OX_DITCH: { name: 'Mương oxy', full: 'Mương oxy hóa' },
  SBR: { name: 'Bể SBR', full: 'Bể sinh học theo mẻ SBR' },
  MBBR: { name: 'Bể MBBR', full: 'Bể sinh học giá thể MBBR' },
  MBR: { name: 'Bể MBR', full: 'Bể sinh học màng MBR' },
  CLAR: { name: 'Bể lắng', full: 'Bể lắng bùn' },
  LAMELLA: { name: 'Lắng tấm', full: 'Bể lắng tấm nghiêng' },
  FILTER: { name: 'Lọc áp lực', full: 'Lọc áp lực' },
  UF: { name: 'Màng UF', full: 'Màng siêu lọc UF' },
  NF: { name: 'Màng NF', full: 'Màng lọc Nano NF' },
  RO: { name: 'Màng RO', full: 'Màng thẩm thấu ngược RO' },
  DISINF: { name: 'Khử trùng', full: 'Bể khử trùng Clo' },
  SLUDGE: { name: 'Ép bùn', full: 'Cụm xử lý bùn' },
  BUDGET: { name: 'Vốn xây', full: 'Ngân sách vốn xây' },
  LAND: { name: 'Diện tích', full: 'Quỹ đất xây dựng' },
};

/**
 * Thẻ Kiến thức 2 dòng tiếng Việt đời thường giúp người ngoài ngành hiểu ngay 21 công nghệ.
 */
export const TECH_EDU_CARDS = {
  SCR: {
    whatVi: 'Giữ lại túi nilon, vải vụn và rác lớn ngay cửa vào để máy bơm không bị kẹt.',
    envVi: 'Ngăn rác thải nhựa trôi ra kênh rạch và bảo vệ toàn bộ thiết bị phía sau.',
  },
  OIL: {
    whatVi: 'Hớt sạch váng dầu mỡ nổi trên mặt nước nhờ các tấm nghiêng tách dầu.',
    envVi: 'Không để dầu mỡ đóng váng ngạt thở cho vi sinh và hệ sinh thái sông.',
  },
  AER_TOWER: {
    whatVi: 'Phun mưa nước thải qua lớp đệm có gió thổi ngược để đuổi khí độc và làm mát.',
    envVi: 'Khử mùi hôi trứng thối, giảm Amoni bay hơi và nạp oxy tươi ngay từ đầu.',
  },
  EQ: {
    whatVi: 'Trộn đều và chứa đệm nước thải để lưu lượng, độ bẩn luôn ổn định ngày đêm.',
    envVi: 'Tránh tràn nước bẩn ra ngoài khi giờ cao điểm hoặc nhà máy xả đột ngột.',
  },
  PHYS: {
    whatVi: 'Cân bằng pH và châm phèn kết dính cặn bụi li ti thành bông lớn dễ lắng.',
    envVi: 'Làm trong nước đục nhanh chóng và trung hòa nước axit/kiềm độc hại.',
  },
  FENTON: {
    whatVi: 'Dùng oxy già và sắt ở pH axit để bẻ gãy phân tử màu thuốc nhuộm siêu bền.',
    envVi: 'Trả lại màu nước trong vắt cho dòng sông cạnh các xưởng dệt nhuộm.',
  },
  UASB: {
    whatVi: 'Vi sinh kỵ khí ăn nước thải siêu đậm đặc không cần thổi khí và sinh ra khí gas.',
    envVi: 'Tiết kiệm điện khổng lồ, tạo ít bùn thải và thu hồi năng lượng khí sinh học.',
  },
  ANOX: {
    whatVi: 'Vi sinh thiếu khí chuyển hóa Nitơ gây hại thành khí Nitơ vô hại bay lên trời.',
    envVi: 'Ngăn hiện tượng tảo nở hoa, phú dưỡng làm cá chết hàng loạt trên sông.',
  },
  AERO: {
    whatVi: 'Thổi bọt khí li ti nuôi hàng tỷ vi sinh vật ăn sạch chất bẩn hữu cơ trong nước.',
    envVi: 'Làm sạch tự nhiên bằng sinh học, trả lại oxy hòa tan cho dòng sông.',
  },
  OX_DITCH: {
    whatVi: 'Guồng quay đảo nước chạy vòng quanh mương bầu dục, vừa cấp khí vừa khử Nitơ.',
    envVi: 'Vận hành bền bỉ chống sốc tải tốt và giảm gần 40% lượng bùn thải ra môi trường.',
  },
  SBR: {
    whatVi: 'Gộp cả sục khí làm sạch và lắng trong vào chung 1 bể vận hành luân phiên theo mẻ.',
    envVi: 'Tiết kiệm đất xây dựng cho khu đô thị mà vẫn xả ra dòng nước sạch đạt chuẩn.',
  },
  MBBR: {
    whatVi: 'Thả hàng triệu hạt nhựa nhỏ làm "nhà ở" cho vi sinh bám dày gấp nhiều lần.',
    envVi: 'Xử lý lượng nước bẩn lớn trên mảnh đất nhỏ gọn gấp đôi bể truyền thống.',
  },
  MBR: {
    whatVi: 'Kết hợp bể vi sinh đậm đặc với tấm màng lọc chìm giữ sạch cặn và vi khuẩn.',
    envVi: 'Nước ra trong vắt hầu như không còn cặn hay vi khuẩn, sẵn sàng tái sử dụng.',
  },
  CLAR: {
    whatVi: 'Cho nước chảy chậm để bùn vi sinh lắng xuống đáy, chỉ để nước trong tràn ra.',
    envVi: 'Giữ lại bùn sinh học để tuần hoàn, không làm đục dòng sông tiếp nhận.',
  },
  LAMELLA: {
    whatVi: 'Xếp hàng trăm tấm nghiêng song song giúp bùn trượt xuống nhanh hơn gấp 2.5 lần.',
    envVi: 'Cắt giảm 60% diện tích bê tông hóa đất đai so với bể lắng tròn truyền thống.',
  },
  FILTER: {
    whatVi: 'Đẩy nước qua tầng cát thạch anh và than hoạt tính để giữ cặn mịn, khử mùi màu.',
    envVi: 'Đánh bóng nước thải lần cuối đạt chuẩn xanh sạch trước khi trả về thiên nhiên.',
  },
  UF: {
    whatVi: 'Lọc nước qua màng sợi siêu nhỏ chặn tới 99% cặn mịn và vi khuẩn gây bệnh.',
    envVi: 'Tạo nguồn nước trong sạch cho tưới cây, rửa đường và bảo vệ màng lọc RO.',
  },
  NF: {
    whatVi: 'Ép nước qua màng cỡ nanomet giữ lại thuốc nhuộm, kim loại nặng và chất độc.',
    envVi: 'Khử sạch tới 95% màu nhuộm công nghiệp, tái sử dụng nước an toàn cho xưởng.',
  },
  RO: {
    whatVi: 'Ép nước qua màng siêu mịn cỡ phân tử, giữ lại cả muối và hóa chất hòa tan.',
    envVi: 'Biến nước thải thành nước sạch tái sử dụng tuần hoàn, không cần xả ra sông.',
  },
  DISINF: {
    whatVi: 'Cho nước chảy ziczac tiếp xúc Clo vừa đủ để tiêu diệt vi khuẩn gây bệnh.',
    envVi: 'Bảo vệ sức khỏe cộng đồng vùng hạ lưu mà không gây dư Clo độc hại cho cá.',
  },
  SLUDGE: {
    whatVi: 'Tách nước và ép bùn thải thành bánh khô gọn gàng, không còn bùn lỏng hôi thối.',
    envVi: 'Giảm 80% thể tích chất thải, ngăn rò rỉ nước rỉ bùn ô nhiễm đất và nước ngầm.',
  },
};

export function getTechEduCard(moduleType) {
  return (
    TECH_EDU_CARDS[moduleType] || {
      whatVi: 'Xử lý làm sạch nước thải theo đúng công đoạn trong dây chuyền.',
      envVi: 'Giúp nước sau xử lý an toàn trước khi trả lại môi trường tự nhiên.',
    }
  );
}

export function getModuleNameVi(moduleType, full = false) {
  const item = MODULE_VI[moduleType];
  if (!item) return 'Công trình';
  return full ? item.full : item.name;
}

export function getCorrosionBadgeVi(corrosionVisual, corrosionLevel = 0) {
  const pct = Math.round((corrosionLevel || 0) * 100);
  switch (corrosionVisual) {
    case 'spalling_cracks':
      return `💥 Nứt ăn mòn ${pct}%`;
    case 'heavy_rust':
      return `🧱 Rỉ sét nặng ${pct}%`;
    case 'pitting_rust':
      return `🟠 Rỉ rỗ ăn mòn ${pct}%`;
    case 'light_rust':
      return `🟡 Rỉ nhẹ ${pct}%`;
    default:
      return null;
  }
}

export function getMicroStateBadgeVi(state) {
  switch (state) {
    case 'bulking_filamentous':
      return '🫧 Bùn nở sợi';
    case 'shock_dead':
      return '☠️ Chết vi sinh';
    case 'young_flagellates':
      return '⚠️ Bùn non';
    case 'old_pinfloc':
      return '⚠️ Bùn vỡ mịn';
    default:
      return '✅ Vi sinh khỏe';
  }
}

export function getParamLabelVi(key, fallback) {
  const map = {
    gapMm: 'Khe hở thanh chắn (mm)',
    channelWidthM: 'Bề rộng mương (m)',
    operationMode: 'Kiểu vận hành',
    hrtMin: 'Thời gian lưu HRT (phút)',
    hrtHours: 'Thời gian lưu HRT (giờ)',
    mixingType: 'Kiểu khuấy trộn',
    pacDoseMgL: 'Liều keo tụ (mg/L)',
    neutralizeMode: 'Trung hòa pH',
    h2o2DoseMgL: 'Liều H₂O₂ (mg/L)',
    phTarget: 'pH phản ứng',
    volumeM3: 'Thể tích bể (m³)',
    hasFlare: 'Đuốc đốt khí gas',
    irRatioPct: 'Tuần hoàn nội (%)',
    mlssMgL: 'Nồng độ bùn MLSS (mg/L)',
    airSupplyFactor: 'Hệ số cấp khí (%)',
    surfaceAreaM2: 'Diện tích lắng / SLR (m²)',
    plateAngleDeg: 'Góc nghiêng tấm (°)',
    filterMedia: 'Lớp vật liệu lọc',
    filtrationRateMh: 'Tốc độ lọc (m/giờ)',
    contactTimeMin: 'Thời gian tiếp xúc (phút)',
    cl2DoseMgL: 'Liều Clo (mg/L)',
    equipmentType: 'Loại máy ép bùn',
    capacityKgDay: 'Công suất bùn (kg/ngày)',
    polymerDoseKgT: 'Liều keo tụ (kg/tấn)',
    towerHeightM: 'Chiều cao tháp (m)',
    airToWaterRatio: 'Tỉ lệ gió / nước',
    fanMode: 'Nguồn cấp gió',
    rotorPowerFactor: 'Công suất guồng quay (%)',
    cycleHours: 'Chu kỳ 1 mẻ (giờ)',
    mediaFillPct: 'Tỉ lệ giá thể nhựa (%)',
    fluxLmh: 'Tốc độ lọc màng (L/m²·giờ)',
    backwashMode: 'Chế độ rửa ngược màng',
    pressureBar: 'Áp suất đẩy qua màng (bar)',
    recoveryPct: 'Tỉ lệ thu hồi nước sạch (%)',
  };
  return map[key] || fallback || key;
}

/**
 * Chú thích tiếng Việt đời thường siêu ngắn (tối đa 6–8 từ) dưới tên thanh trượt
 * giúp người ngoài ngành hiểu ngay tác dụng từng thông số kỹ thuật.
 */
export function getParamPlainHintVi(key) {
  const hints = {
    hrtMin: 'Thời gian giữ nước trong bể',
    hrtHours: 'Thời gian giữ nước trong bể',
    volumeM3: 'Không gian & lượng vi sinh ăn chất bẩn',
    mlssMgL: 'Không gian & lượng vi sinh ăn chất bẩn',
    airSupplyFactor: 'Lượng oxy thổi cho vi sinh thở',
    surfaceAreaM2: 'Mặt bể rộng giúp bùn lắng sạch hơn',
    pacDoseMgL: 'Vừa đủ để sạch — quá tay sẽ bị phạt',
    h2o2DoseMgL: 'Phá màu mạnh — quá 320 gây độc vi sinh',
    phTarget: 'Chỉnh 3.0–3.5 để Fenton phá màu tối đa',
    cl2DoseMgL: 'Vừa đủ để sạch — quá tay sẽ bị phạt',
    channelWidthM: 'Chỉnh độ rộng để nước chảy vừa đẹp',
    gapMm: 'Khe nhỏ giúp chặn sạch rác lớn',
    irRatioPct: 'Bơm nước quay vòng để khử Nitơ',
    plateAngleDeg: 'Độ dốc tấm giúp bùn trượt xuống đáy',
    filtrationRateMh: 'Tốc độ nước qua lớp cát & than',
    contactTimeMin: 'Thời gian Clo diệt sạch vi khuẩn',
    capacityKgDay: 'Lượng bùn máy ép xử lý mỗi ngày',
    polymerDoseKgT: 'Chất kết dính giúp ép bùn khô nhanh',
    towerHeightM: 'Tháp cao giúp thổi bay mùi và Amoni tốt hơn',
    airToWaterRatio: 'Lưu lượng gió thổi ngược qua lớp đệm',
    rotorPowerFactor: 'Tốc độ guồng quay sục khí trên mặt mương',
    cycleHours: 'Đủ dài (≥ 5 giờ) để bùn kịp lắng trong bể',
    mediaFillPct: 'Nhiều hạt nhựa giúp chứa nhiều vi sinh hơn',
    fluxLmh: 'Tốc độ rút nước qua màng — quá cao dễ tắc',
    pressureBar: 'Áp lực đẩy nước qua lớp màng siêu mịn',
    recoveryPct: 'Phần trăm nước sạch thu lại để tái sử dụng',
  };
  return hints[key] || '';
}

export function getOptionLabelVi(key, value, fallback) {
  if (key === 'operationMode') {
    if (value === 'manual' || value === 'manual_hopper') return 'Thủ công';
    if (value === 'mechanical' || value === 'mechanical_scraper') return 'Tự động';
  }
  if (key === 'mixingType') {
    return value === 'air' ? 'Sục khí thô' : 'Khuấy chìm';
  }
  if (key === 'neutralizeMode') {
    return value === 'auto_acid_base' ? 'Tự động cân bằng pH' : 'Không trung hòa';
  }
  if (key === 'hasFlare') {
    return value ? 'Có đuốc đốt khí' : 'Không đuốc đốt';
  }
  if (key === 'filterMedia') {
    return value === 'sand_carbon' ? 'Cát + Than hoạt tính' : 'Chỉ lọc cát';
  }
  if (key === 'equipmentType') {
    if (value === 'drying_bed') return 'Sân phơi (tốn đất)';
    if (value === 'belt_press') return 'Máy ép băng tải';
    if (value === 'filter_press') return 'Máy ép khung bản';
    if (value === 'screw_press') return 'Máy ép trục vít (gọn)';
  }
  if (key === 'fanMode') {
    return value === 'top_blower' ? 'Quạt đỉnh tháp' : 'Nối ống khí';
  }
  if (key === 'backwashMode') {
    return value === 'auto_cip' ? 'Rửa tự động' : 'Rửa thủ công';
  }
  return String(fallback || value).split('(')[0].trim();
}

/**
 * Rút gọn mọi cảnh báo/lỗi kỹ thuật thành tối đa 1 dòng ngắn 5–8 từ 100% tiếng Việt.
 */
export function shortenAlertVi(rawText = '') {
  const t = String(rawText || '');
  const low = t.toLowerCase();

  if (low.includes('> 1.5 m/s')) return '🌊 Chảy quá nhanh, tràn mương!';
  if (low.includes('< 0.3 m/s')) return '🪨 Chảy quá chậm, tắc cát!';
  if (low.includes('khe hở') && low.includes('> 20')) return '⚠️ Lọt rác (khe > 20mm)';
  if (low.includes('cào rác thủ công')) return '⚠️ Trạm lớn, nên chọn Tự động';
  if (low.includes('vớt váng dầu thủ công')) return '⚠️ Dầu nhiều, nên chọn Tự động';
  if (low.includes('phễu lắng') && low.includes('thủ công')) return '⚠️ Trạm lớn, nên gạt bùn Tự động';
  if (low.includes('hrt') && low.includes('< 2')) return '🌊 Bể quá nhỏ, dễ tràn nước!';
  if (low.includes('hrt') && low.includes('< 4')) return '⚠️ Bể nhỏ, dễ bị sốc tải';
  if (low.includes('quá liều pac') || low.includes('> 180')) return '⚠️ Dư phèn, tụt pH & nhiều bùn';
  if (low.includes('không bật trung hòa')) return '⚠️ Chưa trung hòa pH cực đoan';
  if (low.includes('clo dư') || low.includes('quá liều clo')) return '☠️ Dư Clo độc hại (> 1.0)';
  if (low.includes('sốc độc clo') || low.includes('đặt bể khử trùng')) return '☠️ Khử trùng đặt trước giết vi sinh!';
  if (low.includes('bùn nở sợi') || low.includes('bulking')) return '🫧 Thiếu khí/dầu mỡ gây bùn nở sợi';
  if (low.includes('quá liều khí') || low.includes('pin-floc')) return '⚠️ Thổi khí quá mạnh, vỡ bùn';
  if (low.includes('sục khí dư thừa')) return '⚠️ Dư khí, tốn điện & vỡ bùn';
  if (low.includes('bùn non')) return '⚠️ Bể hiếu khí nhỏ, bùn còn non';
  if (low.includes('bùn quá già')) return '⚠️ Bể quá lớn, bùn già dễ vỡ';
  if (low.includes('f/m') && low.includes('> 1.2')) return '💥 Quá tải sinh học, cần bể lớn hơn!';
  if (low.includes('olr') || low.includes('vup')) return '💥 Quá tải bể kỵ khí, trôi bùn!';
  if (low.includes('đuốc đốt')) return '🔥 Thiếu đuốc đốt khí gas!';
  if (low.includes('anoxic sau') || low.includes('thiếu khí') && low.includes('sau')) return '⛔ Đặt bể Thiếu khí trước Hiếu khí!';
  if (low.includes('thiếu bể lắng')) return '🌊 Thiếu bể lắng sau Hiếu khí!';
  if (low.includes('thiếu song chắn rác')) return '⛔ Thiếu bể Chắn rác đầu tuyến!';
  if (low.includes('nghẹt') && low.includes('lọc')) return '💥 Bồn lọc nghẹt áp, cần đặt sau lắng!';
  if (low.includes('thiếu cụm xử lý bùn')) return '🌊 Thiếu cụm Ép bùn, tràn bùn!';
  if (low.includes('quá tải') && low.includes('bùn')) return '🌊 Quá tải công suất ép bùn!';
  if (low.includes('vượt quỹ đất')) return '📐 Vượt diện tích đất cho phép!';
  if (low.includes('vượt trần') || low.includes('ngân sách')) return '💸 Vượt trần Vốn xây!';
  if (low.includes('bùn nổi') || low.includes('rising sludge')) return '🫧 Bùn nổi tràn máng bể lắng!';
  if (low.includes('chưa nối ống khí')) return '💨 Chưa nối ống khí từ Trạm Thổi khí!';
  if (low.includes('chưa nối ống hóa chất')) return '🧪 Chưa nối ống hóa chất từ Trạm Hóa chất!';
  if (low.includes('chưa nối ống xả bùn')) return '🌊 Chưa nối ống xả bùn sang Ép bùn!';
  if (low.includes('tuần hoàn') && low.includes('chưa nối')) return '🔄 Chưa nối ống tuần hoàn về Thiếu khí!';
  if (low.includes('dư h₂o₂') || low.includes('h2o2')) return '☠️ Dư H₂O₂ gây độc vi sinh Hiếu khí!';
  if (low.includes('phản ứng fenton suy yếu')) return '⚠️ pH Fenton > 4.2, khử màu yếu!';
  if (low.includes('cháy bơm')) return '🔥 Rác lọt khe làm cháy bơm!';
  if (low.includes('bọt trắng')) return '🫧 Bọt trào phủ mặt bể Hiếu khí!';
  if (low.includes('tắt đuốc')) return '💥 Axit làm chết bể Kỵ khí!';
  if (low.includes('sốc ph')) return '☠️ Sốc pH làm chết vi sinh!';
  if (low.includes('rách') && low.includes('mbr')) return '💥 Thiếu Chắn rác tinh (≤ 6mm) rách màng MBR!';
  if (low.includes('tắc màng nano') || (low.includes('fouling') && low.includes('nf'))) return '💥 Tắc màng NF! Cần UF / Lọc / MBR phía trước!';
  if (low.includes('hỏng') && low.includes('ro')) return '💥 Hỏng màng RO! Bắt buộc có UF / MBR phía trước!';
  if (low.includes('nghẹt màng siêu lọc')) return '💥 Nghẹt màng UF! Cần đặt sau Bể lắng / SBR!';
  if (low.includes('tràn')) return '🌊 Quá tải lưu lượng, tràn bể!';

  // Cắt gọn dự phòng tối đa 8 từ
  const clean = t
    .replace(/\(.*?\)/g, '')
    .replace(/—.*$/g, '')
    .replace(/CAPEX/gi, 'Vốn xây')
    .replace(/OPEX/gi, 'Vận hành')
    .replace(/Stress-Test/gi, 'Sốc tải')
    .trim();
  const words = clean.split(/\s+/).slice(0, 8);
  return words.join(' ');
}

export function formatMoneyVi(vnd) {
  const v = Math.max(0, vnd || 0);
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)} tỷ`;
  return `${Math.round(v / 1e6).toLocaleString('vi-VN')} tr`;
}
