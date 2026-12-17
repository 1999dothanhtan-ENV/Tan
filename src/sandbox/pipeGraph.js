/**
 * WWTP Design 3D — Bộ giải Đồ thị Đường ống 4 Hệ thống (Pure JS, không phụ thuộc DOM/Three)
 *  - Hỗ trợ 4 loại ống tự động nhận diện:
 *    1. 'water'    : Ống Nước thải chính (VÀO → các bể → RA SÔNG)
 *    2. 'air'      : Ống Khí nén (#38bdf8, Trạm Thổi khí BLOWER → Hiếu khí / Điều hòa)
 *    3. 'chemical' : Ống Hóa chất (#facc15, Trạm Hóa chất CHEM → Hóa lý / Fenton / Khử trùng / Xử lý bùn)
 *    4. 'sludge'   : Ống Bùn & Tuần hoàn (#d97706, Lắng/Hóa lý/Fenton/UASB → Xử lý bùn, hoặc Hiếu khí → Thiếu khí)
 */
import {
  AIR_TARGET_TYPES,
  CHEM_TARGET_TYPES,
  SLUDGE_SOURCE_TYPES,
} from './gridConfig.js';

const UTILITY_SOURCE_IDS = new Set(['BLOWER', 'CHEM']);

let pipeAutoCounter = 1;

function makePipeId(fromId, toId, kind) {
  pipeAutoCounter += 1;
  return `pipe-${kind}-${fromId}-${toId}-${pipeAutoCounter}`;
}

/**
 * Tự động nhận diện loại ống và chuẩn hóa chiều nối (fromId -> toId) khi người chơi vuốt 1 ngón.
 */
export function resolveSmartConnection(tanks = [], startNodeId, endNodeId, preferredKind = null) {
  const tankMap = new Map(tanks.filter(Boolean).map((t) => [t.id, t]));
  const tStart = tankMap.get(startNodeId);
  const tEnd = tankMap.get(endNodeId);

  if (startNodeId === 'BLOWER' || endNodeId === 'BLOWER') {
    return {
      fromId: 'BLOWER',
      toId: startNodeId === 'BLOWER' ? endNodeId : startNodeId,
      kind: 'air',
      isRecycle: false,
    };
  }

  if (startNodeId === 'CHEM' || endNodeId === 'CHEM') {
    return {
      fromId: 'CHEM',
      toId: startNodeId === 'CHEM' ? endNodeId : startNodeId,
      kind: 'chemical',
      isRecycle: false,
    };
  }

  if (tStart?.moduleType === 'SLUDGE' || tEnd?.moduleType === 'SLUDGE') {
    return {
      fromId: tStart?.moduleType === 'SLUDGE' ? endNodeId : startNodeId,
      toId: tStart?.moduleType === 'SLUDGE' ? startNodeId : endNodeId,
      kind: 'sludge',
      isRecycle: false,
    };
  }

const RAS_SOURCE_TYPES = new Set(['AERO', 'MBBR', 'MBR']);

  // Tuần hoàn nội bộ khử Nitơ: vuốt từ Hiếu khí (AERO/MBBR/MBR) -> Thiếu khí (ANOX)
  if (preferredKind !== 'water' && RAS_SOURCE_TYPES.has(tStart?.moduleType) && tEnd?.moduleType === 'ANOX') {
    return {
      fromId: startNodeId,
      toId: endNodeId,
      kind: 'sludge',
      isRecycle: true,
    };
  }

  let fromId = startNodeId;
  let toId = endNodeId;
  if (startNodeId === 'OUT' || endNodeId === 'IN') {
    fromId = endNodeId;
    toId = startNodeId;
  }

  return {
    fromId,
    toId,
    kind: preferredKind || 'water',
    isRecycle: false,
  };
}

/**
 * Kiểm tra xem việc thêm cạnh (fromId -> toId) có tạo ra vòng lặp trên đồ thị có hướng hay không.
 */
