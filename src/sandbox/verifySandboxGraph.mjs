/**
 * WWTP Design 3D — Bộ Kiểm thử Tự động Đồ thị Nối ống & Mặt bằng Sandbox (Chặng E)
 * Chạy bằng: node src/sandbox/verifySandboxGraph.mjs
 */
import assert from 'node:assert/strict';
import { LEVEL_LIST } from '../designEngine/levels.js';
import { evaluateFullPlant } from '../designEngine/designEvaluator.js';
import {
  buildSampleLayoutForLevel,
  FIXED_PORTALS,
  getObstaclesForLevel,
  getRotatedDimensions,
  isFootprintValid,
  PORTAL_CELL_SET,
} from './gridConfig.js';
import {
  addPipe,
  buildOrthogonalPipePoints,
  buildSamplePipesForTanks,
  removePipesForTank,
  tracePlantSequence,
} from './pipeGraph.js';

let passedCount = 0;
let failedCount = 0;

function runTest(name, fn) {
  try {
    const detail = fn();
    passedCount += 1;
    console.log(`✅ [PASS] ${name}`);
    if (detail) console.log(`   ↳ ${detail}`);
  } catch (err) {
    failedCount += 1;
    console.error(`❌ [FAIL] ${name}`);
    console.error(`   ↳ ${err.message}`);
  }
}

console.log('=========================================================================');
console.log(' WWTP Design 3D — Kiểm thử Tự động Sandbox Mặt bằng & Đồ thị Đường ống');
console.log('=========================================================================\n');

// Kịch bản (a): Đặt & nối đúng 5 bể Màn 1 -> thông mạch -> evaluateFullPlant chạy chuẩn 3★
runTest('Test A: Đặt & nối đúng 5 bể Màn 1 -> thông mạch -> evaluateFullPlant PASS 3★', () => {
  const l1 = LEVEL_LIST.find((l) => l.id === 'L1_DOMESTIC');
  const tanks = buildSampleLayoutForLevel(l1);
  assert.equal(tanks.length, 5, 'Màn 1 phải có đúng 5 bể mẫu');

  const pipes = buildSamplePipesForTanks(tanks);
  assert.equal(
    pipes.filter((p) => p.kind === 'water').length,
    6,
    '5 bể nối nối tiếp IN -> 5 bể -> OUT cần đúng 6 đoạn ống nước'
  );
  assert.equal(pipes.filter((p) => p.kind === 'air').length, 1, 'Cần 1 ống Khí nén vào Hiếu khí');
  assert.equal(pipes.filter((p) => p.kind === 'chemical').length, 1, 'Cần 1 ống Hóa chất vào Khử trùng');

  const trace = tracePlantSequence(tanks, pipes);
  assert.equal(trace.isComplete, true, 'Mạch nước phải thông hoàn toàn');
  assert.equal(trace.placedModules.length, 5, 'placedModules phải đủ 5 bể theo đúng thứ tự');

  const evalRes = evaluateFullPlant(l1.id, trace.placedModules, { utilityLinks: trace.utilityLinks });
  assert.equal(evalRes.passed, true, 'Mẫu chuẩn Màn 1 phải ĐẠT QCVN');
  assert.equal(evalRes.stars, 3, 'Mẫu chuẩn Màn 1 phải đạt 3 Sao');
  return `Thông mạch 5 bể + Khí + Hóa chất (${trace.placedModules.map((m) => m.moduleType).join(' → ')}) | Đạt ${evalRes.stars}★`;
});

// Kịch bản (b): Nối thiếu 1 đoạn -> báo chưa thông mạch
runTest('Test B: Nối thiếu 1 đoạn ống giữa dây chuyền -> báo chưa thông mạch', () => {
  const l1 = LEVEL_LIST.find((l) => l.id === 'L1_DOMESTIC');
  const tanks = buildSampleLayoutForLevel(l1);
  const fullPipes = buildSamplePipesForTanks(tanks);
  const brokenPipes = fullPipes.filter((_, idx) => idx !== 2); // cắt bỏ đoạn ống thứ 3

  const trace = tracePlantSequence(tanks, brokenPipes);
  assert.equal(trace.isComplete, false, 'Thiếu 1 đoạn ống bắt buộc isComplete = false');
  assert.ok(trace.reasonVi.length > 0, 'Phải có thông báo tiếng Việt hướng dẫn');
  return `Cắt đoạn #3 -> isComplete=false | "${trace.reasonVi}"`;
});

