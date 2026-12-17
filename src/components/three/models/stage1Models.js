/**
 * WWTP Design 3D — Chặng 2: 6 mô hình thiết bị cơ khí 3D cắt lớp (SCR, OIL, EQ, PHYS, UASB, ANOX).
 * Mỗi mô hình trả về { group, update(dt, elapsed, params, visualEffects, metrics), layout }.
 * Kích thước hình học co giãn theo thông số thiết kế; chuyển động là thật (quay, trượt, rơi, sủi bọt, cháy).
 */
import {
  THREE, clamp, lerp, frac, q, box, boxGeo, cyl, addMesh, pipeBetween, pipeCurve, chuteGeometry,
  buildBasin, waterBox, instanced, createBubbleColumns, createDrifters, makePropeller, makeRailing,
  addFlowArrow, createFlowJet, addPipeFlange, addWaterPathDrops, isTextileDyeHex, createModelShell, mixHex, updateWaterMaterial,
} from './modelKit.js';

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const smooth = (cur, target, dt, k = 3) => cur + (target - cur) * (1 - Math.exp(-k * Math.max(0, dt)));
const TAU = Math.PI * 2;

/** Màu nước thải thô thực tế cho tiền xử lý (SCR, OIL, EQ): xám nâu đục #6b6456, tím đậm nếu Dệt nhuộm */
function rawWastewaterHex(ve = {}) {
  const state = ve.waterQualityState || 'normal';
  if (state === 'septic_black_dead') return '#181a17';
  if (isTextileDyeHex(ve.waterColorHex)) return '#4c1d95';
  if (state === 'oily_slick') return '#8c6b2d';
  return '#6b6456';
}

function chunk(mat, size, seed) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size * (0.8 + (seed % 3) * 0.25), size * (0.6 + (seed % 2) * 0.4), size * (0.7 + (seed % 4) * 0.15)), mat);
  m.castShadow = true;
  return m;
}

// ===========================================================================
// 1) SCR — Song chắn rác cơ giới cào xích đổ thùng / cào tay thủ công
// ===========================================================================
export function createSCR(opts = {}) {
  const T = 0.15, Y0 = 0.2, H = 1.3;
  const ANG = (70 * Math.PI) / 180;
  const d = new THREE.Vector2(Math.cos(ANG), Math.sin(ANG)); // hướng dọc song
  const n = new THREE.Vector2(-Math.sin(ANG), Math.cos(ANG)); // pháp tuyến phía thượng lưu
  const XB = -0.15; // chân song chắn

  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: false,
    manualWater: true,
    geoKeyOf: (p, ve) =>
      [q(clamp(num(p.channelWidthM, 0.45), 0.15, 1.5), 0.01), clamp(num(p.gapMm, 12), 5, 50), p.operationMode, ve.sandDeposition ? 1 : 0].join('|'),

    build({ dyn, mats, params, ve, layout, compact }) {
      const Wc = clamp(num(params.channelWidthM, 0.45), 0.15, 1.5);
      const gap = clamp(num(params.gapMm, 12), 5, 50);
      const mech = params.operationMode === 'mechanical' || params.operationMode === 'auto';
      const Lc = compact ? (mech ? 2.8 : 2.3) : (mech ? 3.8 : 2.8);
      const x0 = -Lc / 2, x1 = Lc / 2;
      const xs = XB + 0.18;
      mats.equip.side = THREE.DoubleSide;
      const R = { Wc, gap, mech, Lc, x0, x1, xs, lvUp: null, lvDown: null, rakes: [], sprockets: [], debris: [] };
      const rnd = (i) => frac(Math.sin(i * 91.7 + 3.1) * 43758.5453);

      // mương bê tông cắt hở mặt trước (kính cắt xem nội thất + gờ coping + nẹp thép đen)
      const basin = buildBasin(dyn, { W: Lc, D: Wc, H, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, endWalls: false, mats });
      R.top = basin.top;
      R.up = waterBox(dyn, x0, xs, -Wc / 2, Wc / 2, Y0, mats.water);
      R.down = waterBox(dyn, xs, x1, -Wc / 2, Wc / 2, Y0, mats.water);
      // ống dẫn vào / ra + mặt bích + dòng nước parabol IN / OUT + mũi tên
      const rIn = Math.min(0.13, Wc / 2 + 0.015);
      const rOut = Math.min(0.12, Wc / 2 + 0.01);
      const yInPipe = Y0 + 1.02;
      const yOutPipe = Y0 + 0.45;
      const stubIn = compact ? 0.22 : 0.9;
      const stubOut = compact ? 0.22 : 0.65;
      pipeBetween(dyn, [x0 - stubIn, yInPipe, 0], [x0 + 0.06, yInPipe, 0], rIn, mats.pipePvc);
      pipeBetween(dyn, [x1 - 0.05, yOutPipe, 0], [x1 + stubOut, yOutPipe, 0], rOut, mats.pipePvc);
      if (!compact) {
        addPipeFlange(dyn, [x0 - 0.22, yInPipe, 0], 'x', rIn, mats.frame);
        addPipeFlange(dyn, [x1 + 0.3, yOutPipe, 0], 'x', rOut, mats.frame);
      }
      const rawHex = rawWastewaterHex(ve);
      R.jetIn = createFlowJet(dyn, {
        from: [x0 + 0.06, yInPipe, 0],
        to: [x0 + 0.52, Y0 + 0.72, 0],
        radius: Math.min(0.052, rIn * 0.55),
        colorHex: rawHex,
        mats,
        layout,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [x1 + 0.65, yOutPipe, 0],
        to: [x1 + 1.08, Y0 + 0.04, 0],
        radius: Math.min(0.048, rOut * 0.55),
        colorHex: rawHex,
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [x0 - 0.62, yInPipe + 0.42, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.85, mats, layout });
      addFlowArrow(dyn, { pos: [x1 + 0.55, yOutPipe + 0.48, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.85, mats, layout });
      // Luồng giọt nước chỉ hướng chảy: IN -> mương thượng lưu -> xuyên khe song chắn rác -> hạ lưu -> OUT
      addWaterPathDrops(
        dyn,
        [
          [x0 - 0.72, yInPipe, 0],
          [x0 + 0.08, yInPipe - 0.05, 0],
          [x0 + 0.46, Y0 + 0.68, 0],
          [XB - 0.15, Y0 + 0.6, 0],
          [XB + 0.28, Y0 + 0.52, 0],
          [x1 - 0.35, Y0 + 0.46, 0],
          [x1 + 0.62, yOutPipe, 0],
        ],
        { count: 12, radius: 0.055, speed: 0.24, colorHex: '#38bdf8', mats, layout }
      );

      // cát lắng đáy mương
      if (ve.sandDeposition) {
        const sand = box(dyn, Lc, 0.14, Wc, mats.sand, 0, Y0 + 0.07, 0, 0.6);
        sand.scale.set(0.98, 1, 0.98);
        for (let i = 0; i < 9; i++) box(dyn, 0.35, 0.05, Wc * 0.9, mats.sand, x0 + 0.3 + i * (Lc - 0.5) / 8, Y0 + 0.16, 0, 0.5);
      }

      // dàn song sắt nghiêng 70°
      const Lb = 1.9, barT = 0.01;
      const pitch = gap / 1000 + barT;
      const nb = clamp(Math.floor((Wc - 0.04 + gap / 1000) / pitch), 3, 140);
      const span = nb * barT + (nb - 1) * (gap / 1000);
      const bars = instanced(dyn, boxGeo(barT, Lb, 0.045, 0.5), mats.equip, nb);
      bars.mesh.castShadow = true;
      for (let i = 0; i < nb; i++) {
        bars.set(i, XB + (d.x * Lb) / 2, Y0 + (d.y * Lb) / 2, -span / 2 + barT / 2 + i * pitch, 1, 1, 1, 0, -(Math.PI / 2 - ANG));
      }
      bars.commit();
      R.nBars = nb;
      [-1, 1].forEach((s) => pipeBetween(dyn, [XB, Y0, s * (Wc / 2 - 0.005)], [XB + d.x * (Lb + 0.05), Y0 + d.y * (Lb + 0.05), s * (Wc / 2 - 0.005)], 0.018, mats.equip));
      const rail = box(dyn, 0.04, 0.04, Wc, mats.equip, XB + d.x * (Lb + 0.05), Y0 + d.y * (Lb + 0.05), 0);
      rail.rotation.z = -(Math.PI / 2 - ANG);

      // rác kẹt trên song (thủ công dồn ứ nhiều hơn)
      R.clogN = 48;
      R.clog = instanced(dyn, new THREE.BoxGeometry(0.07, 0.05, 0.07), mats.debrisB, R.clogN);
      R.clogMeta = Array.from({ length: R.clogN }, (_, i) => ({ ry: rnd(i + 1), z: (rnd(i + 50) - 0.5) * (Wc - 0.04), s: 0.7 + rnd(i + 99) * 1.2, r: rnd(i + 7) * 6, off: rnd(i + 31) }));

      // rác trôi trong nước thượng lưu
      R.floatN = 8;
      R.floats = Array.from({ length: R.floatN }, (_, i) => {
        const m = chunk([mats.debrisA, mats.debrisB, mats.debrisC][i % 3], 0.07, i);
        m.userData.ignoreAutoFit = true;
        dyn.add(m);
        return { m, o: rnd(i + 3), z: (rnd(i + 20) - 0.5) * (Wc - 0.06), sp: 0.12 + rnd(i + 5) * 0.08 };
      });
      // rác nhỏ lọt khe (>20mm)
      R.leakN = 14;
      R.leak = instanced(dyn, new THREE.SphereGeometry(0.018, 6, 5), mats.debrisC, R.leakN);
      R.leakMeta = Array.from({ length: R.leakN }, (_, i) => ({ o: rnd(i + 70), z: (rnd(i + 80) - 0.5) * (Wc - 0.05), sp: 0.22 + rnd(i + 90) * 0.15 }));

      if (mech) {
        const B = new THREE.Vector2(XB - 0.04, Y0 + 0.04);
        const Ltop = 2.8;
        const Tt = B.clone().add(d.clone().multiplyScalar(Ltop));
        const rs = 0.09;
        const Lf = Ltop, arc = Math.PI * rs, Ltot = 2 * Lf + 2 * arc;
        const zc = Wc / 2 + 0.03;
        R.loop = { B, Tt, rs, Lf, arc, Ltot };
        // khung dẫn nghiêng hai bên
        [-1, 1].forEach((s) => {
          pipeBetween(dyn, [B.x - d.x * 0.1, B.y - d.y * 0.1, s * (Wc / 2 + 0.1)], [Tt.x + d.x * 0.12, Tt.y + d.y * 0.12, s * (Wc / 2 + 0.1)], 0.04, mats.frame);
          // xích tải (nhánh trước/sau)
          const f0 = B.clone().add(n.clone().multiplyScalar(0.07)), f1 = Tt.clone().add(n.clone().multiplyScalar(0.07));
          const b0 = B.clone().add(n.clone().multiplyScalar(-0.11)), b1 = Tt.clone().add(n.clone().multiplyScalar(-0.11));
          pipeBetween(dyn, [f0.x, f0.y, s * zc], [f1.x, f1.y, s * zc], 0.012, mats.black);
          pipeBetween(dyn, [b0.x, b0.y, s * zc], [b1.x, b1.y, s * zc], 0.012, mats.black);
          [B, Tt].forEach((P) => {
            const c = P.clone().add(n.clone().multiplyScalar(-0.02));
            const g = new THREE.Group();
            g.position.set(c.x, c.y, s * zc);
            const wheel = addMesh(g, new THREE.CylinderGeometry(rs, rs, 0.03, 16), mats.inox);
            wheel.rotation.x = Math.PI / 2;
            addMesh(g, new THREE.BoxGeometry(rs * 1.7, 0.02, 0.034), mats.safety);
            dyn.add(g);
            R.sprockets.push(g);
          });
        });
        // trục dẫn động + hộp giảm tốc + mô-tơ đỉnh
        const shaft = new THREE.Group();
        shaft.position.set(Tt.x - n.x * 0.02, Tt.y - n.y * 0.02, 0);
        const sh = addMesh(shaft, new THREE.CylinderGeometry(0.025, 0.025, Wc + 0.5, 12), mats.inox);
        sh.rotation.x = Math.PI / 2;
        addMesh(shaft, new THREE.BoxGeometry(0.03, 0.03, Wc + 0.5), mats.safety);
        dyn.add(shaft);
        R.shaft = shaft;
        const gz = Wc / 2 + 0.26;
        box(dyn, 0.3, 0.24, 0.24, mats.blue, Tt.x, Tt.y, gz);
        const motor = cyl(dyn, 0.12, 0.12, 0.36, mats.blue, Tt.x, Tt.y, gz + 0.3);
        motor.rotation.x = Math.PI / 2;
        for (let i = 0; i < 6; i++) box(dyn, 0.26, 0.012, 0.3, mats.frame, Tt.x, Tt.y - 0.1 + i * 0.04, gz + 0.3);
        const fan = new THREE.Group();
        fan.position.set(Tt.x, Tt.y, gz + 0.52);
        const fd = addMesh(fan, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16), mats.black);
        fd.rotation.x = Math.PI / 2;
        addMesh(fan, new THREE.BoxGeometry(0.17, 0.025, 0.025), mats.safety);
        dyn.add(fan);
        R.fan = fan;
        R.ledMotor = addMesh(dyn, new THREE.SphereGeometry(0.02, 8, 6), mats.led, Tt.x + 0.12, Tt.y + 0.16, gz);
        // thanh cào (3 thanh)
        for (let k = 0; k < 3; k++) {
          const g = new THREE.Group();
          addMesh(g, new THREE.BoxGeometry(0.03, 0.09, Wc - 0.02), mats.safety, 0, -0.03, 0);
          for (let j = -1; j <= 1; j += 2) addMesh(g, new THREE.BoxGeometry(0.05, 0.04, 0.03), mats.frame, 0, 0.03, j * (Wc / 2 - 0.02));
          dyn.add(g);
          R.rakes.push(g);
        }
        // máng trượt cong
        const Ts = Tt.clone().add(n.clone().multiplyScalar(0.12));
        const pts = [
          [Ts.x, Ts.y, 0], [Ts.x + 0.14, Ts.y + 0.04, 0], [Ts.x + 0.4, Ts.y + 0.0, 0], [Ts.x + 0.72, Ts.y - 0.18, 0],
          [Ts.x + 1.0, Ts.y - 0.5, 0], [Ts.x + 1.3, Ts.y - 0.85, 0],
        ];
        const chuteW = Math.max(Wc + 0.08, 0.32);
        R.chuteCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
        const chute = addMesh(dyn, chuteGeometry(R.chuteCurve, chuteW, 0.09, 30), mats.equip);
        chute.userData.isChute = true;
        const Pe = R.chuteCurve.getPoint(1);
        [-1, 1].forEach((s) => {
          const Pm = R.chuteCurve.getPoint(0.55);
          pipeBetween(dyn, [Pm.x, Pm.y - 0.05, s * (chuteW / 2 - 0.02)], [Pm.x + 0.05, 0.02, s * (chuteW / 2 - 0.02)], 0.025, mats.frame);
          pipeBetween(dyn, [Pe.x - 0.05, Pe.y - 0.04, s * (chuteW / 2 - 0.02)], [Pe.x + 0.0, 0.02, s * (chuteW / 2 - 0.02)], 0.025, mats.frame);
        });
        // thùng chứa rác (Skip)
        const skipX = Pe.x + 0.42, skipW = Math.max(0.8, Wc + 0.3), skipH = 0.85, skipL = 0.9;
        R.skip = { x: skipX, w: skipW, h: skipH, l: skipL };
        box(dyn, skipL, 0.05, skipW, mats.blueDrum, skipX, 0.2, 0);
        box(dyn, skipL, skipH - 0.2, 0.04, mats.blueDrum, skipX, 0.2 + (skipH - 0.2) / 2, -skipW / 2);
        box(dyn, 0.04, skipH - 0.2, skipW, mats.blueDrum, skipX - skipL / 2, 0.2 + (skipH - 0.2) / 2, 0);
        box(dyn, 0.04, skipH - 0.2, skipW, mats.blueDrum, skipX + skipL / 2, 0.2 + (skipH - 0.2) / 2, 0);
        const sg = addMesh(dyn, new THREE.BoxGeometry(skipL, skipH - 0.2, 0.02), mats.glass, skipX, 0.2 + (skipH - 0.2) / 2, skipW / 2);
        sg.renderOrder = 5;
        [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
          const w = cyl(dyn, 0.09, 0.09, 0.05, mats.black, skipX + sx * skipL * 0.36, 0.09, sz * (skipW / 2 + 0.02), 14);
          w.rotation.x = Math.PI / 2;
        }));
        R.pileN = 40;
        R.pile = instanced(dyn, new THREE.BoxGeometry(0.1, 0.07, 0.1), mats.debrisB, R.pileN);
        R.pileMeta = Array.from({ length: R.pileN }, (_, i) => ({
          x: (rnd(i + 200) - 0.5) * (skipL - 0.2), z: (rnd(i + 300) - 0.5) * (skipW - 0.2), y: 0.25 + (i / R.pileN) * 0.5 + rnd(i + 5) * 0.05, s: 0.7 + rnd(i + 60) * 0.9, r: rnd(i + 8) * 6,
        }));
        // rác chuyển động (3 thanh cào × 3 mảnh)
        for (let k = 0; k < 3; k++) {
          for (let j = 0; j < 3; j++) {
            const m = chunk([mats.debrisA, mats.debrisB, mats.debrisC][(k + j) % 3], 0.085, k * 3 + j);
            m.userData.ignoreAutoFit = true;
            dyn.add(m);
            R.debris.push({ m, k, j });
          }
        }
        // tính quỹ đạo rơi tự do
        const vy0 = -0.8, yLand = 0.55;
        const dy = Pe.y - yLand;
        R.fall = { tf: (-vy0 + Math.sqrt(vy0 * vy0 + 19.6 * dy)) / 9.8, vy0, Pe, yLand };
        R.fall.vx = (skipX - Pe.x) / R.fall.tf;
        R.vChain = 0.5;
        R.tSlide = 1.5;
        layout.extent = { minX: x0 - 0.9, maxX: skipX + skipL / 2 + 0.3, minZ: -Wc / 2 - T - 0.1, maxZ: Wc / 2 + T + 0.7, maxY: Tt.y + 0.4 };
        layout.focus = [0.5, 1.4, 0];
      } else {
        // sàn thao tác + cào tay + khay ráo nước
        const px = XB + 1.0, pw = Wc + 0.9;
        box(dyn, 1.1, 0.06, pw, mats.frame, px, 1.56, 0, 0.5);
        for (let i = 0; i < 7; i++) box(dyn, 1.1, 0.02, 0.03, mats.black, px, 1.6, -pw / 2 + 0.12 + i * ((pw - 0.24) / 6), 0.5);
        [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => cyl(dyn, 0.03, 0.03, 1.4, mats.frame, px + sx * 0.5, 0.86, sz * (pw / 2 - 0.05), 10)));
        const rl = makeRailing(dyn, 1.1, 0.9, mats.safety, px, 1.59, -pw / 2 + 0.03);
        void rl;
        makeRailing(dyn, 1.1, 0.9, mats.safety, px, 1.59, pw / 2 - 0.03);
        // khay ráo nước đục lỗ + rác
        const tray = box(dyn, 0.5, 0.03, Math.min(0.6, pw - 0.2), mats.inox, px + 0.1, 1.64, 0);
        tray.rotation.z = 0.12;
        R.platDebris = [];
        for (let i = 0; i < 6; i++) {
          const m = chunk([mats.debrisA, mats.debrisB, mats.debrisC][i % 3], 0.08, i);
          m.position.set(px + 0.05 + (i % 3) * 0.12, 1.72, (rnd(i + 11) - 0.5) * 0.3);
          m.rotation.y = i;
          dyn.add(m);
        }
        // cào tay
        R.handle = addMesh(dyn, new THREE.CylinderGeometry(0.018, 0.018, 1, 8), mats.safety);
        R.rakeHead = new THREE.Group();
        addMesh(R.rakeHead, new THREE.BoxGeometry(0.03, 0.1, Math.min(Wc * 0.8, 0.5)), mats.frame);
        for (let i = -3; i <= 3; i++) addMesh(R.rakeHead, new THREE.BoxGeometry(0.1, 0.012, 0.01), mats.frame, -0.05, 0, i * Math.min(Wc * 0.8, 0.5) / 7);
        dyn.add(R.rakeHead);
        R.pivot = new THREE.Vector3(XB + 0.75, 1.75, 0);
        layout.extent = { minX: x0 - 0.9, maxX: Math.max(x1, px + 0.55) + 0.2, minZ: -pw / 2 - 0.1, maxZ: pw / 2 + 0.2, maxY: 2.6 };
        layout.focus = [0, 1.0, 0];
      }
      layout.front = { x0, x1, z: Wc / 2 + T, topY: basin.top };
      layout.water = { x0, x1, z0: -Wc / 2, z1: Wc / 2, y: Y0 + 0.5 };
      layout.noFoam = false;
      return R;
    },

    tick(R, { mats, ve, layout }, dt, t) {
      const { Wc, mech } = R;
      const over = !!ve.isOverflowing;
      const clog = clamp(num(ve.clogRisk, 0.1), 0, 1);
      const ratio = clamp(num(ve.waterLevelRatio, 0.72), 0.3, 1.1);
      const base = H * Math.min(ratio, 1);
      let up = base + (mech ? clog * 0.1 * H : clog * 0.42 * H);
      let down = base * 0.78 * (1 - 0.25 * (mech ? 0 : clog));
      if (ve.sandDeposition) down = Math.max(down, 0.25);
      if (over) {
        up = H + 0.04 + 0.025 * Math.sin(t * 7);
        down = H * 0.92;
      }
      up = Math.min(up, H + 0.06);
      R.lvUp = R.lvUp == null ? up : smooth(R.lvUp, up, dt);
      R.lvDown = R.lvDown == null ? down : smooth(R.lvDown, down, dt);
      R.up.scale.y = Math.max(0.01, R.lvUp);
      R.down.scale.y = Math.max(0.01, R.lvDown);
      layout.water.y = Y0 + R.lvUp;
      // Khóa màu nước thải thô thực tế (xám nâu đục #6b6456, tím đậm nếu Dệt nhuộm, turbidity >= 0.72)
      const rawHex = rawWastewaterHex(ve);
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.max(0.72, num(ve.turbidity, 0.72)) }, dt, 3, rawHex);
      R.jetIn?.setColor(rawHex);
      R.jetOut?.setColor(rawHex);
      // nước dâng sóng đỏ khi tràn
      if (over) {
        mats.water.emissive.set('#ff1d1d');
        mats.water.emissiveIntensity = 0.28 + 0.2 * Math.sin(t * 8);
      } else {
        mats.water.emissiveIntensity = smooth(mats.water.emissiveIntensity, 0, dt, 5);
      }
      const upAbs = Y0 + R.lvUp;
      const xAt = (y) => XB + (y - Y0) / Math.tan(ANG);

      // rác kẹt trên mặt song
      const clogVis = Math.ceil(R.clogN * (mech ? clog * 0.9 : clamp(clog * 1.25, 0, 1)));
      R.clogMeta.forEach((c, i) => {
        if (i >= clogVis) return R.clog.hide(i);
        const y = Y0 + 0.06 + c.ry * Math.max(0.05, R.lvUp - 0.1);
        R.clog.set(i, xAt(y) + n.x * (0.035 + c.off * 0.09), y, c.z, c.s, c.s * 0.8, c.s, c.r, -(Math.PI / 2 - ANG) * 0.3);
      });
      R.clog.commit();

      // rác trôi thượng lưu
      R.floats.forEach((f) => {
        const p = frac(t * f.sp + f.o);
        const xEnd = xAt(upAbs) - 0.1;
        f.m.position.set(lerp(R.x0 + 0.1, xEnd, p), upAbs + 0.012 + Math.sin(t * 2 + f.o * 9) * 0.01, f.z);
        f.m.rotation.y = t * 0.6 + f.o * 6;
        f.m.scale.setScalar(p > 0.93 && mech ? Math.max(0.01, (1 - p) / 0.07) : 1);
      });
      // rác nhỏ lọt khe
      const leakVis = R.gap > 20 ? Math.ceil(R.leakN * clamp((R.gap - 20) / 30 + 0.3, 0, 1)) : 0;
      R.leakMeta.forEach((l, i) => {
        if (i >= leakVis) return R.leak.hide(i);
        const p = frac(t * l.sp + l.o);
        R.leak.set(i, lerp(R.xs, R.x1 - 0.1, p), Y0 + R.lvDown + 0.01, l.z, p < 0.06 ? p / 0.06 : p > 0.92 ? (1 - p) / 0.08 : 1);
      });
      R.leak.commit();

      if (mech) {
        const broken = !!ve.equipmentBroken;
        const v = broken ? 0 : R.vChain;
        const { B, Tt, rs, Lf, arc, Ltot } = R.loop;
        const loopPt = (s) => {
          s = ((s % Ltot) + Ltot) % Ltot;
          if (s < Lf) return { x: B.x + d.x * s + n.x * 0.07, y: B.y + d.y * s + n.y * 0.07, a: ANG };
          if (s < Lf + arc) {
            const th = (s - Lf) / rs;
            const cx = Tt.x - n.x * 0.02, cy = Tt.y - n.y * 0.02;
            return { x: cx + rs * (Math.cos(th) * n.x + Math.sin(th) * d.x), y: cy + rs * (Math.cos(th) * n.y + Math.sin(th) * d.y), a: ANG + th };
          }
          if (s < 2 * Lf + arc) {
            const u = s - Lf - arc;
            return { x: Tt.x - n.x * 0.11 - d.x * u, y: Tt.y - n.y * 0.11 - d.y * u, a: ANG + Math.PI };
          }
          const th = (s - 2 * Lf - arc) / rs;
          const cx = B.x - n.x * 0.02, cy = B.y - n.y * 0.02;
          return { x: cx + rs * (-Math.cos(th) * n.x - Math.sin(th) * d.x), y: cy + rs * (-Math.cos(th) * n.y - Math.sin(th) * d.y), a: ANG + Math.PI + th };
        };
        const dist = t * v;
        R.rakes.forEach((g, k) => {
          const P = loopPt(dist + (k * Ltot) / 3);
          g.position.set(P.x, P.y, 0);
          g.rotation.z = P.a;
        });
        const ang = dist / rs;
        R.sprockets.forEach((g) => (g.rotation.z = -ang));
        if (R.shaft) R.shaft.rotation.z = -ang;
        if (R.fan) R.fan.rotation.z = -ang * 9;
        R.ledMotor.material.emissiveIntensity = broken ? 0 : 1.2;
        // rác được kéo lên → trượt máng cong → rơi tự do vào thùng
        const Pe = R.fall.Pe;
        R.debris.forEach(({ m, k, j }) => {
          const s = (((dist + (k * Ltot) / 3) % Ltot) + Ltot) % Ltot;
          const zOff = (j - 1) * Wc * 0.26;
          if (s < Lf) {
            const sc = Math.min(1, s / 0.25);
            m.visible = true;
            m.position.set(B.x + d.x * s + n.x * 0.1 + d.x * (0.06 + 0.04 * j), B.y + d.y * s + n.y * 0.1 + d.y * (0.06 + 0.04 * j), zOff);
            m.scale.setScalar(sc);
            m.rotation.set(0.3 * j, s * 2, 0.2 * k);
          } else {
            const tau = (s - Lf) / Math.max(v, 0.0001);
            if (v === 0 || tau > R.tSlide + R.fall.tf) {
              m.visible = false;
            } else if (tau <= R.tSlide) {
              const p = Math.pow(tau / R.tSlide, 1.4);
              const P = R.chuteCurve.getPoint(p);
              m.visible = true;
              m.scale.setScalar(1);
              m.position.set(P.x, P.y + 0.05, zOff);
              m.rotation.set(tau * 2 + j, tau * 3, tau);
            } else {
              const sf = tau - R.tSlide;
              m.visible = true;
              m.scale.setScalar(1);
              m.position.set(Pe.x + R.fall.vx * sf, Pe.y + R.fall.vy0 * sf - 4.9 * sf * sf, zOff);
              m.rotation.set(sf * 9, sf * 7, sf * 5);
            }
          }
        });
        // rác tích tụ trong thùng
        const fill = frac(t / 75);
        const vis = Math.floor(fill * R.pileN * (0.35 + 0.65 * clamp(1 - clog * 0.4, 0, 1)));
        R.pileMeta.forEach((c, i) => {
          if (i >= vis) return R.pile.hide(i);
          R.pile.set(i, R.skip.x + c.x, c.y, c.z, c.s, c.s, c.s, c.r);
        });
        R.pile.commit();
      } else {
        // cào tay: đầu cào chạy lên xuống trên mặt song
        const s = 0.35 + 0.95 * (0.5 + 0.5 * Math.sin(t * 0.9));
        const hx = XB + d.x * s + n.x * 0.05, hy = Y0 + d.y * s + n.y * 0.05;
        R.rakeHead.position.set(hx, hy, 0);
        R.rakeHead.rotation.z = ANG;
        const head = new THREE.Vector3(hx, hy, 0);
        const dir = R.pivot.clone().sub(head);
        const len = dir.length();
        R.handle.scale.set(1, len, 1);
        R.handle.position.copy(head).add(R.pivot).multiplyScalar(0.5);
        R.handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      }
    },
  });
}

