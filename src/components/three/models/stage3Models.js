/**
 * Mô hình 3D PBR mặt cắt cho 8 công nghệ xử lý nước thải chuyên sâu (v8.0):
 *  1. AER_TOWER — Tháp làm thoáng (trụ đứng cắt lớp, khe gió, đệm tiếp xúc, quạt hút đỉnh)
 *  2. OX_DITCH  — Mương oxy hóa (bể bầu dục đường đua, vách ngăn giữa, 2 guồng quay sục khí)
 *  3. SBR       — Bể sinh học theo mẻ SBR (đĩa khí đáy + máng thu nước trong decanter nâng hạ)
 *  4. MBBR      — Bể sinh học giá thể MBBR (hàng trăm hạt giá thể nhựa trắng/xanh cuộn tròn)
 *  5. MBR       — Bể sinh học màng MBR (2 ngăn sinh học + cụm module tấm màng chìm sủi bọt rửa)
 *  6. UF        — Màng siêu lọc UF (giàn inox công nghiệp + dãy vỏ màng đứng màu xanh ngọc)
 *  7. NF        — Màng lọc Nano NF (giàn inox + vỏ màng ngang màu tím xanh + bơm tăng áp)
 *  8. RO        — Màng thẩm thấu ngược RO (giàn inox + vỏ màng xanh dương đậm + bơm cao áp đa tầng)
 */
import {
  THREE,
  clamp,
  lerp,
  frac,
  addMesh,
  box,
  cyl,
  pipeBetween,
  addPipeFlange,
  addFlowArrow,
  buildBasin,
  addCutCylinderLiquid,
  waterBox,
  instanced,
  createBubbleColumns,
  makeRailing,
  setWaterLevel,
  createModelShell,
  mulberry32,
  q,
} from './modelKit.js';

function makeGauge(parent, x, y, z, mats, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  cyl(g, 0.018 * scale, 0.018 * scale, 0.14 * scale, mats.inox, 0, 0.07 * scale, 0, 8);
  const dial = cyl(g, 0.095 * scale, 0.095 * scale, 0.045 * scale, mats.inox, 0, 0.17 * scale, 0, 14);
  dial.rotation.x = Math.PI / 2;
  const face = cyl(g, 0.08 * scale, 0.08 * scale, 0.05 * scale, mats.white, 0, 0.17 * scale, 0.004 * scale, 14);
  face.rotation.x = Math.PI / 2;
  const needle = box(g, 0.012 * scale, 0.058 * scale, 0.01 * scale, mats.redValve, 0.012 * scale, 0.185 * scale, 0.032 * scale, 1);
  needle.rotation.z = -0.55;
  return { group: g, needle };
}