export function wouldCreateCycle(pipes = [], fromId, toId, kind = 'water') {
  if (fromId === toId) return true;
  const adj = new Map();
  for (const p of pipes) {
    if (!p || p.kind !== kind) continue;
    if (!adj.has(p.fromId)) adj.set(p.fromId, []);
    adj.get(p.fromId).push(p.toId);
  }
  // Nếu đi từ toId có thể quay về tới fromId -> thêm cạnh fromId->toId sẽ tạo chu trình
  const visited = new Set([toId]);
  const queue = [toId];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === fromId) return true;
    const nexts = adj.get(cur) || [];
    for (const nxt of nexts) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return false;
}

/**
 * Kiểm tra hợp lệ trước khi nối 1 đoạn ống mới giữa fromId và toId (hỗ trợ đủ 4 loại ống tự động).
 */
export function canAddPipe(tanks = [], pipes = [], rawFromId, rawToId, preferredKind = null) {
  if (!rawFromId || !rawToId) {
    return { ok: false, reasonVi: 'Chưa chọn đủ 2 đầu nối!' };
  }
  if (rawFromId === rawToId) {
    return { ok: false, reasonVi: 'Không thể tự nối một công trình vào chính nó!' };
  }

  const resolved = resolveSmartConnection(tanks, rawFromId, rawToId, preferredKind);
  const { fromId, toId, kind, isRecycle } = resolved;

  const tankMap = new Map(tanks.filter(Boolean).map((t) => [t.id, t]));
  const isFixed = (id) => id === 'IN' || id === 'OUT' || UTILITY_SOURCE_IDS.has(id);
  const fromTank = isFixed(fromId) ? null : tankMap.get(fromId);
  const toTank = isFixed(toId) ? null : tankMap.get(toId);

  if (!isFixed(fromId) && !fromTank) {
    return { ok: false, reasonVi: 'Bể đầu nguồn không còn trên sân!' };
  }
  if (!isFixed(toId) && !toTank) {
    return { ok: false, reasonVi: 'Bể đích không còn trên sân!' };
  }

  // 1) ỐNG KHÍ NÉN (BLOWER -> AERO / EQ / AER_TOWER / SBR / MBBR / MBR)
  if (kind === 'air') {
    if (fromId !== 'BLOWER' || !toTank || !AIR_TARGET_TYPES.has(toTank.moduleType)) {
      return { ok: false, reasonVi: 'Ống Khí nén chỉ nối từ Trạm Thổi khí sang bể cần cấp khí (Hiếu khí, SBR, MBBR, MBR, Tháp thoáng, Điều hòa)!' };
    }
    const dupAir = pipes.some((p) => p && p.kind === 'air' && p.fromId === 'BLOWER' && p.toId === toId);
    if (dupAir) {
      return { ok: false, reasonVi: 'Bể này đã được nối ống Khí nén rồi!' };
    }
    return { ok: true, kind: 'air', fromId, toId, isRecycle: false };
  }

  // 2) ỐNG HÓA CHẤT (CHEM -> PHYS / FENTON / DISINF / SLUDGE)
  if (kind === 'chemical') {
    if (fromId !== 'CHEM' || !toTank || !CHEM_TARGET_TYPES.has(toTank.moduleType)) {
      return { ok: false, reasonVi: 'Ống Hóa chất chỉ nối từ Trạm Hóa chất sang Hóa lý, Fenton, Khử trùng hoặc Xử lý bùn!' };
    }
    const dupChem = pipes.some((p) => p && p.kind === 'chemical' && p.fromId === 'CHEM' && p.toId === toId);
    if (dupChem) {
      return { ok: false, reasonVi: 'Bể này đã được nối ống Hóa chất rồi!' };
    }
    return { ok: true, kind: 'chemical', fromId, toId, isRecycle: false };
  }

  // 3) ỐNG BÙN / TUẦN HOÀN NỘI BỘ
  if (kind === 'sludge') {
    if (isRecycle) {
      if (!['AERO', 'MBBR', 'MBR'].includes(fromTank?.moduleType) || toTank?.moduleType !== 'ANOX') {
        return { ok: false, reasonVi: 'Ống tuần hoàn nội bộ nối từ bể Hiếu khí / MBBR / MBR về bể Thiếu khí!' };
      }
      const dupRas = pipes.some(
        (p) => p && p.kind === 'sludge' && p.fromId === fromId && p.toId === toId
      );
      if (dupRas) {
        return { ok: false, reasonVi: 'Đã nối ống tuần hoàn giữa hai bể này rồi!' };
      }
      return { ok: true, kind: 'sludge', fromId, toId, isRecycle: true };
    }

    if (fromTank?.moduleType === 'SLUDGE') {
      return { ok: false, reasonVi: 'Cụm Xử lý bùn chỉ nhận ống bùn từ Bể lắng / Hóa lý / Fenton / Kỵ khí!' };
    }
    if (!toTank || toTank.moduleType !== 'SLUDGE') {
      return { ok: false, reasonVi: 'Ống bùn phải nối vào Cụm Xử lý bùn!' };
    }
    if (!fromTank || !SLUDGE_SOURCE_TYPES.has(fromTank.moduleType)) {
      return { ok: false, reasonVi: 'Chỉ nối ống bùn từ Bể lắng, Lắng tấm, SBR, MBR, Mương oxy, Hóa lý, Fenton hoặc Kỵ khí!' };
    }
    const dupSludge = pipes.some(
      (p) =>
        p &&
        p.kind === 'sludge' &&
        ((p.fromId === fromId && p.toId === toId) || (p.fromId === toId && p.toId === fromId))
    );
    if (dupSludge) {
      return { ok: false, reasonVi: 'Hai bể này đã được nối ống bùn rồi!' };
    }
    return { ok: true, kind: 'sludge', fromId, toId, isRecycle: false };
  }

  // 4) ỐNG NƯỚC THẢI CHÍNH
  if (rawFromId === 'OUT') {
    return { ok: false, reasonVi: 'Cửa RA SÔNG chỉ nhận nước vào, không xuất ống đi!' };
  }
  if (rawToId === 'IN') {
    return { ok: false, reasonVi: 'Cổng VÀO chỉ cấp nước ra, không nhận ống quay về!' };
  }
  if (fromId === 'IN' && toId === 'OUT') {
    return { ok: false, reasonVi: 'Phải nối qua ít nhất 1 bể xử lý trước khi xả ra sông!' };
  }
  if (toTank?.moduleType === 'SLUDGE' || fromTank?.moduleType === 'SLUDGE') {
    return { ok: false, reasonVi: 'Cụm Xử lý bùn dùng ống bùn màu nâu!' };
  }

  // Chặn nối trùng hoặc ngược chiều của đoạn đã có
  const dup = pipes.some(
    (p) =>
      p &&
      p.kind === 'water' &&
      ((p.fromId === fromId && p.toId === toId) || (p.fromId === toId && p.toId === fromId))
  );
  if (dup) {
    return { ok: false, reasonVi: 'Hai bể này đã được nối ống rồi!' };
  }

  // Chặn vòng lặp vô hạn
  if (wouldCreateCycle(pipes, fromId, toId, 'water')) {
    return { ok: false, reasonVi: 'Không thể nối vòng lặp ngược về bể phía trước!' };
  }

  // Với ống nước chính: mỗi đầu ra chỉ đi 1 nhánh chính, mỗi đầu vào nhận 1 nhánh chính
  const outUsed = pipes.some((p) => p && p.kind === 'water' && p.fromId === fromId);
  if (outUsed) {
    return { ok: false, reasonVi: 'Cổng ra này đã có ống nối (hãy xóa ống cũ nếu muốn đổi)!' };
  }
  const inUsed = pipes.some((p) => p && p.kind === 'water' && p.toId === toId);
  if (inUsed) {
    return { ok: false, reasonVi: 'Cổng vào này đã có ống nối (hãy xóa ống cũ nếu muốn đổi)!' };
  }

  return { ok: true, kind: 'water', fromId, toId, isRecycle: false };
}

