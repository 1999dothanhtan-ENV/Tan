/**
 * WWTP Design 3D — Sandbox Mặt bằng 3D
 * Cấu hình lưới ô đất 12 × 8 (mỗi ô 2.2m × 2.2m, căn giữa tâm (0, 0)),
 * cổng cấp nước thải (IN), cửa xả ra sông (OUT), chướng ngại vật Màn 6,
 * chuẩn hóa màu nước & nhận diện 12 loại bể, 5 ô gợi ý Màn 1,
 * và hàm tính chi phí/diện tích/cổng nối trực tiếp từ designEngine.
 */
import { MODULE_SPECS } from '../designEngine/modules.js';
import {
  createInitialStream,
  REFERENCE_DESIGNS,
  validateModuleDesign,
} from '../designEngine/designEvaluator.js';

export const GRID_COLS = 12;
export const GRID_ROWS = 8;
export const CELL_SIZE = 2.2; // mét / ô

export const GRID_WORLD_WIDTH = GRID_COLS * CELL_SIZE; // 26.4m (X: -13.2 .. +13.2)
export const GRID_WORLD_DEPTH = GRID_ROWS * CELL_SIZE; // 17.6m (Z: -8.8 .. +8.8)

/**
 * Vị trí cố định của Cổng cấp nước thải (IN) và Cửa xả ra sông (OUT).
 * Cả hai chiếm 2 ô dọc (row = 3..4) ở mép trái (col = 0) và mép phải (col = 11).
 */
export const FIXED_PORTALS = {
  IN: {
    id: 'IN',
    labelVi: 'VÀO',
    subLabelVi: 'Nước thải',
    col: 0,
    row: 3,
    gridW: 1,
    gridD: 2,
    cells: [
      { col: 0, row: 3 },
      { col: 0, row: 4 },
    ],
    portDir: { dx: 1, dz: 0 }, // hướng nối ống vào sân (Đông)
  },
  OUT: {
    id: 'OUT',
    labelVi: 'RA SÔNG',
    subLabelVi: 'Cửa xả',
    col: 11,
    row: 3,
    gridW: 1,
    gridD: 2,
    cells: [
      { col: 11, row: 3 },
      { col: 11, row: 4 },
    ],
    portDir: { dx: -1, dz: 0 }, // hướng nhận ống từ sân (Tây)
  },
};

export const PORTAL_CELL_SET = new Set(
  [...FIXED_PORTALS.IN.cells, ...FIXED_PORTALS.OUT.cells].map((c) => `${c.col},${c.row}`)
);

/**
 * 2 công trình hạ tầng phụ trợ cố định dọc mép trên sân (tất cả 6 màn):
 * - BLOWER: Trạm Thổi khí (cổng xuất Khí nén màu xanh dương #38bdf8)
 * - CHEM: Trạm Hóa chất (cổng xuất Hóa chất màu vàng rực #facc15)
 */
export const FIXED_UTILITIES = {
  BLOWER: {
    id: 'BLOWER',
    labelVi: 'Trạm Thổi khí',
    shortLabelVi: 'Thổi khí',
    subLabelVi: 'Khí nén',
    worldX: -4.4,
    worldZ: -10.55,
    width: 4.8,
    depth: 2.4,
    portPos: { x: -4.4, y: 1.25, z: -8.92, dirX: 0, dirZ: 1 },
    colorHex: '#38bdf8',
  },
  CHEM: {
    id: 'CHEM',
    labelVi: 'Trạm Hóa chất',
    shortLabelVi: 'Hóa chất',
    subLabelVi: 'PAC • Clo • Fenton',
    worldX: 4.4,
    worldZ: -10.55,
    width: 5.2,
    depth: 2.4,
    portPos: { x: 4.4, y: 0.88, z: -8.92, dirX: 0, dirZ: 1 },
    colorHex: '#facc15',
  },
};

export function getUtilityPortWorldPosition(utilityId) {
  const u = FIXED_UTILITIES[utilityId];
  if (!u) return null;
  return { ...u.portPos };
}

/**
 * Các bể có phát sinh & xả bùn sang nhánh Xử lý bùn (SLUDGE).
 */
export const SLUDGE_SOURCE_TYPES = new Set(['CLAR', 'LAMELLA', 'PHYS', 'UASB', 'FENTON', 'SBR', 'MBR', 'OX_DITCH']);

/**
 * Các bể nhận ống Khí nén từ Trạm Thổi khí (BLOWER).
 */
export const AIR_TARGET_TYPES = new Set(['AERO', 'EQ', 'AER_TOWER', 'SBR', 'MBBR', 'MBR']);

/**
 * Các bể nhận ống Hóa chất từ Trạm Hóa chất (CHEM).
 */
export const CHEM_TARGET_TYPES = new Set(['PHYS', 'FENTON', 'DISINF', 'SLUDGE']);

/**
 * Chướng ngại vật cố định trên lưới sân xây dựng (Màn 6 — KCN Đa ngành).
 * Không bao giờ trùng ô IN (0,3..4), OUT (11,3..4) hay bố trí mẫu chuẩn L6.
 */
export const LEVEL_OBSTACLES = {
  L6_INDUSTRIAL: [
    {
      id: 'obs-substation',
      kind: 'substation',
      labelVi: 'Trạm biến áp',
      col: 2,
      row: 5,
      gridW: 1,
      gridD: 2,
    },
    {
      id: 'obs-pylon',
      kind: 'pylon',
      labelVi: 'Cột điện cao thế',
      col: 8,
      row: 1,
      gridW: 1,
      gridD: 1,
    },
    {
      id: 'obs-hydrant',
      kind: 'pillar',
      labelVi: 'Trụ cấp nước KCN',
      col: 8,
      row: 6,
      gridW: 1,
      gridD: 1,
    },
  ],
};

export function getObstaclesForLevel(levelId) {
  return LEVEL_OBSTACLES[levelId] || [];
}