// ===========================================================================
// 1. AER_TOWER — THÁP LÀM THOÁNG
// ===========================================================================
export function createAER_TOWER(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${q(p.towerHeightM || 4, 0.5)}|${p.fanMode || 'top_blower'}`,
    build({ dyn, mats, params, layout, compact }) {
      const H = clamp(Number(params.towerHeightM) || 4.0, 2.5, 5.5);
      const R = 1.08;
      const sumpH = 0.72;
      const towerBaseY = sumpH + 0.05;
      const towerH = H * 0.74;
      const topY = towerBaseY + towerH;

      const mediaMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: '#06b6d4',
          roughness: 0.42,
          metalness: 0.12,
          transparent: true,
          opacity: 0.86,
        })
      );
      const louverMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.45,
          metalness: 0.65,
        })
      );
      const fanBladeMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          roughness: 0.32,
          metalness: 0.52,
        })
      );

      // 1) Bể thu nước chân tháp (cắt 1/4 mặt trước +Z)
      const seg = compact ? 18 : 28;
      cyl(dyn, R + 0.16, R + 0.18, 0.14, mats.concrete, 0, 0.07, 0, seg);
      const sumpShellGeo = new THREE.CylinderGeometry(R + 0.08, R + 0.08, sumpH, seg, 1, true, Math.PI * 0.45, Math.PI * 1.6);
      sumpShellGeo.translate(0, sumpH * 0.5, 0);
      addMesh(dyn, sumpShellGeo, mats.structure, 0, 0.14, 0);

      // Kính cắt mặt trước bể thu chân tháp
      const sumpGlassGeo = new THREE.CylinderGeometry(R + 0.08, R + 0.08, sumpH - 0.08, 12, 1, true, -Math.PI * 0.15, Math.PI * 0.6);
      sumpGlassGeo.translate(0, sumpH * 0.5, 0);
      const sumpGlass = addMesh(dyn, sumpGlassGeo, mats.glass, 0, 0.14, 0, { cast: false, receive: false });
      sumpGlass.renderOrder = 5;

      const water = addCutCylinderLiquid(dyn, {
        rad: R - 0.02,
        height: 0.48,
        y0: 0.16,
        thStart: Math.PI * 0.45,
        thLen: Math.PI * 1.6,
        mat: mats.water,
        seg: compact ? 18 : 28,
      });

      // 2) Thân tháp trụ đứng cắt lớp 240° (để lộ rõ lớp đệm & tia nước phun mưa bên trong)
      const shellGeo = new THREE.CylinderGeometry(R, R, towerH, seg, 1, true, Math.PI * 0.45, Math.PI * 1.6);
      shellGeo.translate(0, towerH * 0.5, 0);
      addMesh(dyn, shellGeo, mats.structure, 0, towerBaseY, 0);

      // Vành gia cường thân tháp
      [towerBaseY + 0.04, towerBaseY + towerH * 0.5, topY - 0.04].forEach((ry) => {
        const ring = addMesh(dyn, new THREE.TorusGeometry(R + 0.04, 0.045, 8, seg), mats.frame, 0, ry, 0);
        ring.rotation.x = Math.PI / 2;
      });

      // Cửa kính cắt cong phía trước tháp
      const towerGlassGeo = new THREE.CylinderGeometry(R + 0.01, R + 0.01, towerH - 0.14, 12, 1, true, -Math.PI * 0.15, Math.PI * 0.6);
      towerGlassGeo.translate(0, towerH * 0.5, 0);
      const towerGlass = addMesh(dyn, towerGlassGeo, mats.glass, 0, towerBaseY, 0, { cast: false, receive: false });
      towerGlass.renderOrder = 5;

      // 3) Vòng khe lấy gió (Air intake louvers) quanh chân tháp
      const louverCount = compact ? 6 : 10;
      for (let i = 0; i < louverCount; i++) {
        const a = Math.PI * 0.5 + (i / louverCount) * Math.PI * 1.5;
        const lx = Math.sin(a) * (R + 0.05);
        const lz = Math.cos(a) * (R + 0.05);
        const slat = box(dyn, 0.34, 0.24, 0.06, louverMat, lx, towerBaseY + 0.24, lz, 1);
        slat.rotation.y = a;
        slat.rotation.x = 0.25;
      }

      // 4) 3 Tầng vật liệu đệm tiếp xúc (Packing media rings) sáng nổi bên trong tháp
      const bedCount = 3;
      for (let b = 0; b < bedCount; b++) {
        const by = towerBaseY + 0.55 + b * ((towerH - 1.15) / bedCount);
        const bedH = Math.max(0.28, (towerH - 1.35) / bedCount - 0.08);
        cyl(dyn, R * 0.84, R * 0.84, bedH, mediaMat, 0, by + bedH * 0.5, 0, compact ? 14 : 20);
        // Lưới đỡ inox mỗi tầng đệm
        cyl(dyn, R * 0.88, R * 0.88, 0.04, mats.inox, 0, by, 0, compact ? 14 : 20);
      }

      // 5) Giàn ống phun mưa đỉnh tháp
      const sprayY = topY - 0.32;
      pipeBetween(dyn, [-R - 0.35, sprayY, 0], [R * 0.72, sprayY, 0], 0.065, mats.pipeBlue);
      pipeBetween(dyn, [0, sprayY, -R * 0.72], [0, sprayY, R * 0.72], 0.055, mats.pipeBlue);
      addPipeFlange(dyn, [-R - 0.32, sprayY, 0], 'x', 0.068, mats.frame, { withValve: true, valveMat: mats.redValve });
      // Ống xả đáy ra bên phải
      pipeBetween(dyn, [R * 0.7, 0.34, 0], [R + 0.45, 0.34, 0], 0.08, mats.pipePvc);
      addPipeFlange(dyn, [R + 0.36, 0.34, 0], 'x', 0.08, mats.frame);

      // 6) Quạt hút đỉnh tháp (chụp côn + 4 cánh quạt xoay)
      const shroudY = topY + 0.24;
      cyl(dyn, R * 0.56, R * 1.02, 0.42, mats.frame, 0, shroudY, 0, seg);
      cyl(dyn, R * 0.58, R * 0.58, 0.28, mats.equip, 0, shroudY + 0.34, 0, seg);
      const fanHub = new THREE.Group();
      fanHub.position.set(0, shroudY + 0.32, 0);
      dyn.add(fanHub);
      cyl(fanHub, 0.14, 0.14, 0.18, mats.blue, 0, 0.04, 0, 12);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.y = (i / 4) * Math.PI * 2;
        const blade = box(arm, 0.44, 0.025, 0.14, fanBladeMat, 0.26, 0.02, 0, 1);
        blade.rotation.x = 0.35;
        fanHub.add(arm);
      }

      // 7) Các giọt nước mưa rơi qua lớp đệm (ignoreAutoFit = true)
      const dropCount = compact ? 22 : 48;
      const drops = instanced(dyn, new THREE.SphereGeometry(0.036, 6, 5), mats.bubble, dropCount);
      drops.mesh.userData.ignoreAutoFit = true;
      const rnd = mulberry32(41);
      const dropSeeds = Array.from({ length: dropCount }, () => {
        const a = rnd() * Math.PI * 2;
        const rr = (0.15 + rnd() * 0.65) * R;
        return { x: Math.cos(a) * rr, z: Math.sin(a) * rr, ph: rnd(), sp: 0.45 + rnd() * 0.45 };
      });

      addFlowArrow(dyn, { pos: [-R - 0.62, sprayY + 0.2, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.72, mats, layout });
      addFlowArrow(dyn, { pos: [R + 0.68, 0.55, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.72, mats, layout });

      layout.extent = { minX: -R - 0.6, maxX: R + 0.6, minZ: -R - 0.3, maxZ: R + 0.3, maxY: shroudY + 0.6 };
      layout.focus = [0, topY * 0.5, 0];

      return { water, fanHub, drops, dropSeeds, sprayY, towerBaseY, sumpH };
    },
    tick(R, { params, isDry, hasAir }, dt, t) {
      const fanMode = params.fanMode || 'top_blower';
      const airActive = !isDry && (fanMode === 'top_blower' || hasAir);
      if (R.fanHub) {
        R.fanHub.rotation.y += dt * (airActive ? 8.5 : 0.8);
      }
      if (R.water) {
        R.water.scale.y = isDry ? 0.14 : 0.46 + Math.sin(t * 2.2) * 0.025;
      }
      if (R.drops) {
        for (let i = 0; i < R.dropSeeds.length; i++) {
          if (isDry) {
            R.drops.hide(i);
            continue;
          }
          const s = R.dropSeeds[i];
          const p = frac(t * s.sp + s.ph);
          const y = lerp(R.sprayY - 0.08, R.towerBaseY + 0.05, p);
          R.drops.set(i, s.x, y, s.z, 0.85, 1.35, 0.85);
        }
        R.drops.commit();
      }
    },
  });
}

// ===========================================================================
// 2. OX_DITCH — MƯƠNG OXY HÓA (Bể bầu dục đường đua + 2 guồng quay sục khí)
// ===========================================================================
export function createOX_DITCH(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${q(p.volumeM3 || 260, 80)}`,
    build({ dyn, mats, layout, compact }) {
      const straightL = 3.2;
      const rad = 1.48;
      const H = 1.45;
      const wallT = 0.2;
      const y0 = 0.18;
      const seg = compact ? 16 : 24;

      // 1) Đáy hình sân vận động (hộp giữa + 2 bán trụ 2 đầu)
      box(dyn, straightL, y0, rad * 2 + wallT * 2, mats.structure, 0, y0 * 0.5, 0);
      cyl(dyn, rad + wallT, rad + wallT, y0, mats.structure, -straightL * 0.5, y0 * 0.5, 0, seg);
      cyl(dyn, rad + wallT, rad + wallT, y0, mats.structure, straightL * 0.5, y0 * 0.5, 0, seg);

      // 2) Thành cong 2 đầu trái/phải + thành sau đặc + kính cắt mặt trước
      const totalH = y0 + H;
      const leftWallGeo = new THREE.CylinderGeometry(rad + wallT, rad + wallT, totalH, seg, 1, true, Math.PI, Math.PI);
      leftWallGeo.translate(0, totalH * 0.5, 0);
      addMesh(dyn, leftWallGeo, mats.structure, -straightL * 0.5, 0, 0);

      const rightWallGeo = new THREE.CylinderGeometry(rad + wallT, rad + wallT, totalH, seg, 1, true, 0, Math.PI);
      rightWallGeo.translate(0, totalH * 0.5, 0);
      addMesh(dyn, rightWallGeo, mats.structure, straightL * 0.5, 0, 0);

      // Thành sau (-Z)
      box(dyn, straightL, totalH, wallT, mats.structure, 0, totalH * 0.5, -(rad + wallT * 0.5));
      // Kính cắt mặt trước (+Z) kèm khung nẹp thép
      const zFront = rad + wallT * 0.5;
      const frontGlass = addMesh(dyn, new THREE.BoxGeometry(straightL, H - 0.16, 0.04), mats.glass, 0, y0 + H * 0.5, zFront, {
        cast: false,
        receive: false,
      });
      frontGlass.renderOrder = 5;
      box(dyn, straightL, 0.12, wallT, mats.structure, 0, totalH - 0.06, zFront);
      box(dyn, straightL, 0.1, wallT, mats.structure, 0, y0 + 0.05, zFront);

      // 3) Vách ngăn đảo giữa (center baffle island) tạo dòng chảy tuần hoàn đường đua
      box(dyn, straightL * 0.92, totalH + 0.06, 0.24, mats.structure, 0, (totalH + 0.06) * 0.5, 0);
      cyl(dyn, 0.12, 0.12, totalH + 0.06, mats.coping, -straightL * 0.46, (totalH + 0.06) * 0.5, 0, 10);
      cyl(dyn, 0.12, 0.12, totalH + 0.06, mats.coping, straightL * 0.46, (totalH + 0.06) * 0.5, 0, 10);

      // 4) Khối nước đường đua (hộp giữa + 2 bán trụ)
      const waterGroup = new THREE.Group();
      waterGroup.position.y = y0;
      dyn.add(waterGroup);
      const wBoxGeo = new THREE.BoxGeometry(straightL, 1, rad * 1.92);
      wBoxGeo.translate(0, 0.5, 0);
      const wMid = addMesh(waterGroup, wBoxGeo, mats.water, 0, 0, 0, { cast: false, receive: false });
      wMid.renderOrder = 3;
      const wCapGeo = new THREE.CylinderGeometry(rad * 0.96, rad * 0.96, 1, seg);
      wCapGeo.translate(0, 0.5, 0);
      const wL = addMesh(waterGroup, wCapGeo, mats.water, -straightL * 0.5, 0, 0, { cast: false, receive: false });
      const wR = addMesh(waterGroup, wCapGeo, mats.water, straightL * 0.5, 0, 0, { cast: false, receive: false });
      wL.renderOrder = 3;
      wR.renderOrder = 3;
      waterGroup.scale.y = H * 0.76;

      // 5) 2 Guồng quay sục khí bề mặt (Brush Aerator Rotors) đối xứng ở 2 nhánh mương
      const rotors = [];
      const rotorPositions = [
        { x: -0.78, z: -rad * 0.52 },
        { x: 0.78, z: rad * 0.52 },
      ];
      const rotorLen = rad * 0.86;
      const paddleMat = mats.inox;

      rotorPositions.forEach((rp) => {
        // Cầu công tác & gối đỡ guồng
        box(dyn, 0.48, 0.08, rotorLen + 0.45, mats.frame, rp.x, totalH + 0.05, rp.z);
        // Mô-tơ xanh dẫn động guồng
        cyl(dyn, 0.15, 0.15, 0.34, mats.blue, rp.x, totalH + 0.24, rp.z + (rp.z > 0 ? 0.55 : -0.55), 12);

        const rotorShaft = new THREE.Group();
        rotorShaft.position.set(rp.x, y0 + H * 0.72, rp.z);
        dyn.add(rotorShaft);

        const axle = cyl(rotorShaft, 0.075, 0.075, rotorLen, mats.frame, 0, 0, 0, 10);
        axle.rotation.x = Math.PI / 2;

        // 6 hàng cánh khuấy răng lược quanh trục guồng
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2;
          const bar = box(rotorShaft, 0.04, 0.24, rotorLen * 0.9, paddleMat, Math.cos(ang) * 0.19, Math.sin(ang) * 0.19, 0, 1);
          bar.rotation.z = ang;
        }
        rotors.push(rotorShaft);
      });

      // Cầu đi bộ kiểm tra ở giữa mương
      box(dyn, 0.72, 0.07, rad * 2 + wallT * 2 + 0.2, mats.frame, 0, totalH + 0.06, 0);
      if (!compact) {
        const railL = makeRailing(dyn, rad * 2 + 0.3, 0.72, mats.safety, -0.34, totalH + 0.08, 0);
        railL.rotation.y = Math.PI / 2;
      }

      // Bọt nước trắng bắn tung phía sau 2 guồng quay
      const bubbles = createBubbleColumns(
        dyn,
        [
          { x: -0.55, y0: y0 + H * 0.55, z: -rad * 0.52 },
          { x: -0.95, y0: y0 + H * 0.55, z: -rad * 0.52 },
          { x: 0.55, y0: y0 + H * 0.55, z: rad * 0.52 },
          { x: 0.95, y0: y0 + H * 0.55, z: rad * 0.52 },
        ],
        compact ? 4 : 8,
        mats.bubble,
        0.045,
        73
      );

      addFlowArrow(dyn, { pos: [-straightL * 0.5 - rad - 0.55, totalH * 0.65, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.85, mats, layout });
      addFlowArrow(dyn, { pos: [straightL * 0.5 + rad + 0.55, totalH * 0.65, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.85, mats, layout });

      layout.extent = {
        minX: -straightL * 0.5 - rad - wallT,
        maxX: straightL * 0.5 + rad + wallT,
        minZ: -rad - wallT,
        maxZ: rad + wallT,
        maxY: totalH + 0.8,
      };
      layout.focus = [0, totalH * 0.55, 0];

      return { water: waterGroup, rotors, bubbles, H, y0 };
    },
    tick(R, { params, isDry }, dt, t) {
      const speedFactor = clamp((Number(params.rotorPowerFactor) || 110) / 100, 0.5, 1.6);
      const active = !isDry;
      R.rotors.forEach((rot, idx) => {
        rot.rotation.z += dt * (active ? 6.5 * speedFactor : 0.4) * (idx === 0 ? -1 : 1);
      });
      const wh = isDry ? R.H * 0.18 : R.H * 0.78;
      if (R.water) R.water.scale.y = wh;
      if (R.bubbles) R.bubbles.update(t * 1.4, R.y0 + wh + 0.14, active ? 0.9 : 0, 0.22);
    },
  });
}