/**
 * Thêm ống nối mới vào danh sách ống (bất biến).
 */
export function addPipe(tanks = [], pipes = [], fromId, toId, preferredKind = null) {
  const check = canAddPipe(tanks, pipes, fromId, toId, preferredKind);
  if (!check.ok) {
    return { ok: false, pipes, reasonVi: check.reasonVi };
  }
  const newPipe = {
    id: makePipeId(check.fromId, check.toId, check.kind),
    fromId: check.fromId,
    toId: check.toId,
    kind: check.kind,
    isRecycle: Boolean(check.isRecycle),
  };
  return {
    ok: true,
    pipe: newPipe,
    pipes: [...pipes, newPipe],
    reasonVi: '',
  };
}

/**
 * Xóa 1 đoạn ống theo id.
 */
export function removePipe(pipes = [], pipeId) {
  return pipes.filter((p) => p && p.id !== pipeId);
}

/**
 * Tự động dọn toàn bộ ống nối có liên quan khi người chơi xóa 1 bể.
 */
export function removePipesForTank(pipes = [], tankId) {
  if (!tankId) return pipes;
  return pipes.filter((p) => p && p.fromId !== tankId && p.toId !== tankId);
}

/**
 * Dọn sạch các ống mồ côi trỏ đến bể không còn tồn tại trong danh sách tanks.
 */
