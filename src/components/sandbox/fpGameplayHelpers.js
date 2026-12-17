/**
 * WWTP Design 3D — Lõi Gameplay Góc nhìn Thứ 1 (v10.0)
 *  - Pha 1: Hướng dẫn thiết kế từng bể theo vị trí đánh dấu + đi lấy ống thực tế tại Nhà Thổi khí / Hóa chất / Bể
 *  - Pha 2: Vận hành dài hơi 54 giây (3 ca: Khởi động -> Giờ cao điểm -> Sốc tải/Ăn mòn)
 *           + Sự cố phân cấp Nhẹ (3s, 50tr) / Trung bình (6s, 125tr) / Nặng (10s, 240tr)
 *           + Giữ nút sửa (Hold-to-Repair) ở khoảng cách < 4.5m
 */
import {
  AIR_TARGET_TYPES,
  CHEM_TARGET_TYPES,
  FIXED_PORTALS,
  FIXED_UTILITIES,
  footprintToWorld,
  getRotatedDimensions,
  SAMPLE_SLOT_PLANS,
  SANDBOX_TANK_CATALOG,
  SLUDGE_SOURCE_TYPES,
} from '../../sandbox/gridConfig.js';
import { canAddPipe } from '../../sandbox/pipeGraph.js';
import { getModuleNameVi, shortenAlertVi } from '../../utils/viLabels.js';

export const OPERATION_DURATION_SEC = 54;
export const SHIFT_MARKS = [
  { id: 1, start: 0, end: 18, labelVi: '🌊 Ca 1: Khởi động & Ổn định' },
  { id: 2, start: 18, end: 36, labelVi: '⚡ Ca 2: Giờ cao điểm (+40% tải)' },
  { id: 3, start: 36, end: 54, labelVi: '🚨 Ca 3: Sốc tải & Ăn mòn dài hạn' },
];

export const PIPE_KIND_META = {
  water: { labelVi: 'Ống Nước thải', shortVi: 'ống nước', emoji: '💧', colorHex: '#0ea5e9' },
  air: { labelVi: 'Ống Khí nén', shortVi: 'ống khí', emoji: '💨', colorHex: '#38bdf8' },
  chemical: { labelVi: 'Ống Hóa chất', shortVi: 'ống hóa chất', emoji: '🧪', colorHex: '#facc15' },
  sludge: { labelVi: 'Ống Bùn / Tuần hoàn', shortVi: 'ống bùn', emoji: '🟤', colorHex: '#d97706' },
};

/**
 * Tạo danh sách vị trí bể hướng dẫn chuẩn cho cả 6 màn (không trùng chướng ngại vật).
 */
export function getBlueprintSlotsForLevel(level) {
  const levelId = level?.id || 'L1_DOMESTIC';
  const rawPlan = SAMPLE_SLOT_PLANS[levelId] || SAMPLE_SLOT_PLANS.L1_DOMESTIC;
  return rawPlan.map((slot, idx) => {
    const dims = getRotatedDimensions(slot.moduleType, slot.rotationDeg);
    const fp = footprintToWorld(slot.col, slot.row, dims.gridW, dims.gridD);
    const shortName = SANDBOX_TANK_CATALOG[slot.moduleType]?.shortNameVi || getModuleNameVi(slot.moduleType, true);
    return {
      id: `bp-${levelId}-${idx + 1}`,
      step: idx + 1,
      moduleType: slot.moduleType,
      shortNameVi: shortName,
      labelVi: `${idx + 1}. ${shortName}`,
      col: slot.col,
      row: slot.row,
      rotationDeg: slot.rotationDeg || 0,
      worldX: fp.x,
      worldZ: fp.z,
      width: fp.width,
      depth: fp.depth,
    };
  });
}

function getTankWorldCenter(tank, tankBoundsMap) {
  if (!tank) return { x: 0, z: 0, hw: 1.0, hd: 1.0 };
  const live = tankBoundsMap?.get?.(tank.id);
  if (live) return { x: live.cx, z: live.cz, hw: live.halfW, hd: live.halfD };
  const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
  const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
  return { x: fp.x, z: fp.z, hw: fp.width * 0.44, hd: fp.depth * 0.44 };
}