// Kịch bản (c): Nối ngược thứ tự (DISINF trước AERO) -> vẫn đọc đúng thứ tự sai & lõi báo chết vi sinh
runTest('Test C: Nối ngược thứ tự (DISINF đặt trước AERO) -> lõi phát hiện chết vi sinh', () => {
  const l1 = LEVEL_LIST.find((l) => l.id === 'L1_DOMESTIC');
  const tanks = buildSampleLayoutForLevel(l1);
  const byType = (code) => tanks.find((t) => t.moduleType === code);

  // Nối sai thứ tự: IN -> SCR -> EQ -> DISINF -> AERO -> CLAR -> OUT
  const wrongOrder = [byType('SCR'), byType('EQ'), byType('DISINF'), byType('AERO'), byType('CLAR')];
  let pipes = [];
  let prev = 'IN';
  for (const t of wrongOrder) {
    const r = addPipe(tanks, pipes, prev, t.id, 'water');
    assert.equal(r.ok, true, `Nối ${prev} -> ${t.moduleType} phải cho phép`);
    pipes = r.pipes;
    prev = t.id;
  }
  const rOut = addPipe(tanks, pipes, prev, 'OUT', 'water');
  assert.equal(rOut.ok, true);
  pipes = rOut.pipes;

  const trace = tracePlantSequence(tanks, pipes);
  assert.equal(trace.isComplete, true, 'Mạch nối sai thứ tự vẫn phải thông để người chơi xả nước thấy lỗi');
  assert.deepEqual(
    trace.placedModules.map((m) => m.moduleType),
    ['SCR', 'EQ', 'DISINF', 'AERO', 'CLAR']
  );

  const evalRes = evaluateFullPlant(l1.id, trace.placedModules);
  assert.equal(evalRes.passed, false, 'Nối Khử trùng trước Hiếu khí phải rớt nghiệm thu');
  const aeroMod = evalRes.moduleResults.find((m) => m.moduleType === 'AERO');
  assert.equal(aeroMod?.calculatedMetrics?.microbiologyState, 'shock_dead', 'Lõi phải báo AERO chết vi sinh (shock_dead)');
  return `Thứ tự sai đọc đúng: DISINF trước AERO -> AERO=${aeroMod.calculatedMetrics.microbiologyState}, passed=false`;
});

// Kịch bản (d): Nối vòng lặp (A -> B -> A) -> bị chặn an toàn, không treo vô hạn
runTest('Test D: Nối vòng lặp (A → B → A) -> bị chặn an toàn, không treo vô hạn', () => {
  const l1 = LEVEL_LIST.find((l) => l.id === 'L1_DOMESTIC');
  const tanks = buildSampleLayoutForLevel(l1);
  const a = tanks[0];
  const b = tanks[1];
  const c = tanks[2];

  let pipes = [];
  let r1 = addPipe(tanks, pipes, a.id, b.id, 'water');
  assert.equal(r1.ok, true);
  pipes = r1.pipes;

  let r2 = addPipe(tanks, pipes, b.id, c.id, 'water');
  assert.equal(r2.ok, true);
  pipes = r2.pipes;

  // Thử nối ngược C -> A tạo vòng lặp 3 nút
  let rCycle = addPipe(tanks, pipes, c.id, a.id, 'water');
  assert.equal(rCycle.ok, false, 'Phải chặn cạnh tạo vòng lặp C -> A');

  // Thử nối ngược B -> A
  let rRev = addPipe(tanks, pipes, b.id, a.id, 'water');
  assert.equal(rRev.ok, false, 'Phải chặn nối ngược B -> A');

  // Kiểm tra hàm tracePlantSequence vẫn thoát an toàn ngay cả khi bị tiêm vòng lặp thủ công
  const injectedLoop = [
    { id: 'x1', fromId: 'IN', toId: a.id, kind: 'water' },
    { id: 'x2', fromId: a.id, toId: b.id, kind: 'water' },
    { id: 'x3', fromId: b.id, toId: a.id, kind: 'water' },
  ];
  const traceLoop = tracePlantSequence(tanks, injectedLoop);
  assert.equal(traceLoop.isComplete, false);
  assert.equal(traceLoop.cycleDetected, true, 'tracePlantSequence phải tự phát hiện vòng lặp');
  return `Chặn thành công vòng lặp (${rCycle.reasonVi}) & tracePlantSequence thoát an toàn`;
});