export function sanitizePipes(tanks = [], pipes = []) {
  const validNodes = new Set(['IN', 'OUT', 'BLOWER', 'CHEM', ...tanks.filter(Boolean).map((t) => t.id)]);
  return pipes.filter((p) => p && validNodes.has(p.fromId) && validNodes.has(p.toId));
}

/**
 * Dò đường chảy hợp lệ từ IN -> qua các bể -> OUT, đồng thời kiểm tra nhánh bùn SLUDGE.
 * Trả về mảng `placedModules` chuẩn xác để nạp thẳng vào `evaluateFullPlant(levelId, placedModules)`.
 */
export function tracePlantSequence(tanks = [], pipes = []) {
  const safeTanks = Array.isArray(tanks) ? tanks.filter(Boolean) : [];
  const safePipes = sanitizePipes(safeTanks, Array.isArray(pipes) ? pipes : []);
  const tankMap = new Map(safeTanks.map((t) => [t.id, t]));

  const waterPipes = safePipes.filter((p) => p.kind === 'water');
  const sludgePipes = safePipes.filter((p) => p.kind === 'sludge');
  const airPipes = safePipes.filter((p) => p.kind === 'air');
  const chemPipes = safePipes.filter((p) => p.kind === 'chemical');

  // Map đầu ra -> ống nước đi tiếp
  const nextWaterMap = new Map();
  for (const wp of waterPipes) {
    if (!nextWaterMap.has(wp.fromId)) {
      nextWaterMap.set(wp.fromId, wp);
    }
  }

  const waterPathTankIds = [];
  const waterPipeIds = [];
  const visitedNodes = new Set(['IN']);
  let cur = 'IN';
  let reachedOut = false;
  let cycleDetected = false;

  const maxHops = safeTanks.length + 4;
  for (let hop = 0; hop < maxHops; hop += 1) {
    const edge = nextWaterMap.get(cur);
    if (!edge) break;
    if (edge.toId === 'OUT') {
      waterPipeIds.push(edge.id);
      reachedOut = true;
      break;
    }
    if (visitedNodes.has(edge.toId)) {
      cycleDetected = true;
      break;
    }
    const nxtTank = tankMap.get(edge.toId);
    if (!nxtTank) break;
    visitedNodes.add(edge.toId);
    waterPipeIds.push(edge.id);
    waterPathTankIds.push(nxtTank.id);
    cur = nxtTank.id;
  }

  const isComplete = reachedOut && waterPathTankIds.length > 0 && !cycleDetected;
  const activeWaterSet = new Set(waterPathTankIds);

  // Kiểm tra nhánh bùn & ống tuần hoàn nội bộ (AERO -> ANOX)
  const connectedSludgeTankIds = [];
  const connectedSludgeSet = new Set();
  const activeSludgePipeIds = [];
  const rasPipeIds = [];

  for (const sp of sludgePipes) {
    const srcTank = tankMap.get(sp.fromId);
    const dstTank = tankMap.get(sp.toId);
    if (!srcTank || !dstTank) continue;

    if (
      dstTank.moduleType === 'SLUDGE' &&
      SLUDGE_SOURCE_TYPES.has(srcTank.moduleType) &&
      activeWaterSet.has(srcTank.id)
    ) {
      activeSludgePipeIds.push(sp.id);
      if (!connectedSludgeSet.has(dstTank.id)) {
        connectedSludgeSet.add(dstTank.id);
        connectedSludgeTankIds.push(dstTank.id);
      }
    } else if (
      ['AERO', 'MBBR', 'MBR'].includes(srcTank.moduleType) &&
      dstTank.moduleType === 'ANOX' &&
      activeWaterSet.has(srcTank.id) &&
      activeWaterSet.has(dstTank.id)
    ) {
      rasPipeIds.push(sp.id);
    }
  }

  // Kiểm tra ống Khí nén (BLOWER -> AERO / EQ)
  const airPipeIds = [];
  const airConnectedTankIds = [];
  const airConnectedTypesSet = new Set();
  for (const ap of airPipes) {
    if (ap.fromId !== 'BLOWER') continue;
    const dstTank = tankMap.get(ap.toId);
    if (!dstTank || !AIR_TARGET_TYPES.has(dstTank.moduleType)) continue;
    airPipeIds.push(ap.id);
    airConnectedTankIds.push(dstTank.id);
    airConnectedTypesSet.add(dstTank.moduleType);
  }

  // Kiểm tra ống Hóa chất (CHEM -> PHYS / FENTON / DISINF / SLUDGE)
  const chemPipeIds = [];
  const chemConnectedTankIds = [];
  const chemConnectedTypesSet = new Set();
  for (const cp of chemPipes) {
    if (cp.fromId !== 'CHEM') continue;
    const dstTank = tankMap.get(cp.toId);
    if (!dstTank || !CHEM_TARGET_TYPES.has(dstTank.moduleType)) continue;
    chemPipeIds.push(cp.id);
    chemConnectedTankIds.push(dstTank.id);
    chemConnectedTypesSet.add(dstTank.moduleType);
  }

  const airConnectedTypes = Array.from(airConnectedTypesSet);
  const chemConnectedTypes = Array.from(chemConnectedTypesSet);
  const sludgeConnected = connectedSludgeTankIds.length > 0;
  const rasConnected = rasPipeIds.length > 0;

  // Tạo mảng placedModules đúng thứ tự chảy thực tế (+ nhánh SLUDGE nếu đã nối ống bùn)
  const placedModules = waterPathTankIds.map((id) => {
    const t = tankMap.get(id);
    return {
      tankId: t.id,
      moduleType: t.moduleType,
      params: { ...(t.params || {}) },
    };
  });

  connectedSludgeTankIds.forEach((id) => {
    const t = tankMap.get(id);
    if (t) {
      placedModules.push({
        tankId: t.id,
        moduleType: t.moduleType,
        params: { ...(t.params || {}) },
      });
    }
  });

  const usedIds = new Set([...waterPathTankIds, ...connectedSludgeTankIds]);
  const unconnectedTankIds = safeTanks.filter((t) => !usedIds.has(t.id)).map((t) => t.id);

  let reasonVi = '';
  if (safeTanks.length === 0) {
    reasonVi = 'Hãy đặt các bể từ Kho bể lên mặt bằng rồi nối ống.';
  } else if (cycleDetected) {
    reasonVi = 'Đường ống bị nối vòng lặp, hãy xóa đoạn nối ngược!';
  } else if (!nextWaterMap.has('IN')) {
    reasonVi = 'Chưa nối ống từ Cổng VÀO vào bể đầu tiên.';
  } else if (!reachedOut) {
    reasonVi = 'Đường ống chưa nối thông tới Cửa RA SÔNG.';
  } else if (waterPathTankIds.length === 0) {
    reasonVi = 'Phải nối qua ít nhất 1 bể xử lý trước khi ra sông.';
  } else {
    reasonVi = 'Đã thông mạch từ VÀO → RA SÔNG — Sẵn sàng xả nước!';
  }

  return {
    isComplete,
    reachedOut,
    cycleDetected,
    waterPathTankIds,
    waterPipeIds,
    sludgeConnected,
    connectedSludgeTankIds,
    sludgePipeIds: activeSludgePipeIds,
    rasConnected,
    rasPipeIds,
    airPipeIds,
    airConnectedTankIds,
    airConnectedTypes,
    chemPipeIds,
    chemConnectedTankIds,
    chemConnectedTypes,
    utilityLinks: {
      airConnectedTypes,
      chemConnectedTypes,
      sludgeConnected,
      rasConnected,
    },
    placedModules,
    unconnectedTankIds,
    reasonVi,
  };
}