function getNodeWorldPosition(nodeId, placedTanks, tankBoundsMap) {
  if (nodeId === 'IN') {
    const p = FIXED_PORTALS.IN;
    const fp = footprintToWorld(p.col, p.row, p.gridW, p.gridD);
    return { x: fp.x, z: fp.z, hw: fp.width * 0.5, hd: fp.depth * 0.5, labelVi: 'Cổng VÀO' };
  }
  if (nodeId === 'OUT') {
    const p = FIXED_PORTALS.OUT;
    const fp = footprintToWorld(p.col, p.row, p.gridW, p.gridD);
    return { x: fp.x, z: fp.z, hw: fp.width * 0.5, hd: fp.depth * 0.5, labelVi: 'Cửa RA SÔNG' };
  }
  if (nodeId === 'BLOWER') {
    const u = FIXED_UTILITIES.BLOWER;
    return { x: u.worldX, z: u.worldZ + 0.6, hw: u.width * 0.5, hd: u.depth * 0.5, labelVi: 'Nhà Thổi khí' };
  }
  if (nodeId === 'CHEM') {
    const u = FIXED_UTILITIES.CHEM;
    return { x: u.worldX, z: u.worldZ + 0.6, hw: u.width * 0.5, hd: u.depth * 0.5, labelVi: 'Nhà Hóa chất' };
  }
  const tk = placedTanks.find((t) => t.id === nodeId);
  if (!tk) return null;
  const c = getTankWorldCenter(tk, tankBoundsMap);
  return {
    ...c,
    labelVi: SANDBOX_TANK_CATALOG[tk.moduleType]?.shortNameVi || getModuleNameVi(tk.moduleType, true),
  };
}

function edgeDistToBox(px, pz, cx, cz, hw, hd) {
  const dx = Math.max(0, Math.abs(px - cx) - hw);
  const dz = Math.max(0, Math.abs(pz - cz) - hd);
  return Math.hypot(dx, dz);
}

/**
 * Tìm danh sách các đoạn ống còn thiếu theo trình tự công nghệ chuẩn của các bể đã xây.
 */
export function computeMissingRequiredPipes(blueprintSlots = [], placedTanks = [], pipes = []) {
  // Sắp xếp các bể đã đặt theo thứ tự blueprintSlots (bể nào đặt ngoài slot thì xếp cuối)
  const slotOrderMap = new Map();
  blueprintSlots.forEach((sl, idx) => slotOrderMap.set(`${sl.col},${sl.row}`, idx));
  const orderedTanks = [...placedTanks].sort((a, b) => {
    const ia = slotOrderMap.get(`${a.col},${a.row}`) ?? 999;
    const ib = slotOrderMap.get(`${b.col},${b.row}`) ?? 999;
    return ia - ib;
  });

  const waterTanks = orderedTanks.filter((t) => t.moduleType !== 'SLUDGE');
  const sludgeTank = orderedTanks.find((t) => t.moduleType === 'SLUDGE');
  const required = [];

  // 1) Tuyến ống nước thải chính: IN -> từng bể -> OUT
  if (waterTanks.length > 0) {
    let prevId = 'IN';
    waterTanks.forEach((tk) => {
      required.push({ kind: 'water', fromId: prevId, toId: tk.id });
      prevId = tk.id;
    });
    required.push({ kind: 'water', fromId: prevId, toId: 'OUT' });
  }

  // 2) Ống Khí nén từ Nhà Thổi khí (BLOWER)
  waterTanks.forEach((tk) => {
    const needsAir =
      ['AERO', 'SBR', 'MBBR', 'MBR'].includes(tk.moduleType) ||
      (tk.moduleType === 'EQ' && tk.params?.mixingType === 'air') ||
      (tk.moduleType === 'AER_TOWER' && tk.params?.fanMode === 'air_pipe');
    if (needsAir) {
      required.push({ kind: 'air', fromId: 'BLOWER', toId: tk.id });
    }
  });

  // 3) Ống Hóa chất từ Nhà Hóa chất (CHEM)
  waterTanks.forEach((tk) => {
    if (tk.moduleType === 'PHYS' || tk.moduleType === 'FENTON' || tk.moduleType === 'DISINF') {
      required.push({ kind: 'chemical', fromId: 'CHEM', toId: tk.id });
    }
  });

  // 4) Ống Bùn -> SLUDGE & Ống tuần hoàn nội bộ AERO/MBBR/MBR -> ANOX
  if (sludgeTank) {
    const src =
      waterTanks.find((t) => t.moduleType === 'CLAR' || t.moduleType === 'LAMELLA') ||
      waterTanks.find((t) => SLUDGE_SOURCE_TYPES.has(t.moduleType));
    if (src) {
      required.push({ kind: 'sludge', fromId: src.id, toId: sludgeTank.id, isRecycle: false });
    }
  }
  const anoxTank = waterTanks.find((t) => t.moduleType === 'ANOX');
  const bioTank = waterTanks.find((t) => ['AERO', 'MBBR', 'MBR'].includes(t.moduleType));
  if (anoxTank && bioTank) {
    required.push({ kind: 'sludge', fromId: bioTank.id, toId: anoxTank.id, isRecycle: true });
  }

  const missing = required.filter((req) => {
    return !pipes.some((p) => {
      if (!p || p.kind !== req.kind) return false;
      if (req.kind === 'water') {
        // Nếu từ fromId đã nối nước sang một bể khác hoặc tới toId đã nối nước thì kiểm tra chính xác cặp
        return p.fromId === req.fromId && p.toId === req.toId;
      }
      return p.fromId === req.fromId && p.toId === req.toId;
    });
  });

  return { required, missing };
}