// ===========================================================================
// 2) OIL — Bể tách dầu mỡ CPI + Skimmer đổ phuy 200L
// ===========================================================================
export function createOIL(opts = {}) {
  const Y0 = 0.25, Hin = 2.0, T = 0.2;
  const WEIR_H = 1.38;
  const BASE_WATER = WEIR_H + 0.05;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [clamp(num(p.hrtMin, 30), 5, 60), p.operationMode, Math.round(num(m.volumeM3, 3) * 5)].join('|'),

    build({ dyn, mats, params, ve, metrics, layout, compact }) {
      const hrt = clamp(num(params.hrtMin, 30), 5, 60);
      const mech = params.operationMode === 'mechanical' || params.operationMode === 'auto';
      const vol = Math.max(0.5, num(metrics.volumeM3, 3));
      const D = Math.max(1.5, Math.sqrt(vol / (1.8 * 2.8)));
      const L = Math.max(2.9 + hrt * 0.06, vol / (D * 1.8));
      const leak = !mech && hrt < 24;
      const R = { L, D, hrt, mech, leak, lv: null, lvEff: null, WEIR_H };
      const rnd = (i) => frac(Math.sin(i * 12.9898 + 7.1) * 43758.5453);
      const basin = buildBasin(dyn, { W: L, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      const xA = -L / 2 + 0.14 * L, xP0 = -L / 2 + 0.2 * L, xP1 = -L / 2 + 0.5 * L, xB = -L / 2 + 0.62 * L, xW = L / 2 - 0.55;
      R.xB = xB;
      R.xW = xW;
      // Tách riêng khối nước khoang tách dầu (trước xW) và khoang thu nước sau ngưỡng tràn (thấp hơn đỉnh xW ~0.25m)
      R.water = waterBox(dyn, -L / 2, xW - 0.05, -D / 2, D / 2, Y0, mats.water);
      const effWaterMat = mats.addWater();
      R.effWaterMat = effWaterMat;
      R.waterEff = waterBox(dyn, xW + 0.05, L / 2, -D / 2, D / 2, Y0, effWaterMat);
      // Màng nước mỏng tràn qua đỉnh ngưỡng tràn xW chảy vào khoang thu
      R.weirCrest = addMesh(dyn, new THREE.BoxGeometry(0.16, 1, D - 0.04), effWaterMat, xW + 0.01, Y0 + WEIR_H, 0, { cast: false, receive: false });
      R.weirCrest.renderOrder = 4;
      R.weirNappe = addMesh(dyn, new THREE.BoxGeometry(0.045, 1, D - 0.06), effWaterMat, xW + 0.095, Y0 + WEIR_H - 0.12, 0, { cast: false, receive: false });
      R.weirNappe.rotation.z = 0.22;
      R.weirNappe.renderOrder = 4;
      // vách ngăn hướng dòng
      box(dyn, 0.08, Hin - 0.5, D - 0.04, mats.structure, xA, Y0 + 0.5 + (Hin - 0.5) / 2, 0); // vách A: chui đáy
      if (leak) {
        box(dyn, 0.08, 0.4, D - 0.04, mats.structure, xB, Y0 + 1.0 + 0.2, 0);
        box(dyn, 0.08, Hin - 1.4 - 0.0, D - 0.04, mats.structure, xB, Y0 + 1.6 + (Hin - 1.6) / 2, 0);
      } else {
        box(dyn, 0.08, Hin - 1.0, D - 0.04, mats.structure, xB, Y0 + 1.0 + (Hin - 1.0) / 2, 0); // vách B giữ váng dầu
      }
      box(dyn, 0.1, WEIR_H, D - 0.04, mats.structure, xW, Y0 + WEIR_H / 2, 0); // ngưỡng tràn ra
      box(dyn, 0.11, 0.025, D - 0.02, mats.inox, xW, Y0 + WEIR_H + 0.01, 0); // nẹp inox đỉnh ngưỡng tràn
      // cụm tấm nghiêng CPI
      const Lp = xP1 - xP0, np = Math.max(3, Math.floor(Lp / 0.11));
      const plates = instanced(dyn, new THREE.BoxGeometry(0.9, 0.012, D - 0.12), mats.equip, np);
      plates.mesh.castShadow = true;
      for (let i = 0; i < np; i++) plates.set(i, xP0 + 0.1 + (i * (Lp - 0.2)) / (np - 1), Y0 + 0.82, 0, 1, 1, 1, 0, Math.PI / 4);
      plates.commit();
      box(dyn, Lp + 0.35, 0.04, D - 0.06, mats.equip, (xP0 + xP1) / 2, Y0 + 0.4, 0);
      [-1, 1].forEach((s) => [xP0 - 0.05, xP1 + 0.05].forEach((x) => cyl(dyn, 0.02, 0.02, 0.95, mats.equip, x, Y0 + 0.88, s * (D / 2 - 0.05), 8)));
      const cols = [];
      for (let i = 0; i < 6; i++) [-1, 1].forEach((s) => cols.push({ x: xP0 + 0.15 + (i * (Lp - 0.3)) / 5, z: s * D * 0.25, y0: Y0 + 0.5 }));
      R.oilDrops = createBubbleColumns(dyn, cols, 4, mats.oil, 0.02, 3);
      // ống vào / ra + mặt bích van khóa đỏ + dòng chảy parabol IN / OUT + nhãn
      const stubO = compact ? 0.2 : 0.9;
      pipeBetween(dyn, [-L / 2 - T - stubO, top - 0.42, 0], [-L / 2 + 0.14, top - 0.42, 0], 0.1, mats.pipePvc);
      pipeBetween(dyn, [L / 2 - 0.28, Y0 + 0.86, 0], [L / 2 + T + (compact ? 0.2 : 0.55), Y0 + 0.86, 0], 0.1, mats.pipePvc);
      if (!compact) {
        addPipeFlange(dyn, [-L / 2 - T - 0.35, top - 0.42, 0], 'x', 0.1, mats.frame, { withValve: true, valveMat: mats.redValve });
        addPipeFlange(dyn, [L / 2 + T + 0.25, Y0 + 0.86, 0], 'x', 0.1, mats.frame);
      }
      const rawHex = rawWastewaterHex(ve);
      R.jetIn = createFlowJet(dyn, {
        from: [-L / 2 + 0.14, top - 0.42, 0],
        to: [-L / 2 + 0.36, Y0 + BASE_WATER, 0],
        radius: 0.048,
        colorHex: rawHex,
        mats,
        layout,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [L / 2 + T + 0.55, Y0 + 0.86, 0],
        to: [L / 2 + T + 1.0, Y0 + 0.22, 0],
        radius: 0.048,
        colorHex: rawHex,
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-L / 2 - T - 0.65, top + 0.02, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.9, mats, layout });
      addFlowArrow(dyn, { pos: [L / 2 + T + 0.5, Y0 + 1.32, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.9, mats, layout });
      // Luồng giọt nước thủy lực CPI: IN -> chui dưới vách A -> xuyên cụm tấm nghiêng CPI -> chui dưới vách B -> tràn ngưỡng xW -> OUT
      addWaterPathDrops(
        dyn,
        [
          [-L / 2 - T - 0.65, top - 0.42, 0],
          [-L / 2 + 0.25, Y0 + 1.18, 0],
          [xA - 0.12, Y0 + 0.26, 0],
          [xA + 0.16, Y0 + 0.26, 0],
          [xP0, Y0 + 0.72, 0],
          [(xP0 + xP1) / 2, Y0 + 0.84, 0],
          [xP1, Y0 + 0.86, 0],
          [xB, Y0 + 0.58, 0],
          [(xB + xW) / 2, Y0 + 1.05, 0],
          [xW, Y0 + WEIR_H + 0.08, 0],
          [L / 2 - 0.24, Y0 + 0.92, 0],
          [L / 2 + T + 0.55, Y0 + 0.86, 0],
        ],
        { count: 16, radius: 0.058, speed: 0.18, colorHex: '#38bdf8', mats, layout }
      );
      // lớp váng dầu vàng nâu
      R.oil = waterBox(dyn, -L / 2 + 0.06, xB - 0.05, -D / 2 + 0.04, D / 2 - 0.04, 0, mats.oil);
      if (leak) {
        R.leakN = 14;
        R.leakInst = instanced(dyn, new THREE.SphereGeometry(0.07, 8, 5), mats.oil, R.leakN);
        R.leakMeta = Array.from({ length: R.leakN }, (_, i) => ({ o: rnd(i + 1), z: (rnd(i + 30) - 0.5) * (D - 0.3), sp: 0.07 + rnd(i + 8) * 0.06, s: 0.6 + rnd(i + 14) }));
      }
      if (mech) {
        // Belt Skimmer treo trên cầu thao tác
        const xs = (xP1 + xB) / 2;
        box(dyn, 0.22, 0.1, D + 2 * T + 0.5, mats.frame, xs, top + 0.1, 0);
        const upY = top + 0.35, lowY = BASE_WATER + Y0 - 0.07, Lb = upY - lowY;
        R.belt = { xs, upY, lowY, Lb, r: 0.1 };
        const zb = -0.1;
        [-1, 1].forEach((s) => {
          box(dyn, 0.012, Lb, 0.3, mats.rubber, xs + s * 0.1, (upY + lowY) / 2, zb);
          pipeBetween(dyn, [xs + s * 0.12, lowY, zb + 0.18], [xs + s * 0.12, top + 0.1, zb + 0.18], 0.012, mats.frame);
          pipeBetween(dyn, [xs + s * 0.12, lowY, zb - 0.18], [xs + s * 0.12, top + 0.1, zb - 0.18], 0.012, mats.frame);
        });
        R.pulleys = [upY, lowY].map((y) => {
          const g = new THREE.Group();
          g.position.set(xs, y, zb);
          const c = addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.32, 18), mats.inox);
          c.rotation.x = Math.PI / 2;
          addMesh(g, new THREE.BoxGeometry(0.17, 0.02, 0.34), mats.safety);
          dyn.add(g);
          return g;
        });
        R.cleatN = 10;
        R.cleats = instanced(dyn, new THREE.BoxGeometry(0.035, 0.03, 0.3), mats.oil, R.cleatN);
        // mô-tơ + trough thu váng
        box(dyn, 0.26, 0.2, 0.2, mats.blue, xs - 0.05, top + 0.28, zb + 0.4);
        const mt = cyl(dyn, 0.09, 0.09, 0.28, mats.blue, xs - 0.05, top + 0.28, zb + 0.62);
        mt.rotation.x = Math.PI / 2;
        box(dyn, 0.3, 0.09, 0.36, mats.inox, xs + 0.28, top + 0.2, zb);
        box(dyn, 0.28, 0.01, 0.34, mats.oil, xs + 0.28, top + 0.252, zb);
        // ống nhỏ → phuy sắt 200L
        const xd = L / 2 + T + (compact ? 0.38 : 0.65);
        const tube = pipeCurve(dyn, [[xs + 0.3, top + 0.16, zb], [xs + 0.7, top + 0.3, zb], [L / 2 + T + 0.2, top + 0.32, zb], [xd, top + 0.3, zb], [xd, 1.2, zb], [xd, 0.98, zb]], 0.02, mats.hose, { tension: 0.04, seg: 80 });
        R.tubeCurve = tube.userData.curve;
        R.dropMeshes = Array.from({ length: 5 }, () => addMesh(dyn, new THREE.SphereGeometry(0.03, 8, 6), mats.oil));
        const drum = new THREE.Group();
        drum.position.set(xd, 0, zb);
        addMesh(drum, new THREE.CylinderGeometry(0.285, 0.285, 0.88, 28), mats.blueDrum, 0, 0.44, 0);
        [0.2, 0.44, 0.68].forEach((y) => addMesh(drum, new THREE.TorusGeometry(0.287, 0.012, 6, 28), mats.blueDrum, 0, y, 0).rotation.set(Math.PI / 2, 0, 0));
        const lid = addMesh(drum, new THREE.CylinderGeometry(0.1, 0.285, 0.1, 24), mats.blueDrum, 0, 0.93, 0);
        void lid;
        addMesh(drum, new THREE.BoxGeometry(0.06, 0.62, 0.02), mats.black, 0, 0.44, 0.288);
        R.gauge = addMesh(drum, new THREE.BoxGeometry(0.04, 1, 0.01), mats.oil, 0, 0.13, 0.297);
        dyn.add(drum);
        R.drum = drum;
        // cảnh báo mác
        box(dyn, 0.24, 0.12, 0.01, mats.safety, xd, 0.5, zb + 0.292 + 0.01);
      } else {
        // thủ công: vợt hớt váng + xô
        const bx = L / 2 + T + 0.55;
        cyl(dyn, 0.17, 0.14, 0.34, mats.debrisA, bx, 0.17, 0.5);
        const pad = box(dyn, 0.22, 0.01, 0.3, mats.frame, bx - 0.3, 0.9, 0.0);
        pad.rotation.z = 0.25;
        const h = cyl(dyn, 0.014, 0.014, 1.5, mats.safety, bx - 0.55, 0.85, 0.05);
        h.rotation.z = 0.28;
      }
      layout.extent = { minX: -L / 2 - T - 0.95, maxX: L / 2 + T + (mech ? 1.3 : 1.0), minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: top + 0.8 };
      layout.front = { x0: -L / 2, x1: L / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -L / 2, x1: L / 2, z0: -D / 2, z1: D / 2, y: Y0 + BASE_WATER };
      layout.focus = [0, 1.0, 0];
      return R;
    },

    tick(R, { mats, ve, layout }, dt, t) {
      const ratio = clamp(num(ve.waterLevelRatio, 0.72), 0.3, 1.1);
      // Mực nước trước ngưỡng tràn luôn cao hơn đỉnh xW để tạo dòng tràn; khoang thu sau xW thấp hơn đỉnh xW ~0.25m
      const target = Math.max(R.WEIR_H + 0.045, Hin * Math.min(ratio, 1.0)) + (ve.isOverflowing ? 0.03 * Math.sin(t * 6) + 0.04 : 0);
      const targetEff = ve.isOverflowing ? R.WEIR_H - 0.06 + 0.02 * Math.sin(t * 7) : R.WEIR_H - 0.25;
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt);
      R.lvEff = R.lvEff == null ? targetEff : smooth(R.lvEff, targetEff, dt);
      R.water.scale.y = Math.max(0.01, R.lv);
      R.waterEff.scale.y = Math.max(0.01, R.lvEff);
      const waterY = Y0 + R.lv;
      const waterEffY = Y0 + R.lvEff;
      layout.water.y = waterY;

      // Khóa màu nước thải thô thực tế (xám nâu đục #6b6456, tím đậm nếu Dệt nhuộm, turbidity >= 0.72)
      const rawHex = rawWastewaterHex(ve);
      const effHex = '#' + mixHex(rawHex, '#7c7666', 0.25).getHexString();
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.max(0.72, num(ve.turbidity, 0.72)) }, dt, 3, rawHex);
      updateWaterMaterial(R.effWaterMat, { ...ve, turbidity: Math.max(0.68, num(ve.turbidity, 0.72) - 0.04) }, dt, 3, effHex);
      R.jetIn?.setColor(rawHex);
      R.jetOut?.setColor(effHex);

      // Màng nước mỏng tràn qua đỉnh ngưỡng tràn xW đổ vào khoang thu
      const crestH = Math.max(0.026, R.lv - R.WEIR_H);
      R.weirCrest.scale.y = crestH;
      R.weirCrest.position.y = Y0 + R.WEIR_H + crestH / 2 + 0.005 * Math.sin(t * 6);
      const dropH = Math.max(0.08, (Y0 + R.WEIR_H + crestH) - waterEffY + 0.04);
      R.weirNappe.scale.y = dropH;
      R.weirNappe.position.y = waterEffY + dropH * 0.48;
      R.weirNappe.position.x = R.xW + 0.088 + 0.004 * Math.sin(t * 10);

      const clog = clamp(num(ve.clogRisk, 0.2), 0, 1);
      const thick = R.mech ? 0.025 : 0.045 + clog * 0.16 + (R.hrt < 15 ? 0.03 : 0);
      R.oil.position.y = waterY - 0.004;
      R.oil.scale.y = smooth(R.oil.scale.y, thick, dt, 2);
      R.oilDrops.update(t, waterY - 0.05, 0.85, 0.05);
      if (R.leak) {
        const vis = Math.ceil(R.leakN * clamp((24 - R.hrt) / 14 + 0.25, 0, 1));
        const x0 = R.xB + 0.1, x1 = R.L / 2 - 0.65;
        R.leakMeta.forEach((l, i) => {
          if (i >= vis) return R.leakInst.hide(i);
          const p = frac(t * l.sp + l.o);
          R.leakInst.set(i, lerp(x0, x1, p), waterY + 0.004, l.z, l.s * (0.6 + 0.4 * Math.sin(p * 3.14)), 0.14, l.s * 0.8);
        });
        R.leakInst.commit();
      }
      if (R.mech) {
        const { xs, upY, lowY, Lb, r } = R.belt;
        const spd = ve.equipmentBroken ? 0 : 0.22;
        const loopLen = 2 * Lb + Math.PI * 2 * r;
        for (let i = 0; i < R.cleatN; i++) {
          let s = frac(t * spd / loopLen * 1 + i / R.cleatN) * loopLen;
          let x, y, rz = 0;
          if (s < Lb) { x = xs + r; y = lowY + s; }
          else if (s < Lb + Math.PI * r) { const th = (s - Lb) / r; x = xs + Math.cos(th) * r; y = upY + Math.sin(th) * r; rz = th - Math.PI / 2; }
          else if (s < 2 * Lb + Math.PI * r) { x = xs - r; y = upY - (s - Lb - Math.PI * r); }
          else { const th = (s - 2 * Lb - Math.PI * r) / r; x = xs - Math.cos(th) * r; y = lowY - Math.sin(th) * r; rz = th + Math.PI / 2; }
          R.cleats.set(i, x, y, -0.1, 1, 1, 1, 0, rz);
        }
        R.cleats.commit();
        const ang = (t * spd) / r;
        R.pulleys.forEach((g) => (g.rotation.z = -ang));
        R.dropMeshes.forEach((m, i) => {
          const P = R.tubeCurve.getPointAt(frac(t * 0.16 + i / 5));
          m.position.copy(P);
        });
        const f = frac(t / 50);
        R.gauge.scale.y = Math.max(0.02, 0.58 * f);
        R.gauge.position.y = 0.15 + (0.58 * f) / 2;
      }
    },
  });
}