export function getObstacleCellSet(levelId) {
  const set = new Set();
  const list = getObstaclesForLevel(levelId);
  for (const obs of list) {
    for (let c = obs.col; c < obs.col + obs.gridW; c += 1) {
      for (let r = obs.row; r < obs.row + obs.gridD; r += 1) {
        set.add(`${c},${r}`);
      }
    }
  }
  return set;
}

/**
 * Danh mục 12 loại bể cho Sandbox 3D — 100% tên tiếng Việt ngắn gọn (2–3 từ),
 * chuẩn màu nước đặc trưng từng công đoạn & icon lucide-react sắc nét (không lỗi ô vuông).
 */
export const SANDBOX_TANK_ORDER = [
  'SCR',
  'OIL',
  'AER_TOWER',
  'EQ',
  'PHYS',
  'FENTON',
  'UASB',
  'ANOX',
  'AERO',
  'OX_DITCH',
  'SBR',
  'MBBR',
  'MBR',
  'CLAR',
  'LAMELLA',
  'FILTER',
  'UF',
  'NF',
  'RO',
  'DISINF',
  'SLUDGE',
];

export const SANDBOX_TANK_CATALOG = {
  SCR: {
    moduleType: 'SCR',
    shortNameVi: 'Chắn rác',
    categoryVi: 'Tiền xử lý',
    dockTab: 'pretreatment',
    iconName: 'Filter',
    accentHex: '#64748b',
    bodyColorHex: '#94a3b8',
    waterColorHex: '#4a4035',
    gridW: 1,
    gridD: 1,
    heightM: 1.05,
    shape: 'channel_screen',
  },
  OIL: {
    moduleType: 'OIL',
    shortNameVi: 'Tách dầu',
    categoryVi: 'Tiền xử lý',
    dockTab: 'pretreatment',
    iconName: 'Droplets',
    accentHex: '#f59e0b',
    bodyColorHex: '#6b8fa8',
    waterColorHex: '#4a4035',
    gridW: 1,
    gridD: 1,
    heightM: 1.15,
    shape: 'oil_cpi',
  },
  AER_TOWER: {
    moduleType: 'AER_TOWER',
    shortNameVi: 'Tháp thoáng',
    categoryVi: 'Tiền xử lý',
    dockTab: 'pretreatment',
    iconName: 'Fan',
    accentHex: '#06b6d4',
    bodyColorHex: '#cbd5e1',
    waterColorHex: '#5c5346',
    gridW: 1,
    gridD: 1,
    heightM: 2.6,
    shape: 'aeration_tower',
  },
  EQ: {
    moduleType: 'EQ',
    shortNameVi: 'Điều hòa',
    categoryVi: 'Tiền xử lý',
    dockTab: 'pretreatment',
    iconName: 'Waves',
    accentHex: '#0ea5e9',
    bodyColorHex: '#9aa5b1',
    waterColorHex: '#4a4035',
    gridW: 2,
    gridD: 2,
    heightM: 1.45,
    shape: 'equalization',
  },
  PHYS: {
    moduleType: 'PHYS',
    shortNameVi: 'Hóa lý',
    categoryVi: 'Hóa lý',
    dockTab: 'pretreatment',
    iconName: 'FlaskConical',
    accentHex: '#a855f7',
    bodyColorHex: '#587f96',
    waterColorHex: '#56473a',
    gridW: 2,
    gridD: 1,
    heightM: 1.35,
    shape: 'phys_3cell',
  },
  FENTON: {
    moduleType: 'FENTON',
    shortNameVi: 'Fenton',
    categoryVi: 'Oxy hóa',
    dockTab: 'pretreatment',
    iconName: 'Zap',
    accentHex: '#f97316',
    bodyColorHex: '#587f96',
    waterColorHex: '#d97706',
    gridW: 2,
    gridD: 1,
    heightM: 1.4,
    shape: 'fenton_3cell',
  },
  UASB: {
    moduleType: 'UASB',
    shortNameVi: 'Kỵ khí',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'Flame',
    accentHex: '#eab308',
    bodyColorHex: '#4b6e82',
    waterColorHex: '#463a2d',
    gridW: 2,
    gridD: 2,
    heightM: 2.55,
    shape: 'uasb_tower',
  },
  ANOX: {
    moduleType: 'ANOX',
    shortNameVi: 'Thiếu khí',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'RefreshCw',
    accentHex: '#14b8a6',
    bodyColorHex: '#8d99a6',
    waterColorHex: '#66472b',
    gridW: 2,
    gridD: 1,
    heightM: 1.45,
    shape: 'anoxic',
  },
  AERO: {
    moduleType: 'AERO',
    shortNameVi: 'Hiếu khí',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'Wind',
    accentHex: '#38bdf8',
    bodyColorHex: '#98a3af',
    waterColorHex: '#7a4f28',
    gridW: 2,
    gridD: 2,
    heightM: 1.55,
    shape: 'aerotank',
  },
  OX_DITCH: {
    moduleType: 'OX_DITCH',
    shortNameVi: 'Mương oxy',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'Orbit',
    accentHex: '#0284c7',
    bodyColorHex: '#98a3af',
    waterColorHex: '#714b29',
    gridW: 3,
    gridD: 2,
    heightM: 1.35,
    shape: 'oxidation_ditch',
  },
  SBR: {
    moduleType: 'SBR',
    shortNameVi: 'Bể SBR',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'Timer',
    accentHex: '#0ea5e9',
    bodyColorHex: '#94a3b8',
    waterColorHex: '#596e5e',
    gridW: 2,
    gridD: 2,
    heightM: 1.55,
    shape: 'sbr_batch',
  },
  MBBR: {
    moduleType: 'MBBR',
    shortNameVi: 'Bể MBBR',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'Boxes',
    accentHex: '#2563eb',
    bodyColorHex: '#8d99a6',
    waterColorHex: '#6c4d2d',
    gridW: 2,
    gridD: 1,
    heightM: 1.55,
    shape: 'mbbr_media',
  },
  MBR: {
    moduleType: 'MBR',
    shortNameVi: 'Bể MBR',
    categoryVi: 'Sinh học',
    dockTab: 'bio',
    iconName: 'ShieldCheck',
    accentHex: '#0d9488',
    bodyColorHex: '#527c94',
    waterColorHex: '#38bdf8',
    gridW: 2,
    gridD: 1,
    heightM: 1.6,
    shape: 'mbr_membrane',
  },
  CLAR: {
    moduleType: 'CLAR',
    shortNameVi: 'Bể lắng',
    categoryVi: 'Tách bùn',
    dockTab: 'membrane_sludge',
    iconName: 'CircleDot',
    accentHex: '#22c55e',
    bodyColorHex: '#9ba6b2',
    waterColorHex: '#2ea8d6',
    gridW: 2,
    gridD: 2,
    heightM: 1.35,
    shape: 'clarifier_round',
  },
  LAMELLA: {
    moduleType: 'LAMELLA',
    shortNameVi: 'Lắng tấm',
    categoryVi: 'Tách bùn',
    dockTab: 'membrane_sludge',
    iconName: 'Layers',
    accentHex: '#10b981',
    bodyColorHex: '#527c94',
    waterColorHex: '#2ea8d6',
    gridW: 2,
    gridD: 1,
    heightM: 1.65,
    shape: 'lamella',
  },
  FILTER: {
    moduleType: 'FILTER',
    shortNameVi: 'Lọc áp lực',
    categoryVi: 'Lọc tinh',
    dockTab: 'membrane_sludge',
    iconName: 'Gauge',
    accentHex: '#6366f1',
    bodyColorHex: '#cbd5e1',
    waterColorHex: '#38e0ff',
    gridW: 1,
    gridD: 1,
    heightM: 2.0,
    shape: 'pressure_filter',
  },
  UF: {
    moduleType: 'UF',
    shortNameVi: 'Màng UF',
    categoryVi: 'Màng lọc',
    dockTab: 'membrane_sludge',
    iconName: 'SlidersHorizontal',
    accentHex: '#14b8a6',
    bodyColorHex: '#cbd5e1',
    waterColorHex: '#22d3ee',
    gridW: 1,
    gridD: 1,
    heightM: 2.1,
    shape: 'membrane_uf',
  },
  NF: {
    moduleType: 'NF',
    shortNameVi: 'Màng NF',
    categoryVi: 'Màng lọc',
    dockTab: 'membrane_sludge',
    iconName: 'Cpu',
    accentHex: '#6366f1',
    bodyColorHex: '#cbd5e1',
    waterColorHex: '#38bdf8',
    gridW: 2,
    gridD: 1,
    heightM: 1.75,
    shape: 'membrane_nf',
  },
  RO: {
    moduleType: 'RO',
    shortNameVi: 'Màng RO',
    categoryVi: 'Tái sử dụng',
    dockTab: 'membrane_sludge',
    iconName: 'Recycle',
    accentHex: '#1d4ed8',
    bodyColorHex: '#e2e8f0',
    waterColorHex: '#38f2ff',
    gridW: 2,
    gridD: 1,
    heightM: 1.85,
    shape: 'membrane_ro',
  },
  DISINF: {
    moduleType: 'DISINF',
    shortNameVi: 'Khử trùng',
    categoryVi: 'Khử khuẩn',
    dockTab: 'membrane_sludge',
    iconName: 'Sparkles',
    accentHex: '#06b6d4',
    bodyColorHex: '#95a3b0',
    waterColorHex: '#38e0ff',
    gridW: 2,
    gridD: 1,
    heightM: 1.15,
    shape: 'disinfection_zigzag',
  },
  SLUDGE: {
    moduleType: 'SLUDGE',
    shortNameVi: 'Xử lý bùn',
    categoryVi: 'Xử lý bùn',
    dockTab: 'membrane_sludge',
    iconName: 'Cog',
    accentHex: '#d97706',
    bodyColorHex: '#b8c4d0',
    waterColorHex: '#594230',
    gridW: 2,
    gridD: 1,
    heightM: 1.55,
    shape: 'sludge_press',
  },
};