/**
 * Xác định mục tiêu hiện tại của Pha 1 (để hiển thị thanh nhiệm vụ góc trên trái + Beacon 3D + chấm vàng Minimap).
 */
export function computePhase1Objective({
  blueprintSlots = [],
  placedTanks = [],
  pipes = [],
  pipeTrace = null,
  carriedPipe = null,
  tankBoundsMap = null,
}) {
  const totalSlots = blueprintSlots.length;
  const builtSlotKeys = new Set(placedTanks.map((t) => `${t.col},${t.row}`));
  const builtCount = blueprintSlots.filter((sl) => builtSlotKeys.has(`${sl.col},${sl.row}`)).length;
  const nextUnbuiltSlot = blueprintSlots.find((sl) => !builtSlotKeys.has(`${sl.col},${sl.row}`)) || null;

  // Nếu đang cầm ống trên tay -> luôn ưu tiên chỉ đường tới bể đích để lắp ống!
  if (carriedPipe) {
    const { required, missing } = computeMissingRequiredPipes(blueprintSlots, placedTanks, pipes);
    void required;
    const matchedReq = missing.find(
      (m) => m.fromId === carriedPipe.fromId && m.kind === carriedPipe.kind
    );
    let targetNodeId = matchedReq?.toId || null;

    if (!targetNodeId) {
      // Tìm nút hợp lệ đầu tiên có thể lắp ống đang cầm
      const candidateIds = ['OUT', ...placedTanks.map((t) => t.id)];
      for (const cid of candidateIds) {
        if (cid === carriedPipe.fromId) continue;
        const chk = canAddPipe(placedTanks, pipes, carriedPipe.fromId, cid, carriedPipe.kind);
        if (chk.ok && chk.kind === carriedPipe.kind) {
          targetNodeId = cid;
          break;
        }
      }
    }

    const meta = PIPE_KIND_META[carriedPipe.kind] || PIPE_KIND_META.water;
    const dstInfo = targetNodeId ? getNodeWorldPosition(targetNodeId, placedTanks, tankBoundsMap) : null;
    return {
      stage: 'install_pipe',
      badgeVi: `${meta.emoji} Đang cầm ${meta.shortVi}`,
      stepTextVi: dstInfo
        ? `Đi tới ${dstInfo.labelVi} bấm Lắp ${meta.shortVi} (E)`
        : `Đi tới bể thích hợp để lắp ${meta.shortVi} (E)`,
      beacon: dstInfo
        ? {
            x: dstInfo.x,
            z: dstInfo.z,
            width: Math.max(2.0, dstInfo.hw * 2),
            depth: Math.max(2.0, dstInfo.hd * 2),
            colorHex: meta.colorHex,
            showHoloBox: false,
          }
        : null,
      readyToOperate: false,
    };
  }

  // Bước A: Hướng dẫn đi thiết kế từng bể một theo vị trí đánh dấu
  if (nextUnbuiltSlot) {
    return {
      stage: 'build_tank',
      badgeVi: `Bước ${builtCount + 1}/${totalSlots} • Thiết kế bể`,
      stepTextVi: `Đi tới vị trí ${nextUnbuiltSlot.shortNameVi} để thiết kế`,
      nextSlot: nextUnbuiltSlot,
      beacon: {
        x: nextUnbuiltSlot.worldX,
        z: nextUnbuiltSlot.worldZ,
        width: nextUnbuiltSlot.width,
        depth: nextUnbuiltSlot.depth,
        colorHex: '#facc15',
        showHoloBox: true,
      },
      readyToOperate: false,
    };
  }

  // Bước B: Đã xây đủ bể -> Hướng dẫn đi lấy ống thực tế tại Nhà Thổi khí / Nhà Hóa chất / Cổng VÀO / Bể
  const { required, missing } = computeMissingRequiredPipes(blueprintSlots, placedTanks, pipes);
  const donePipes = Math.max(0, required.length - missing.length);

  // Nếu người chơi tự nối theo thứ tự riêng nhưng đã thông mạch & đủ ống phụ trợ thì sẵn sàng luôn!
  const missingUtilPipes = missing.filter((m) => m.kind !== 'water');
  const nextPipe = !pipeTrace?.isComplete
    ? missing.find((m) => m.kind === 'water') || missing[0]
    : missingUtilPipes[0] || null;

  if (nextPipe) {
    const meta = PIPE_KIND_META[nextPipe.kind] || PIPE_KIND_META.water;
    const srcInfo = getNodeWorldPosition(nextPipe.fromId, placedTanks, tankBoundsMap);
    const dstInfo = getNodeWorldPosition(nextPipe.toId, placedTanks, tankBoundsMap);
    return {
      stage: 'pickup_pipe',
      badgeVi: `Nối ống ${donePipes}/${required.length}`,
      stepTextVi: `Đi tới ${srcInfo?.labelVi || 'điểm cấp'} lấy ${meta.shortVi} → lắp vào ${dstInfo?.labelVi || 'bể đích'}`,
      nextPipe,
      beacon: srcInfo
        ? {
            x: srcInfo.x,
            z: srcInfo.z,
            width: Math.max(2.2, srcInfo.hw * 2),
            depth: Math.max(2.2, srcInfo.hd * 2),
            colorHex: meta.colorHex,
            showHoloBox: false,
          }
        : null,
      readyToOperate: Boolean(pipeTrace?.isComplete),
    };
  }

  return {
    stage: 'ready',
    badgeVi: '✅ Hoàn tất xây lắp',
    stepTextVi: 'Đủ bể & đường ống! Bấm 🌊 Bắt đầu Vận hành (hoặc chỉnh thêm bể)',
    beacon: null,
    readyToOperate: Boolean(pipeTrace?.isComplete),
  };
}