/**
 * Tự động tạo toàn bộ 4 hệ ống chuẩn (Nước, Khí, Hóa chất, Bùn/Tuần hoàn) — CHỈ dùng cho kiểm thử tự động.
 */
export function buildSamplePipesForTanks(tanks = []) {
  const safeTanks = Array.isArray(tanks) ? tanks.filter(Boolean) : [];
  const waterTanks = safeTanks.filter((t) => t.moduleType !== 'SLUDGE');
  const sludgeTank = safeTanks.find((t) => t.moduleType === 'SLUDGE');

  let pipes = [];
  if (waterTanks.length === 0) return pipes;

  // 1) Ống nước chính: IN -> bể đầu tiên -> ... -> bể cuối -> OUT
  let prevId = 'IN';
  for (const t of waterTanks) {
    const res = addPipe(safeTanks, pipes, prevId, t.id, 'water');
    if (res.ok) pipes = res.pipes;
    prevId = t.id;
  }
  const lastRes = addPipe(safeTanks, pipes, prevId, 'OUT', 'water');
  if (lastRes.ok) pipes = lastRes.pipes;

  // 2) Ống Khí nén: BLOWER -> AERO (và EQ nếu khuấy khí)
  for (const t of waterTanks) {
    if (t.moduleType === 'AERO' || (t.moduleType === 'EQ' && t.params?.mixingType === 'air')) {
      const aRes = addPipe(safeTanks, pipes, 'BLOWER', t.id);
      if (aRes.ok) pipes = aRes.pipes;
    }
  }

  // 3) Ống Hóa chất: CHEM -> PHYS, FENTON, DISINF
  for (const t of waterTanks) {
    if (t.moduleType === 'PHYS' || t.moduleType === 'FENTON' || t.moduleType === 'DISINF') {
      const cRes = addPipe(safeTanks, pipes, 'CHEM', t.id);
      if (cRes.ok) pipes = cRes.pipes;
    }
  }

  // 4) Ống Bùn: bể lắng / hóa lý -> SLUDGE + ống Tuần hoàn nội bộ AERO -> ANOX
  if (sludgeTank) {
    const primarySludgeSource =
      waterTanks.find((t) => t.moduleType === 'CLAR' || t.moduleType === 'LAMELLA') ||
      waterTanks.find((t) => SLUDGE_SOURCE_TYPES.has(t.moduleType));
    if (primarySludgeSource) {
      const sRes = addPipe(safeTanks, pipes, primarySludgeSource.id, sludgeTank.id);
      if (sRes.ok) pipes = sRes.pipes;
    }
  }

  const aeroTank = waterTanks.find((t) => t.moduleType === 'AERO');
  const anoxTank = waterTanks.find((t) => t.moduleType === 'ANOX');
  if (aeroTank && anoxTank) {
    const rRes = addPipe(safeTanks, pipes, aeroTank.id, anoxTank.id);
    if (rRes.ok) pipes = rRes.pipes;
  }

  return pipes;
}