// Kịch bản (e): Xóa 1 bể giữa dây chuyền -> tự dọn sạch ống liên quan, không còn ống mồ côi
runTest('Test E: Xóa 1 bể giữa dây chuyền -> tự dọn sạch ống liên quan, không crash', () => {
  const l1 = LEVEL_LIST.find((l) => l.id === 'L1_DOMESTIC');
  const tanks = buildSampleLayoutForLevel(l1);
  const pipes = buildSamplePipesForTanks(tanks);
  const middleTank = tanks[2]; // AERO

  const remainingTanks = tanks.filter((t) => t.id !== middleTank.id);
  const cleanedPipes = removePipesForTank(pipes, middleTank.id);

  assert.equal(cleanedPipes.length, pipes.length - 3, 'Phải xóa đúng 3 đoạn ống (2 ống nước + 1 ống khí) của bể AERO bị xóa');
  const hasOrphan = cleanedPipes.some((p) => p.fromId === middleTank.id || p.toId === middleTank.id);
  assert.equal(hasOrphan, false, 'Không được còn ống mồ côi trỏ đến bể đã xóa');

  const trace = tracePlantSequence(remainingTanks, cleanedPipes);
  assert.equal(trace.isComplete, false, 'Sau khi xóa bể giữa, mạch bị hở an toàn');
  return `Xóa ${middleTank.moduleType} -> dọn ${pipes.length} → ${cleanedPipes.length} ống, 0 ống mồ côi`;
});