// ===========================================================================
// 3) EQ — Bể điều hòa (2 bơm chìm auto-coupling, khuấy chìm / sục khí thô)
// ===========================================================================
export function createEQ(opts = {}) {
  const Y0 = 0.3, T = 0.22, Hin = 3.4;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [p.mixingType, clamp(num(p.hrtHours, 6), 1, 12), Math.round(num(m.volumeM3, 37) * 4)].join('|'),

    build({ dyn, mats, params, ve, metrics, layout, compact }) {
      const hrt = clamp(num(params.hrtHours, 6), 1, 12);
      const air = params.mixingType === 'air';
      const vol = Math.max(5, num(metrics.volumeM3, 37));
      const area = vol / Hin;
      const L = Math.max(3.4 + 0.1 * hrt, Math.sqrt(area * 2));
      const D = Math.max(2.4, area / L, L * 0.45);
      const R = { L, D, hrt, air, lv: null };
      const basin = buildBasin(dyn, { W: L, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      R.water = waterBox(dyn, -L / 2, L / 2, -D / 2, D / 2, Y0, mats.water);
      // thước đo mực nước
      box(dyn, 0.05, Hin, 0.012, mats.white, -L / 2 + 0.14, Y0 + Hin / 2, -D / 2 + 0.01, 1);
      for (let i = 0; i <= 6; i++) box(dyn, 0.13, 0.02, 0.014, mats.black, -L / 2 + 0.14, Y0 + 0.1 + i * 0.5, -D / 2 + 0.012, 1);
      // ống vào + mặt bích + dòng nước parabol IN + mũi tên IN
      const rawHex = rawWastewaterHex(ve);
      pipeBetween(dyn, [-L / 2 - T - (compact ? 0.22 : 0.9), top - 0.5, -D * 0.2], [-L / 2 + 0.2, top - 0.5, -D * 0.2], 0.12, mats.pipePvc);
      if (!compact) addPipeFlange(dyn, [-L / 2 - T - 0.35, top - 0.5, -D * 0.2], 'x', 0.12, mats.frame);
      R.jetIn = createFlowJet(dyn, {
        from: [-L / 2 + 0.2, top - 0.5, -D * 0.2],
        to: [-L / 2 + 0.72, Y0 + Hin * 0.72, -D * 0.2],
        radius: 0.055,
        colorHex: rawHex,
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-L / 2 - T - 0.65, top - 0.02, -D * 0.2], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.95, mats, layout });

      // 2 bơm chìm gắn thanh trượt dẫn hướng + ống đẩy van 1 chiều
      const zp = -D / 2 + 0.55;
      R.pumps = [];
      [L / 2 - 0.65, L / 2 - 1.4].forEach((px, i) => {
        [-1, 1].forEach((s) => cyl(dyn, 0.014, 0.014, top + 0.3 - Y0, mats.inox, px + s * 0.09, Y0 + (top + 0.3 - Y0) / 2, zp - 0.12, 8));
        box(dyn, 0.4, 0.1, 0.34, mats.frame, px, Y0 + 0.05, zp - 0.02); // chân auto-coupling
        box(dyn, 0.3, 0.08, 0.12, mats.frame, px, top + 0.28, zp - 0.12); // giá dẫn hướng trên
        const body = cyl(dyn, 0.17, 0.17, 0.5, mats.blue, px, Y0 + 0.4, zp, 22);
        void body;
        cyl(dyn, 0.12, 0.17, 0.1, mats.frame, px, Y0 + 0.7, zp, 22);
        const led = addMesh(dyn, new THREE.SphereGeometry(0.018, 8, 6), mats.led, px + 0.14, Y0 + 0.55, zp + 0.1);
        R.pumps.push(led);
        pipeBetween(dyn, [px, Y0 + 0.7, zp], [px, top + 0.45, zp], 0.05, mats.pipeBlue); // ống đẩy
        cyl(dyn, 0.09, 0.09, 0.22, mats.frame, px, top + 0.12, zp, 16); // van 1 chiều
        cyl(dyn, 0.075, 0.075, 0.04, mats.frame, px, top + 0.26, zp, 12);
        const wheel = addMesh(dyn, new THREE.TorusGeometry(0.07, 0.01, 6, 14), mats.safety, px, top + 0.34, zp);
        wheel.rotation.x = Math.PI / 2;
        pipeCurve(dyn, [[px + 0.13, Y0 + 0.6, zp + 0.1], [px + 0.25, Y0 + 1.0, zp - 0.2], [px + 0.1, top - 0.1, zp - 0.45], [px + 0.1, top + 0.3, zp - 0.4]], 0.01, mats.black, { tension: 0.3, seg: 30, radial: 6 });
      });
      const eqOutX = compact ? 0.28 : 0.7;
      pipeBetween(dyn, [L / 2 - 1.4, top + 0.45, zp], [L / 2 + T + eqOutX, top + 0.45, zp], 0.05, mats.pipeBlue);
      pipeBetween(dyn, [L / 2 + T + eqOutX, top + 0.45, zp], [L / 2 + T + eqOutX, 0.78, zp], 0.05, mats.pipeBlue);
      if (!compact) {
        pipeBetween(dyn, [L / 2 + T + 0.7, 0.78, zp], [L / 2 + T + 1.05, 0.78, zp], 0.05, mats.pipeBlue);
        addPipeFlange(dyn, [L / 2 + T + 0.86, 0.78, zp], 'x', 0.055, mats.frame, { withValve: true, valveMat: mats.redValve });
      }
      R.jetOut = createFlowJet(dyn, {
        from: [L / 2 + T + 1.05, 0.78, zp],
        to: [L / 2 + T + 1.48, 0.12, zp],
        radius: 0.042,
        colorHex: rawHex,
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [L / 2 + T + 0.7, top + 0.85, zp], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.95, mats, layout });
      // Luồng giọt nước bể Điều hòa: IN -> xoáy vòng trộn đều trong bể -> bơm chìm hút đẩy lên ống ra OUT
      addWaterPathDrops(
        dyn,
        [
          [-L / 2 - T - 0.65, top - 0.5, -D * 0.2],
          [-L / 2 + 0.58, Y0 + Hin * 0.62, -D * 0.16],
          [-L * 0.12, Y0 + Hin * 0.45, D * 0.28],
          [L * 0.2, Y0 + Hin * 0.38, D * 0.22],
          [L * 0.12, Y0 + Hin * 0.28, -D * 0.22],
          [-L * 0.14, Y0 + Hin * 0.26, 0],
          [L / 2 - 0.65, Y0 + 0.48, zp],
          [L / 2 - 0.65, top + 0.45, zp],
          [L / 2 + T + 0.7, top + 0.45, zp],
          [L / 2 + T + 0.7, 0.78, zp],
          [L / 2 + T + 1.05, 0.78, zp],
        ],
        { count: 18, radius: 0.068, speed: 0.16, colorHex: '#38bdf8', mats, layout }
      );

      // dây phao báo mức
      const fx = -L / 2 + 1.1, fz = -D / 2 + 0.4;
      box(dyn, 0.14, 0.05, 0.14, mats.frame, fx, top + 0.1, fz);
      pipeBetween(dyn, [fx, top + 0.08, fz], [fx, Y0 + 0.7, fz], 0.006, mats.black);
      cyl(dyn, 0.04, 0.04, 0.1, mats.frame, fx, Y0 + 0.65, fz, 10);
      const fm = createFloatMat();
      mats.all.push(fm);
      R.float = addMesh(dyn, new THREE.SphereGeometry(0.085, 14, 10), fm, fx, Y0 + 1.5, fz);
      R.floatX = fx;

      if (!air) {
        // 2 máy khuấy chìm cánh chân vịt
        R.props = [];
        [-D * 0.22, D * 0.24].forEach((z, i) => {
          const mx = -L * 0.12 - i * 0.2;
          cyl(dyn, 0.03, 0.03, top + 0.2 - Y0 - 0.3, mats.inox, mx, Y0 + 0.3 + (top + 0.2 - Y0 - 0.3) / 2, z, 10);
          box(dyn, 0.22, 0.07, 0.12, mats.frame, mx, top + 0.1, z);
          const body = cyl(dyn, 0.12, 0.12, 0.55, mats.blue, mx, Y0 + 0.62, z, 20);
          body.rotation.z = Math.PI / 2;
          const cap = addMesh(dyn, new THREE.SphereGeometry(0.12, 14, 10), mats.blue, mx - 0.27, Y0 + 0.62, z);
          void cap;
          const prop = makePropeller(dyn, 0.3, mats.inox, 3);
          prop.position.set(mx + 0.32, Y0 + 0.62, z);
          R.props.push(prop);
        });
        // dòng xoáy hạt chảy vòng
        R.swirlN = 44;
        R.swirl = instanced(dyn, new THREE.SphereGeometry(0.035, 8, 6), mats.bubble, R.swirlN);
      } else {
        // dàn ống đục lỗ đáy + cột bọt khí thô
        const cols = [];
        const xs0 = -L / 2 + 0.55, xs1 = L / 2 - 0.55;
        const zs = [-D * 0.3, 0, D * 0.3];
        zs.forEach((z) => {
          pipeBetween(dyn, [xs0, Y0 + 0.12, z], [xs1, Y0 + 0.12, z], 0.035, mats.pipePvc);
          const no = Math.max(3, Math.floor((xs1 - xs0) / 0.4));
          for (let i = 0; i <= no; i++) {
            const x = xs0 + (i * (xs1 - xs0)) / no;
            cyl(dyn, 0.012, 0.012, 0.03, mats.black, x, Y0 + 0.16, z, 6);
            cols.push({ x, z, y0: Y0 + 0.2 });
          }
        });
        pipeBetween(dyn, [xs0, Y0 + 0.12, zs[0]], [xs0, Y0 + 0.12, zs[2]], 0.04, mats.pipePvc);
        pipeBetween(dyn, [xs0, Y0 + 0.12, zs[0]], [xs0, top + 0.35, zs[0]], 0.04, mats.pipeBlue);
        pipeBetween(dyn, [xs0, top + 0.35, zs[0]], [-L / 2 - T - 0.6, top + 0.35, zs[0]], 0.04, mats.pipeBlue);
        pipeBetween(dyn, [-L / 2 - T - 0.6, top + 0.35, zs[0]], [-L / 2 - T - 0.6, 0.5, zs[0]], 0.04, mats.pipeBlue);
        R.bubbles = createBubbleColumns(dyn, cols, 6, mats.bubble, 0.04, 17);
      }
      R.lamp = addMesh(dyn, new THREE.SphereGeometry(0.09, 12, 8), mats.lamp, L / 2 - 0.1, top + 0.35, -D / 2 + 0.1);
      cyl(dyn, 0.015, 0.015, 0.3, mats.frame, L / 2 - 0.1, top + 0.15, -D / 2 + 0.1, 8);
      layout.extent = { minX: -L / 2 - T - 0.95, maxX: L / 2 + T + 0.95, minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: top + 0.6 };
      layout.front = { x0: -L / 2, x1: L / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -L / 2, x1: L / 2, z0: -D / 2, z1: D / 2, y: Y0 + Hin * 0.72 };
      layout.focus = [0, 1.5, 0];
      return R;
    },

    tick(R, { dyn, mats, ve, layout, isDry, hasAir }, dt, t) {
      const shock = R.hrt < 4 ? clamp((4 - R.hrt) / 2, 0, 1) : 0;
      const ratio = clamp(num(ve.waterLevelRatio, 0.72), 0.3, 1.1);
      let target = Hin * Math.min(ratio, 1);
      target += Hin * (0.035 + shock * 0.05) * Math.sin(t * (0.45 + shock * 2.2)); // mực nước dao động nhịp nhàng
      if (ve.isOverflowing) target = Hin + 0.03 + 0.03 * Math.sin(t * 6);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 4);
      R.water.scale.y = Math.max(0.01, R.lv);
      const waterY = Y0 + R.lv;
      layout.water.y = waterY;
      // Khóa màu nước thải thô thực tế (xám nâu đục #6b6456, tím đậm nếu Dệt nhuộm, turbidity >= 0.72)
      const rawHex = rawWastewaterHex(ve);
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.max(0.72, num(ve.turbidity, 0.72)) }, dt, 3, rawHex);
      R.jetIn?.setColor(rawHex);
      R.jetOut?.setColor(rawHex);
      R.float.position.set(R.floatX + Math.sin(t * 1.3) * 0.015, waterY - 0.03, R.float.position.z);
      // rung sốc lưu lượng
      dyn.position.x = !isDry && shock > 0 ? Math.sin(t * 41) * 0.008 * shock : 0;
      dyn.position.z = !isDry && shock > 0 ? Math.cos(t * 37) * 0.005 * shock : 0;
      const blink = !isDry && shock > 0 && !ve.isOverflowing ? (Math.sin(t * 7) > 0 ? 1.6 : 0.05) : 0;
      R.lamp.material.emissiveIntensity = blink;
      R.pumps.forEach((p, i) => (p.material.emissiveIntensity = isDry ? 0.2 : 0.8 + 0.5 * Math.sin(t * 3 + i)));
      if (!R.air) {
        if (!isDry) R.props.forEach((p, i) => (p.rotation.x -= dt * (13 + i)));
        // hạt xoáy theo vòng quanh bể
        const lx = R.L - 1.0, lz = R.D - 1.0, P = 2 * (lx + lz);
        for (let i = 0; i < R.swirlN; i++) {
          if (isDry) {
            R.swirl.hide(i);
            continue;
          }
          const u = frac(t * 0.45 / P + i / R.swirlN) * P;
          let x, z;
          if (u < lx) { x = -lx / 2 + u; z = -lz / 2; }
          else if (u < lx + lz) { x = lx / 2; z = -lz / 2 + (u - lx); }
          else if (u < 2 * lx + lz) { x = lx / 2 - (u - lx - lz); z = lz / 2; }
          else { x = -lx / 2; z = lz / 2 - (u - 2 * lx - lz); }
          R.swirl.set(i, x, Y0 + 0.9 + Math.sin(t + i) * 0.35 + (i % 5) * 0.2, z, 0.8 + (i % 3) * 0.3);
        }
        R.swirl.commit();
      } else {
        R.bubbles.update(t, waterY - 0.02, !isDry && hasAir ? 1 : 0, 0.14);
      }
    },
  });

  function top(R) {
    return R.top;
  }
}