// ===========================================================================
// 3. SBR — BỂ SINH HỌC THEO MẺ SBR (Đĩa khí đáy + Máng thu nước Decanter nâng hạ)
// ===========================================================================
export function createSBR(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${q(p.volumeM3 || 200, 60)}`,
    build({ dyn, mats, layout, compact }) {
      const W = 4.0;
      const D = 2.8;
      const H = 2.15;
      const b = buildBasin(dyn, { W, D, H, t: 0.2, y0: 0.2, mat: mats.structure, glass: mats.glass, mats });

      // 1) Hệ ống & đĩa phân phối khí mịn dưới đáy
      const cols = [];
      const pipeY = b.y0 + 0.12;
      pipeBetween(dyn, [-W * 0.44, b.top + 0.15, -D * 0.36], [-W * 0.44, pipeY, -D * 0.36], 0.06, mats.pipeBlue);
      [-D * 0.24, D * 0.2].forEach((pz) => {
        pipeBetween(dyn, [-W * 0.44, pipeY, pz], [W * 0.38, pipeY, pz], 0.042, mats.pipePvc);
        for (let i = 0; i < 4; i++) {
          const dx = -W * 0.34 + i * (W * 0.22);
          cyl(dyn, 0.13, 0.13, 0.05, mats.rubber, dx, pipeY + 0.04, pz, 10);
          cols.push({ x: dx, y0: pipeY + 0.08, z: pz });
        }
      });

      // 2) Máng thu nước trong Decanter nâng hạ tự động (nổi bật bên phải bể)
      const decanterArm = new THREE.Group();
      decanterArm.position.set(W * 0.44, b.y0 + 0.35, 0);
      dyn.add(decanterArm);

      // 2 cần khớp nối ống inox + hộp máng thu nước + 2 phao nổi màu xanh dương
      const armLen = 1.45;
      pipeBetween(decanterArm, [0, 0, -0.58], [-armLen, 0.95, -0.58], 0.055, mats.inox);
      pipeBetween(decanterArm, [0, 0, 0.58], [-armLen, 0.95, 0.58], 0.055, mats.inox);
      const trough = box(decanterArm, 0.34, 0.22, D * 0.72, mats.inox, -armLen, 0.96, 0, 1.2);
      const floatMat = mats.track(new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.32, metalness: 0.22 }));
      cyl(decanterArm, 0.12, 0.12, D * 0.76, floatMat, -armLen - 0.22, 1.0, 0, 12).rotation.x = Math.PI / 2;
      cyl(decanterArm, 0.12, 0.12, D * 0.76, floatMat, -armLen + 0.22, 1.0, 0, 12).rotation.x = Math.PI / 2;

      // 3) Khớp xoay ngoài thành phải + van xả nước trong & van xả bùn dư
      pipeBetween(dyn, [W * 0.44, b.y0 + 0.35, 0], [W * 0.5 + 0.52, b.y0 + 0.35, 0], 0.085, mats.pipeBlue);
      addPipeFlange(dyn, [W * 0.5 + 0.38, b.y0 + 0.35, 0], 'x', 0.085, mats.frame, { withValve: true, valveMat: mats.redValve });
      // Cầu công tác đỉnh bể + lan can an toàn
      box(dyn, W + 0.35, 0.07, 0.58, mats.frame, 0, b.top + 0.06, -D * 0.32);
      if (!compact) {
        makeRailing(dyn, W + 0.2, 0.75, mats.safety, 0, b.top + 0.09, -D * 0.58);
      }

      const water = waterBox(dyn, b.inner.x0 + 0.02, b.inner.x1 - 0.02, b.inner.z0 + 0.02, b.inner.z1 - 0.02, b.y0, mats.water);
      const bubbles = createBubbleColumns(dyn, cols, compact ? 4 : 7, mats.bubble, 0.036, 31);

      addFlowArrow(dyn, { pos: [-W * 0.5 - 0.65, b.top * 0.65, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.8, mats, layout });
      addFlowArrow(dyn, { pos: [W * 0.5 + 0.75, b.y0 + 0.55, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.8, mats, layout });

      layout.extent = { ...b.outer, maxY: b.top + 0.9 };
      layout.focus = [0, b.top * 0.55, 0];

      return { water, bubbles, decanterArm, trough, y0: b.y0, H };
    },
    tick(R, { isDry, hasAir }, dt, t) {
      // Chu kỳ nâng hạ nhẹ của máng decanter + mực nước sống động
      const phase = isDry ? 0 : Math.sin(t * 0.85);
      const wh = isDry ? R.H * 0.16 : R.H * (0.72 + phase * 0.1);
      setWaterLevel(R.water, R.y0, wh);
      if (R.decanterArm) {
        R.decanterArm.rotation.z = isDry ? 0.32 : -phase * 0.14;
      }
      if (R.bubbles) {
        const aerating = !isDry && hasAir && phase > -0.35;
        R.bubbles.update(t * 1.25, R.y0 + wh - 0.04, aerating ? 0.95 : 0, 0.14);
      }
    },
  });
}

// ===========================================================================
// 4. MBBR — BỂ SINH HỌC GIÁ THỂ DI ĐỘNG MBBR (Hàng trăm hạt giá thể nhựa cuộn tròn)
// ===========================================================================
export function createMBBR(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${q(p.mediaFillPct || 45, 10)}`,
    build({ dyn, mats, params, layout, compact }) {
      const W = 3.6;
      const D = 2.0;
      const H = 2.15;
      const b = buildBasin(dyn, { W, D, H, t: 0.18, y0: 0.18, mat: mats.structure, glass: mats.glass, mats });

      // 1) Ống thổi khí đáy
      const pipeY = b.y0 + 0.12;
      const cols = [];
      [-D * 0.2, D * 0.2].forEach((pz) => {
        pipeBetween(dyn, [-W * 0.42, pipeY, pz], [W * 0.36, pipeY, pz], 0.04, mats.pipeBlue);
        for (let i = 0; i < 4; i++) {
          const dx = -W * 0.32 + i * (W * 0.21);
          cols.push({ x: dx, y0: pipeY + 0.06, z: pz });
        }
      });

      // 2) Lưới chắn giữ giá thể inox (Retention sieve screen) ở đầu ra bên phải
      const screenX = W * 0.42;
      const sieveCount = compact ? 5 : 9;
      for (let i = 0; i < sieveCount; i++) {
        const sy = b.y0 + 0.35 + (i / (sieveCount - 1)) * (H - 0.65);
        box(dyn, 0.04, 0.04, D * 0.88, mats.inox, screenX, sy, 0, 1);
      }
      box(dyn, 0.06, H - 0.45, 0.06, mats.frame, screenX, b.y0 + H * 0.5, -D * 0.42);
      box(dyn, 0.06, H - 0.45, 0.06, mats.frame, screenX, b.y0 + H * 0.5, D * 0.42);

      // 3) Hàng trăm hạt giá thể nhựa Kaldnes trắng & xanh cuộn tròn trong bể (ignoreAutoFit = true)
      const fillPct = clamp(Number(params.mediaFillPct) || 45, 25, 60);
      const carrierTotal = compact ? Math.round(fillPct * 2.2) : Math.round(fillPct * 4.5);
      const halfA = Math.ceil(carrierTotal * 0.58);
      const halfB = Math.max(10, carrierTotal - halfA);

      const carrierGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.065, compact ? 7 : 10);
      const whiteCarrierMat = mats.track(
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.05 })
      );
      const blueCarrierMat = mats.track(
        new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.38, metalness: 0.08 })
      );

      const instWhite = instanced(dyn, carrierGeo, whiteCarrierMat, halfA);
      const instBlue = instanced(dyn, carrierGeo, blueCarrierMat, halfB);
      instWhite.mesh.userData.ignoreAutoFit = true;
      instBlue.mesh.userData.ignoreAutoFit = true;

      const rnd = mulberry32(97);
      const mkSeeds = (n) =>
        Array.from({ length: n }, () => ({
          x: lerp(-W * 0.42, W * 0.34, rnd()),
          angle: rnd() * Math.PI * 2,
          orbitR: 0.25 + rnd() * 0.55,
          zOff: lerp(-D * 0.38, D * 0.38, rnd()),
          speed: 0.75 + rnd() * 0.9,
          spin: rnd() * 6.28,
        }));
      const seedsWhite = mkSeeds(halfA);
      const seedsBlue = mkSeeds(halfB);

      const water = waterBox(dyn, b.inner.x0 + 0.02, b.inner.x1 - 0.02, b.inner.z0 + 0.02, b.inner.z1 - 0.02, b.y0, mats.water);
      const bubbles = createBubbleColumns(dyn, cols, compact ? 4 : 7, mats.bubble, 0.036, 53);

      addFlowArrow(dyn, { pos: [-W * 0.5 - 0.55, b.top * 0.68, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.78, mats, layout });
      addFlowArrow(dyn, { pos: [W * 0.5 + 0.55, b.top * 0.68, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.78, mats, layout });

      layout.extent = { ...b.outer, maxY: b.top + 0.35 };
      layout.focus = [0, b.top * 0.55, 0];

      return { water, bubbles, instWhite, instBlue, seedsWhite, seedsBlue, y0: b.y0, H, D };
    },
    tick(R, { isDry, hasAir }, dt, t) {
      const wh = isDry ? R.H * 0.22 : R.H * 0.82;
      setWaterLevel(R.water, R.y0, wh);
      const swirl = !isDry && hasAir;
      const midY = R.y0 + wh * 0.52;

      const updateBatch = (inst, seeds) => {
        for (let i = 0; i < seeds.length; i++) {
          const s = seeds[i];
          if (isDry) {
            // Khi khô nước, hạt giá thể nằm gọn dưới lớp đáy bể vẫn nhìn thấy rõ!
            inst.set(i, s.x, R.y0 + 0.12 + (i % 4) * 0.05, s.zOff, 1, 1, 1, s.spin, 0.4);
          } else {
            const ang = s.angle + (swirl ? t * s.speed * 1.4 : t * 0.15);
            const y = clamp(midY + Math.sin(ang) * Math.min(wh * 0.38, s.orbitR), R.y0 + 0.14, R.y0 + wh - 0.1);
            const z = clamp(s.zOff * 0.45 + Math.cos(ang) * (R.D * 0.32), -R.D * 0.42, R.D * 0.42);
            inst.set(i, s.x + Math.sin(ang * 0.5) * 0.08, y, z, 1, 1, 1, s.spin + t * 1.4, ang * 0.6);
          }
        }
        inst.commit();
      };
      updateBatch(R.instWhite, R.seedsWhite);
      updateBatch(R.instBlue, R.seedsBlue);

      if (R.bubbles) R.bubbles.update(t * 1.35, R.y0 + wh - 0.03, swirl ? 0.95 : 0, 0.14);
    },
  });
}