/**
 * Màu nước chuẩn hóa theo loại bể và màn chơi (đặc biệt Màn 4 Dệt nhuộm -> tím đậm #4c1d6e ở tiền xử lý).
 */
export function getTankWaterColorForLevel(moduleType, levelId = 'L1_DOMESTIC') {
  const spec = SANDBOX_TANK_CATALOG[moduleType];
  if (!spec) return '#4a4035';
  if (levelId === 'L4_TEXTILE') {
    if (moduleType === 'SCR' || moduleType === 'OIL' || moduleType === 'EQ') {
      return '#4c1d6e';
    }
    if (moduleType === 'PHYS') {
      return '#5e2c7a';
    }
    if (moduleType === 'FENTON') {
      return '#d97706';
    }
  }
  return spec.waterColorHex;
}

/**
 * Cấu hình Bảng Chỉnh nhanh (tối đa 2 thanh trượt quan trọng nhất + 1 nút chế độ nếu hỗ trợ).
 */
export const QUICK_EDIT_CONFIG = {
  SCR: { sliders: ['channelWidthM', 'gapMm'], modeKey: 'operationMode' },
  OIL: { sliders: ['hrtMin'], modeKey: 'operationMode' },
  AER_TOWER: { sliders: ['towerHeightM', 'airToWaterRatio'], modeKey: 'fanMode' },
  EQ: { sliders: ['hrtHours'], modeKey: 'mixingType' },
  PHYS: { sliders: ['pacDoseMgL', 'hrtMin'], modeKey: 'neutralizeMode' },
  FENTON: { sliders: ['h2o2DoseMgL', 'phTarget', 'hrtMin'], modeKey: null },
  UASB: { sliders: ['volumeM3'], modeKey: 'hasFlare' },
  ANOX: { sliders: ['hrtHours', 'irRatioPct'], modeKey: null },
  AERO: { sliders: ['volumeM3', 'airSupplyFactor'], modeKey: null },
  OX_DITCH: { sliders: ['volumeM3', 'rotorPowerFactor'], modeKey: null },
  SBR: { sliders: ['volumeM3', 'airSupplyFactor', 'cycleHours'], modeKey: null },
  MBBR: { sliders: ['volumeM3', 'mediaFillPct', 'airSupplyFactor'], modeKey: null },
  MBR: { sliders: ['volumeM3', 'fluxLmh', 'airSupplyFactor'], modeKey: null },
  CLAR: { sliders: ['surfaceAreaM2'], modeKey: 'operationMode' },
  LAMELLA: { sliders: ['surfaceAreaM2', 'plateAngleDeg'], modeKey: null },
  FILTER: { sliders: ['filtrationRateMh'], modeKey: 'filterMedia' },
  UF: { sliders: ['fluxLmh'], modeKey: 'backwashMode' },
  NF: { sliders: ['pressureBar', 'recoveryPct'], modeKey: null },
  RO: { sliders: ['pressureBar', 'recoveryPct'], modeKey: null },
  DISINF: { sliders: ['cl2DoseMgL', 'contactTimeMin'], modeKey: null },
  SLUDGE: { sliders: ['capacityKgDay', 'polymerDoseKgT'], modeKey: 'equipmentType' },
};