function createFloatMat() {
  return new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.35, metalness: 0.1 });
}

// ===========================================================================
// 4) PHYS — Cụm Hóa lý 3 ngăn: Trung hòa → Keo tụ → Tạo bông
//    Thủy lực chuẩn: vách 1–2 chảy ngầm dưới đáy (lên ngăn 2),
//    vách 2–3 là đập tràn thấp hơn mực nước (tấm dòng chảy tràn rõ ràng sang ngăn 3),
//    mực nước giảm bậc nhẹ 1 → 2 → 3; cụm hạt bông cặn mịn nhiều kích cỡ.
// ===========================================================================
export function createPHYS({ isFenton = false, compactMode = false } = {}) {
  const Y0 = 0.25, T = 0.18;
  return createModelShell({
    compactMode: Boolean(compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [Math.round(num(m.volumeM3, 3.6) * 4), p.neutralizeMode, clamp(num(p.hrtMin, 35), 10, 60)].join('|'),

    build({ dyn, mats, params, ve, metrics, layout, compact }) {
      const vol = Math.max(0.5, num(metrics.volumeM3, 3.6));
      const cs = clamp(1.3 + 0.38 * Math.sqrt(vol), 1.5, 5.2);
      const Hin = 2.05 + 0.1 * cs;
      const D = cs, W = 3 * cs + 2 * T;
      const auto = params.neutralizeMode === 'auto_acid_base';
      const weirH = Hin * 0.64; // đập tràn 2–3 thấp hơn mực nước ngăn 2 (~0.71*Hin)
      const gapUnder = 0.42;    // cửa chảy ngầm dưới đáy vách 1–2
      const R = { cs, Hin, D, W, auto, weirH, gapUnder, lv: null, cells: [], dripT: [] };
      const basin = buildBasin(dyn, { W, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      const cx = [0, 1, 2].map((i) => -W / 2 + i * (cs + T) + cs / 2);
      const xBaf12 = -W / 2 + cs + T / 2;
      const xBaf23 = -W / 2 + 2 * cs + 1.5 * T;
      R.xBaf12 = xBaf12;
      R.xBaf23 = xBaf23;

      // Vách ngăn 1–2: chừa cửa chảy ngầm dưới đáy (gapUnder), thân vách vươn cao gần đỉnh bể
      box(dyn, T, Hin - gapUnder - 0.04, D, mats.structure, xBaf12, Y0 + gapUnder + (Hin - gapUnder - 0.04) / 2, 0);
      // Thanh khung inox đánh dấu mép cửa chảy ngầm
      box(dyn, T + 0.02, 0.035, D - 0.04, mats.inox, xBaf12, Y0 + gapUnder, 0);

      // Vách ngăn 2–3: Đập tràn thấp hơn mực nước + thanh crest inox tràn đều
      box(dyn, T, weirH, D, mats.structure, xBaf23, Y0 + weirH / 2, 0);
      box(dyn, T + 0.02, 0.03, D - 0.02, mats.inox, xBaf23, Y0 + weirH + 0.012, 0);

      // Khối nước & lớp bùn đáy từng ngăn
      for (let i = 0; i < 3; i++) {
        const x0 = cx[i] - cs / 2, x1 = cx[i] + cs / 2;
        const wm = mats.addWater();
        const wb = waterBox(dyn, x0, x1, -D / 2, D / 2, Y0, wm);
        const sl = waterBox(dyn, x0 + 0.03, x1 - 0.03, -D / 2 + 0.03, D / 2 - 0.03, Y0, mats.sludge);
        sl.renderOrder = 1;
        R.cells.push({ mat: wm, water: wb, sludge: sl, x0, x1, cx: cx[i] });
      }

      // Khối nước tràn rõ ràng qua đỉnh đập 2–3 (tấm dòng nước mỏng tràn ngang + màng nước rơi vào ngăn 3)
      const weirWaterMat = mats.addWater();
      R.weirWaterMat = weirWaterMat;
      R.weirCrest = addMesh(dyn, new THREE.BoxGeometry(T + 0.14, 1, D - 0.04), weirWaterMat, xBaf23 + 0.02, Y0 + weirH, 0, { cast: false, receive: false });
      R.weirCrest.renderOrder = 4;
      R.weirNappe = addMesh(dyn, new THREE.BoxGeometry(0.055, 1, D - 0.06), weirWaterMat, xBaf23 + T / 2 + 0.05, Y0 + weirH * 0.9, 0, { cast: false, receive: false });
      R.weirNappe.rotation.z = 0.24; // đổ cong nhẹ vào ngăn 3
      R.weirNappe.renderOrder = 4;

      // Hạt chỉ dòng chảy ngầm đi qua cửa đáy vách 1–2 (từ ngăn 1 luồn đáy lên ngăn 2)
      R.underN = 18;
      R.underFlow = instanced(dyn, new THREE.SphereGeometry(0.022, 6, 5), mats.bubble, R.underN);

      // Cầu công tác
      box(dyn, W + 2 * T + 0.7, 0.07, 0.8, mats.frame, 0, top + 0.1, 0, 0.5);
      for (let i = 0; i < 9; i++) box(dyn, 0.03, 0.02, 0.78, mats.black, -W / 2 + 0.1 + (i * (W - 0.2)) / 8, top + 0.15, 0, 0.5);
      makeRailing(dyn, W + 0.7, 0.9, mats.safety, 0, top + 0.13, 0.4);
      makeRailing(dyn, W + 0.7, 0.9, mats.safety, 0, top + 0.13, -0.4);

      // Ngăn 1: đầu dò pH (đặt lệch tránh trục khuấy) + ống vào IN + mặt bích + dòng nước parabol IN / OUT
      const phX = cx[0] - cs * 0.34;
      cyl(dyn, 0.02, 0.02, Hin * 0.55, mats.inox, phX, top - Hin * 0.2, 0.24, 8);
      addMesh(dyn, new THREE.CylinderGeometry(0.035, 0.035, 0.18, 10), mats.safety, phX, top - Hin * 0.2 - Hin * 0.27, 0.24);
      box(dyn, 0.22, 0.18, 0.14, mats.white, cx[0] - cs * 0.36, top + 0.23, 0.28);
      box(dyn, 0.12, 0.06, 0.01, mats.led, cx[0] - cs * 0.36, top + 0.25, 0.355);
      pipeBetween(dyn, [-W / 2 - T - (compact ? 0.22 : 0.9), top - 0.42, 0], [-W / 2 + 0.2, top - 0.42, 0], 0.09, mats.pipePvc);
      if (!compact) addPipeFlange(dyn, [-W / 2 - T - 0.32, top - 0.42, 0], 'x', 0.09, mats.frame, { withValve: true, valveMat: mats.redValve });
      // Ống ra OUT từ ngăn 3 (khớp mực nước ngăn 3)
      const outY = Y0 + weirH - 0.1;
      pipeBetween(dyn, [W / 2 - 0.18, outY, 0], [W / 2 + T + (compact ? 0.22 : 0.85), outY, 0], 0.09, mats.pipeBlue);
      if (!compact) addPipeFlange(dyn, [W / 2 + T + 0.35, outY, 0], 'x', 0.09, mats.frame);
      const rawHex = rawWastewaterHex(ve);
      R.jetIn = createFlowJet(dyn, {
        from: [-W / 2 + 0.2, top - 0.42, 0],
        to: [-W / 2 + 0.62, Y0 + weirH + 0.16, 0],
        radius: 0.045,
        colorHex: rawHex,
        mats,
        layout,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [W / 2 + T + 0.85, outY, 0],
        to: [W / 2 + T + 1.32, outY - 0.62, 0],
        radius: 0.045,
        colorHex: ve.waterColorHex || '#5ca4c4',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-W / 2 - T - 0.65, top + 0.02, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.9, mats, layout });
      addFlowArrow(dyn, { pos: [W / 2 + T + 0.58, outY + 0.42, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.9, mats, layout });
      // Luồng giọt nước Hóa lý 3 ngăn: IN ngăn 1 -> chui cửa ngầm đáy vách 1-2 -> dâng lên ngăn 2 -> tràn đỉnh đập 2-3 -> ngăn 3 -> OUT
      addWaterPathDrops(
        dyn,
        [
          [-W / 2 - T - 0.65, top - 0.42, 0],
          [cx[0] - cs * 0.15, Y0 + weirH * 0.88, 0],
          [cx[0] + cs * 0.2, Y0 + gapUnder * 0.52, 0],
          [xBaf12, Y0 + gapUnder * 0.48, 0],
          [cx[1] - cs * 0.18, Y0 + gapUnder * 0.55, 0],
          [cx[1], Y0 + weirH * 0.82, 0],
          [xBaf23, Y0 + weirH + 0.08, 0],
          [cx[2] - cs * 0.2, Y0 + weirH * 0.68, 0],
          [cx[2] + cs * 0.25, outY, 0],
          [W / 2 + T + 0.85, outY, 0],
        ],
        { count: 16, radius: 0.06, speed: 0.18, colorHex: '#38bdf8', mats, layout }
      );

      // Ngăn 1 (khuấy nhanh trung hòa), Ngăn 2 (tuabin khuấy nhanh) & Ngăn 3 (mái chèo khuấy chậm)
      const mkDrive = (x) => {
        box(dyn, 0.26, 0.2, 0.22, mats.blue, x, top + 0.31, 0);
        const m = cyl(dyn, 0.1, 0.1, 0.3, mats.blue, x, top + 0.31, 0.26);
        m.rotation.x = Math.PI / 2;
        cyl(dyn, 0.022, 0.022, top - Y0 - 0.3 + 0.2, mats.inox, x, Y0 + 0.3 + (top - Y0 - 0.3 + 0.2) / 2, 0, 10);
      };
      mkDrive(cx[0]);
      mkDrive(cx[1]);
      mkDrive(cx[2]);

      // Cánh khuấy nhanh chân vịt 3 cánh cho Ngăn 1 (Trung hòa Axit/Xút)
      R.neutProp = new THREE.Group();
      R.neutProp.position.set(cx[0], Y0 + 0.52, 0);
      const nr = Math.min(0.32, cs * 0.22);
      addMesh(R.neutProp, new THREE.CylinderGeometry(0.045, 0.045, 0.09, 14), mats.inox);
      for (let i = 0; i < 3; i++) {
        const arm = new THREE.Group();
        arm.rotation.y = (i / 3) * TAU;
        const blade = addMesh(arm, new THREE.BoxGeometry(nr, 0.018, nr * 0.36), mats.inox, nr * 0.52, 0, 0);
        blade.rotation.x = 0.52; // góc nghiêng chân vịt đẩy dòng trộn đứng
        R.neutProp.add(arm);
      }
      dyn.add(R.neutProp);

      R.turbine = new THREE.Group();
      R.turbine.position.set(cx[1], Y0 + 0.48, 0);
      const tr = Math.min(0.34, cs * 0.2);
      addMesh(R.turbine, new THREE.CylinderGeometry(tr, tr, 0.025, 20), mats.inox);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const b = addMesh(R.turbine, new THREE.BoxGeometry(0.1, 0.13, 0.02), mats.inox, Math.cos(a) * tr * 0.92, 0, Math.sin(a) * tr * 0.92);
        b.rotation.y = -a;
      }
      dyn.add(R.turbine);

      R.paddle = new THREE.Group();
      R.paddle.position.set(cx[2], Y0 + 0.4, 0);
      const pr = Math.min(0.72, cs * 0.33);
      for (let tier = 0; tier < 2; tier++) {
        const arm = addMesh(R.paddle, new THREE.BoxGeometry(pr * 2, 0.04, 0.05), mats.inox, 0, tier * 0.5, 0);
        arm.rotation.y = (tier * Math.PI) / 2;
        [-1, 1].forEach((s) => {
          addMesh(
            R.paddle,
            new THREE.BoxGeometry(tier === 0 ? 0.05 : 0.14, 0.38, tier === 0 ? 0.14 : 0.05),
            mats.inox,
            tier === 0 ? s * pr : 0,
            tier * 0.5 + 0.08,
            tier === 0 ? 0 : s * pr
          );
        });
      }
      dyn.add(R.paddle);

      // Bồn hóa chất + bơm định lượng (gọn sát thành sau trong compactMode để bể lấp đầy ô lưới)
      const Xl = compact ? cx[0] : -W / 2 - T - 1.1;
      const ZtA = compact ? -D / 2 - T - 0.32 : -0.7;
      const ZtB = compact ? -D / 2 - T - 0.32 : 0.5;
      const XlB = compact ? cx[1] : Xl;
      const tankR = compact ? 0.28 : 0.42;
      const tankH = compact ? 0.92 : 1.1;
      cyl(dyn, tankR, tankR, tankH, mats.white, Xl, tankH * 0.5, ZtA, 20);
      cyl(dyn, tankR, tankR, tankH, mats.blue, XlB, tankH * 0.5, ZtB, 20);
      if (!compact) {
        box(dyn, 0.3, 0.06, 0.3, mats.frame, Xl, 1.13, ZtA);
        box(dyn, 0.3, 0.06, 0.3, mats.frame, XlB, 1.13, ZtB);
        box(dyn, 0.55, 0.34, 0.34, mats.safety, Xl + 0.85, 0.17, -0.1);
        cyl(dyn, 0.07, 0.07, 0.14, mats.white, Xl + 0.85, 0.42, -0.1, 14);
        R.led = addMesh(dyn, new THREE.SphereGeometry(0.02, 8, 6), mats.led, Xl + 0.85, 0.3, 0.08);
      } else {
        R.led = addMesh(dyn, new THREE.SphereGeometry(0.025, 8, 6), mats.led, cx[0], top + 0.34, -0.18);
      }

      const hoseEnds = [];
      const hose = (from, toX, ex) => {
        const pts = [from, [from[0], Math.max(1.45, top + 0.25), from[2]], [lerp(from[0], toX, 0.4), top + 0.65, from[2] * 0.4], [toX, top + 0.6, 0.18], [toX, top + 0.4, 0.18]];
        pipeCurve(dyn, pts, 0.014, mats.hose, { tension: 0.35, seg: 48, radial: 6 });
        hoseEnds.push({ x: toX, y: top + 0.4, z: 0.18, ex });
      };
      if (auto) hose([Xl, tankH + 0.06, ZtA], cx[0] + 0.2, 'acid');
      hose([XlB, tankH + 0.06, ZtB], cx[1] - 0.3, 'pac');
      R.hoseEnds = hoseEnds;
      R.drips = hoseEnds.map(() => addMesh(dyn, new THREE.SphereGeometry(0.024, 8, 6), mats.white));

      // Cụm hạt bông cặn mịn nhiều kích cỡ (trắng ngà / nâu nhạt mờ dần, kết tụ tự nhiên)
      const flocGeo = new THREE.SphereGeometry(0.014, 7, 5);
      const rnd = (i) => frac(Math.sin(i * 78.233 + 1.9) * 43758.5453);
      // Ngăn 2: 140 vi hạt keo tụ mịn phân tán nhanh
      R.floc2N = 140;
      R.floc2Inst = instanced(dyn, flocGeo, mats.flocIvory, R.floc2N);
      R.floc2Meta = Array.from({ length: R.floc2N }, (_, i) => ({
        ang: rnd(i + 1) * TAU,
        rad: (0.1 + rnd(i + 20) * 0.36) * cs,
        y: lerp(Y0 + 0.25, Y0 + weirH, rnd(i + 40)),
        sp: 0.7 + rnd(i + 60) * 1.1,
        sz: 0.45 + rnd(i + 80) * 0.75,
        ph: rnd(i + 100) * TAU,
      }));
      // Ngăn 3: 55 cụm bông mềm × 5 hạt con (275 hạt) chia 2 sắc trắng ngà & nâu nhạt
      R.clusterCount = 55;
      R.subPerCluster = 5;
      R.floc3Ivory = instanced(dyn, flocGeo, mats.flocIvory, R.clusterCount * 3);
      R.floc3Tan = instanced(dyn, flocGeo, mats.flocTan, R.clusterCount * 2);
      R.floc3Meta = Array.from({ length: R.clusterCount }, (_, i) => ({
        x: lerp(cx[2] - cs * 0.42, cx[2] + cs * 0.42, rnd(i + 200)),
        y: lerp(Y0 + 0.2, Y0 + weirH - 0.12, rnd(i + 300)),
        z: lerp(-D * 0.42, D * 0.42, rnd(i + 400)),
        sp: 0.18 + rnd(i + 500) * 0.26,
        ph: rnd(i + 600) * TAU,
        baseSz: 0.55 + rnd(i + 700) * 0.95,
        offs: Array.from({ length: 5 }, (_, k) => [
          (rnd(i * 17 + k * 3 + 1) - 0.5) * 0.048,
          (rnd(i * 17 + k * 3 + 2) - 0.5) * 0.042,
          (rnd(i * 17 + k * 3 + 3) - 0.5) * 0.048,
          0.6 + rnd(i * 17 + k * 3 + 4) * 0.75,
        ]),
      }));

      if (!compact) {
        layout.extent = { minX: Xl - 0.7, maxX: W / 2 + T + 1.0, minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: top + 1.1 };
      } else {
        layout.extent = { minX: -W / 2 - T - 0.25, maxX: W / 2 + T + 0.25, minZ: -D / 2 - T - 0.6, maxZ: D / 2 + T, maxY: top + 1.0 };
      }
      layout.front = { x0: -W / 2, x1: W / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2, y: Y0 + Hin * 0.76 };
      layout.focus = [0, 1.2, 0];
      return R;
    },

    tick(R, { ve, params, layout, isDry, hasChem }, dt, t) {
      const pac = clamp(num(params.pacDoseMgL, 120), 0, 250);
      const f = 1 - Math.exp(-pac / 85);
      const tur = clamp(num(ve.turbidity, 0.2), 0, 1);
      const ratio = clamp(num(ve.waterLevelRatio, 0.72), 0.3, 1.1);
      // Mực nước chuẩn bậc thang: ngăn 1 > ngăn 2 > đỉnh đập tràn (weirH) > ngăn 3
      let target = Math.max(R.weirH + 0.15, R.Hin * Math.min(ratio + 0.06, 0.94));
      if (ve.isOverflowing) target = R.Hin + 0.03 + 0.025 * Math.sin(t * 6);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 4);
      const h1 = R.lv;
      const h2 = Math.max(R.weirH + 0.065, h1 - 0.065);
      const h3 = Math.max(0.25, Math.min(R.weirH - 0.055, h2 - 0.12));
      const hsLevels = [h1, h2, h3];
      const waterY1 = Y0 + h1;
      const waterY2 = Y0 + h2;
      const waterY3 = Y0 + h3;
      layout.water.y = waterY1;

      const c3 = isFenton ? '#0ea5e9' : ve.waterColorHex || '#38bdf8';
      const c1 = isFenton ? '#ea580c' : '#' + mixHex(c3, '#5f4478', 0.28 + 0.5 * (1 - f)).getHexString();
      const c2 = isFenton ? '#d97706' : '#' + mixHex(c1, c3, 0.55).getHexString();
      const hexes = [c1, c2, c3];
      const turs = [Math.min(1, tur + 0.35 * (1 - f)), Math.min(1, tur + 0.18 * (1 - f)), tur];
      R.cells.forEach((c, i) => {
        updateWaterMaterial(c.mat, { ...ve, turbidity: turs[i] }, dt, 3, hexes[i]);
        c.water.scale.y = Math.max(0.01, hsLevels[i]);
      });

      // Cập nhật tấm dòng nước mỏng tràn qua đập 2–3
      updateWaterMaterial(R.weirWaterMat, { ...ve, turbidity: Math.max(0.08, turs[1] * 0.78) }, dt, 3, c2);
      const crestH = Math.max(0.03, h2 - R.weirH);
      R.weirCrest.scale.y = crestH;
      R.weirCrest.position.y = Y0 + R.weirH + crestH / 2 + 0.008 * Math.sin(t * 5);
      const dropH = Math.max(0.06, (Y0 + R.weirH + crestH) - waterY3 + 0.04);
      R.weirNappe.scale.y = dropH;
      R.weirNappe.position.y = waterY3 + dropH * 0.45;
      R.weirNappe.position.x = R.xBaf23 + T / 2 + 0.055 + 0.006 * Math.sin(t * 9);

      // Dòng nước ngầm đi qua cửa đáy vách 1–2 (ngăn 1 → đáy → dâng lên ngăn 2)
      for (let i = 0; i < R.underN; i++) {
        const p = frac(t * 0.34 + i / R.underN);
        const z = ((i % 6) / 5 - 0.5) * (R.D - 0.28);
        let x, y;
        if (p < 0.35) {
          const u = p / 0.35;
          x = R.xBaf12 - T / 2 - 0.35 * (1 - u);
          y = lerp(waterY1 - 0.25, Y0 + R.gapUnder * 0.52, u);
        } else if (p < 0.65) {
          const u = (p - 0.35) / 0.3;
          x = lerp(R.xBaf12 - T / 2, R.xBaf12 + T / 2 + 0.1, u);
          y = Y0 + R.gapUnder * (0.48 + 0.14 * Math.sin(u * Math.PI));
        } else {
          const u = (p - 0.65) / 0.35;
          x = R.xBaf12 + T / 2 + 0.1 + u * 0.36;
          y = lerp(Y0 + R.gapUnder * 0.55, waterY2 - 0.2, u);
        }
        R.underFlow.set(i, x, y, z, 0.8 + 0.3 * Math.sin(p * Math.PI));
      }
      R.underFlow.commit();

      // Lớp cặn lắng rất mỏng ở đáy (ngăn 3 chỉ giữ ~0.02m, tập trung hiển thị cụm bông cặn lơ lửng sang bể Lắng)
      [0.012, 0.015, 0.02].forEach((hThin, i) => {
        const s = R.cells[i].sludge;
        s.scale.y = smooth(s.scale.y, hThin, dt, 2);
      });
      R.jetIn?.setColor(c1);
      R.jetOut?.setColor(c3);

      if (!isDry) {
        if (R.neutProp) R.neutProp.rotation.y -= dt * 13;
        R.turbine.rotation.y -= dt * 11;
        R.paddle.rotation.y -= dt * 1.1;
      }
      R.led.material.emissiveIntensity = isDry ? 0.2 : 0.8 + 0.6 * Math.sin(t * 5);

      // Ngăn 2: vi hạt keo tụ mịn xoay quanh tuabin
      const vis2 = isDry ? 0 : Math.ceil(R.floc2N * clamp(f * 1.15, 0, 1));
      const sc2 = lerp(0.45, 0.95, f);
      for (let i = 0; i < R.floc2N; i++) {
        if (i >= vis2) {
          R.floc2Inst.hide(i);
          continue;
        }
        const m = R.floc2Meta[i];
        const a = m.ang - t * m.sp * 1.9;
        const y = Math.min(waterY2 - 0.08, m.y + Math.sin(t * 1.8 + m.ph) * 0.12);
        R.floc2Inst.set(i, R.cells[1].cx + Math.cos(a) * m.rad, y, Math.sin(a) * m.rad, m.sz * sc2);
      }
      R.floc2Inst.commit();

      // Ngăn 3: cụm bông cặn kết tụ mềm mại (2 lớp trắng ngà + nâu nhạt) lơ lửng & lắng nhẹ
      const visC = isDry ? 0 : Math.ceil(R.clusterCount * clamp(f * 1.18, 0, 1));
      const sc3 = lerp(0.55, 1.65, f);
      let idxIv = 0;
      let idxTn = 0;
      for (let i = 0; i < R.clusterCount; i++) {
        const c = R.floc3Meta[i];
        const tt = t * c.sp + c.ph;
        const cx3 = c.x + Math.sin(tt) * 0.11;
        const cy3 = Math.min(waterY3 - 0.08, Math.max(Y0 + 0.14, c.y + Math.cos(tt * 0.8) * 0.09 - 0.05 * f));
        const cz3 = c.z + Math.cos(tt * 0.9) * 0.11;
        for (let k = 0; k < 5; k++) {
          const [ox, oy, oz, os] = c.offs[k];
          const isIvory = k < 3;
          const targetInst = isIvory ? R.floc3Ivory : R.floc3Tan;
          const slot = isIvory ? idxIv++ : idxTn++;
          if (i >= visC) {
            targetInst.hide(slot);
          } else {
            const s = c.baseSz * os * sc3;
            targetInst.set(slot, cx3 + ox * sc3, Math.min(waterY3 - 0.05, cy3 + oy * sc3), cz3 + oz * sc3, s, s * 0.88, s);
          }
        }
      }
      R.floc3Ivory.commit();
      R.floc3Tan.commit();

      R.hoseEnds.forEach((h, i) => {
        const activeDrip = !isDry && hasChem !== false;
        const p = frac(t * 1.1 + i * 0.37);
        const wY = i === 0 && R.auto ? waterY1 : waterY2;
        R.drips[i].position.set(h.x, h.y - 0.02 - p * p * Math.max(0.05, h.y - wY - 0.02), h.z);
        R.drips[i].visible = activeDrip && p < 0.97;
      });
    },
  });
}

// ===========================================================================
// 4B) FENTON — Cụm Oxy hóa Nâng cao Fenton 3 ngăn cắt lớp kính 3D:
//     - Ngăn 1: Axit hóa H₂SO₄ (pH 3.0–3.5, nước cam hổ phách #ea580c + đầu dò pH + cánh khuấy nhanh)
//     - Ngăn 2: Phản ứng Fenton FeSO₄ + H₂O₂ (vàng cam sôi bọt oxy hóa li ti + tuabin 6 cánh + 2 ống châm)
//     - Ngăn 3: Trung hòa NaOH & Tạo bông Fe(OH)₃ (nước sáng xanh #0ea5e9 + cánh khuấy chậm + bông sắt nâu cam)
// ===========================================================================
export function createFENTON(opts = {}) {
  const Y0 = 0.25, T = 0.18;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [Math.round(num(m.volumeM3, 4.5) * 4), clamp(num(p.hrtMin, 45), 15, 90)].join('|'),

    build({ dyn, mats, params, ve, metrics, layout, compact }) {
      const vol = Math.max(1.0, num(metrics.volumeM3, 4.5));
      const cs = clamp(1.35 + 0.34 * Math.sqrt(vol), 1.55, 4.6);
      const Hin = 2.15 + 0.09 * cs;
      const D = cs;
      const W = 3 * cs + 2 * T;
      const weirH = Hin * 0.66;
      const gapUnder = 0.42;
      const R = { cs, Hin, D, W, weirH, gapUnder, lv: null, cells: [] };

      const basin = buildBasin(dyn, { W, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      const cx = [0, 1, 2].map((i) => -W / 2 + i * (cs + T) + cs / 2);
      const xBaf12 = -W / 2 + cs + T / 2;
      const xBaf23 = -W / 2 + 2 * cs + 1.5 * T;
      R.xBaf12 = xBaf12;
      R.xBaf23 = xBaf23;

      // Vách 1–2 chảy ngầm dưới đáy + viền inox
      box(dyn, T, Hin - gapUnder - 0.04, D, mats.structure, xBaf12, Y0 + gapUnder + (Hin - gapUnder - 0.04) / 2, 0);
      box(dyn, T + 0.02, 0.035, D - 0.04, mats.inox, xBaf12, Y0 + gapUnder, 0);
      // Vách 2–3 đập tràn + gờ inox
      box(dyn, T, weirH, D, mats.structure, xBaf23, Y0 + weirH / 2, 0);
      box(dyn, T + 0.02, 0.03, D - 0.02, mats.inox, xBaf23, Y0 + weirH + 0.012, 0);

      // 3 khối nước riêng biệt 3 ngăn: Axit cam -> Phản ứng Fenton vàng hổ phách -> Trung hòa xanh trong
      const initHexes = ['#ea580c', '#d97706', '#0ea5e9'];
      for (let i = 0; i < 3; i++) {
        const x0 = cx[i] - cs / 2, x1 = cx[i] + cs / 2;
        const wm = mats.addWater(initHexes[i]);
        const wb = waterBox(dyn, x0, x1, -D / 2, D / 2, Y0, wm);
        R.cells.push({ mat: wm, water: wb, x0, x1, cx: cx[i] });
      }

      // Màng nước tràn đập 2–3
      const weirWaterMat = mats.addWater('#d97706');
      R.weirWaterMat = weirWaterMat;
      R.weirCrest = addMesh(dyn, new THREE.BoxGeometry(T + 0.14, 1, D - 0.04), weirWaterMat, xBaf23 + 0.02, Y0 + weirH, 0, { cast: false, receive: false });
      R.weirCrest.renderOrder = 4;
      R.weirNappe = addMesh(dyn, new THREE.BoxGeometry(0.055, 1, D - 0.06), weirWaterMat, xBaf23 + T / 2 + 0.05, Y0 + weirH * 0.9, 0, { cast: false, receive: false });
      R.weirNappe.rotation.z = 0.24;
      R.weirNappe.renderOrder = 4;

      // Cầu công tác & lan can an toàn vàng
      box(dyn, W + 2 * T + 0.5, 0.07, 0.78, mats.frame, 0, top + 0.1, 0, 0.5);
      makeRailing(dyn, W + 0.5, 0.88, mats.safety, 0, top + 0.13, 0.39);
      makeRailing(dyn, W + 0.5, 0.88, mats.safety, 0, top + 0.13, -0.39);

      // Đầu dò pH kỹ thuật số ở Ngăn 1 (đèn đổi màu theo độ chuẩn pH 3.0–3.5)
      const phX = cx[0] - cs * 0.33;
      cyl(dyn, 0.022, 0.022, Hin * 0.56, mats.inox, phX, top - Hin * 0.2, 0.24, 8);
      addMesh(dyn, new THREE.CylinderGeometry(0.036, 0.036, 0.18, 10), mats.safety, phX, top - Hin * 0.47, 0.24);
      box(dyn, 0.24, 0.19, 0.14, mats.white, cx[0] - cs * 0.34, top + 0.24, 0.28);
      const phLedMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.2, roughness: 0.3 });
      mats.track(phLedMat);
      R.phLed = addMesh(dyn, new THREE.BoxGeometry(0.14, 0.07, 0.014), phLedMat, cx[0] - cs * 0.34, top + 0.25, 0.355);

      // Ống IN / OUT + dòng chảy parabol & đường giọt nước (khi xem xưởng đầy đủ)
      const outY = Y0 + weirH - 0.1;
      pipeBetween(dyn, [-W / 2 - T - (compact ? 0.22 : 0.9), top - 0.42, 0], [-W / 2 + 0.2, top - 0.42, 0], 0.09, mats.pipePvc);
      pipeBetween(dyn, [W / 2 - 0.18, outY, 0], [W / 2 + T + (compact ? 0.22 : 0.85), outY, 0], 0.09, mats.pipeBlue);
      if (!compact) {
        addPipeFlange(dyn, [-W / 2 - T - 0.32, top - 0.42, 0], 'x', 0.09, mats.frame, { withValve: true, valveMat: mats.redValve });
        addPipeFlange(dyn, [W / 2 + T + 0.35, outY, 0], 'x', 0.09, mats.frame);
      }
      R.jetIn = createFlowJet(dyn, {
        from: [-W / 2 + 0.2, top - 0.42, 0],
        to: [-W / 2 + 0.6, Y0 + weirH + 0.16, 0],
        radius: 0.045,
        colorHex: '#6b21a8',
        mats,
        layout,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [W / 2 + T + 0.85, outY, 0],
        to: [W / 2 + T + 1.32, outY - 0.62, 0],
        radius: 0.045,
        colorHex: '#0ea5e9',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-W / 2 - T - 0.65, top + 0.02, 0], dir: [1, 0, 0], label: 'IN', color: '#a855f7', scale: 0.9, mats, layout });
      addFlowArrow(dyn, { pos: [W / 2 + T + 0.58, outY + 0.42, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.9, mats, layout });
      addWaterPathDrops(
        dyn,
        [
          [-W / 2 - T - 0.65, top - 0.42, 0],
          [cx[0] - cs * 0.14, Y0 + weirH * 0.88, 0],
          [xBaf12, Y0 + gapUnder * 0.5, 0],
          [cx[1], Y0 + weirH * 0.84, 0],
          [xBaf23, Y0 + weirH + 0.08, 0],
          [cx[2] + cs * 0.2, outY, 0],
          [W / 2 + T + 0.85, outY, 0],
        ],
        { count: 16, radius: 0.06, speed: 0.18, colorHex: '#f59e0b', mats, layout }
      );

      // 3 cụm mô-tơ khuấy đặc trưng (Cam cho Axit, Vàng cho Fenton H₂O₂, Xanh cho Trung hòa)
      const orangeMotorMat = mats.track(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.36, metalness: 0.52, envMapIntensity: 1.35 }));
      const mkDrive = (x, mMat) => {
        box(dyn, 0.26, 0.2, 0.22, mMat, x, top + 0.31, 0);
        const m = cyl(dyn, 0.1, 0.1, 0.3, mMat, x, top + 0.31, 0.26);
        m.rotation.x = Math.PI / 2;
        cyl(dyn, 0.022, 0.022, top - Y0 - 0.1, mats.inox, x, Y0 + 0.3 + (top - Y0 - 0.1) / 2, 0, 10);
      };
      mkDrive(cx[0], orangeMotorMat);
      mkDrive(cx[1], mats.safety);
      mkDrive(cx[2], mats.blue);

      // Cánh khuấy 1 (chân vịt nhanh ngăn Axit)
      R.acidProp = new THREE.Group();
      R.acidProp.position.set(cx[0], Y0 + 0.55, 0);
      const nr = Math.min(0.32, cs * 0.22);
      addMesh(R.acidProp, new THREE.CylinderGeometry(0.045, 0.045, 0.09, 12), mats.inox);
      for (let i = 0; i < 3; i++) {
        const arm = new THREE.Group();
        arm.rotation.y = (i / 3) * TAU;
        const blade = addMesh(arm, new THREE.BoxGeometry(nr, 0.018, nr * 0.36), mats.inox, nr * 0.52, 0, 0);
        blade.rotation.x = 0.52;
        R.acidProp.add(arm);
      }
      dyn.add(R.acidProp);

      // Cánh khuấy 2 (tuabin 6 cánh ngăn Phản ứng Fenton)
      R.fentonTurbine = new THREE.Group();
      R.fentonTurbine.position.set(cx[1], Y0 + 0.52, 0);
      const tr = Math.min(0.35, cs * 0.22);
      addMesh(R.fentonTurbine, new THREE.CylinderGeometry(tr, tr, 0.025, 16), mats.inox);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const b = addMesh(R.fentonTurbine, new THREE.BoxGeometry(0.11, 0.14, 0.02), mats.inox, Math.cos(a) * tr * 0.92, 0, Math.sin(a) * tr * 0.92);
        b.rotation.y = -a;
      }
      dyn.add(R.fentonTurbine);

      // Cánh khuấy 3 (mái chèo khuấy chậm ngăn Trung hòa & Tạo bông)
      R.neutPaddle = new THREE.Group();
      R.neutPaddle.position.set(cx[2], Y0 + 0.42, 0);
      const pr = Math.min(0.68, cs * 0.33);
      for (let tier = 0; tier < 2; tier++) {
        const arm = addMesh(R.neutPaddle, new THREE.BoxGeometry(pr * 2, 0.04, 0.05), mats.inox, 0, tier * 0.5, 0);
        arm.rotation.y = (tier * Math.PI) / 2;
        [-1, 1].forEach((s) => {
          addMesh(
            R.neutPaddle,
            new THREE.BoxGeometry(tier === 0 ? 0.05 : 0.14, 0.36, tier === 0 ? 0.14 : 0.05),
            mats.inox,
            tier === 0 ? s * pr : 0,
            tier * 0.5 + 0.08,
            tier === 0 ? 0 : s * pr
          );
        });
      }
      dyn.add(R.neutPaddle);

      // BỌT SỦI OXY HÓA FENTON TRONG NGĂN 2 (bọt vàng trắng lấp lánh từ H₂O₂ + Fe²⁺ -> •OH!)
      const fentonBubMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: '#fef3c7',
          emissive: '#fbbf24',
          emissiveIntensity: 0.72,
          roughness: 0.12,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        })
      );
      const fizzCols = [];
      [-0.28, 0, 0.28].forEach((fx) => {
        [-0.26, 0.26].forEach((fz) => {
          fizzCols.push({ x: cx[1] + fx * cs, z: fz * D, y0: Y0 + 0.22 });
        });
      });
      R.fentonBubbles = createBubbleColumns(dyn, fizzCols, 11, fentonBubMat, 0.036, 131);
      R.fentonBubbles.inst.mesh.renderOrder = 5;

      // Bông kết tủa Fe(OH)₃ màu nâu cam ở Ngăn 3
      const ferricMat = mats.track(
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.88, transparent: true, opacity: 0.82 })
      );
      R.ferricFlocs = createDrifters(
        dyn,
        new THREE.SphereGeometry(0.026, 6, 5),
        ferricMat,
        90,
        { x0: cx[2] - cs * 0.4, x1: cx[2] + cs * 0.4, y0: Y0 + 0.22, y1: Y0 + weirH - 0.14, z0: -D * 0.4, z1: D * 0.4 },
        173
      );

      // 3 BỒN CHÂM HÓA CHẤT (H₂SO₄ cam đỏ, H₂O₂ trắng sọc cam, NaOH xanh) + ống định lượng vào cả 3 ngăn
      const hoseEnds = [];
      const addDosingHose = (from, toX, colMat) => {
        const pts = [from, [from[0], Math.max(1.45, top + 0.32), from[2]], [lerp(from[0], toX, 0.5), top + 0.62, from[2] * 0.35], [toX, top + 0.55, 0.16], [toX, top + 0.36, 0.16]];
        pipeCurve(dyn, pts, 0.015, colMat, { tension: 0.32, seg: 40, radial: 6 });
        hoseEnds.push({ x: toX, y: top + 0.36, z: 0.16 });
      };
      const acidHoseMat = mats.track(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 }));
      const h2o2HoseMat = mats.track(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.42 }));
      const tankR = compact ? 0.26 : 0.38;
      const tankH = compact ? 0.94 : 1.15;
      if (compact) {
        const zRear = -D / 2 - T - 0.3;
        // 3 bồn châm xếp ngay ngắn dọc sau lưng 3 ngăn
        cyl(dyn, tankR, tankR, tankH, orangeMotorMat, cx[0], tankH * 0.5, zRear, 14);
        cyl(dyn, tankR, tankR, tankH, mats.white, cx[1], tankH * 0.5, zRear, 14);
        cyl(dyn, tankR + 0.01, tankR + 0.01, 0.2, orangeMotorMat, cx[1], tankH * 0.56, zRear, 14);
        cyl(dyn, tankR, tankR, tankH, mats.blue, cx[2], tankH * 0.5, zRear, 14);
        addDosingHose([cx[0], tankH + 0.04, zRear], cx[0] + 0.18, acidHoseMat);
        addDosingHose([cx[1], tankH + 0.04, zRear], cx[1] - 0.18, h2o2HoseMat);
        addDosingHose([cx[2], tankH + 0.04, zRear], cx[2] - 0.18, mats.hose);
      } else {
        const Xl = -W / 2 - T - 1.15;
        cyl(dyn, tankR, tankR, tankH, orangeMotorMat, Xl, tankH * 0.5, -0.9, 24);
        cyl(dyn, tankR, tankR, tankH, mats.white, Xl, tankH * 0.5, 0.0, 24);
        cyl(dyn, tankR + 0.01, tankR + 0.01, 0.22, orangeMotorMat, Xl, tankH * 0.55, 0.0, 24);
        cyl(dyn, tankR, tankR, tankH, mats.blue, Xl, tankH * 0.5, 0.9, 24);
        box(dyn, 0.55, 0.34, 0.42, mats.safety, Xl + 0.85, 0.17, 0);
        addDosingHose([Xl, tankH + 0.06, -0.9], cx[0] + 0.18, acidHoseMat);
        addDosingHose([Xl, tankH + 0.06, 0.0], cx[1] - 0.22, h2o2HoseMat);
        addDosingHose([Xl, tankH + 0.06, 0.9], cx[2] - 0.22, mats.hose);
      }
      R.hoseEnds = hoseEnds;
      R.drips = hoseEnds.map((_, idx) =>
        addMesh(dyn, new THREE.SphereGeometry(0.025, 8, 6), idx === 0 ? orangeMotorMat : idx === 1 ? mats.safety : mats.white)
      );

      layout.extent = compact
        ? { minX: -W / 2 - T - 0.25, maxX: W / 2 + T + 0.25, minZ: -D / 2 - T - 0.58, maxZ: D / 2 + T, maxY: top + 1.0 }
        : { minX: -W / 2 - T - 1.75, maxX: W / 2 + T + 1.0, minZ: -Math.max(D / 2 + T, 1.35), maxZ: Math.max(D / 2 + T, 1.35), maxY: top + 1.1 };
      layout.front = { x0: -W / 2, x1: W / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2, y: Y0 + Hin * 0.76 };
      layout.noFoam = true;
      layout.focus = [0, 1.25, 0];
      return R;
    },

    tick(R, { params, ve, layout, isDry, hasChem }, dt, t) {
      const h2o2 = clamp(num(params.h2o2DoseMgL, 180), 20, 450);
      const phTarget = clamp(num(params.phTarget, 3.2), 2.5, 5.5);
      const phOptimal = phTarget >= 2.8 && phTarget <= 3.7;
      const effFactor = clamp((h2o2 / 180) * (phOptimal ? 1 : 0.45), 0.15, 1.2);

      const ratio = clamp(num(ve.waterLevelRatio, 0.74), 0.3, 1.08);
      let target = Math.max(R.weirH + 0.15, R.Hin * Math.min(ratio + 0.06, 0.94));
      if (ve.isOverflowing) target = R.Hin + 0.03 + 0.025 * Math.sin(t * 6);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 4);
      const h1 = R.lv;
      const h2 = Math.max(R.weirH + 0.065, h1 - 0.065);
      const h3 = Math.max(0.25, Math.min(R.weirH - 0.055, h2 - 0.12));
      const hs = [h1, h2, h3];
      const waterY1 = Y0 + h1;
      const waterY2 = Y0 + h2;
      const waterY3 = Y0 + h3;
      layout.water.y = waterY1;

      // Màu 3 ngăn đặc trưng Fenton: (1) Axit cam #ea580c -> (2) Phản ứng vàng hổ phách #d97706 -> (3) Trung hòa xanh sáng #0ea5e9 (hoặc tím đục nếu sai pH/thiếu thuốc)
      const c1 = phTarget <= 3.8 ? '#ea580c' : '#9333ea';
      const c2 = '#d97706';
      const c3 = hasChem !== false && phOptimal && h2o2 >= 100 ? '#0ea5e9' : '#' + mixHex('#0ea5e9', '#6b21a8', 0.62).getHexString();
      const hexes = [c1, c2, c3];
      const turs = [0.68, 0.55, hasChem !== false && phOptimal ? 0.22 : 0.65];
      R.cells.forEach((c, i) => {
        updateWaterMaterial(c.mat, { ...ve, turbidity: turs[i] }, dt, 3, hexes[i]);
        c.water.scale.y = Math.max(0.01, hs[i]);
      });

      // Màng tràn đập 2–3
      updateWaterMaterial(R.weirWaterMat, { ...ve, turbidity: 0.42 }, dt, 3, c2);
      const crestH = Math.max(0.03, h2 - R.weirH);
      R.weirCrest.scale.y = crestH;
      R.weirCrest.position.y = Y0 + R.weirH + crestH / 2 + 0.008 * Math.sin(t * 5);
      const dropH = Math.max(0.06, (Y0 + R.weirH + crestH) - waterY3 + 0.04);
      R.weirNappe.scale.y = dropH;
      R.weirNappe.position.y = waterY3 + dropH * 0.45;
      R.weirNappe.position.x = R.xBaf23 + T / 2 + 0.055 + 0.006 * Math.sin(t * 9);
      R.jetIn?.setColor(c1);
      R.jetOut?.setColor(c3);

      // LED đầu dò pH (xanh khi pH chuẩn 2.8–3.7, cam/đỏ khi sai pH)
      if (R.phLed?.material) {
        const col = phOptimal ? '#22c55e' : '#ef4444';
        R.phLed.material.color.set(col);
        R.phLed.material.emissive.set(col);
        R.phLed.material.emissiveIntensity = isDry ? 0.25 : 0.9 + 0.5 * Math.sin(t * 6);
      }

      if (!isDry) {
        R.acidProp.rotation.y -= dt * 13.5;
        R.fentonTurbine.rotation.y -= dt * 11.5;
        R.neutPaddle.rotation.y -= dt * 1.25;
      }

      // Sủi bọt oxy hóa Fenton sôi lấp lánh ở Ngăn 2 (mạnh theo liều H₂O₂, chỉ sủi khi có nước + có hóa chất!)
      const fizzOn = !isDry && hasChem !== false;
      R.fentonBubbles.update(t * (1.2 + effFactor * 0.9), waterY2 - 0.03, fizzOn ? clamp(0.35 + effFactor * 0.65, 0.25, 1) : 0, 0.14);

      // Bông sắt Fe(OH)₃ lơ lửng trong Ngăn 3
      R.ferricFlocs.update(t, {
        speed: 0.65,
        amp: 0.85,
        visible: isDry ? 0 : clamp(0.35 + effFactor * 0.65, 0.2, 1),
        scale: 0.95,
        yMax: waterY3 - 0.06,
      });

      // Nhỏ giọt 3 đường ống hóa chất
      const ys = [waterY1, waterY2, waterY3];
      R.hoseEnds.forEach((h, i) => {
        const p = frac(t * (1.05 + i * 0.18) + i * 0.31);
        R.drips[i].position.set(h.x, h.y - 0.02 - p * p * Math.max(0.05, h.y - ys[i] - 0.02), h.z);
        R.drips[i].visible = fizzOn && p < 0.96;
      });
    },
  });
}