// Kịch bản (f): Kiểm tra toàn bộ 6 màn (L1..L6), nhánh bùn, chướng ngại vật Màn 6 & cầu vượt ống 3D
runTest('Test F: Kiểm tra cả 6 màn (L1–L6), nhánh bùn, chướng ngại vật Màn 6 & cầu vượt ống', () => {
  const summary = [];
  for (const lvl of LEVEL_LIST) {
    const obstacles = getObstaclesForLevel(lvl.id);
    // Đảm bảo không chướng ngại vật nào trùng ô IN / OUT
    for (const obs of obstacles) {
      for (let c = obs.col; c < obs.col + obs.gridW; c += 1) {
        for (let r = obs.row; r < obs.row + obs.gridD; r += 1) {
          assert.equal(
            PORTAL_CELL_SET.has(`${c},${r}`),
            false,
            `Chướng ngại vật ${obs.id} ở ${lvl.id} không được trùng ô IN/OUT`
          );
        }
      }
    }

    const sampleTanks = buildSampleLayoutForLevel(lvl);
    const samplePipes = buildSamplePipesForTanks(sampleTanks);
    const trace = tracePlantSequence(sampleTanks, samplePipes);
    assert.equal(trace.isComplete, true, `${lvl.id} mẫu nhanh phải thông mạch`);
    if (lvl.requiresSludgeBranch) {
      assert.equal(trace.sludgeConnected, true, `${lvl.id} phải tự nối ống bùn vào SLUDGE`);
    }

    // Kiểm tra từng bể mẫu đều nằm hợp lệ không chồng lấn chướng ngại vật
    sampleTanks.forEach((t) => {
      const dims = getRotatedDimensions(t.moduleType, t.rotationDeg);
      assert.equal(
        isFootprintValid(t.col, t.row, dims.gridW, dims.gridD, sampleTanks, t.id, lvl.id),
        true,
        `Bể ${t.moduleType} ở ${lvl.id} phải hợp lệ`
      );
    });

    const evalRes = evaluateFullPlant(lvl.id, trace.placedModules, { utilityLinks: trace.utilityLinks });
    assert.equal(evalRes.passed, true, `Cấu hình chuẩn ${lvl.id} phải ĐẠT QCVN (failed: ${JSON.stringify(evalRes.qcvn?.failedChecks)})`);
    assert.equal(evalRes.stars, 3, `Cấu hình chuẩn ${lvl.id} phải đạt 3 Sao (got ${evalRes.stars}, TCO=${evalRes.totalTco3YearsVnd})`);
    summary.push(`${lvl.order}:${evalRes.stars}★`);
  }

  // Kiểm tra Màn 6 có ít nhất 2 chướng ngại vật và không đặt bể đè lên được
  const l6Obs = getObstaclesForLevel('L6_INDUSTRIAL');
  assert.ok(l6Obs.length >= 2, 'Màn 6 phải có 2–3 chướng ngại vật cố định');
  const blockedOnObs = isFootprintValid(l6Obs[0].col, l6Obs[0].row, 1, 1, [], null, 'L6_INDUSTRIAL');
  assert.equal(blockedOnObs, false, 'Phải chặn đặt bể đè lên chướng ngại vật Màn 6');

  // Kiểm tra buildOrthogonalPipePoints tự nâng cầu vượt ống khi cắt ngang
  const pipe1 = [
    { x: -4, y: 0.34, z: 0 },
    { x: 4, y: 0.34, z: 0 },
  ];
  const pipe2 = buildOrthogonalPipePoints(
    { x: 0, y: 0.5, z: -4, dirX: 0, dirZ: 1 },
    { x: 0, y: 0.5, z: 4, dirX: 0, dirZ: -1 },
    [pipe1],
    'water'
  );
  const maxY = Math.max(...pipe2.map((p) => p.y));
  assert.ok(maxY > 0.75, 'Ống cắt ngang phải tự nâng cao tạo cầu vượt ống (> 0.75m)');

  void FIXED_PORTALS;
  return `Cả 6 màn PASS (${summary.join(', ')}) | L6 có ${l6Obs.length} chướng ngại vật | Cầu vượt ống y=${maxY.toFixed(2)}m`;
});