// ---------------------------------------------------------------------------
// Hình học đường ống 3D uốn góc vuông sát mặt đất + tự động tạo "cầu vượt ống"
// ---------------------------------------------------------------------------

/**
 * Kiểm tra giao điểm giữa 2 đoạn thẳng nằm ngang trên mặt phẳng XZ (bỏ qua đầu mút trùng nhau).
 */
function segmentsIntersectXZ(a1, a2, b1, b2) {
  const eps = 0.08;
  const cross = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);

  const d1 = cross(a1, a2, b1);
  const d2 = cross(a1, a2, b2);
  const d3 = cross(b1, b2, a1);
  const d4 = cross(b1, b2, a2);

  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
      ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    const denom = (a1.x - a2.x) * (b1.z - b2.z) - (a1.z - a2.z) * (b1.x - b2.x);
    if (Math.abs(denom) < 1e-6) return null;
    const t = ((a1.x - b1.x) * (b1.z - b2.z) - (a1.z - b1.z) * (b1.x - b2.x)) / denom;
    if (t <= 0.08 || t >= 0.92) return null;
    return {
      t,
      x: a1.x + t * (a2.x - a1.x),
      z: a1.z + t * (a2.z - a1.z),
    };
  }
  return null;
}

/**
 * Rút gọn các điểm trùng nhau hoặc thẳng hàng không cần thiết.
 */