/**
 * 5 ô gợi ý mờ trên mặt đất dành riêng cho Màn 1 (L1_DOMESTIC)
 * để người chơi mới nhìn thấy ngay nơi thả từng bể.
 */
export const LEVEL_GHOST_SLOTS = {
  L1_DOMESTIC: [
    {
      id: 'slot-1',
      step: 1,
      moduleType: 'SCR',
      labelVi: '1. Chắn rác',
      col: 1,
      row: 3,
      rotationDeg: 0,
    },
    {
      id: 'slot-2',
      step: 2,
      moduleType: 'EQ',
      labelVi: '2. Điều hòa',
      col: 3,
      row: 2,
      rotationDeg: 0,
    },
    {
      id: 'slot-3',
      step: 3,
      moduleType: 'AERO',
      labelVi: '3. Hiếu khí',
      col: 5,
      row: 5,
      rotationDeg: 0,
    },
    {
      id: 'slot-4',
      step: 4,
      moduleType: 'CLAR',
      labelVi: '4. Bể lắng',
      col: 7,
      row: 2,
      rotationDeg: 0,
    },
    {
      id: 'slot-5',
      step: 5,
      moduleType: 'DISINF',
      labelVi: '5. Khử trùng',
      col: 9,
      row: 5,
      rotationDeg: 0,
    },
  ],
};

export function getGhostSlotsForLevel(levelId) {
  return LEVEL_GHOST_SLOTS[levelId] || [];
}

/**
 * Lấy danh sách loại bể hiển thị ở Kho bể dưới đáy theo từng màn:
 * - Màn 1: 5 bể cơ bản (SCR, EQ, AERO, CLAR, DISINF) dễ hiểu cho người mới.
 * - Màn 2: mở rộng công nghệ sinh học linh hoạt (OX_DITCH, SBR, MBBR, AER_TOWER) + SLUDGE.
 * - Màn 3: mở thêm MBR, LAMELLA, UF cho xử lý Nitơ & nước trong.
 * - Màn 4–6 & Chế độ Tự do: mở đầy đủ cả 21 công nghệ (gồm Fenton, UASB, MBR, UF, NF, RO).
 */
export function getAvailableTankTypesForLevel(level) {
  if (!level) return SANDBOX_TANK_ORDER;
  if (level.order === 1 && Array.isArray(level.fixedModules) && level.fixedModules.length > 0) {
    return level.fixedModules.filter((code) => Boolean(SANDBOX_TANK_CATALOG[code]));
  }
  if (level.order === 2) {
    return [
      'SCR',
      'OIL',
      'AER_TOWER',
      'EQ',
      'AERO',
      'OX_DITCH',
      'SBR',
      'MBBR',
      'CLAR',
      'DISINF',
      'SLUDGE',
    ];
  }
  if (level.order === 3) {
    return [
      'SCR',
      'OIL',
      'AER_TOWER',
      'EQ',
      'ANOX',
      'AERO',
      'OX_DITCH',
      'SBR',
      'MBBR',
      'MBR',
      'CLAR',
      'LAMELLA',
      'UF',
      'DISINF',
      'SLUDGE',
    ];
  }
  return SANDBOX_TANK_ORDER;
}

/**
 * Kích thước chiếm ô (gridW × gridD) sau khi xoay 0° / 90° / 180° / 270°.
 */
export function normalizeRotationDeg(deg = 0) {
  const n = Math.round(Number(deg) || 0) % 360;
  return (n + 360) % 360;
}

export function getRotatedDimensions(moduleType, rotationDeg = 0) {
  const spec = SANDBOX_TANK_CATALOG[moduleType] || { gridW: 1, gridD: 1 };
  const rot = normalizeRotationDeg(rotationDeg);
  const swapped = rot === 90 || rot === 270;
  return {
    gridW: swapped ? spec.gridD : spec.gridW,
    gridD: swapped ? spec.gridW : spec.gridD,
  };
}

/**
 * Đổi tọa độ ô đơn (col, row) sang tâm thế giới (x, z).
 */
export function cellToWorld(col, row) {
  return {
    x: (col - GRID_COLS / 2 + 0.5) * CELL_SIZE,
    z: (row - GRID_ROWS / 2 + 0.5) * CELL_SIZE,
  };
}

/**
 * Đổi vùng chiếm ô (col, row, gridW, gridD) sang tâm & kích thước thế giới (x, z, width, depth).
 */
export function footprintToWorld(col, row, gridW = 1, gridD = 1) {
  return {
    x: (col + gridW / 2 - GRID_COLS / 2) * CELL_SIZE,
    z: (row + gridD / 2 - GRID_ROWS / 2) * CELL_SIZE,
    width: gridW * CELL_SIZE,
    depth: gridD * CELL_SIZE,
  };
}

/**
 * Đổi tọa độ thế giới (x, z) sang ô lưới (col, row) — có thể ngoài biên để kiểm tra hợp lệ.
 */