// Kịch bản (g): Nhận diện tự động 4 loại ống (Nước, Khí nén, Hóa chất, Bùn/Tuần hoàn) + phân tầng cao độ
runTest('Test G: Nhận diện tự động 4 loại ống (Nước / Khí / Hóa chất / Bùn-Tuần hoàn) & phân tầng cao độ', () => {
  const l4 = LEVEL_LIST.find((l) => l.id === 'L4_TEXTILE');
  const tanks = buildSampleLayoutForLevel(l4);
  const byType = (code) => tanks.find((t) => t.moduleType === code);

  let pipes = [];
  // 1) Ống nước: IN -> SCR & ANOX -> AERO
  let r = addPipe(tanks, pipes, 'IN', byType('SCR').id);
  assert.equal(r.ok, true);
  assert.equal(r.pipe.kind, 'water', 'IN -> SCR phải là ống nước (water)');
  pipes = r.pipes;

  r = addPipe(tanks, pipes, byType('ANOX').id, byType('AERO').id);
  assert.equal(r.ok, true);
  assert.equal(r.pipe.kind, 'water', 'ANOX -> AERO phải là ống nước (water)');
  pipes = r.pipes;

  // 2) Ống Khí nén (vuốt ngược từ AERO -> BLOWER vẫn tự chuẩn hóa BLOWER -> AERO!)
  r = addPipe(tanks, pipes, byType('AERO').id, 'BLOWER');
  assert.equal(r.ok, true);
  assert.equal(r.pipe.kind, 'air', 'BLOWER <-> AERO phải tự nhận ống Khí nén (air)');
  assert.equal(r.pipe.fromId, 'BLOWER');
  pipes = r.pipes;

  // 3) Ống Hóa chất (CHEM -> FENTON và CHEM -> DISINF)
  r = addPipe(tanks, pipes, 'CHEM', byType('FENTON').id);
  assert.equal(r.ok, true);
  assert.equal(r.pipe.kind, 'chemical', 'CHEM -> FENTON phải tự nhận ống Hóa chất (chemical)');
  pipes = r.pipes;

  r = addPipe(tanks, pipes, byType('DISINF').id, 'CHEM');
  assert.equal(r.ok, true);
  assert.equal(r.pipe.kind, 'chemical', 'DISINF -> CHEM phải tự chuẩn hóa ống Hóa chất');
  assert.equal(r.pipe.fromId, 'CHEM');
  pipes = r.pipes;

  // 4) Ống Bùn (LAMELLA -> SLUDGE) và Ống Tuần hoàn nội bộ (AERO -> ANOX không bị chặn vòng lặp!)
  r = addPipe(tanks, pipes, byType('LAMELLA').id, byType('SLUDGE').id);
  assert.equal(r.ok, true);
  assert.equal(r.pipe.kind, 'sludge');
  assert.equal(r.pipe.isRecycle, false);
  pipes = r.pipes;

  r = addPipe(tanks, pipes, byType('AERO').id, byType('ANOX').id);
  assert.equal(r.ok, true, 'Vuốt AERO -> ANOX khi đã có ANOX -> AERO phải nhận ống tuần hoàn nội bộ!');
  assert.equal(r.pipe.kind, 'sludge');
  assert.equal(r.pipe.isRecycle, true);
  pipes = r.pipes;

  // Kiểm tra phân tầng cao độ giá ống 3D: air (1.25m) > chemical (0.88m) > water (0.34m) > sludge (0.22m)
  const airPts = buildOrthogonalPipePoints({ x: -4, y: 1.25, z: -8, dirX: 0, dirZ: 1 }, { x: 0, y: 1.25, z: 0, dirX: 0, dirZ: -1 }, [], 'air');
  const chemPts = buildOrthogonalPipePoints({ x: 4, y: 0.88, z: -8, dirX: 0, dirZ: 1 }, { x: 2, y: 0.88, z: 0, dirX: 0, dirZ: -1 }, [], 'chemical');
  const waterPts = buildOrthogonalPipePoints({ x: -4, y: 0.5, z: 0, dirX: 1, dirZ: 0 }, { x: 4, y: 0.5, z: 0, dirX: -1, dirZ: 0 }, [], 'water');
  assert.ok(airPts[1].y > chemPts[1].y && chemPts[1].y > waterPts[1].y, 'Cao độ ống phải phân tầng rõ: Khí > Hóa chất > Nước');

  return `4 hệ ống nhận diện chuẩn (water / air / chemical / sludge+RAS) | Cao độ: Khí ${airPts[1].y}m > Hóa chất ${chemPts[1].y}m > Nước ${waterPts[1].y}m`;
});

// Kịch bản (h): Chống ăn gian — Cấu hình khởi điểm chưa chỉnh ở Màn 2–6 đều cho passed === false
runTest('Test H: Cấu hình khởi điểm chưa chỉnh ở Màn 2–6 đều rớt (passed === false, không thể ăn gian)', () => {
  const details = [];
  for (const lvl of LEVEL_LIST) {
    if (lvl.order < 2) continue;
    const starterTanks = buildSampleLayoutForLevel(lvl, { useDefaultStarterParams: true });
    const starterPipes = buildSamplePipesForTanks(starterTanks);
    const trace = tracePlantSequence(starterTanks, starterPipes);
    const evalRes = evaluateFullPlant(lvl.id, trace.placedModules, { utilityLinks: trace.utilityLinks });
    assert.equal(
      evalRes.passed,
      false,
      `${lvl.id} với thông số khởi điểm chưa chỉnh BẮT BUỘC phải passed === false!`
    );
    details.push(`Màn ${lvl.order}: FAIL (${evalRes.qcvn.failedChecks.length} lỗi)`);
  }
  return details.join(' | ');
});

console.log('\n=========================================================================');
console.log(` KẾT QUẢ KIỂM THỬ SANDBOX: ${passedCount}/${passedCount + failedCount} PASS | ${failedCount} FAIL`);
console.log('=========================================================================');

if (failedCount > 0) {
  process.exit(1);
}