/**
 * Tìm hành động tương tác gần nhất (< 4.0–4.5m) trước mặt kỹ sư trong Góc nhìn Thứ 1.
 */
export function computeProximityAction({
  playerPose,
  tankBoundsMap,
  blueprintSlots = [],
  placedTanks = [],
  pipes = [],
  carriedPipe = null,
  simState = null,
  phase1Objective = null,
}) {
  if (!playerPose || !Number.isFinite(playerPose.x) || !Number.isFinite(playerPose.z)) {
    return null;
  }
  const px = playerPose.x;
  const pz = playerPose.z;

  // ================= PHA 2: CHẠY TỚI BỂ SỰ CỐ ĐÈ NÚT SỬA (< 4.5m) =================
  if (simState?.active && !simState.done) {
    const activeIncidents = (simState.incidents || []).filter((inc) => inc.status === 'active');
    let best = null;
    for (const inc of activeIncidents) {
      const tk = placedTanks.find((t) => t.id === inc.tankId);
      if (!tk) continue;
      const c = getTankWorldCenter(tk, tankBoundsMap);
      const dist = edgeDistToBox(px, pz, c.x, c.z, c.hw, c.hd);
      if (dist <= 4.5 && (!best || dist < best.distM)) {
        best = {
          type: 'repair',
          incident: inc,
          tank: tk,
          distM: dist,
          holdSec: inc.holdSec,
          costVnd: inc.repairCostVnd,
          labelVi: `🔧 Giữ để sửa (${inc.holdSec}s)`,
          subLabelVi: `${inc.titleVi} • Phí ${Math.round(inc.repairCostVnd / 1e6)} tr`,
        };
      }
    }
    return best;
  }

  // ================= PHA 1: THIẾT KẾ BỂ & LẤY / LẮP ỐNG THỰC TẾ =================
  // 1) Nếu đang cầm ống -> tìm đích hợp lệ gần nhất (< 4.4m) để lắp ống!
  if (carriedPipe) {
    const meta = PIPE_KIND_META[carriedPipe.kind] || PIPE_KIND_META.water;
    const candidateIds = ['OUT', ...placedTanks.map((t) => t.id)];
    let bestInstall = null;

    for (const cid of candidateIds) {
      if (cid === carriedPipe.fromId) continue;
      const chk = canAddPipe(placedTanks, pipes, carriedPipe.fromId, cid, carriedPipe.kind);
      if (!chk.ok || chk.kind !== carriedPipe.kind) continue;
      const pos = getNodeWorldPosition(cid, placedTanks, tankBoundsMap);
      if (!pos) continue;
      const dist = edgeDistToBox(px, pz, pos.x, pos.z, pos.hw, pos.hd);
      if (dist <= 4.4 && (!bestInstall || dist < bestInstall.distM)) {
        bestInstall = {
          type: 'install_pipe',
          fromId: carriedPipe.fromId,
          toId: cid,
          kind: carriedPipe.kind,
          distM: dist,
          labelVi: `🔧 Lắp ${meta.shortVi} vào ${pos.labelVi}`,
          subLabelVi: `Tự động dựng tuyến ống 3D từ ${carriedPipe.fromLabel}`,
        };
      }
    }
    return bestInstall;
  }

  // 2) Chưa cầm ống -> Ưu tiên vị trí ô đánh dấu chưa xây (< 4.0m)
  const builtSlotKeys = new Set(placedTanks.map((t) => `${t.col},${t.row}`));
  let bestSlot = null;
  for (const sl of blueprintSlots) {
    if (builtSlotKeys.has(`${sl.col},${sl.row}`)) continue;
    const dist = edgeDistToBox(px, pz, sl.worldX, sl.worldZ, sl.width * 0.48, sl.depth * 0.48);
    if (dist <= 4.0 && (!bestSlot || dist < bestSlot.distM)) {
      bestSlot = {
        type: 'design_slot',
        slot: sl,
        distM: dist,
        labelVi: `🏗️ Thiết kế ${sl.shortNameVi}`,
        subLabelVi: `Bước ${sl.step}/${blueprintSlots.length} • Chỉnh kích thước & vật liệu 3D trực tiếp`,
      };
    }
  }
  if (bestSlot) return bestSlot;

  // 3) Kiểm tra đứng gần Trạm Thổi khí / Trạm Hóa chất / Cổng VÀO để đi lấy ống (< 4.5m)
  const { missing } = computeMissingRequiredPipes(blueprintSlots, placedTanks, pipes);

  const checkUtilityPickup = (nodeId, kind, emoji, titleVi, canTake) => {
    if (!canTake) return null;
    const pos = getNodeWorldPosition(nodeId, placedTanks, tankBoundsMap);
    if (!pos) return null;
    const dist = edgeDistToBox(px, pz, pos.x, pos.z, pos.hw, pos.hd);
    if (dist <= 4.5) {
      return {
        type: 'pickup_pipe',
        fromId: nodeId,
        fromLabel: pos.labelVi,
        kind,
        distM: dist,
        labelVi: `${emoji} ${titleVi}`,
        subLabelVi: `Cầm ${PIPE_KIND_META[kind].shortVi} rồi đi tới bể cần nối`,
      };
    }
    return null;
  };

  const hasAirTarget = placedTanks.some(
    (t) => AIR_TARGET_TYPES.has(t.moduleType) && canAddPipe(placedTanks, pipes, 'BLOWER', t.id, 'air').ok
  );
  const blowerAct = checkUtilityPickup('BLOWER', 'air', '💨', 'Lấy ống khí', hasAirTarget);
  if (blowerAct) return blowerAct;

  const hasChemTarget = placedTanks.some(
    (t) => CHEM_TARGET_TYPES.has(t.moduleType) && canAddPipe(placedTanks, pipes, 'CHEM', t.id, 'chemical').ok
  );
  const chemAct = checkUtilityPickup('CHEM', 'chemical', '🧪', 'Lấy ống hóa chất', hasChemTarget);
  if (chemAct) return chemAct;

  const hasInTarget = placedTanks.some(
    (t) => t.moduleType !== 'SLUDGE' && canAddPipe(placedTanks, pipes, 'IN', t.id, 'water').ok
  );
  const inAct = checkUtilityPickup('IN', 'water', '💧', 'Lấy ống nước từ VÀO', hasInTarget);
  if (inAct) return inAct;

  // 4) Đứng gần bể đã xây (< 4.0m): nếu bể đang cần xuất ống (Nước / Bùn / Tuần hoàn) -> cho Lấy ống + nút phụ Chỉnh bể!
  let nearestTank = null;
  for (const tk of placedTanks) {
    const c = getTankWorldCenter(tk, tankBoundsMap);
    const dist = edgeDistToBox(px, pz, c.x, c.z, c.hw, c.hd);
    if (dist <= 4.0 && (!nearestTank || dist < nearestTank.distM)) {
      nearestTank = { tank: tk, distM: dist };
    }
  }

  if (nearestTank) {
    const tk = nearestTank.tank;
    const tkName = SANDBOX_TANK_CATALOG[tk.moduleType]?.shortNameVi || getModuleNameVi(tk.moduleType, true);

    // Kiểm tra xem mục tiêu kế tiếp hoặc ống thiếu có xuất phát từ bể này không
    const nextPipeMatch =
      (phase1Objective?.nextPipe?.fromId === tk.id ? phase1Objective.nextPipe : null) ||
      missing.find((m) => m.fromId === tk.id);

    if (nextPipeMatch) {
      const meta = PIPE_KIND_META[nextPipeMatch.kind] || PIPE_KIND_META.water;
      const dstInfo = getNodeWorldPosition(nextPipeMatch.toId, placedTanks, tankBoundsMap);
      return {
        type: 'pickup_pipe',
        fromId: tk.id,
        fromLabel: tkName,
        kind: nextPipeMatch.kind,
        tank: tk,
        distM: nearestTank.distM,
        labelVi: `${meta.emoji} Lấy ${nextPipeMatch.isRecycle ? 'ống tuần hoàn' : meta.shortVi} từ ${tkName}`,
        subLabelVi: `Đi sang ${dstInfo?.labelVi || 'bể tiếp theo'} để lắp`,
        secondaryEditTank: tk,
      };
    }

    return {
      type: 'edit_tank',
      tank: tk,
      distM: nearestTank.distM,
      labelVi: `⚙️ Chỉnh sửa ${tkName}`,
      subLabelVi: 'Kéo thanh trượt kích thước & đổi vật liệu PBR trực tiếp',
    };
  }

  return null;
}