// ===========================================================================
// 5. MBR — BỂ SINH HỌC MÀNG MBR (Ngăn sinh học + Cụm module tấm màng chìm sủi bọt rửa)
// ===========================================================================
export function createMBR(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${q(p.volumeM3 || 120, 60)}`,
    build({ dyn, mats, layout, compact }) {
      const W = 4.0;
      const D = 2.15;
      const H = 2.2;
      const b = buildBasin(dyn, { W, D, H, t: 0.18, y0: 0.18, mat: mats.structure, glass: mats.glass, mats });

      // Vách ngăn chia 2 vùng: Trái (Sinh học) | Phải (Buồng màng lọc chìm)
      const splitX = -0.35;
      box(dyn, 0.14, H - 0.28, D - 0.08, mats.structure, splitX, b.y0 + (H - 0.28) * 0.5, 0);

      // Vật liệu tấm màng lọc màu trắng tinh & viền xanh ngọc
      const sheetMat = mats.track(
        new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.28, metalness: 0.08 })
      );
      const cassetteAccent = mats.track(
        new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.32, metalness: 0.35 })
      );

      // 2 Cụm Module Tấm màng chìm (Membrane Cassette Stacks) ở ngăn phải
      const cassetteXs = [0.42, 1.28];
      const scourCols = [];
      cassetteXs.forEach((cx) => {
        const cw = 0.68;
        const ch = 1.28;
        const cd = D * 0.72;
        const cy = b.y0 + 0.38 + ch * 0.5;
        // Khung inox bao cụm màng
        box(dyn, cw + 0.06, 0.08, cd + 0.06, mats.inox, cx, cy + ch * 0.5, 0, 1);
        box(dyn, cw + 0.06, 0.08, cd + 0.06, mats.inox, cx, cy - ch * 0.5, 0, 1);
        box(dyn, 0.05, ch, 0.05, mats.inox, cx - cw * 0.5, cy, -cd * 0.5, 1);
        box(dyn, 0.05, ch, 0.05, mats.inox, cx + cw * 0.5, cy, -cd * 0.5, 1);
        box(dyn, 0.05, ch, 0.05, mats.inox, cx - cw * 0.5, cy, cd * 0.5, 1);
        box(dyn, 0.05, ch, 0.05, mats.inox, cx + cw * 0.5, cy, cd * 0.5, 1);

        // Các tấm màng xếp song song trắng/xanh cực rõ qua kính cắt
        const plates = compact ? 5 : 8;
        for (let p = 0; p < plates; p++) {
          const px = cx - cw * 0.4 + (p / (plates - 1)) * (cw * 0.8);
          box(dyn, 0.036, ch - 0.12, cd - 0.08, p % 2 === 0 ? sheetMat : cassetteAccent, px, cy, 0, 1);
        }

        // Ống hút nước sạch (Permeate riser) từ đỉnh cụm màng lên ống góp
        pipeBetween(dyn, [cx, cy + ch * 0.5, 0], [cx, b.top + 0.32, 0], 0.048, mats.pipeBlue);
        scourCols.push({ x: cx - 0.16, y0: b.y0 + 0.14, z: 0 }, { x: cx + 0.16, y0: b.y0 + 0.14, z: 0.22 });
      });

      // Ống góp nước trong sau màng + Bơm hút màng xanh dương + Đồng hồ áp suất âm
      pipeBetween(dyn, [0.35, b.top + 0.32, 0], [W * 0.5 + 0.45, b.top + 0.32, 0], 0.065, mats.pipeBlue);
      cyl(dyn, 0.16, 0.16, 0.32, mats.blue, 1.72, b.top + 0.22, -0.35, 12);
      makeGauge(dyn, 1.55, b.top + 0.32, 0.14, mats, 0.9);
      addPipeFlange(dyn, [W * 0.5 + 0.34, b.top + 0.32, 0], 'x', 0.068, mats.frame, { withValve: true, valveMat: mats.redValve });

      // Sục khí sinh học ở ngăn trái
      scourCols.push(
        { x: -1.45, y0: b.y0 + 0.14, z: -0.25 },
        { x: -0.95, y0: b.y0 + 0.14, z: 0.25 }
      );

      const water = waterBox(dyn, b.inner.x0 + 0.02, b.inner.x1 - 0.02, b.inner.z0 + 0.02, b.inner.z1 - 0.02, b.y0, mats.water);
      const bubbles = createBubbleColumns(dyn, scourCols, compact ? 4 : 7, mats.bubble, 0.036, 89);

      addFlowArrow(dyn, { pos: [-W * 0.5 - 0.55, b.top * 0.65, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.78, mats, layout });
      addFlowArrow(dyn, { pos: [W * 0.5 + 0.68, b.top + 0.32, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.78, mats, layout });

      layout.extent = { ...b.outer, maxY: b.top + 0.65 };
      layout.focus = [0, b.top * 0.55, 0];

      return { water, bubbles, y0: b.y0, H };
    },
    tick(R, { isDry, hasAir }, dt, t) {
      const wh = isDry ? R.H * 0.2 : R.H * 0.84;
      setWaterLevel(R.water, R.y0, wh);
      if (R.bubbles) R.bubbles.update(t * 1.45, R.y0 + wh - 0.03, !isDry && hasAir ? 1.0 : 0, 0.12);
    },
  });
}

// ===========================================================================
// 6. UF — MÀNG SIÊU LỌC UF (Khung giàn inox + Dãy vỏ màng đứng màu xanh ngọc)
// ===========================================================================
export function createUF(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${p.backwashMode || 'auto_cip'}`,
    build({ dyn, mats, layout, compact }) {
      const W = 2.45;
      const D = 1.65;
      const frameH = 2.55;
      const seg = compact ? 14 : 20;

      const ufVesselMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: '#14b8a6',
          roughness: 0.22,
          metalness: 0.35,
          envMapIntensity: 1.35,
        })
      );
      const capMat = mats.white;

      // 1) Bệ khung trượt inox công nghiệp (phản ứng trực tiếp theo materialId!)
      box(dyn, W, 0.16, D, mats.structure, 0, 0.08, 0, 1.2);
      // 4 cột khung inox + dầm đỉnh
      [-W * 0.45, W * 0.45].forEach((cx) => {
        [-D * 0.42, D * 0.42].forEach((cz) => {
          box(dyn, 0.09, frameH, 0.09, mats.structure, cx, 0.16 + frameH * 0.5, cz, 1);
        });
      });
      box(dyn, W * 0.96, 0.09, 0.09, mats.structure, 0, 0.16 + frameH, -D * 0.42, 1);
      box(dyn, W * 0.96, 0.09, 0.09, mats.structure, 0, 0.16 + frameH, D * 0.42, 1);

      // 2) 5 Vỏ màng UF đứng màu xanh ngọc sáng bóng (4 mặt trước + 1 ống kính kiểm tra trong suốt)
      const xs = [-0.78, -0.39, 0, 0.39, 0.78];
      xs.forEach((vx, idx) => {
        const vH = 1.88;
        const vY = 0.42 + vH * 0.5;
        cyl(dyn, 0.145, 0.145, vH, idx === 2 ? mats.glass : ufVesselMat, vx, vY, 0, seg);
        if (idx === 2) {
          // Lõi sợi rỗng trắng bên trong vỏ kính cắt để thấy rõ cấu tạo sợi màng UF
          cyl(dyn, 0.1, 0.1, vH * 0.88, mats.white, vx, vY, 0, 12);
        }
        // Nắp chụp 2 đầu vỏ màng
        cyl(dyn, 0.155, 0.155, 0.12, capMat, vx, 0.42, 0, seg);
        cyl(dyn, 0.155, 0.155, 0.12, capMat, vx, 0.42 + vH, 0, seg);
        // Khớp nối vào ống góp trên/dưới
        pipeBetween(dyn, [vx, 0.36, 0], [vx, 0.24, 0.45], 0.036, mats.inox);
        pipeBetween(dyn, [vx, 0.48 + vH, 0], [vx, 0.56 + vH, -0.35], 0.036, mats.pipeBlue);
      });

      // 3) Ống góp cấp nước (dưới trước) & Ống góp nước siêu lọc sạch (trên sau) + van đỏ + đồng hồ áp
      pipeBetween(dyn, [-W * 0.58, 0.24, 0.45], [W * 0.48, 0.24, 0.45], 0.068, mats.inox);
      pipeBetween(dyn, [-W * 0.46, 2.44, -0.35], [W * 0.58, 2.44, -0.35], 0.068, mats.pipeBlue);
      addPipeFlange(dyn, [-W * 0.52, 0.24, 0.45], 'x', 0.07, mats.frame, { withValve: true, valveMat: mats.redValve });
      addPipeFlange(dyn, [W * 0.52, 2.44, -0.35], 'x', 0.07, mats.frame, { withValve: true, valveMat: mats.redValve });
      const g1 = makeGauge(dyn, -0.4, 2.46, -0.22, mats, 1.0);

      // Bơm cấp & rửa ngược nhỏ gọn bên hông
      cyl(dyn, 0.16, 0.16, 0.38, mats.blue, -0.85, 0.38, -0.45, 12).rotation.z = Math.PI / 2;

      addFlowArrow(dyn, { pos: [-W * 0.5 - 0.5, 0.55, 0.45], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.72, mats, layout });
      addFlowArrow(dyn, { pos: [W * 0.5 + 0.5, 2.44, -0.35], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.72, mats, layout });

      layout.extent = { minX: -W * 0.6, maxX: W * 0.6, minZ: -D * 0.55, maxZ: D * 0.55, maxY: frameH + 0.35 };
      layout.focus = [0, frameH * 0.52, 0];

      return { needle: g1.needle };
    },
    tick(R, { isDry }, dt, t) {
      if (R.needle) {
        R.needle.rotation.z = isDry ? 0.6 : -0.45 + Math.sin(t * 2.4) * 0.08;
      }
    },
  });
}