// ===========================================================================
// 5) UASB — Bể Kỵ khí kín khí chuẩn thực tế:
//    - Tỷ lệ cao ráo (H lớn), nắp bê tông đậy kín toàn bộ mặt trên + 2 nắp thăm tròn
//      (manhole) + van an toàn áp suất (PRV); chỉ cắt hở mặt kính phía trước (Cutaway).
//    - Ống thu Biogas vàng xuyên kín qua nắp bể ra Tháp đốt đuốc (Flare).
//    - Ngọn lửa Flare 3 lớp bán trong suốt (lõi trắng vàng → thân cam → viền đỏ) + PointLight cam.
// ===========================================================================
function makeFlameLatheGeo(maxR, height) {
  const pts = [];
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    // Dáng giọt lửa phình ở 22% chiều cao rồi vuốt nhọn mềm mại lên đỉnh
    const r = u === 0 ? 0.001 : u === 1 ? 0.001 : maxR * Math.sin(Math.pow(u, 0.58) * Math.PI) * (1 - 0.25 * u);
    pts.push(new THREE.Vector2(Math.max(0.001, r), u * height));
  }
  return new THREE.LatheGeometry(pts, 18);
}

export function createUASB(opts = {}) {
  const Y0 = 0.3, T = 0.26, Hin = 6.9, ROOF_T = 0.26;
  const BETA = (54 * Math.PI) / 180;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p) => [Math.round(clamp(num(p.volumeM3, 450), 30, 3000) / 10), p.hasFlare === false || p.hasFlare === 'false' ? 0 : 1].join('|'),

    build({ dyn, mats, params, ve, layout, compact }) {
      const vol = clamp(num(params.volumeM3, 450), 30, 3000);
      const hasFlare = !(params.hasFlare === false || params.hasFlare === 'false');
      // Tỷ lệ cao ráo (H = 6.9 m, mặt bằng gọn theo chuẩn tháp phản ứng UASB thực tế)
      const side = clamp(Math.sqrt(vol / 8.2), 3.4, 7.2);
      const W = side, D = side * 0.92;
      const R = { W, D, Hin, hasFlare, lv: null, flame: null };
      const basin = buildBasin(dyn, { W, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top; // đáy nắp bê tông kín
      const roofTop = top + ROOF_T;
      R.top = top;
      R.roofTop = roofTop;

      // NẮP BÊ TÔNG ĐẬY KÍN TOÀN BỘ MẶT TRÊN (bể kỵ khí kín khí tuyệt đối)
      box(dyn, W + 2 * T + 0.14, ROOF_T, D + 2 * T + 0.14, mats.structure, 0, top + ROOF_T / 2, 0);
      // Gờ viền đỉnh mái & dầm tăng cứng
      box(dyn, W + 2 * T + 0.22, 0.08, D + 2 * T + 0.22, mats.frame, 0, roofTop + 0.03, 0);

      // 2 NẮP THĂM TRÒN (MANHOLE) KÍN KHÍ CÓ VÒNG BU-LÔNG INOX TRÊN NẮP BỂ
      [-W * 0.26, W * 0.26].forEach((mx) => {
        const mz = D * 0.18;
        cyl(dyn, 0.42, 0.44, 0.18, mats.structure, mx, roofTop + 0.09, mz, 24);
        cyl(dyn, 0.45, 0.45, 0.05, mats.inox, mx, roofTop + 0.2, mz, 24);
        cyl(dyn, 0.38, 0.38, 0.03, mats.frame, mx, roofTop + 0.235, mz, 24);
        // tay nắm & bu-lông nắp thăm
        box(dyn, 0.26, 0.025, 0.03, mats.safety, mx, roofTop + 0.27, mz);
        for (let b = 0; b < 8; b++) {
          const a = (b / 8) * TAU;
          cyl(dyn, 0.015, 0.015, 0.04, mats.frame, mx + Math.cos(a) * 0.41, roofTop + 0.23, mz + Math.sin(a) * 0.41, 6);
        }
      });

      // VAN AN TOÀN ÁP SUẤT / CHÂN KHÔNG (PRV) TRÊN NẮP BỂ
      const prvX = -W * 0.34, prvZ = -D * 0.22;
      cyl(dyn, 0.11, 0.13, 0.32, mats.inox, prvX, roofTop + 0.16, prvZ, 16);
      cyl(dyn, 0.18, 0.18, 0.04, mats.redValve, prvX, roofTop + 0.33, prvZ, 16);
      cyl(dyn, 0.15, 0.17, 0.18, mats.safety, prvX, roofTop + 0.44, prvZ, 16);
      cyl(dyn, 0.2, 0.15, 0.08, mats.frame, prvX, roofTop + 0.56, prvZ, 16); // chụp che mưa van an toàn

      // Khối nước & 2 tầng bùn hạt kỵ khí bên trong (tầng đáy nâu đen đặc #241911, opacity 0.92)
      mats.bedDense.color.set('#241911');
      mats.bedDense.opacity = 0.92;
      R.water = waterBox(dyn, -W / 2, W / 2, -D / 2, D / 2, Y0, mats.water);
      R.bedDense = waterBox(dyn, -W / 2 + 0.02, W / 2 - 0.02, -D / 2 + 0.02, D / 2 - 0.02, Y0 + 0.42, mats.bedDense);
      R.bedDense.scale.y = 1.9;
      R.bedLight = waterBox(dyn, -W / 2 + 0.02, W / 2 - 0.02, -D / 2 + 0.02, D / 2 - 0.02, Y0 + 2.32, mats.bedLight);
      R.bedLight.scale.y = 1.5;

      // Ống phân phối nước đáy + hộp nạp áp thủy lực đầu vào + mặt bích van khóa đỏ + dòng IN
      const zH = -D / 2 + 0.35, yH = Y0 + 0.3;
      const xFeed = compact ? -W / 2 - T - 0.24 : -W / 2 - T - 1.35;
      pipeBetween(dyn, [xFeed, yH, zH], [W / 2 - 0.55, yH, zH], 0.11, mats.pipeBlue);
      if (!compact) {
        addPipeFlange(dyn, [-W / 2 - T - 0.55, yH, zH], 'x', 0.11, mats.frame, { withValve: true, valveMat: mats.redValve });
        // Hộp nạp đầu vào (feed standpipe) hứng tia nước thải thô IN
        cyl(dyn, 0.24, 0.18, 0.45, mats.equip, xFeed, yH + 0.12, zH, 18);
        pipeBetween(dyn, [xFeed - 0.65, yH + 0.72, zH], [xFeed - 0.22, yH + 0.72, zH], 0.1, mats.pipePvc);
      }
      const rawHex = rawWastewaterHex(ve);
      R.jetIn = createFlowJet(dyn, {
        from: [xFeed - 0.22, yH + 0.72, zH],
        to: [xFeed, yH + 0.34, zH],
        radius: 0.048,
        colorHex: rawHex,
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [xFeed - 0.2, yH + 1.15, zH], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.95, mats, layout });
      const nl = clamp(Math.round(W / 1.25), 3, 8);
      for (let k = 0; k < nl; k++) {
        const x = -W / 2 + 0.55 + (k * (W - 1.1)) / (nl - 1);
        pipeBetween(dyn, [x, yH, zH], [x, yH, D / 2 - 0.35], 0.055, mats.pipeBlue);
        const nn = Math.max(3, Math.floor((D - 0.7) / 0.85));
        for (let j = 0; j <= nn; j++) cyl(dyn, 0.015, 0.045, 0.14, mats.pipeBlue, x, yH - 0.1, zH + (j * (D - 0.7)) / nn, 8);
      }

      // Bùn hạt kỵ khí & tầng lơ lửng
      R.bedGran = createDrifters(dyn, new THREE.SphereGeometry(0.042, 8, 6), mats.granule, 250, { x0: -W / 2 + 0.15, x1: W / 2 - 0.15, y0: Y0 + 0.5, y1: Y0 + 2.3, z0: -D / 2 + 0.15, z1: D / 2 - 0.15 }, 41);
      R.blanket = createDrifters(dyn, new THREE.SphereGeometry(0.036, 8, 6), mats.flocBrown, 120, { x0: -W / 2 + 0.15, x1: W / 2 - 0.15, y0: Y0 + 2.3, y1: Y0 + 3.85, z0: -D / 2 + 0.15, z1: D / 2 - 0.15 }, 57);

      // CỤM CHỤP TÁCH 3 PHA GLSS KÍN BÊN TRONG DƯỚI NẮP BỂ
      const yA = Y0 + Hin * 0.78; // đỉnh chụp tách 3 pha nằm kín trong buồng đỉnh bể
      const nh = clamp(Math.round(W / 1.7), 2, 5);
      const sp = (W - 0.36) / nh;
      const hw = sp * 0.46;
      const rise = hw * Math.tan(BETA);
      const lp = hw / Math.cos(BETA);
      const Lz = D - 0.26;
      const zG = -D * 0.22;
      const hoodX = [];
      for (let i = 0; i < nh; i++) {
        const xa = -W / 2 + 0.18 + sp * (i + 0.5);
        hoodX.push(xa);
        [-1, 1].forEach((s) => {
          const pl = box(dyn, lp, 0.055, Lz, mats.equip, xa + s * (hw / 2), yA - rise / 2, 0, 1);
          pl.rotation.z = -s * BETA;
        });
        // Đỉnh hộp thu khí kín nối ống Biogas vàng xuyên kín qua nắp bê tông
        box(dyn, 0.22, 0.2, Lz, mats.equip, xa, yA + 0.08, 0, 1);
        pipeBetween(dyn, [xa, yA + 0.14, zG], [xa, roofTop + 0.58, zG], 0.052, mats.gas);
        // Mặt bích cổ xuyên nắp kín khí (gasket + flange collar)
        cyl(dyn, 0.12, 0.13, 0.08, mats.frame, xa, roofTop + 0.04, zG, 16);
        cyl(dyn, 0.095, 0.095, 0.05, mats.gas, xa, roofTop + 0.1, zG, 14);
      }
      // Tấm phản xạ hướng khí dưới khe giữa các chụp tách 3 pha
      for (let j = 1; j < nh; j++) {
        const xg = -W / 2 + 0.18 + sp * j;
        const gw = hw * 0.54, gr = gw * Math.tan(BETA);
        [-1, 1].forEach((s) => {
          const pl = box(dyn, gw / Math.cos(BETA), 0.045, Lz, mats.equip, xg + s * (gw / 2), yA - rise + 0.06 - gr / 2, 0, 1);
          pl.rotation.z = -s * BETA;
        });
      }

      // Ống góp Biogas màu vàng trên nắp bể → bẫy nước ngưng → Tháp đốt đuốc (Flare)
      const xe = W / 2 + T + (compact ? 0.34 : 1.05);
      pipeBetween(dyn, [hoodX[0], roofTop + 0.58, zG], [xe, roofTop + 0.58, zG], 0.075, mats.gas);
      // Van khóa bi & đồng hồ lưu lượng biogas trên ống góp
      cyl(dyn, 0.11, 0.11, 0.18, mats.redValve, (hoodX[hoodX.length - 1] + xe) / 2, roofTop + 0.58, zG, 12);
      pipeBetween(dyn, [xe, roofTop + 0.58, zG], [xe, 1.15, zG], 0.075, mats.gas);
      cyl(dyn, 0.22, 0.22, 0.6, mats.white, xe, 1.55, zG, 18); // bẫy ngưng / bình chống tạt lửa
      box(dyn, 0.36, 0.32, 0.32, mats.frame, xe, 0.9, zG);
      const xF = xe + (compact ? 0.68 : 2.25);
      pipeBetween(dyn, [xe, 1.0, zG], [xF, 1.0, zG], 0.075, mats.gas);

      if (hasFlare) {
        // Tháp đốt đuốc (Flare Stack) chắc chắn kèm 3 thanh giằng
        box(dyn, 1.1, 0.14, 1.1, mats.concrete, xF, 0.07, zG);
        cyl(dyn, 0.18, 0.2, 5.1, mats.equip, xF, 0.14 + 2.55, zG, 20);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + 0.5;
          pipeBetween(dyn, [xF + Math.cos(a) * 0.48, 0.12, zG + Math.sin(a) * 0.48], [xF + Math.cos(a) * 0.16, 3.3, zG + Math.sin(a) * 0.16], 0.025, mats.frame);
        }
        // Chụp chắn gió đầu đốt & bộ đánh lửa
        cyl(dyn, 0.32, 0.28, 0.92, mats.frame, xF, 5.55, zG, 22);
        cyl(dyn, 0.26, 0.26, 0.08, mats.inox, xF, 6.02, zG, 20);
        box(dyn, 0.32, 0.42, 0.22, mats.safety, xF + 0.42, 0.42, zG);

        // NGỌN LỬA FLARE 3 LỚP BÁN TRONG SUỐT (lõi trắng vàng → thân cam → viền đỏ) + PointLight cam
        const matRim = new THREE.MeshBasicMaterial({
          color: '#e62400', transparent: true, opacity: 0.56, depthWrite: false,
          blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
        });
        const matBody = new THREE.MeshBasicMaterial({
          color: '#ff8a00', transparent: true, opacity: 0.78, depthWrite: false,
          blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
        });
        const matCore = new THREE.MeshBasicMaterial({
          color: '#fffce0', transparent: true, opacity: 0.94, depthWrite: false,
          blending: THREE.AdditiveBlending, toneMapped: false,
        });
        const matSpark = new THREE.MeshBasicMaterial({
          color: '#ffcf66', transparent: true, opacity: 0.85, depthWrite: false,
          blending: THREE.AdditiveBlending, toneMapped: false,
        });
        mats.track(matRim); mats.track(matBody); mats.track(matCore); mats.track(matSpark);

        const flame = new THREE.Group();
        flame.position.set(xF, 5.95, zG);
        R.flameRim = addMesh(flame, makeFlameLatheGeo(0.32, 1.65), matRim, 0, 0, 0, { cast: false, receive: false });
        R.flameBody = addMesh(flame, makeFlameLatheGeo(0.22, 1.25), matBody, 0, 0.04, 0, { cast: false, receive: false });
        R.flameCore = addMesh(flame, makeFlameLatheGeo(0.11, 0.74), matCore, 0, 0.06, 0, { cast: false, receive: false });
        R.flameParts = [R.flameRim, R.flameBody, R.flameCore];
        // Tia lửa bay lên nhẹ
        R.sparksN = 14;
        R.sparks = instanced(flame, new THREE.SphereGeometry(0.024, 6, 5), matSpark, R.sparksN);
        // Nguồn sáng PointLight cam hắt xuống thân tháp & mái bể
        R.light = new THREE.PointLight('#ff7b1c', 0, 18, 1.7);
        R.light.position.set(0, 0.75, 0);
        flame.add(R.light);
        dyn.add(flame);
        R.flame = flame;
      } else {
        cyl(dyn, 0.08, 0.08, 2.4, mats.gas, xF, 2.2, zG, 12);
        cyl(dyn, 0.14, 0.14, 0.06, mats.frame, xF, 3.4, zG, 12);
        box(dyn, 0.5, 0.35, 0.02, mats.safety, xF + 0.5, 1.2, zG);
        R.vent = createDrifters(dyn, new THREE.SphereGeometry(0.12, 8, 6), mats.bubble, 16, { x0: xF - 0.1, x1: xF + 0.1, y0: 3.5, y1: 5.0, z0: zG - 0.1, z1: zG + 0.1 }, 61);
      }
      R.xF = xF;
      R.zG = zG;

      // Bọt khí Biogas nổi lên chui vào chụp tách 3 pha GLSS
      const cols = [];
      hoodX.forEach((x) => {
        [-1, 1].forEach((s) => [-D * 0.28, 0, D * 0.28].forEach((z) => cols.push({ x: x + s * hw * 0.34, z, y0: Y0 + 2.35 })));
      });
      R.gas = createBubbleColumns(dyn, cols, 5, mats.biogasBubble, 0.042, 77);
      R.yHood = yA - 0.18;

      // Máng thu nước đầu ra kín dưới nắp bể + ống ra OUT
      const wt = Y0 + Hin * 0.89;
      [-1, 1].forEach((s) => {
        const xl = s * (W / 2 - 0.28);
        box(dyn, 0.26, 0.05, D - 0.28, mats.equip, xl, wt - 0.3, 0, 1);
        [-1, 1].forEach((ss) => box(dyn, 0.035, 0.32, D - 0.28, mats.equip, xl + ss * 0.13, wt - 0.15, 0, 1));
      });
      pipeBetween(dyn, [W / 2 - 0.28, wt - 0.26, 0.35], [W / 2 + T + (compact ? 0.24 : 0.95), wt - 0.26, 0.35], 0.12, mats.pipeBlue);
      if (!compact) addPipeFlange(dyn, [W / 2 + T + 0.42, wt - 0.26, 0.35], 'x', 0.12, mats.frame);
      R.jetOut = createFlowJet(dyn, {
        from: [W / 2 + T + 0.95, wt - 0.26, 0.35],
        to: [W / 2 + T + 1.48, wt - 0.92, 0.35],
        radius: 0.055,
        colorHex: '#75735c',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [W / 2 + T + 0.65, wt + 0.2, 0.35], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.95, mats, layout });
      // Luồng giọt nước UASB: ống phân phối đáy -> dâng thẳng đứng xuyên tầng bùn hạt qua khe chụp tách 3 pha -> máng thu -> OUT
      addWaterPathDrops(
        dyn,
        [
          [xFeed, yH, zH],
          [-W * 0.12, yH + 0.05, 0.05],
          [0, Y0 + 1.15, 0.15],
          [0, Y0 + 2.45, 0.18],
          [0, Y0 + 3.8, 0.2],
          [W * 0.18, yA - 0.15, 0.24],
          [W * 0.34, wt - 0.18, 0.3],
          [W / 2 - 0.28, wt - 0.22, 0.35],
          [W / 2 + T + 0.95, wt - 0.26, 0.35],
        ],
        { count: 18, radius: 0.075, speed: 0.16, colorHex: '#38bdf8', mats, layout }
      );

      // Thang leo lên nắp bể + lan can an toàn quanh mái bê tông
      [-1, 1].forEach((s) => cyl(dyn, 0.02, 0.02, roofTop + 0.3, mats.safety, W / 2 + T + 0.14, (roofTop + 0.3) / 2, D / 2 - 0.5 + s * 0.2, 8));
      for (let y = 0.35; y < roofTop; y += 0.32) {
        const r = cyl(dyn, 0.014, 0.014, 0.4, mats.safety, W / 2 + T + 0.14, y, D / 2 - 0.5, 6);
        r.rotation.x = Math.PI / 2;
      }
      makeRailing(dyn, W + 0.4, 1.0, mats.safety, 0, roofTop, D / 2 + T / 2);
      makeRailing(dyn, W + 0.4, 1.0, mats.safety, 0, roofTop, -(D / 2 + T / 2));

      layout.extent = { minX: -W / 2 - T - 1.5, maxX: xF + 1.3, minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: hasFlare ? 8.6 : roofTop + 1.4 };
      layout.front = { x0: -W / 2, x1: W / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2, y: Y0 + Hin * 0.89 };
      layout.noFoam = true; // bể kín có nắp bê tông, không nổi bọt lộ thiên trên mái
      layout.focus = [W * 0.12, 3.6, 0];
      return R;
    },

    tick(R, { mats, params, ve, metrics, layout, isDry }, dt, t) {
      const dead = ve.waterQualityState === 'septic_black_dead';
      const over = !!ve.isOverflowing;
      const oi = over ? clamp(num(ve.overflowIntensity, 0.85), 0.3, 1) : 0;
      const ratio = clamp(num(ve.waterLevelRatio, 0.72), 0.3, 1.1);
      let target = R.Hin * 0.89 + (ratio - 0.72) * 0.25;
      if (over) target = R.Hin - 0.04 + 0.02 * Math.sin(t * 6);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 3);
      R.water.scale.y = Math.max(0.01, R.lv);
      const waterY = Y0 + R.lv;
      layout.water.y = waterY;

      // Nước trên chụp tách 3 pha màu vàng xám hơi đục #75735c (tím sẫm nếu Dệt nhuộm, đen kịt nếu chết)
      const uasbBase = dead ? '#181a17' : isTextileDyeHex(ve.waterColorHex) ? '#4c1d95' : '#75735c';
      const hex = over && !dead ? '#' + mixHex(uasbBase, '#3a281a', 0.5 * oi).getHexString() : uasbBase;
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.max(0.72, num(ve.turbidity, 0.72)) }, dt, 3, hex);
      R.jetIn?.setColor(rawWastewaterHex(ve));
      R.jetOut?.setColor(hex);
      mats.bedDense.color.set('#241911');
      mats.bedDense.opacity = isDry ? 0.28 : dead ? 0.55 : 0.92;
      const biogas = Math.max(0, num(metrics.biogasNm3Day, 0));
      const gasI = isDry ? 0 : dead ? 0.04 : clamp(0.28 + biogas / 450, 0.28, 1);
      R.gas.update(t, R.yHood, gasI, 0.09);

      const lift = oi * (R.top - Y0 - 2.9);
      R.bedGran.update(t, { speed: isDry ? 0.1 : 0.7 + oi * 1.8, amp: isDry ? 0.2 : 1 + oi, lift, yMax: waterY - 0.08, visible: dead ? 0.5 : 1 });
      R.blanket.update(t, { speed: isDry ? 0.1 : 0.6 + oi * 1.5, amp: isDry ? 0.2 : 1.2 + oi, lift: lift * 0.9, yMax: waterY - 0.05, visible: isDry ? 0.35 : 1 });

      if (R.hasFlare) {
        const on = !isDry && !dead && biogas > 0.5 && (params.hasFlare !== false && params.hasFlare !== 'false');
        const s = on ? clamp(0.55 + 0.38 * Math.log10(1 + biogas), 0.6, 1.85) : 0;
        R.flame.visible = on;
        // Rung lắc ngẫu nhiên đa tần số theo elapsed cho 3 lớp ngọn lửa + PointLight cam
        const flick = 0.85 + 0.22 * Math.sin(t * 17.3) + 0.14 * Math.sin(t * 29.7 + 1.2) + 0.1 * Math.cos(t * 43.1);
        R.light.intensity = on ? 12.5 * flick * s : 0;
        if (on) {
          R.flameParts.forEach((p, i) => {
            const ph = i * 2.1;
            const sy = s * (0.9 + 0.22 * Math.sin(t * (14 + i * 5.5) + ph) + 0.11 * Math.cos(t * (27 + i * 7)));
            const sx = s * (0.95 + 0.13 * Math.sin(t * (19 + i * 4.3) + ph));
            const sz = s * (0.95 + 0.13 * Math.cos(t * (16 + i * 3.9) + ph));
            p.scale.set(sx, sy, sz);
            p.rotation.y = t * (2.2 + i * 0.9);
            p.rotation.z = (Math.sin(t * 9.5 + ph) * 0.09 + Math.cos(t * 15.2 + ph) * 0.05) * (1 - i * 0.2);
            p.rotation.x = (Math.cos(t * 8.1 + ph) * 0.07 + Math.sin(t * 13.7 + ph) * 0.04) * (1 - i * 0.2);
          });
          // Tia lửa bốc lên xoắn nhẹ
          for (let i = 0; i < R.sparksN; i++) {
            const p = frac(t * (0.65 + (i % 5) * 0.16) + i * 0.17);
            const r = (0.04 + 0.24 * p) * s;
            const a = t * 3.5 + i * 1.9;
            R.sparks.set(i, Math.cos(a) * r, p * 2.1 * s, Math.sin(a) * r, (1 - p) * 0.9 * s);
          }
          R.sparks.commit();
        }
      } else if (R.vent) {
        R.vent.update(t, { speed: 1.4, amp: 1.2, lift: 1.2, visible: biogas > 20 ? 1 : 0.2, scale: 1 });
      }
    },
  });
}