export function worldToCell(x, z) {
  return {
    col: Math.floor(x / CELL_SIZE + GRID_COLS / 2),
    row: Math.floor(z / CELL_SIZE + GRID_ROWS / 2),
  };
}

/**
 * Tính ô góc trên-trái (col, row) khi người chơi rê chuột/chạm tại điểm thế giới (x, z)
 * sao cho tâm bể khớp tự nhiên với con trỏ.
 */
export function worldToSnappedOrigin(x, z, gridW = 1, gridD = 1) {
  const fx = x / CELL_SIZE + GRID_COLS / 2 - gridW / 2;
  const fz = z / CELL_SIZE + GRID_ROWS / 2 - gridD / 2;
  return {
    col: Math.round(fx),
    row: Math.round(fz),
  };
}

/**
 * Liệt kê toàn bộ các ô (col, row) mà 1 vùng chiếm giữ.
 */
export function getOccupiedCells(col, row, gridW = 1, gridD = 1) {
  const cells = [];
  for (let c = col; c < col + gridW; c += 1) {
    for (let r = row; r < row + gridD; r += 1) {
      cells.push({ col: c, row: r });
    }
  }
  return cells;
}

/**
 * Kiểm tra xem vị trí (col, row, gridW, gridD) có hợp lệ để đặt bể hay không:
 * - Nằm gọn trong lưới 12 × 8
 * - Không đè lên Cổng VÀO (IN) hoặc Cửa RA SÔNG (OUT)
 * - Không đè lên chướng ngại vật cố định (Màn 6)
 * - Không chồng lấn bể khác (bỏ qua ignoreTankId nếu đang di chuyển/xoay)
 */
export function isFootprintValid(
  col,
  row,
  gridW,
  gridD,
  placedTanks = [],
  ignoreTankId = null,
  levelId = null
) {
  if (col < 0 || row < 0 || col + gridW > GRID_COLS || row + gridD > GRID_ROWS) {
    return false;
  }

  const occupied = new Set(PORTAL_CELL_SET);
  if (levelId) {
    getObstacleCellSet(levelId).forEach((key) => occupied.add(key));
  }

  for (const t of placedTanks) {
    if (!t || (ignoreTankId && t.id === ignoreTankId)) continue;
    const dims = getRotatedDimensions(t.moduleType, t.rotationDeg);
    for (let c = t.col; c < t.col + dims.gridW; c += 1) {
      for (let r = t.row; r < t.row + dims.gridD; r += 1) {
        occupied.add(`${c},${r}`);
      }
    }
  }

  for (let c = col; c < col + gridW; c += 1) {
    for (let r = row; r < row + gridD; r += 1) {
      if (occupied.has(`${c},${r}`)) return false;
    }
  }
  return true;
}

/**
 * Tìm vị trí gần nhất hợp lệ khi người chơi bấm Xoay 90° ở sát mép hoặc sát bể khác.
 */
export function findRotationPosition(tank, nextRotationDeg, placedTanks = [], levelId = null) {
  const dims = getRotatedDimensions(tank.moduleType, nextRotationDeg);
  const offsets = [
    [0, 0],
    [-1, 0],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [dc, dr] of offsets) {
    const nc = tank.col + dc;
    const nr = tank.row + dr;
    if (isFootprintValid(nc, nr, dims.gridW, dims.gridD, placedTanks, tank.id, levelId)) {
      return { col: nc, row: nr };
    }
  }
  return null;
}

/**
 * Tọa độ thế giới của đầu nối trên Cổng VÀO (IN) và Cửa RA SÔNG (OUT).
 */
export function getPortalPortWorldPosition(portalId) {
  if (portalId === 'IN') {
    const fp = footprintToWorld(
      FIXED_PORTALS.IN.col,
      FIXED_PORTALS.IN.row,
      FIXED_PORTALS.IN.gridW,
      FIXED_PORTALS.IN.gridD
    );
    return {
      x: fp.x + fp.width * 0.5 + 0.22,
      y: 0.52,
      z: fp.z,
      dirX: 1,
      dirZ: 0,
    };
  }
  const fp = footprintToWorld(
    FIXED_PORTALS.OUT.col,
    FIXED_PORTALS.OUT.row,
    FIXED_PORTALS.OUT.gridW,
    FIXED_PORTALS.OUT.gridD
  );
  return {
    x: fp.x - fp.width * 0.5 - 0.22,
    y: 0.52,
    z: fp.z,
    dirX: -1,
    dirZ: 0,
  };
}

/**
 * Tọa độ thế giới của các cổng nối (inlet xanh dương, outlet xanh lá, sludgeOut / sludgeIn nâu) của một bể.
 */