function compactPoints(pts) {
  const out = [];
  for (const p of pts) {
    if (!p) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) > 0.04) {
      out.push({ x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)), z: Number(p.z.toFixed(3)) });
    }
  }
  return out;
}

/**
 * Tính danh sách tọa độ 3D uốn góc vuông sát mặt đất từ startPos -> endPos.
 * Nếu 1 đoạn ngang đi cắt qua bất kỳ đoạn ống nào trong `existingPipes` (mảng các polyline điểm 3D),
 * tự động nâng nhẹ tạo "cầu vượt ống" (+0.48m) tại đúng vị trí cắt để ống không đâm xuyên nhau.
 *
 * @param {{ x:number, y?:number, z:number, dirX?:number, dirZ?:number }} startPos
 * @param {{ x:number, y?:number, z:number, dirX?:number, dirZ?:number }} endPos
 * @param {Array<Array<{x:number, y:number, z:number}>>} existingPipes
 * @param {'water' | 'sludge'} kind
 * @returns {Array<{x:number, y:number, z:number}>}
 */
export function buildOrthogonalPipePoints(startPos, endPos, existingPipes = [], kind = 'water') {
  if (!startPos || !endPos) return [];

  const groundY =
    kind === 'air'
      ? 1.25
      : kind === 'chemical'
        ? 0.88
        : kind === 'sludge'
          ? 0.22
          : 0.34;
  const startY = Number.isFinite(startPos.y) ? startPos.y : groundY;
  const endY = Number.isFinite(endPos.y) ? endPos.y : groundY;

  const sDirX = Number.isFinite(startPos.dirX) ? startPos.dirX : 1;
  const sDirZ = Number.isFinite(startPos.dirZ) ? startPos.dirZ : 0;
  const eDirX = Number.isFinite(endPos.dirX) ? endPos.dirX : -1;
  const eDirZ = Number.isFinite(endPos.dirZ) ? endPos.dirZ : 0;

  const stubOut = 0.28;
  const p0 = { x: startPos.x, y: startY, z: startPos.z };
  const p1 = { x: startPos.x + sDirX * stubOut, y: groundY, z: startPos.z + sDirZ * stubOut };
  const pEnd = { x: endPos.x, y: endY, z: endPos.z };
  const pPreEnd = { x: endPos.x + eDirX * stubOut, y: groundY, z: endPos.z + eDirZ * stubOut };

  // Xây dựng đoạn dẫn góc vuông siêu gọn (tối đa 1–2 khúc vuông mượt mà, bỏ toàn bộ khúc gấp thừa)
  const midPoints = [p1];
  const dx = pPreEnd.x - p1.x;
  const dz = pPreEnd.z - p1.z;

  if (Math.abs(dx) < 0.32 && Math.abs(dz) < 0.32) {
    // Rất gần -> nối thẳng
  } else if (sDirX !== 0 && eDirX !== 0) {
    if (Math.abs(dz) < 0.36 && ((sDirX > 0 && dx > 0) || (sDirX < 0 && dx < 0))) {
      // Gần thẳng hàng ngang -> chạy thẳng 0 khúc bẻ góc
    } else if ((sDirX > 0 && dx > 0.2) || (sDirX < 0 && dx < -0.2)) {
      // Uốn chữ Z tối giản (chỉ 2 góc vuông cân đối)
      const midX = (p1.x + pPreEnd.x) * 0.5;
      midPoints.push({ x: midX, y: groundY, z: p1.z });
      midPoints.push({ x: midX, y: groundY, z: pPreEnd.z });
    } else {
      // Đích nằm ngược phía -> vòng 1 nhịp gọn
      const detZ = Math.abs(dz) > 1.0 ? (p1.z + pPreEnd.z) * 0.5 : p1.z + (p1.z >= 0 ? -1.3 : 1.3);
      midPoints.push({ x: p1.x, y: groundY, z: detZ });
      midPoints.push({ x: pPreEnd.x, y: groundY, z: detZ });
    }
  } else if (sDirZ !== 0 && eDirX !== 0) {
    // 1 khúc chữ L duy nhất
    midPoints.push({ x: p1.x, y: groundY, z: pPreEnd.z });
  } else if (sDirX !== 0 && eDirZ !== 0) {
    // 1 khúc chữ L duy nhất
    midPoints.push({ x: pPreEnd.x, y: groundY, z: p1.z });
  } else {
    // Cả hai cổng cùng mở theo trục Z (ống Khí / Hóa chất đi từ mép trên xuống)
    if (Math.abs(dx) < 0.36) {
      // Thẳng hàng dọc -> chạy thẳng 0 góc bẻ
    } else {
      const midZ = kind === 'air' || kind === 'chemical' ? Math.min(p1.z + 0.85, (p1.z + pPreEnd.z) * 0.5) : (p1.z + pPreEnd.z) * 0.5;
      midPoints.push({ x: p1.x, y: groundY, z: midZ });
      midPoints.push({ x: pPreEnd.x, y: groundY, z: midZ });
    }
  }

  midPoints.push(pPreEnd);

  // Loại bỏ các điểm trùng nhau hoặc thẳng hàng trên mặt phẳng XZ để không chia vụn đoạn thẳng trước khi dò giao cắt
  const cleanMid = [];
  for (const pt of midPoints) {
    const last = cleanMid[cleanMid.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) > 0.04) {
      cleanMid.push(pt);
    }
  }
  const mergedMid = [];
  for (let i = 0; i < cleanMid.length; i += 1) {
    const prev = mergedMid[mergedMid.length - 1];
    const cur = cleanMid[i];
    const next = cleanMid[i + 1];
    if (prev && next) {
      const cross = (cur.x - prev.x) * (next.z - cur.z) - (cur.z - prev.z) * (next.x - cur.x);
      if (Math.abs(cross) < 1e-4) continue;
    }
    mergedMid.push(cur);
  }

  // Kiểm tra giao cắt với các ống đã có ở CÙNG CAO ĐỘ -> nâng nhẹ tạo "cầu vượt ống" (+0.48m)
  const existingSegs = [];
  for (const ep of existingPipes) {
    if (!Array.isArray(ep) || ep.length < 2) continue;
    for (let i = 0; i < ep.length - 1; i += 1) {
      const u = ep[i];
      const v = ep[i + 1];
      const segY = ((u.y ?? 0.34) + (v.y ?? 0.34)) * 0.5;
      if (Math.hypot(v.x - u.x, v.z - u.z) > 0.15 && Math.abs(segY - groundY) < 0.24) {
        existingSegs.push([u, v]);
      }
    }
  }

  const liftedMid = [mergedMid[0]];
  for (let i = 0; i < mergedMid.length - 1; i += 1) {
    const a = mergedMid[i];
    const b = mergedMid[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen > 0.7 && existingSegs.length > 0) {
      const crossings = [];
      for (const [e1, e2] of existingSegs) {
        const hit = segmentsIntersectXZ(a, b, e1, e2);
        if (hit) crossings.push(hit);
      }
      if (crossings.length > 0) {
        crossings.sort((u, v) => u.t - v.t);
        const ux = (b.x - a.x) / segLen;
        const uz = (b.z - a.z) / segLen;
        const bridgeHalf = Math.min(0.45, segLen * 0.22);
        const bridgeY = groundY + 0.48;

        let lastT = 0;
        for (const cr of crossings) {
          const dCenter = cr.t * segLen;
          const dBefore = Math.max(lastT * segLen + 0.08, dCenter - bridgeHalf);
          const dAfter = Math.min(segLen - 0.08, dCenter + bridgeHalf);
          if (dAfter - dBefore > 0.16) {
            const pBefore = { x: a.x + ux * dBefore, y: groundY, z: a.z + uz * dBefore };
            const pUp1 = { x: a.x + ux * (dBefore + 0.12), y: bridgeY, z: a.z + uz * (dBefore + 0.12) };
            const pUp2 = { x: a.x + ux * (dAfter - 0.12), y: bridgeY, z: a.z + uz * (dAfter - 0.12) };
            const pAfter = { x: a.x + ux * dAfter, y: groundY, z: a.z + uz * dAfter };
            liftedMid.push(pBefore, pUp1, pUp2, pAfter);
            lastT = dAfter / segLen;
          }
        }
      }
    }
    liftedMid.push(b);
  }

  return compactPoints([p0, ...liftedMid, pEnd]);
}