// ===========================================================================
// 6) ANOX — Bể thiếu khí Anoxic (mặt nước nâu êm, không bọt khí) + tuần hoàn nội IR
// ===========================================================================
export function createANOX(opts = {}) {
  const Y0 = 0.3, T = 0.22, Hin = 3.6;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [Math.round(num(m.volumeM3, 25) * 4), clamp(num(p.hrtHours, 4), 0.5, 8)].join('|'),

    build({ dyn, mats, params, ve, metrics, layout, compact }) {
      const hrt = clamp(num(params.hrtHours, 4), 0.5, 8);
      const vol = Math.max(4, num(metrics.volumeM3, 25));
      const area = vol / Hin;
      const L = Math.max(3.2 + 0.12 * hrt, Math.sqrt(area * 2));
      const D = Math.max(2.3, area / L, L * 0.42);
      const R = { L, D, lv: null };
      const basin = buildBasin(dyn, { W: L, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      R.water = waterBox(dyn, -L / 2, L / 2, -D / 2, D / 2, Y0, mats.water);
      // ống vào / ra + mặt bích + dòng nước parabol IN / OUT + mũi tên
      pipeBetween(dyn, [-L / 2 - T - (compact ? 0.22 : 0.9), top - 0.55, D * 0.2], [-L / 2 + 0.15, top - 0.55, D * 0.2], 0.1, mats.pipePvc);
      pipeBetween(dyn, [L / 2 - 0.35, Y0 + 1.6, D * 0.2], [L / 2 + T + (compact ? 0.22 : 0.6), Y0 + 1.6, D * 0.2], 0.1, mats.pipePvc);
      if (!compact) {
        addPipeFlange(dyn, [-L / 2 - T - 0.35, top - 0.55, D * 0.2], 'x', 0.1, mats.frame);
        addPipeFlange(dyn, [L / 2 + T + 0.28, Y0 + 1.6, D * 0.2], 'x', 0.1, mats.frame);
      }
      R.jetIn = createFlowJet(dyn, {
        from: [-L / 2 + 0.15, top - 0.55, D * 0.2],
        to: [-L / 2 + 0.62, Y0 + Hin * 0.72, D * 0.2],
        radius: 0.048,
        colorHex: rawWastewaterHex(ve),
        mats,
        layout,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [L / 2 + T + 0.6, Y0 + 1.6, D * 0.2],
        to: [L / 2 + T + 1.08, Y0 + 0.92, D * 0.2],
        radius: 0.048,
        colorHex: '#66472b',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-L / 2 - T - 0.65, top - 0.08, D * 0.2], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.95, mats, layout });
      addFlowArrow(dyn, { pos: [L / 2 + T + 0.52, Y0 + 2.05, D * 0.2], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.95, mats, layout });
      // 2 máy khuấy chìm chân vịt lắp nghiêng quay chậm
      R.props = [];
      [[-L * 0.2, -D * 0.2], [L * 0.12, D * 0.22]].forEach(([mx, mz], i) => {
        const poleTop = top + 0.2;
        cyl(dyn, 0.03, 0.03, poleTop - (Y0 + 0.8), mats.inox, mx, Y0 + 0.8 + (poleTop - Y0 - 0.8) / 2, mz, 10);
        box(dyn, 0.22, 0.07, 0.12, mats.frame, mx, top + 0.1, mz);
        const g = new THREE.Group();
        g.position.set(mx, Y0 + 0.9, mz);
        g.rotation.z = -0.42; // nghiêng chúc xuống
        g.rotation.y = i === 0 ? 0.3 : -0.35;
        const body = addMesh(g, new THREE.CylinderGeometry(0.12, 0.12, 0.55, 20), mats.blue);
        body.rotation.z = Math.PI / 2;
        addMesh(g, new THREE.SphereGeometry(0.12, 14, 10), mats.blue, -0.27, 0, 0);
        const prop = makePropeller(g, 0.3, mats.inox, 3);
        prop.position.set(0.32, 0, 0);
        R.props.push(prop);
        dyn.add(g);
      });
      R.flocs = createDrifters(dyn, new THREE.IcosahedronGeometry(0.045, 0), mats.flocBrown, 110, { x0: -L / 2 + 0.2, x1: L / 2 - 0.2, y0: Y0 + 0.3, y1: Y0 + Hin * 0.62, z0: -D / 2 + 0.2, z1: D / 2 - 0.2 }, 71);
      // Đường ống tuần hoàn nội IR cắm ngập sâu xuống dưới mặt nước (y = Y0 + 0.9) để chống cuốn oxy không khí!
      const zi = -D / 2 + 0.55, xs = L / 2 + T + (compact ? 0.34 : 2.3), xo = -L / 2 + 0.85;
      if (!compact) {
        box(dyn, 0.6, 0.3, 0.4, mats.blue, xs + 0.4, 0.2, zi);
        const volute = cyl(dyn, 0.2, 0.2, 0.18, mats.blue, xs + 0.4, 0.3, zi + 0.28, 18);
        volute.rotation.x = Math.PI / 2;
      }
      const irPts = [
        [xs, 0.5, zi],
        [xs, top + 0.55, zi],
        [xs - 0.4, top + 0.65, zi],
        [xo + 0.4, top + 0.65, zi],
        [xo, top + 0.55, zi],
        [xo, Y0 + 0.9, zi],
      ];
      const irPipe = pipeCurve(dyn, irPts, 0.1, mats.pipeBlue, { tension: 0.04, seg: 110, radial: 14 });
      R.irCurve = irPipe.userData.curve;
      // Đầu xả ngập đáy hướng ngang êm dưới mặt thoáng + mặt bích van khóa đỏ trên đường IR
      cyl(dyn, 0.125, 0.125, 0.07, mats.inox, xo, Y0 + 0.9, zi, 14);
      pipeBetween(dyn, [xo, Y0 + 0.9, zi], [xo + 0.28, Y0 + 0.9, zi], 0.095, mats.pipeBlue);
      addPipeFlange(dyn, [(xo + xs) * 0.5, top + 0.65, zi], 'x', 0.1, mats.frame, { withValve: true, valveMat: mats.redValve });
      R.nBeads = 12;
      R.beads = Array.from({ length: R.nBeads }, () => addMesh(dyn, new THREE.SphereGeometry(0.115, 10, 8), mats.stream, 0, 0, 0, { cast: false }));
      // Luồng giọt nước ANOX: (1) dòng chính IN hòa trộn êm ngang bể ra OUT; (2) nhánh tuần hoàn nội IR cắm ngập đáy hòa vào dòng chính
      addWaterPathDrops(
        dyn,
        [
          [-L / 2 - T - 0.65, top - 0.55, D * 0.2],
          [-L / 2 + 0.55, Y0 + Hin * 0.62, D * 0.18],
          [-L * 0.15, Y0 + 1.55, -D * 0.12],
          [L * 0.18, Y0 + 1.62, D * 0.18],
          [L / 2 - 0.32, Y0 + 1.6, D * 0.2],
          [L / 2 + T + 0.6, Y0 + 1.6, D * 0.2],
        ],
        { count: 14, radius: 0.068, speed: 0.19, colorHex: '#38bdf8', mats, layout }
      );
      addWaterPathDrops(
        dyn,
        [
          [xo, top + 0.45, zi],
          [xo, Y0 + 0.9, zi],
          [xo + 0.45, Y0 + 0.95, zi * 0.65],
          [0, Y0 + 1.25, -D * 0.05],
          [L * 0.3, Y0 + 1.52, D * 0.16],
        ],
        { count: 10, radius: 0.058, speed: 0.2, colorHex: '#f59e0b', mats, layout }
      );
      layout.extent = { minX: -L / 2 - T - 0.95, maxX: xs + 1.0, minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: top + 0.8 };
      layout.front = { x0: -L / 2, x1: L / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -L / 2, x1: L / 2, z0: -D / 2, z1: D / 2, y: Y0 + Hin * 0.72 };
      layout.noFoam = true; // thiếu khí: tuyệt đối không bọt
      layout.focus = [0, 1.5, 0];
      return R;
    },

    tick(R, { mats, params, ve, layout, isDry }, dt, t) {
      const ir = clamp(num(params.irRatioPct, 200), 50, 300);
      const dead = ve.waterQualityState === 'septic_black_dead';
      const ratio = clamp(num(ve.waterLevelRatio, 0.72), 0.3, 1.1);
      let target = Hin * Math.min(ratio, 1);
      if (ve.isOverflowing) target = Hin + 0.03 + 0.03 * Math.sin(t * 6);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 4);
      R.water.scale.y = Math.max(0.01, R.lv);
      const waterY = Y0 + R.lv;
      layout.water.y = waterY;
      // Khóa màu nước bùn hoạt tính thiếu khí: nâu đất êm đậm #66472b, turbidity >= 0.78, tuyệt đối không xanh trong
      const anoxHex = dead ? '#181a17' : ve.waterQualityState === 'oily_slick' ? '#7a5926' : '#66472b';
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.max(0.78, num(ve.turbidity, 0.78)) }, dt, 3, anoxHex);
      if (mats.water.normalMap) mats.water.normalScale.set(0.05, 0.05); // mặt nước êm tuyệt đối
      R.jetIn?.setColor(rawWastewaterHex(ve));
      R.jetOut?.setColor(anoxHex);
      if (!isDry) R.props.forEach((p, i) => (p.rotation.x -= dt * (1.8 + i * 0.3)));
      R.flocs.update(t, { speed: 0.45, amp: 0.9, visible: isDry ? 0 : 1, yMax: waterY - 0.15, scale: 1 });
      // Dòng tuần hoàn nội IR chạy êm trong ống cắm ngập xuống y = Y0 + 0.9 (không xả rơi trên mặt nước)
      const u = ir / 300;
      const spd = isDry ? 0.01 : 0.04 + u * 0.16;
      for (let i = 0; i < R.nBeads; i++) {
        R.beads[i].visible = !isDry;
        if (!isDry) R.beads[i].position.copy(R.irCurve.getPointAt(frac(t * spd + i / R.nBeads)));
      }
    },
  });
}

// ---------------------------------------------------------------------------
export const STAGE1_FACTORIES = {
  SCR: createSCR,
  OIL: createOIL,
  EQ: createEQ,
  PHYS: createPHYS,
  FENTON: createFENTON,
  UASB: createUASB,
  ANOX: createANOX,
};

export const STAGE1_TYPES = Object.keys(STAGE1_FACTORIES);

export function createStage1Model(moduleType, opts = {}) {
  const f = STAGE1_FACTORIES[moduleType];
  if (!f) throw new Error(`Chưa có mô hình 3D cho module ${moduleType} (Chặng 3)`);
  return f(opts);
}