// ===========================================================================
// 7 & 8. NF (MÀNG NANO) & RO (MÀNG THẨM THẤU NGƯỢC + BƠM CAO ÁP)
// ===========================================================================
function createHorizontalMembraneSkid(kind = 'NF', opts = {}) {
  const isRO = kind === 'RO';
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    geoKeyOf: (p) => `${kind}|${q(p.pressureBar || (isRO ? 16 : 8), 4)}`,
    build({ dyn, mats, layout, compact }) {
      const W = 4.15;
      const D = 1.95;
      const frameH = isRO ? 2.15 : 1.95;
      const seg = compact ? 14 : 22;

      // Màu điểm nhấn phân biệt rõ: NF tím xanh (#6366f1) | RO xanh dương đậm (#1d4ed8)
      const vesselMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: isRO ? '#1d4ed8' : '#6366f1',
          roughness: 0.2,
          metalness: 0.38,
          envMapIntensity: 1.45,
        })
      );
      const accentRingMat = mats.track(
        new THREE.MeshStandardMaterial({
          color: isRO ? '#38bdf8' : '#c084fc',
          roughness: 0.25,
          metalness: 0.55,
        })
      );

      // 1) Khung giàn skid inox công nghiệp (phản ứng 100% theo materialId)
      box(dyn, W, 0.16, D, mats.structure, 0, 0.08, 0, 1.4);
      const rackStartX = isRO ? -1.15 : -1.55;
      const rackEndX = 1.68;
      const rackW = rackEndX - rackStartX;
      const rackMidX = (rackStartX + rackEndX) * 0.5;

      // 3 Khung đỡ đứng chịu lực cho dãy vỏ màng áp lực ngang
      [rackStartX + 0.15, rackMidX, rackEndX - 0.15].forEach((rx) => {
        box(dyn, 0.09, frameH, 0.09, mats.structure, rx, 0.16 + frameH * 0.5, -D * 0.36, 1);
        box(dyn, 0.09, frameH, 0.09, mats.structure, rx, 0.16 + frameH * 0.5, D * 0.36, 1);
        box(dyn, 0.08, 0.08, D * 0.8, mats.structure, rx, 0.16 + frameH * 0.36, 0, 1);
        box(dyn, 0.08, 0.08, D * 0.8, mats.structure, rx, 0.16 + frameH * 0.72, 0, 1);
      });

      // 2) 6 Vỏ màng áp lực nằm ngang (2 hàng dọc × 3 tầng cao) sáng bóng + đai kẹp inox
      const vesselLen = rackW + 0.28;
      const zRows = [-0.36, 0.36];
      const yRows = [0.66, 1.24, 1.82];
      yRows.forEach((vy, yi) => {
        zRows.forEach((vz, zi) => {
          const isCutawayVessel = yi === 1 && zi === 1;
          const vMesh = cyl(dyn, 0.165, 0.165, vesselLen, isCutawayVessel ? mats.glass : vesselMat, rackMidX, vy, vz, seg);
          vMesh.rotation.z = Math.PI / 2;
          if (isCutawayVessel) {
            // Lõi cuộn màng xoắn ốc trắng bên trong vỏ kính cắt
            const spiral = cyl(dyn, 0.118, 0.118, vesselLen * 0.88, mats.white, rackMidX, vy, vz, 12);
            spiral.rotation.z = Math.PI / 2;
          }
          // Nắp bịt cao áp 2 đầu + đai nhận diện màu
          [rackMidX - vesselLen * 0.5, rackMidX + vesselLen * 0.5].forEach((ex) => {
            const cap = cyl(dyn, 0.175, 0.175, 0.1, mats.white, ex, vy, vz, seg);
            cap.rotation.z = Math.PI / 2;
          });
          const band = cyl(dyn, 0.172, 0.172, 0.14, accentRingMat, rackMidX, vy, vz, seg);
          band.rotation.z = Math.PI / 2;
        });
      });

      // 3) Ống góp phân phối áp suất cao 2 đầu vỏ màng + van khóa đỏ
      const leftManX = rackMidX - vesselLen * 0.5 - 0.16;
      const rightManX = rackMidX + vesselLen * 0.5 + 0.16;
      pipeBetween(dyn, [leftManX, 0.45, -0.36], [leftManX, 1.95, -0.36], 0.055, mats.inox);
      pipeBetween(dyn, [leftManX, 0.45, 0.36], [leftManX, 1.95, 0.36], 0.055, mats.inox);
      pipeBetween(dyn, [leftManX, 0.48, -0.36], [leftManX, 0.48, 0.36], 0.058, mats.inox);

      pipeBetween(dyn, [rightManX, 0.55, -0.36], [rightManX, 1.95, -0.36], 0.055, mats.pipeBlue);
      pipeBetween(dyn, [rightManX, 0.55, 0.36], [rightManX, 1.95, 0.36], 0.055, mats.pipeBlue);
      pipeBetween(dyn, [rightManX, 1.24, -0.36], [rightManX, 1.24, 0.36], 0.06, mats.pipeBlue);
      pipeBetween(dyn, [rightManX, 1.24, 0], [rightManX + 0.42, 1.24, 0], 0.065, mats.pipeBlue);
      addPipeFlange(dyn, [rightManX + 0.3, 1.24, 0], 'x', 0.068, mats.frame, { withValve: true, valveMat: mats.redValve });

      // 4) Bơm cao áp nổi bật ở đầu trái skid (RO có bơm ly tâm đa tầng đứng cao lớn đặc trưng!)
      let pumpRotor = null;
      if (isRO) {
        const px = -1.68;
        // Bệ bơm + thân buồng cánh nhiều tầng inox sáng bóng + mô-tơ xanh đậm đỉnh bơm
        box(dyn, 0.56, 0.16, 0.62, mats.frame, px, 0.24, 0, 1);
        cyl(dyn, 0.19, 0.21, 0.96, mats.inox, px, 0.8, 0, seg);
        // Các tầng cánh xếp lớp
        for (let st = 0; st < 4; st++) {
          const ring = cyl(dyn, 0.215, 0.215, 0.04, mats.frame, px, 0.46 + st * 0.21, 0, seg);
          ring.castShadow = false;
        }
        cyl(dyn, 0.22, 0.22, 0.62, mats.blue, px, 1.62, 0, seg);
        cyl(dyn, 0.18, 0.21, 0.12, mats.frame, px, 1.98, 0, seg);
        pumpRotor = cyl(dyn, 0.09, 0.09, 0.06, mats.safety, px, 2.06, 0, 10);
        // Ống nối cao áp từ bơm vào ống góp vỏ màng
        pipeBetween(dyn, [px, 0.48, 0], [leftManX, 0.48, 0], 0.065, mats.inox);
      } else {
        // NF: Bơm tăng áp nằm ngang nhỏ gọn đầu trái
        const px = -1.78;
        cyl(dyn, 0.17, 0.17, 0.46, mats.blue, px, 0.48, 0, seg).rotation.z = Math.PI / 2;
        pipeBetween(dyn, [px + 0.22, 0.48, 0], [leftManX, 0.48, 0], 0.06, mats.inox);
      }

      // 5) Bảng đồng hồ áp suất trên nóc giàn màng
      const g1 = makeGauge(dyn, leftManX, 2.04, 0.36, mats, 1.05);
      const g2 = makeGauge(dyn, rightManX, 2.04, 0.36, mats, 1.05);

      addFlowArrow(dyn, { pos: [-W * 0.5 - 0.52, 0.55, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.78, mats, layout });
      addFlowArrow(dyn, { pos: [W * 0.5 + 0.52, 1.24, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.78, mats, layout });

      layout.extent = { minX: -W * 0.56, maxX: W * 0.56, minZ: -D * 0.55, maxZ: D * 0.55, maxY: frameH + 0.42 };
      layout.focus = [0, frameH * 0.52, 0];

      return { needle1: g1.needle, needle2: g2.needle, pumpRotor };
    },
    tick(R, { isDry, ve }, dt, t) {
      const broken = Boolean(ve?.equipmentBroken);
      if (R.pumpRotor) {
        R.pumpRotor.rotation.y += dt * (isDry ? 0.5 : 14);
      }
      if (R.needle1) {
        R.needle1.rotation.z = isDry ? 0.65 : broken ? -1.15 + Math.sin(t * 16) * 0.15 : -0.65 + Math.sin(t * 3) * 0.05;
      }
      if (R.needle2) {
        R.needle2.rotation.z = isDry ? 0.65 : broken ? 0.55 : -0.35 + Math.cos(t * 2.5) * 0.04;
      }
    },
  });
}

export const createNF = (opts = {}) => createHorizontalMembraneSkid('NF', opts);
export const createRO = (opts = {}) => createHorizontalMembraneSkid('RO', opts);

const STAGE3_FACTORIES = {
  AER_TOWER: createAER_TOWER,
  OX_DITCH: createOX_DITCH,
  SBR: createSBR,
  MBBR: createMBBR,
  MBR: createMBR,
  UF: createUF,
  NF: createNF,
  RO: createRO,
};

export const STAGE3_TYPES = Object.keys(STAGE3_FACTORIES);

export function createStage3Model(moduleType, opts = {}) {
  const fn = STAGE3_FACTORIES[moduleType];
  if (!fn) throw new Error(`Stage 3 không hỗ trợ module ${moduleType}`);
  return fn(opts);
}