// ===========================================================================
// PHA 2: LẬP KỊCH BẢN SỰ CỐ ĐÈ NÚT SỬA (3s / 6s / 10s) CHO CA VẬN HÀNH 54 GIÂY
// ===========================================================================
function getIncidentFlavor(moduleType, severity, isCorrosion) {
  if (isCorrosion) {
    return {
      emoji: '🧱',
      titleVi: severity === 'heavy' ? 'Rò rỉ ăn mòn nặng!' : 'Thấm rỉ ăn mòn thành bể!',
    };
  }
  switch (moduleType) {
    case 'SCR':
      return { emoji: '🧹', titleVi: severity === 'heavy' ? 'Nghẹt rác cứng kẹt bơm!' : 'Nghẹt rác song chắn!' };
    case 'OIL':
      return { emoji: '🛢️', titleVi: 'Dầu mỡ đóng váng tràn ngăn!' };
    case 'EQ':
      return { emoji: '🌊', titleVi: severity === 'heavy' ? 'Quá tải sốc tràn Điều hòa!' : 'Dao động mực nước Điều hòa!' };
    case 'AERO':
    case 'OX_DITCH':
    case 'SBR':
    case 'MBBR':
    case 'MBR':
      return {
        emoji: '💨',
        titleVi: severity === 'heavy' ? 'Tụt Oxy nặng & Tràn bọt!' : 'Thiếu khí sủi bọt trắng!',
      };
    case 'PHYS':
    case 'FENTON':
    case 'DISINF':
      return { emoji: '🧪', titleVi: 'Lệch liều hóa chất & pH!' };
    case 'UASB':
      return { emoji: '🔥', titleVi: 'Sốc axit Kỵ khí tắt đuốc!' };
    case 'CLAR':
    case 'LAMELLA':
    case 'SLUDGE':
      return { emoji: '🟤', titleVi: severity === 'heavy' ? 'Kẹt bùn nặng nổi váng!' : 'Kẹt bùn đáy bể lắng!' };
    case 'FILTER':
    case 'UF':
    case 'NF':
    case 'RO':
      return { emoji: '🧹', titleVi: 'Nghẹt màng / tắc vật liệu lọc!' };
    default:
      return { emoji: '⚠️', titleVi: 'Sự cố vận hành bể!' };
  }
}