export function getTankPortWorldPositions(tank) {
  const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
  const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
  const spec = SANDBOX_TANK_CATALOG[tank.moduleType] || { gridW: 1, gridD: 1, heightM: 1.2 };
  const fullW = spec.gridW * CELL_SIZE - 0.32;
  const fullD = spec.gridD * CELL_SIZE - 0.32;
  const halfLocalX = fullW * 0.5 + 0.26;
  const halfLocalZ = fullD * 0.5 + 0.26;

  // Chú ý: Three.js rotation.y = theta xoay (x, z) -> (x*cos + z*sin, -x*sin + z*cos)
  const theta = (-normalizeRotationDeg(tank.rotationDeg) * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const localToWorld = (lx, lz) => ({
    x: fp.x + lx * cos + lz * sin,
    z: fp.z - lx * sin + lz * cos,
  });
  const dirToWorld = (dx, dz) => ({
    dirX: dx * cos + dz * sin,
    dirZ: -dx * sin + dz * cos,
  });

  const portY = Math.min(0.66, spec.heightM * 0.46);
  const inPt = localToWorld(-halfLocalX, 0);
  const inDir = dirToWorld(-1, 0);
  const outPt = localToWorld(halfLocalX, 0);
  const outDir = dirToWorld(1, 0);
  const sludgeOutPt = localToWorld(0, halfLocalZ);
  const sludgeOutDir = dirToWorld(0, 1);
  const sludgeInPt = localToWorld(-halfLocalX, 0);
  const sludgeInDir = dirToWorld(-1, 0);
  const utilityTopPt = localToWorld(0, -halfLocalZ);
  const utilityTopDir = dirToWorld(0, -1);
  const rasOutPt = localToWorld(-halfLocalX * 0.45, -halfLocalZ);
  const rasOutDir = dirToWorld(0, -1);
  const rasInPt = localToWorld(halfLocalX * 0.45, -halfLocalZ);
  const rasInDir = dirToWorld(0, -1);

  return {
    inlet: {
      x: inPt.x,
      y: portY,
      z: inPt.z,
      ...inDir,
    },
    outlet: {
      x: outPt.x,
      y: portY,
      z: outPt.z,
      ...outDir,
    },
    sludgeOut: SLUDGE_SOURCE_TYPES.has(tank.moduleType)
      ? {
          x: sludgeOutPt.x,
          y: Math.min(0.45, portY),
          z: sludgeOutPt.z,
          ...sludgeOutDir,
        }
      : null,
    sludgeIn:
      tank.moduleType === 'SLUDGE'
        ? {
            x: sludgeInPt.x,
            y: Math.min(0.5, portY),
            z: sludgeInPt.z,
            ...sludgeInDir,
          }
        : null,
    airIn: AIR_TARGET_TYPES.has(tank.moduleType)
      ? {
          x: utilityTopPt.x,
          y: 1.25,
          z: utilityTopPt.z,
          ...utilityTopDir,
        }
      : null,
    chemIn: CHEM_TARGET_TYPES.has(tank.moduleType)
      ? {
          x: utilityTopPt.x,
          y: 0.88,
          z: utilityTopPt.z,
          ...utilityTopDir,
        }
      : null,
    rasOut:
      tank.moduleType === 'AERO' || tank.moduleType === 'MBBR' || tank.moduleType === 'MBR'
        ? {
            x: rasOutPt.x,
            y: 0.46,
            z: rasOutPt.z,
            ...rasOutDir,
          }
        : null,
    rasIn:
      tank.moduleType === 'ANOX'
        ? {
            x: rasInPt.x,
            y: 0.46,
            z: rasInPt.z,
            ...rasInDir,
          }
        : null,
  };
}

const MECH_CHEAP_TYPES = new Set(['SCR', 'OIL', 'AER_TOWER', 'FILTER', 'UF', 'NF', 'RO', 'SLUDGE']);

function roundToStep(val, step, minVal, maxVal) {
  const stepped = Math.round(val / step) * step;
  const clamped = Math.max(minVal, Math.min(maxVal, stepped));
  return step < 1 ? Number(clamped.toFixed(step < 0.1 ? 2 : 1)) : Math.round(clamped);
}

/**
 * Thông số thiết kế KHỞI ĐIỂM khi thả bể xuống sân:
 * - Màn 1 (Người mới): ~75% mức chuẩn + vật liệu hợp lý, chỉ cần nối đủ ống & chỉnh nhẹ 1–2 thanh trượt là thắng 3★.
 * - Màn 2–6 (Thử thách thật): NON TẢI (~50–60%) + vật liệu rẻ nhất (BTCT / CT3_SON) + chế độ Thủ công.
 *   Nếu không tính toán chỉnh kích thước, liều hóa chất/khí và nâng vật liệu -> CHẮC CHẮN RỚT QCVN & NỔ BỂ!
 */
export function getDefaultParamsForSandboxTank(moduleType, level) {
  const spec = MODULE_SPECS[moduleType];
  const baseDefault = spec ? { ...spec.defaultParams } : {};
  const refList = level ? REFERENCE_DESIGNS[level.id] || [] : [];
  const matchedRef = refList.find((item) => item.moduleType === moduleType)?.params || baseDefault;

  // Màn 1: giữ dễ hiểu & gần đạt (~75–85% chuẩn) để giữ chân người mới
  if (!level || level.order <= 1) {
    switch (moduleType) {
      case 'SCR':
        return { gapMm: 14, channelWidthM: 0.3, operationMode: 'manual', materialId: 'SUS304' };
      case 'EQ':
        return { hrtHours: 5.0, mixingType: 'submersible_mixer', materialId: 'BTCT' };
      case 'AERO':
        return { volumeM3: 55, mlssMgL: 3000, airSupplyFactor: 95, materialId: 'BTCT' };
      case 'CLAR':
        return { surfaceAreaM2: 12, operationMode: 'manual_hopper', materialId: 'BTCT' };
      case 'DISINF':
        return { contactTimeMin: 25, cl2DoseMgL: 3.5, materialId: 'BTCT' };
      default:
        return { ...matchedRef };
    }
  }

  // Màn 2–6: Non tải (~50–60%) + Vật liệu rẻ nhất + Thủ công
  const cheapMat = MECH_CHEAP_TYPES.has(moduleType) ? 'CT3_SON' : 'BTCT';

  switch (moduleType) {
    case 'SCR':
      return {
        gapMm: 26,
        channelWidthM: roundToStep((matchedRef.channelWidthM || 0.6) * 0.65, 0.05, 0.2, 1.5),
        operationMode: 'manual',
        materialId: cheapMat,
      };
    case 'OIL':
      return {
        hrtMin: 14,
        operationMode: 'manual',
        materialId: cheapMat,
      };
    case 'AER_TOWER':
      return {
        towerHeightM: 3.5,
        airToWaterRatio: 30,
        fanMode: 'top_blower',
        materialId: cheapMat,
      };
    case 'EQ':
      return {
        hrtHours: 3.0,
        mixingType: 'submersible_mixer',
        materialId: cheapMat,
      };
    case 'PHYS':
      return {
        pacDoseMgL: 40,
        neutralizeMode: 'none',
        hrtMin: 20,
        materialId: cheapMat,
      };
    case 'FENTON':
      return {
        hrtMin: 35,
        h2o2DoseMgL: 70,
        phTarget: 4.5,
        materialId: cheapMat,
      };
    case 'UASB':
      return {
        volumeM3: roundToStep((matchedRef.volumeM3 || 400) * 0.52, 25, 80, 2000),
        hasFlare: false,
        materialId: cheapMat,
      };
    case 'ANOX':
      return {
        hrtHours: 2.0,
        irRatioPct: 75,
        materialId: cheapMat,
      };
    case 'AERO':
      return {
        volumeM3: roundToStep((matchedRef.volumeM3 || 240) * 0.52, 10, 30, 2500),
        mlssMgL: 2200,
        airSupplyFactor: 65,
        materialId: cheapMat,
      };
    case 'OX_DITCH':
      return {
        volumeM3: roundToStep((matchedRef.volumeM3 || 300) * 0.65, 20, 80, 3200),
        rotorPowerFactor: 95,
        materialId: cheapMat,
      };
    case 'SBR':
      return {
        volumeM3: roundToStep((matchedRef.volumeM3 || 240) * 0.65, 15, 60, 2500),
        airSupplyFactor: 95,
        cycleHours: 6,
        materialId: cheapMat,
      };
    case 'MBBR':
      return {
        volumeM3: roundToStep((matchedRef.volumeM3 || 140) * 0.65, 10, 40, 1500),
        mediaFillPct: 40,
        airSupplyFactor: 95,
        materialId: cheapMat,
      };
    case 'MBR':
      return {
        volumeM3: roundToStep((matchedRef.volumeM3 || 140) * 0.7, 10, 40, 1600),
        fluxLmh: 18,
        airSupplyFactor: 110,
        materialId: cheapMat,
      };
    case 'CLAR':
      return {
        surfaceAreaM2: roundToStep((matchedRef.surfaceAreaM2 || 28) * 0.52, 2, 8, 220),
        operationMode: 'manual_hopper',
        materialId: cheapMat,
      };
    case 'LAMELLA':
      return {
        surfaceAreaM2: roundToStep((matchedRef.surfaceAreaM2 || 20) * 0.55, 2, 6, 120),
        plateAngleDeg: 47,
        materialId: cheapMat,
      };
    case 'FILTER':
      return {
        filterMedia: 'sand_only',
        filtrationRateMh: 13,
        materialId: cheapMat,
      };
    case 'UF':
      return {
        fluxLmh: 55,
        backwashMode: 'auto_cip',
        materialId: cheapMat,
      };
    case 'NF':
      return {
        pressureBar: 8,
        recoveryPct: 78,
        materialId: cheapMat,
      };
    case 'RO':
      return {
        pressureBar: 16,
        recoveryPct: 80,
        materialId: cheapMat,
      };
    case 'DISINF':
      return {
        contactTimeMin: 15,
        cl2DoseMgL: 2.0,
        materialId: cheapMat,
      };
    case 'SLUDGE':
      return {
        equipmentType: 'drying_bed',
        capacityKgDay: roundToStep((matchedRef.capacityKgDay || 450) * 0.45, 25, 75, 2500),
        polymerDoseKgT: 2.5,
        materialId: cheapMat,
      };
    default:
      return { ...baseDefault, materialId: cheapMat };
  }
}

/**
 * Lấy thông số chuẩn 3★ của 1 bể (CHỈ dùng cho kiểm thử tự động — không dùng làm nút ăn gian trên UI).
 */
export function getReferenceParamsForSandboxTank(moduleType, level) {
  const refList = level ? REFERENCE_DESIGNS[level.id] || [] : [];
  const matchedRef = refList.find((item) => item.moduleType === moduleType);
  if (matchedRef && matchedRef.params) {
    return { ...matchedRef.params };
  }
  if (moduleType === 'SLUDGE' && level?.id === 'L2_FOOD') {
    return { equipmentType: 'screw_press', capacityKgDay: 150, polymerDoseKgT: 5, materialId: 'SUS304' };
  }
  if (moduleType === 'SLUDGE' && level?.id === 'L3_SEAFOOD') {
    return { equipmentType: 'screw_press', capacityKgDay: 250, polymerDoseKgT: 5, materialId: 'SUS316' };
  }
  const spec = MODULE_SPECS[moduleType];
  return spec ? { ...spec.defaultParams } : {};
}

/**
 * Đánh giá đơn lẻ 1 bể trực tiếp từ lõi designEngine (validateModuleDesign)
 * để tính chính xác Vốn xây (capexVnd), Diện tích đất (footprintM2) và đèn trạng thái ngay khi chỉnh bể.
 */
export function evaluateSingleModule(moduleType, rawParams, levelConfig) {
  if (!levelConfig || !MODULE_SPECS[moduleType]) {
    return {
      capexVnd: 0,
      footprintM2: 0,
      annualOpexVnd: 0,
      opexPerYearVnd: 0,
      corrosionCostPerYear: 0,
      tco3YearsVnd: 0,
      tco3YearVnd: 0,
      status: 'ok',
      canProceed: true,
    };
  }
  const initialStream = createInitialStream(levelConfig);
  const params =
    rawParams && Object.keys(rawParams).length > 0
      ? rawParams
      : getDefaultParamsForSandboxTank(moduleType, levelConfig);
  const res = validateModuleDesign(moduleType, params, initialStream, levelConfig);
  const baseCapexApprox =
    (res.capexVnd || 0) / Math.max(0.1, res.materialEval?.capexMultiplier || 1);
  const downtimeVnd = Math.round(
    baseCapexApprox * (res.materialEval?.corrosionDowntimeRate || 0)
  );
  const corrosionCostPerYear = Math.round(
    (res.annualMaterialMaintVnd || 0) + downtimeVnd
  );
  return {
    ...res,
    opexPerYearVnd: res.annualOpexVnd || 0,
    corrosionCostPerYear,
    tco3YearVnd: res.tco3YearsVnd || 0,
  };
}

/**
 * Bố trí mặt bằng chuẩn (CHỈ phục vụ bộ kiểm thử tự động `verifySandboxGraph.mjs`,
 * KHÔNG còn nút Mẫu nhanh trên giao diện người chơi!).
 */
export const SAMPLE_SLOT_PLANS = {
  L1_DOMESTIC: [
    { moduleType: 'SCR', col: 1, row: 3, rotationDeg: 0 },
    { moduleType: 'EQ', col: 3, row: 2, rotationDeg: 0 },
    { moduleType: 'AERO', col: 5, row: 5, rotationDeg: 0 },
    { moduleType: 'CLAR', col: 7, row: 2, rotationDeg: 0 },
    { moduleType: 'DISINF', col: 9, row: 5, rotationDeg: 0 },
  ],
  L2_FOOD: [
    { moduleType: 'SCR', col: 1, row: 3, rotationDeg: 0 },
    { moduleType: 'OIL', col: 2, row: 1, rotationDeg: 0 },
    { moduleType: 'EQ', col: 4, row: 1, rotationDeg: 0 },
    { moduleType: 'AERO', col: 4, row: 4, rotationDeg: 0 },
    { moduleType: 'CLAR', col: 7, row: 2, rotationDeg: 0 },
    { moduleType: 'DISINF', col: 9, row: 5, rotationDeg: 0 },
    { moduleType: 'SLUDGE', col: 6, row: 6, rotationDeg: 0 },
  ],
  L3_SEAFOOD: [
    { moduleType: 'SCR', col: 1, row: 3, rotationDeg: 0 },
    { moduleType: 'OIL', col: 2, row: 1, rotationDeg: 0 },
    { moduleType: 'EQ', col: 4, row: 1, rotationDeg: 0 },
    { moduleType: 'ANOX', col: 2, row: 5, rotationDeg: 0 },
    { moduleType: 'AERO', col: 5, row: 4, rotationDeg: 0 },
    { moduleType: 'CLAR', col: 7, row: 1, rotationDeg: 0 },
    { moduleType: 'DISINF', col: 9, row: 4, rotationDeg: 0 },
    { moduleType: 'SLUDGE', col: 6, row: 6, rotationDeg: 0 },
  ],
  L4_TEXTILE: [
    { moduleType: 'SCR', col: 1, row: 3, rotationDeg: 0 },
    { moduleType: 'EQ', col: 2, row: 0, rotationDeg: 0 },
    { moduleType: 'PHYS', col: 5, row: 0, rotationDeg: 0 },
    { moduleType: 'FENTON', col: 5, row: 2, rotationDeg: 0 },
    { moduleType: 'ANOX', col: 8, row: 0, rotationDeg: 0 },
    { moduleType: 'AERO', col: 3, row: 4, rotationDeg: 0 },
    { moduleType: 'LAMELLA', col: 7, row: 3, rotationDeg: 0 },
    { moduleType: 'FILTER', col: 9, row: 2, rotationDeg: 0 },
    { moduleType: 'DISINF', col: 9, row: 5, rotationDeg: 0 },
    { moduleType: 'SLUDGE', col: 5, row: 6, rotationDeg: 0 },
  ],
  L5_BREWERY: [
    { moduleType: 'SCR', col: 1, row: 3, rotationDeg: 0 },
    { moduleType: 'EQ', col: 2, row: 0, rotationDeg: 0 },
    { moduleType: 'PHYS', col: 5, row: 0, rotationDeg: 0 },
    { moduleType: 'UASB', col: 8, row: 0, rotationDeg: 0 },
    { moduleType: 'ANOX', col: 1, row: 6, rotationDeg: 0 },
    { moduleType: 'AERO', col: 4, row: 3, rotationDeg: 0 },
    { moduleType: 'LAMELLA', col: 7, row: 3, rotationDeg: 0 },
    { moduleType: 'FILTER', col: 10, row: 2, rotationDeg: 0 },
    { moduleType: 'DISINF', col: 9, row: 5, rotationDeg: 0 },
    { moduleType: 'SLUDGE', col: 5, row: 6, rotationDeg: 0 },
  ],
  L6_INDUSTRIAL: [
    { moduleType: 'SCR', col: 1, row: 3, rotationDeg: 0 },
    { moduleType: 'OIL', col: 1, row: 1, rotationDeg: 0 },
    { moduleType: 'EQ', col: 3, row: 0, rotationDeg: 0 },
    { moduleType: 'PHYS', col: 6, row: 0, rotationDeg: 0 },
    { moduleType: 'ANOX', col: 9, row: 0, rotationDeg: 0 },
    { moduleType: 'AERO', col: 4, row: 3, rotationDeg: 0 },
    { moduleType: 'LAMELLA', col: 7, row: 3, rotationDeg: 0 },
    { moduleType: 'FILTER', col: 10, row: 2, rotationDeg: 0 },
    { moduleType: 'DISINF', col: 9, row: 5, rotationDeg: 0 },
    { moduleType: 'SLUDGE', col: 5, row: 6, rotationDeg: 0 },
  ],
};

export function buildSampleLayoutForLevel(level, { useDefaultStarterParams = false } = {}) {
  if (!level) return [];
  const plan = SAMPLE_SLOT_PLANS[level.id] || SAMPLE_SLOT_PLANS.L1_DOMESTIC;
  const placed = [];
  const now = Date.now();

  plan.forEach((slot, idx) => {
    const dims = getRotatedDimensions(slot.moduleType, slot.rotationDeg);
    if (isFootprintValid(slot.col, slot.row, dims.gridW, dims.gridD, placed, null, level.id)) {
      placed.push({
        id: `tank-${level.id}-${slot.moduleType}-${now}-${idx}`,
        moduleType: slot.moduleType,
        col: slot.col,
        row: slot.row,
        rotationDeg: slot.rotationDeg,
        params: useDefaultStarterParams
          ? getDefaultParamsForSandboxTank(slot.moduleType, level)
          : getReferenceParamsForSandboxTank(slot.moduleType, level),
        placedAt: now + idx * 55,
      });
    }
  });

  return placed;
}