const SEVERITY_SPECS = {
  light: { holdSec: 3, repairCostVnd: 50_000_000, failWindowSec: 22, badgeVi: 'Nhẹ • 3s' },
  medium: { holdSec: 6, repairCostVnd: 125_000_000, failWindowSec: 26, badgeVi: 'Trung bình • 6s' },
  heavy: { holdSec: 10, repairCostVnd: 240_000_000, failWindowSec: 32, badgeVi: 'Nặng • 10s' },
};

/**
 * Xây dựng lịch sự cố Pha 2 (54 giây) bám sát lõi evaluateFullPlant:
 *  - Thiết kế 3★ tối ưu sạch sẽ -> 0 sự cố hỏng hóc (nhưng vẫn có 2 Quyết định vận hành tại 16s & 34s!).
 *  - Thiết kế non tải / vật liệu rẻ / thiếu dự phòng -> sinh 1–3 sự cố theo đúng cấp độ Nhẹ (3s) / Trung bình (6s) / Nặng (10s).
 *  - Lỗi chí mạng (sai thứ tự Clo trước Hiếu khí, thiếu Chắn rác, thiếu ống khí/thuốc/bùn) -> báo động nặng sớm.
 */
export function buildOperationShiftPlan(baseResult, traceSnap, level) {
  const modules = traceSnap?.placedModules || [];
  const fatalIssues = [];
  const candidates = [];
  const usedKeys = new Set();

  // 1) Kiểm tra lỗi cấu trúc chí mạng
  const BIO_TYPES = new Set(['AERO', 'OX_DITCH', 'SBR', 'MBBR', 'MBR']);
  const idxDisinf = modules.findIndex((m) => m.moduleType === 'DISINF');
  const idxAero = modules.findIndex((m) => BIO_TYPES.has(m.moduleType));
  const idxAnox = modules.findIndex((m) => m.moduleType === 'ANOX');
  const hasScr = modules.some((m) => m.moduleType === 'SCR');

  if (idxDisinf !== -1 && idxAero !== -1 && idxDisinf < idxAero) {
    fatalIssues.push({
      tankId: modules[idxAero].tankId,
      boomTime: 10,
      alertLabel: '☠️ SAI THỨ TỰ CLO!',
      reasonVi: 'Đặt Khử trùng trước Hiếu khí làm chết sạch vi sinh!',
    });
  }
  if (idxAnox !== -1 && idxAero !== -1 && idxAnox > idxAero) {
    fatalIssues.push({
      tankId: modules[idxAnox].tankId,
      boomTime: 12,
      alertLabel: '⛔ SAI THỨ TỰ BỂ!',
      reasonVi: 'Đặt Thiếu khí sau Hiếu khí không khử được Nitơ!',
    });
  }
  if (!hasScr && modules[0]) {
    fatalIssues.push({
      tankId: modules[0].tankId,
      boomTime: 9,
      alertLabel: '🔥 THIẾU CHẮN RÁC!',
      reasonVi: 'Thiếu Song chắn rác đầu tuyến làm rác kẹt cháy bơm!',
    });
  }

  // Kiểm tra thiếu ống hạ tầng bắt buộc
  const airTypes = new Set(traceSnap?.utilityLinks?.airConnectedTypes || []);
  const chemTypes = new Set(traceSnap?.utilityLinks?.chemConnectedTypes || []);
  modules.forEach((pm) => {
    if (['AERO', 'SBR', 'MBBR', 'MBR'].includes(pm.moduleType) && !airTypes.has(pm.moduleType)) {
      fatalIssues.push({
        tankId: pm.tankId,
        boomTime: 10,
        alertLabel: '💨 THIẾU ỐNG KHÍ!',
        reasonVi: `Chưa lắp ống Khí nén từ Nhà Thổi khí cho ${getModuleNameVi(pm.moduleType)}!`,
      });
    }
    if (['PHYS', 'FENTON', 'DISINF'].includes(pm.moduleType) && !chemTypes.has(pm.moduleType)) {
      fatalIssues.push({
        tankId: pm.tankId,
        boomTime: 11,
        alertLabel: '🧪 THIẾU HÓA CHẤT!',
        reasonVi: `Chưa lắp ống Hóa chất từ Nhà Hóa chất cho ${getModuleNameVi(pm.moduleType)}!`,
      });
    }
  });
  if ((level?.requiresSludgeBranch || (level?.order || 1) >= 2) && !traceSnap?.sludgeConnected && modules.length > 0) {
    const tSludge = modules.find((m) => m.moduleType === 'CLAR' || m.moduleType === 'LAMELLA') || modules[modules.length - 1];
    fatalIssues.push({
      tankId: tSludge.tankId,
      boomTime: 13,
      alertLabel: '🟤 THIẾU ỐNG BÙN!',
      reasonVi: 'Chưa nối ống xả bùn sang Cụm Xử lý bùn!',
    });
  }

  const pushCandidate = (tankId, moduleType, shiftIdx, severity, isCorrosion = false, detailVi = '') => {
    if (!tankId) return;
    const k = `${tankId}-${shiftIdx}`;
    if (usedKeys.has(k)) return;
    usedKeys.add(k);
    const flavor = getIncidentFlavor(moduleType, severity, isCorrosion);
    const spec = SEVERITY_SPECS[severity] || SEVERITY_SPECS.medium;
    candidates.push({
      tankId,
      moduleType,
      shiftIdx,
      severity,
      isCorrosion,
      emoji: flavor.emoji,
      titleVi: flavor.titleVi,
      detailVi: detailVi || flavor.titleVi,
      holdSec: spec.holdSec,
      repairCostVnd: spec.repairCostVnd,
      failWindowSec: spec.failWindowSec,
      badgeVi: spec.badgeVi,
    });
  };

  const isFlawlessThreeStar =
    fatalIssues.length === 0 &&
    baseResult.passed &&
    baseResult.stars === 3 &&
    (!baseResult.surpriseIncidents || baseResult.surpriseIncidents.length === 0);

  if (fatalIssues.length === 0 && !isFlawlessThreeStar) {
    // 2) Gom sự cố từ surpriseIncidents thật của lõi designEngine
    (baseResult.surpriseIncidents || []).forEach((inc) => {
      const pm = modules[inc.moduleIndex] || modules.find((m) => m.moduleType === inc.moduleType);
      if (!pm) return;
      const isYear3 = inc.phase === 'year3';
      const sev =
        inc.severity === 'critical' || inc.severity === 'high'
          ? 'heavy'
          : isYear3
            ? 'medium'
            : 'light';
      pushCandidate(
        pm.tankId,
        pm.moduleType,
        isYear3 ? 3 : 2,
        sev,
        isYear3,
        shortenAlertVi(inc.messageVi || '')
      );
    });

    // 3) Gom từ các bể bị cảnh báo / ăn mòn / quá tải trong danh định hoặc cú sốc
    modules.forEach((pm, idx) => {
      const nm = baseResult.moduleResults?.[idx];
      const sm = baseResult.shockEvaluation?.moduleResults?.[idx];
      if (!nm) return;

      const corrStatus = nm.materialEval?.status;
      if (corrStatus === 'severe_corrosion') {
        pushCandidate(pm.tankId, pm.moduleType, 3, 'heavy', true, 'Vật liệu bị ăn mòn nghiêm trọng!');
      } else if (corrStatus === 'moderate_corrosion') {
        pushCandidate(pm.tankId, pm.moduleType, 3, 'medium', true, 'Vật liệu thấm rỉ ăn mòn!');
      }

      if (!nm.canProceed || nm.visualEffects?.isOverflowing || nm.visualEffects?.equipmentBroken) {
        pushCandidate(
          pm.tankId,
          pm.moduleType,
          1,
          'heavy',
          false,
          shortenAlertVi(nm.blockReasons?.[0] || nm.warnings?.[0] || 'Bể quá tải nặng!')
        );
      } else if (sm?.visualEffects?.isOverflowing || (sm?.warnings && sm.warnings.length > 0)) {
        pushCandidate(
          pm.tankId,
          pm.moduleType,
          2,
          'medium',
          false,
          shortenAlertVi(sm.warnings?.[0] || 'Bể hụt công suất giờ cao điểm!')
        );
      } else if (nm.warnings && nm.warnings.length > 0) {
        pushCandidate(
          pm.tankId,
          pm.moduleType,
          1,
          'light',
          false,
          shortenAlertVi(nm.warnings[0])
        );
      }
    });

    // Fallback nếu chưa đạt 3★ mà chưa có sự cố cụ thể
    if (candidates.length === 0 && modules.length > 0) {
      const bio = modules.find((m) => BIO_TYPES.has(m.moduleType)) || modules[Math.min(1, modules.length - 1)];
      pushCandidate(bio.tankId, bio.moduleType, 2, baseResult.passed ? 'light' : 'medium', false);
    }
  } else if (fatalIssues.length === 0 && isFlawlessThreeStar) {
    // Ngay cả khi đạt 3★: nếu có SCR cào tay thủ công hoặc dự phòng khí thấp -> 1 sự cố nhẹ 3s ở giờ cao điểm để trải nghiệm cờ-lê sửa chữa (chi phí 50tr vẫn dễ giữ 3★ nếu thiết kế tốt!)
    const manualScr = modules.find((m) => m.moduleType === 'SCR' && m.params?.operationMode === 'manual');
    const tightAero = modules.find(
      (m) => m.moduleType === 'AERO' && Number(m.params?.airSupplyFactor ?? 110) < 105
    );
    if (manualScr) {
      pushCandidate(manualScr.tankId, 'SCR', 2, 'light', false, 'Rác dồn nhẹ giờ cao điểm cần cào thông!');
    } else if (tightAero) {
      pushCandidate(tightAero.tankId, 'AERO', 2, 'light', false, 'Tụt nhẹ oxy giờ cao điểm cần chỉnh van khí!');
    }
  }

  // Sắp xếp tối đa 3 sự cố rải đều qua 3 ca (Ca 1: ~6s, Ca 2: ~21s, Ca 3: ~38s) để người chơi đủ thời gian chạy & đè sửa
  candidates.sort((a, b) => a.shiftIdx - b.shiftIdx);
  const picked = candidates.slice(0, 3);
  const shiftTriggerTimes = { 1: [6.5, 11.0], 2: [21.0, 26.5], 3: [38.0, 42.5] };
  const shiftCounters = { 1: 0, 2: 0, 3: 0 };

  const incidents = picked.map((c, idx) => {
    const s = c.shiftIdx === 1 ? 1 : c.shiftIdx === 3 ? 3 : 2;
    const tSlot = shiftTriggerTimes[s][shiftCounters[s]] ?? (s === 1 ? 7 : s === 2 ? 22 : 39);
    shiftCounters[s] += 1;
    return {
      ...c,
      id: `inc-${idx}-${c.tankId}`,
      triggerTime: tSlot,
      status: 'pending', // 'pending' | 'active' | 'repaired' | 'missed'
      repairedAt: null,
    };
  });

  return {
    fatalIssues: fatalIssues.slice(0, 1),
    incidents,
  };
}
