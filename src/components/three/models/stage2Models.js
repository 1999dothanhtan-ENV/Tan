/**
 * WWTP Design 3D — Chặng 3: 6 mô hình cơ khí 3D Phần 2 (AERO, CLAR, LAMELLA, FILTER, DISINF, SLUDGE).
 * Tuân thủ nghiêm ngặt thủy lực thực tế: mọi vách ngăn, máng tràn V-notch, kênh ziczac đều khớp mực nước.
 * Mỗi mô hình trả về { group, update(dt, elapsed, params, visualEffects, metrics), layout }.
 */
import {
  THREE, clamp, lerp, frac, q, box, boxGeo, cyl, addMesh, pipeBetween, pipeCurve,
  buildBasin, waterBox, instanced, createBubbleColumns, createDrifters, makeRailing,
  addFlowArrow, createFlowJet, addCutCylinderLiquid, addPipeFlange, addWaterPathDrops, isTextileDyeHex,
  createModelShell, mixHex, updateWaterMaterial,
  createCrackedSludgeTexture, createMediaLayerTexture,
} from './modelKit.js';

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const smooth = (cur, target, dt, k = 3) => cur + (target - cur) * (1 - Math.exp(-k * Math.max(0, dt)));
const TAU = Math.PI * 2;

// ===========================================================================
// 7) AERO — Bể Hiếu khí Aerotank (Roots Blower + Đĩa phân phối khí mịn + Bọt khí)
// ===========================================================================
export function createAERO(opts = {}) {
  const Y0 = 0.3, T = 0.24, Hin = 4.0;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p) => [Math.round(clamp(num(p.volumeM3, 180), 25, 2500) / 15)].join('|'),

    build({ dyn, mats, params, ve, layout, compact }) {
      const vol = clamp(num(params.volumeM3, 180), 25, 2500);
      // Co giãn chiều dài/rộng trực quan theo volumeM3
      const rawArea = vol / Hin;
      const L = clamp(3.6 + Math.sqrt(rawArea) * 0.56, 4.0, 12.0);
      const D = clamp(2.4 + Math.sqrt(rawArea) * 0.3, 2.5, 6.2);
      const R = { L, D, Hin, lv: null };

      const basin = buildBasin(dyn, { W: L, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      R.water = waterBox(dyn, -L / 2, L / 2, -D / 2, D / 2, Y0, mats.water);

      // Ống vào IN (trái) & máng tràn thu nước ra OUT (phải, khớp mực nước 0.78*Hin) + mặt bích + dòng nước parabol
      const inY = top - 0.55;
      const weirH = Hin * 0.75;
      pipeBetween(dyn, [-L / 2 - T - (compact ? 0.22 : 0.95), inY, -D * 0.18], [-L / 2 + 0.18, inY, -D * 0.18], 0.11, mats.pipePvc);
      if (!compact) addPipeFlange(dyn, [-L / 2 - T - 0.38, inY, -D * 0.18], 'x', 0.11, mats.frame);
      const inHex = isTextileDyeHex(ve?.waterColorHex) ? '#4c1d95' : '#6b6456';
      R.jetIn = createFlowJet(dyn, {
        from: [-L / 2 + 0.18, inY, -D * 0.18],
        to: [-L / 2 + 0.72, Y0 + Hin * 0.76, -D * 0.18],
        radius: 0.052,
        colorHex: inHex,
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-L / 2 - T - 0.68, inY + 0.45, -D * 0.18], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.95, mats, layout });

      // Máng tràn đầu ra khớp mực nước (chừa cửa xả ra ống OUT)
      box(dyn, 0.28, 0.05, D - 0.16, mats.equip, L / 2 - 0.18, Y0 + weirH - 0.26, 0, 1);
      box(dyn, 0.04, 0.28, D - 0.16, mats.inox, L / 2 - 0.32, Y0 + weirH - 0.13, 0, 1);
      pipeBetween(dyn, [L / 2 - 0.18, Y0 + weirH - 0.18, 0], [L / 2 + T + (compact ? 0.22 : 0.95), Y0 + weirH - 0.18, 0], 0.11, mats.pipeBlue);
      if (!compact) addPipeFlange(dyn, [L / 2 + T + 0.42, Y0 + weirH - 0.18, 0], 'x', 0.11, mats.frame);
      R.jetOut = createFlowJet(dyn, {
        from: [L / 2 + T + 0.95, Y0 + weirH - 0.18, 0],
        to: [L / 2 + T + 1.45, Y0 + weirH - 0.84, 0],
        radius: 0.052,
        colorHex: '#82552c',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [L / 2 + T + 0.68, Y0 + weirH + 0.28, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.95, mats, layout });

      // Cầu thao tác & lan can an toàn dọc thành sau
      box(dyn, L + 2 * T, 0.07, 0.72, mats.frame, 0, top + 0.06, -D / 2 - T / 2 + 0.15, 0.6);
      makeRailing(dyn, L + 0.2, 0.95, mats.safety, 0, top + 0.09, -D / 2 - T + 0.04);

      // CỤM MÁY THỔI KHÍ ROOTS BLOWER BÊN NGOÀI (chỉ dựng nhà thổi khí rời trong Xưởng 3D; trên Sandbox đã có Trạm Thổi khí riêng nên dựng cụm cổ góp khí gọn sát bể!)
      const bx = -L / 2 - T - 1.75;
      const bz = -D * 0.28;
      const airX0 = -L / 2 + 0.38;
      if (!compact) {
        // Bệ bê tông & khung giảm chấn
        box(dyn, 1.9, 0.18, 1.5, mats.concrete, bx, 0.09, bz);
        box(dyn, 1.7, 0.07, 1.25, mats.frame, bx, 0.22, bz);
        // Thân máy thổi khí Roots Blower 2 thùy màu xanh công nghiệp
        const lobe1 = cyl(dyn, 0.24, 0.24, 0.72, mats.blue, bx + 0.18, 0.62, bz - 0.12, 20);
        lobe1.rotation.z = Math.PI / 2;
        const lobe2 = cyl(dyn, 0.24, 0.24, 0.72, mats.blue, bx + 0.18, 0.62, bz + 0.14, 20);
        lobe2.rotation.z = Math.PI / 2;
        box(dyn, 0.78, 0.42, 0.56, mats.blue, bx + 0.18, 0.62, bz + 0.01);
        // Mô-tơ điện dẫn động & dây curoa + lồng bảo vệ vàng
        const motor = cyl(dyn, 0.2, 0.2, 0.62, mats.blueDrum, bx - 0.36, 0.54, bz + 0.25, 18);
        motor.rotation.z = Math.PI / 2;
        box(dyn, 0.12, 0.48, 0.62, mats.safety, bx - 0.26, 0.58, bz + 0.1);
        // Ống hút lọc gió + giảm thanh đầu đẩy
        cyl(dyn, 0.18, 0.18, 0.46, mats.frame, bx + 0.28, 1.15, bz + 0.22, 16);
        cyl(dyn, 0.16, 0.16, 0.55, mats.blue, bx + 0.28, 1.16, bz - 0.2, 16);
        // Mái che cách âm mở 3 mặt để thấy rõ Roots Blower
        const roofY = 1.95;
        [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => cyl(dyn, 0.03, 0.03, roofY - 0.18, mats.frame, bx + sx * 0.85, 0.18 + (roofY - 0.18) / 2, bz + sz * 0.64, 8)));
        box(dyn, 1.95, 0.08, 1.5, mats.frame, bx, roofY, bz);
        box(dyn, 1.97, 0.06, 0.08, mats.safety, bx, roofY, bz + 0.75);
        // Đồng hồ áp suất khí
        cyl(dyn, 0.075, 0.075, 0.04, mats.white, bx + 0.48, 1.38, bz - 0.2, 14).rotation.x = Math.PI / 2;
        R.blowerLed = addMesh(dyn, new THREE.SphereGeometry(0.025, 8, 6), mats.led, bx - 0.55, 0.82, bz + 0.45);

        // ỐNG KHÍ CHÍNH INOX ĐI TỪ ROOTS BLOWER XUỐNG ĐÁY BỂ + MẶT BÍCH & VAN KHÓA TAY QUAY ĐỎ
        pipeBetween(dyn, [bx + 0.28, 1.44, bz - 0.2], [bx + 0.28, top + 0.48, bz - 0.2], 0.075, mats.inox);
        addPipeFlange(dyn, [bx + 0.28, 1.5, bz - 0.2], 'y', 0.078, mats.inox);
        addPipeFlange(dyn, [bx + 0.28, top + 0.15, bz - 0.2], 'y', 0.078, mats.inox);
        pipeBetween(dyn, [bx + 0.28, top + 0.48, bz - 0.2], [airX0, top + 0.48, bz - 0.2], 0.075, mats.inox);
        addPipeFlange(dyn, [-L / 2 - T * 0.5, top + 0.48, bz - 0.2], 'x', 0.078, mats.inox, { withValve: true, valveMat: mats.redValve });
        pipeBetween(dyn, [airX0, top + 0.48, bz - 0.2], [airX0, Y0 + 0.18, bz - 0.2], 0.07, mats.inox);
      } else {
        // Cổ góp khí inox gọn trên thành sau-trái bể + van khóa tay quay đỏ
        pipeBetween(dyn, [airX0, top + 0.42, -D / 2 - T * 0.4], [airX0, top + 0.42, bz - 0.2], 0.075, mats.inox);
        addPipeFlange(dyn, [airX0, top + 0.42, -D * 0.35], 'z', 0.078, mats.inox, { withValve: true, valveMat: mats.redValve });
        pipeBetween(dyn, [airX0, top + 0.42, bz - 0.2], [airX0, Y0 + 0.18, bz - 0.2], 0.07, mats.inox);
      }

      // MẠNG LƯỚI ỐNG NHÁNH & ĐĨA PHÂN PHỐI KHÍ MỊN EPDM PHỦ ĐỀU ĐÁY BỂ
      const xStart = -L / 2 + 0.45, xEnd = L / 2 - 0.55;
      const nRows = clamp(Math.round(D / 0.88), 3, 6);
      const nCols = clamp(Math.round((xEnd - xStart) / 0.82) + 1, 4, 11);
      // Ống góp đáy dọc trục Z
      const zMin = -D / 2 + 0.38, zMax = D / 2 - 0.38;
      pipeBetween(dyn, [airX0, Y0 + 0.18, zMin], [airX0, Y0 + 0.18, zMax], 0.06, mats.inox);

      const cols = [];
      for (let r = 0; r < nRows; r++) {
        const z = lerp(zMin, zMax, r / Math.max(1, nRows - 1));
        pipeBetween(dyn, [airX0, Y0 + 0.18, z], [xEnd, Y0 + 0.18, z], 0.032, mats.pipePvc);
        for (let c = 0; c < nCols; c++) {
          const x = lerp(xStart + 0.15, xEnd - 0.1, c / Math.max(1, nCols - 1));
          // Đĩa phân phối khí mịn (đế trắng + màng EPDM đen đục lỗ mịn)
          cyl(dyn, 0.135, 0.145, 0.035, mats.white, x, Y0 + 0.215, z, 14);
          cyl(dyn, 0.125, 0.13, 0.025, mats.rubber, x, Y0 + 0.242, z, 14);
          cols.push({ x, z, y0: Y0 + 0.27 });
        }
      }

      // Hàng trăm bọt khí trắng sáng độ tương phản cao (emissive #e0f2fe, opacity 0.88, renderOrder 5) nổi dồn dập từ tất cả đĩa khí
      const aeroBubbleMat = new THREE.MeshStandardMaterial({
        color: '#f8fdff',
        emissive: '#e0f2fe',
        emissiveIntensity: 0.55,
        roughness: 0.12,
        metalness: 0.04,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      mats.track(aeroBubbleMat);
      R.aeroBubbleMat = aeroBubbleMat;
      const perCol = clamp(Math.floor(540 / Math.max(1, cols.length)), 7, 16);
      R.bubbles = createBubbleColumns(dyn, cols, perCol, aeroBubbleMat, 0.032, 105);
      R.bubbles.inst.mesh.renderOrder = 5;

      // Màn bọt khí dày sáng ngay sát mặt kính cắt phía trước để nhìn rõ luồng khí khuấy trộn mạnh sau lớp bùn nâu
      const frontCols = [];
      const nFrontCols = clamp(nCols + 2, 6, 14);
      for (let c = 0; c < nFrontCols; c++) {
        frontCols.push({
          x: lerp(xStart + 0.05, xEnd - 0.05, c / Math.max(1, nFrontCols - 1)),
          z: D / 2 - 0.14,
          y0: Y0 + 0.26,
        });
      }
      R.frontBubbles = createBubbleColumns(dyn, frontCols, 14, aeroBubbleMat, 0.034, 219);
      R.frontBubbles.inst.mesh.renderOrder = 5;

      // HIỆU ỨNG MẶT NƯỚC SỤC SÔI CUỘN TRÀO (Surface Boiling / Agitation):
      // (1) Mạng lưới vòng sóng bọt trắng nở liên tục trên bề mặt nước ngay trên từng đĩa khí
      const boilRingMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#e0f2fe',
        emissiveIntensity: 0.45,
        roughness: 0.5,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      mats.track(boilRingMat);
      R.boilRingMat = boilRingMat;
      const boilRingGeo = new THREE.TorusGeometry(0.14, 0.025, 6, 16);
      boilRingGeo.rotateX(Math.PI / 2);
      R.boilCols = cols;
      R.boilRings = instanced(dyn, boilRingGeo, boilRingMat, Math.max(1, cols.length));
      R.boilRings.mesh.renderOrder = 5;

      // (2) Cụm bọt sủi bật nhẹ liên tục trên mặt nước nâu phía trên các hàng đĩa khí
      R.boilPopN = compact ? 65 : 180;
      R.boilPops = instanced(dyn, new THREE.SphereGeometry(compact ? 0.075 : 0.062, 7, 5), aeroBubbleMat, R.boilPopN);
      R.boilPops.mesh.renderOrder = 5;
      const rndBoil = (i) => frac(Math.sin(i * 67.3 + 4.9) * 43758.5453);
      R.boilPopMeta = Array.from({ length: R.boilPopN }, (_, i) => {
        const c = cols[i % cols.length];
        return {
          cx: c.x,
          cz: c.z,
          ox: (rndBoil(i + 1) - 0.5) * 0.44,
          oz: (rndBoil(i + 31) - 0.5) * 0.44,
          o: rndBoil(i + 71),
          sp: 0.85 + rndBoil(i + 101) * 1.15,
          sz: 0.55 + rndBoil(i + 137) * 1.1,
        };
      });

      // Luồng giọt nước chỉ hướng chảy AERO: IN -> cuộn xoắn ốc dọc chiều dài bể theo luồng khí -> tràn máng OUT
      const aeroPathPts = [[-L / 2 - T - 0.65, inY, -D * 0.18]];
      const spiralSteps = 14;
      const rxSpiral = Math.min(0.68, D * 0.28);
      for (let i = 0; i <= spiralSteps; i++) {
        const u = i / spiralSteps;
        const ang = u * TAU * 2.5;
        const px = lerp(-L / 2 + 0.55, L / 2 - 0.48, u);
        const py = Y0 + Hin * 0.46 + Math.sin(ang) * Math.min(0.95, Hin * 0.24);
        const pz = Math.cos(ang) * rxSpiral;
        aeroPathPts.push([px, py, pz]);
      }
      aeroPathPts.push([L / 2 - 0.2, Y0 + weirH - 0.14, 0], [L / 2 + T + 0.95, Y0 + weirH - 0.18, 0]);
      addWaterPathDrops(dyn, aeroPathPts, { count: 20, radius: 0.072, speed: 0.17, colorHex: '#38bdf8', mats, layout });

      // Bông bùn hoạt tính lơ lửng (mật độ theo MLSS, cuộn vòng mạnh theo dòng khí dâng)
      R.bioflocs = createDrifters(
        dyn,
        new THREE.SphereGeometry(0.025, 6, 5),
        mats.flocBrown,
        165,
        { x0: -L / 2 + 0.2, x1: L / 2 - 0.35, y0: Y0 + 0.35, y1: Y0 + Hin * 0.72, z0: -D / 2 + 0.2, z1: D / 2 - 0.2 },
        118
      );

      // MẢNG BỌT TRẮNG/NÂU NỔI PHỒNG KHI foamIntensity > 0.3 (tùy chỉnh riêng cho AERO)
      const foamMat = new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.92, transparent: true, opacity: 0.94 });
      mats.track(foamMat);
      R.foamMat = foamMat;
      R.foamN = compact ? 65 : 180;
      R.foamInst = instanced(dyn, new THREE.SphereGeometry(0.095, 8, 6), foamMat, R.foamN);
      const rnd = (i) => frac(Math.sin(i * 43.17 + 2.7) * 43758.5453);
      R.foamMeta = Array.from({ length: R.foamN }, (_, i) => ({
        x: lerp(-L / 2 + 0.18, L / 2 - 0.42, rnd(i + 1)),
        z: lerp(-D / 2 + 0.18, D / 2 - 0.18, rnd(i + 19)),
        s: 0.65 + rnd(i + 41) * 1.45,
        ph: rnd(i + 73) * TAU,
      }));

      // VÁNG DẦU LOANG BÍT MẶT NƯỚC KHI waterQualityState === 'oily_slick'
      R.oilSlicks = Array.from({ length: 8 }, (_, i) => {
        const m = addMesh(dyn, new THREE.CircleGeometry(0.5 + (i % 3) * 0.28, 24), mats.oil, 0, Y0 + Hin * 0.76, 0, { cast: false, receive: false });
        m.rotation.x = -Math.PI / 2;
        m.visible = false;
        m.userData = {
          x: lerp(-L / 2 + 0.6, L / 2 - 0.8, rnd(i + 201)),
          z: lerp(-D / 2 + 0.5, D / 2 - 0.5, rnd(i + 221)),
          sx: 0.8 + rnd(i + 241) * 0.9,
          sz: 0.6 + rnd(i + 261) * 0.8,
          ph: i * 1.4,
        };
        return m;
      });

      layout.extent = compact
        ? { minX: -L / 2 - T - 0.25, maxX: L / 2 + T + 0.25, minZ: -D / 2 - T - 0.2, maxZ: D / 2 + T, maxY: top + 1.05 }
        : { minX: bx - 1.15, maxX: L / 2 + T + 1.1, minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: top + 1.15 };
      layout.front = { x0: -L / 2, x1: L / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -L / 2, x1: L / 2, z0: -D / 2, z1: D / 2, y: Y0 + Hin * 0.76 };
      layout.noFoam = true; // dùng mảng bọt phồng riêng chất lượng cao của AERO
      layout.focus = [-0.3, 1.8, 0];
      return R;
    },

    tick(R, { mats, params, ve, layout, isDry, hasAir }, dt, t) {
      const airFactor = clamp(num(params.airSupplyFactor, 110), 50, 180);
      const mlss = clamp(num(params.mlssMgL, 3200), 1500, 5500);
      const foamI = clamp(num(ve.foamIntensity, 0.08), 0, 1);
      const state = ve.waterQualityState || 'normal';
      const dead = state === 'septic_black_dead';
      const oily = state === 'oily_slick';

      const ratio = clamp(num(ve.waterLevelRatio, 0.76), 0.35, 1.08);
      let target = R.Hin * Math.min(0.84, Math.max(0.74, ratio));
      if (ve.isOverflowing) target = R.Hin + 0.03 + 0.025 * Math.sin(t * 7);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 4);
      R.water.scale.y = Math.max(0.01, R.lv);
      const waterY = Y0 + R.lv;
      layout.water.y = waterY;

      // Khóa màu nước bùn hoạt tính Aerotank chuẩn thực tế: nâu cánh gián / nâu cà phê sữa đậm (#8d5e31 -> #7a4f28 theo MLSS),
      // ép turbidity >= 0.78 (opacity ~0.82-0.86) để thấy rõ sắc bùn nâu và hàng trăm bọt khí trắng sủi dày, TUYỆT ĐỐI KHÔNG XANH DƯƠNG!
      const mlssNorm = clamp((mlss - 1500) / 4000, 0, 1);
      const healthyBrown = '#' + mixHex('#8d5e31', '#7a4f28', mlssNorm).getHexString();
      const bioHex = dead
        ? '#181a17'
        : oily
          ? '#9e6c1c'
          : state === 'bulking_brown_foam'
            ? '#754b24'
            : healthyBrown;
      const aeroTurb = dead ? 0.96 : clamp(Math.max(0.78, num(ve.turbidity, 0.78)), 0.78, 0.84);
      updateWaterMaterial(mats.water, { ...ve, turbidity: aeroTurb }, dt, 3, bioHex);
      if (!dead) mats.water.opacity = clamp(mats.water.opacity, 0.82, 0.86);
      R.jetIn?.setColor(dead ? '#181a17' : isTextileDyeHex(ve.waterColorHex) ? '#4c1d95' : '#6b6456');
      R.jetOut?.setColor(bioHex);
      if (mats.water.normalMap) {
        const ag = clamp(airFactor / 120, 0.3, 1.5);
        mats.water.normalScale.set(0.28 * ag, 0.28 * ag);
      }

      // Bọt khí mịn trắng sáng + màn bọt sát kính trước: mật độ, kích thước & tốc độ tỉ lệ trực tiếp theo airSupplyFactor (chỉ sủi khi có nước & có nối khí!)
      const airOn = !isDry && hasAir !== false;
      const airNorm = clamp((airFactor - 45) / 125, 0.06, 1.15);
      const bubbleSpeed = 0.7 + airNorm * 1.85;
      const bubbleIntensity = !airOn ? 0 : dead ? 0.25 : clamp(0.18 + airNorm * 0.85, 0.18, 1);
      R.bubbles.update(t * bubbleSpeed, waterY - 0.02, bubbleIntensity, 0.1 + airNorm * 0.1);
      R.frontBubbles.update(t * bubbleSpeed * 1.12, waterY - 0.01, bubbleIntensity, 0.07 + airNorm * 0.08);
      if (R.aeroBubbleMat) {
        R.aeroBubbleMat.opacity = dead ? 0.45 : clamp(0.65 + airNorm * 0.28, 0.65, 0.92);
        R.aeroBubbleMat.emissiveIntensity = dead ? 0.2 : clamp(0.38 + airNorm * 0.32, 0.38, 0.7);
      }

      // Mặt nước sục sôi cuộn trào (Surface Boiling / Agitation):
      const boilStrength = !airOn ? 0 : dead ? 0.12 : clamp((airFactor - 42) / 108, 0.08, 1.25);
      R.boilRings.mesh.visible = airOn;
      R.boilPops.mesh.visible = airOn;
      if (airOn) {
        if (R.boilRingMat) {
          R.boilRingMat.opacity = clamp(0.22 + boilStrength * 0.65, 0.2, 0.9);
        }
        for (let i = 0; i < R.boilCols.length; i++) {
          const c = R.boilCols[i];
          const phase = frac(t * (0.45 + boilStrength * 1.35) + (i * 0.19));
          const sc = (0.35 + phase * (0.85 + boilStrength * 1.15)) * (0.45 + boilStrength * 0.65);
          R.boilRings.set(i, c.x, waterY + 0.014, c.z, sc, 0.6 + boilStrength * 0.7, sc);
        }
        R.boilRings.commit();

        const popVis = Math.ceil(R.boilPopN * clamp(0.12 + boilStrength * 0.88, 0.1, 1));
        for (let i = 0; i < R.boilPopN; i++) {
          if (i >= popVis) {
            R.boilPops.hide(i);
            continue;
          }
          const bp = R.boilPopMeta[i];
          const p = frac(t * bp.sp * (0.45 + boilStrength * 1.45) + bp.o);
          const hop = Math.sin(p * Math.PI) * (0.025 + boilStrength * 0.13);
          const sc = bp.sz * (0.45 + boilStrength * 0.85) * Math.sin(p * Math.PI);
          R.boilPops.set(
            i,
            bp.cx + bp.ox * (0.6 + boilStrength * 0.6),
            waterY + 0.01 + hop,
            bp.cz + bp.oz * (0.6 + boilStrength * 0.6),
            Math.max(0.01, sc),
            Math.max(0.01, sc * 0.68),
            Math.max(0.01, sc)
          );
        }
        R.boilPops.commit();
      }

      if (R.blowerLed?.material) {
        R.blowerLed.material.emissiveIntensity = airOn ? 0.8 + 0.5 * Math.sin(t * (4 + airNorm * 6)) : 0.15;
      }

      // Bông bùn lơ lửng cuộn vòng nhanh và biên độ rộng hơn theo cường độ sục khí
      R.bioflocs.update(t, {
        speed: 1.15 + airNorm * 1.85,
        amp: 1.25 + airNorm * 1.25,
        visible: isDry ? 0 : clamp((mlss - 1000) / 4500, 0.35, 1),
        scale: dead ? 0.65 : 1.05,
        yMax: waterY - 0.06,
      });

      // Mảng bọt nổi phồng khi foamIntensity > 0.3
      const showFoam = foamI > 0.3;
      R.foamInst.mesh.visible = showFoam;
      if (showFoam) {
        const fCol = state === 'bulking_brown_foam' ? '#a68255' : dead ? '#7b7f78' : '#f4f7fb';
        R.foamMat.color.lerp(new THREE.Color(fCol), 1 - Math.exp(-4 * dt));
        const vis = Math.ceil(R.foamN * clamp((foamI - 0.28) / 0.65, 0.18, 1));
        const puff = 0.65 + (foamI - 0.3) * 1.25;
        for (let i = 0; i < R.foamN; i++) {
          if (i >= vis) {
            R.foamInst.hide(i);
            continue;
          }
          const fm = R.foamMeta[i];
          const heave = Math.sin(t * 2.1 + fm.ph) * 0.025 * puff;
          R.foamInst.set(i, fm.x + Math.sin(t * 0.4 + fm.ph) * 0.06, waterY + 0.02 + heave, fm.z + Math.cos(t * 0.35 + fm.ph) * 0.05, fm.s * puff, fm.s * puff * 0.58, fm.s * puff);
        }
        R.foamInst.commit();
      }

      // Váng dầu loang khi oily_slick
      R.oilSlicks.forEach((m) => {
        m.visible = oily;
        if (!oily) return;
        const u = m.userData;
        m.position.set(u.x + Math.sin(t * 0.35 + u.ph) * 0.14, waterY + 0.014, u.z + Math.cos(t * 0.3 + u.ph) * 0.12);
        m.scale.set(u.sx * (1 + 0.08 * Math.sin(t + u.ph)), u.sz * (1 + 0.08 * Math.cos(t * 0.9 + u.ph)), 1);
      });
    },
  });
}

// ===========================================================================
// 8) CLAR — Bể Lắng sinh học tròn cắt góc 1/4:
//    - Ống phân phối tâm đứng, giếng phân phối trung tâm, máng tràn răng cưa V-notch
//      khớp mực nước chảy tràn vào máng thu.
//    - mechanical_scraper: cầu công tác + mô-tơ tâm + cần gạt bùn đáy & gạt váng mặt xoay liên tục.
//    - manual_hopper: ẩn cầu gạt, đáy biến thành phễu chóp sâu.
//    - sludgeCarryover > 0.25: tầng bùn nâu dâng chạm máng răng cưa & hạt bùn trôi tràn máng!
// ===========================================================================
export function createCLAR(opts = {}) {
  const Y0 = 0.35, T = 0.24;
  // Cắt 1/4 góc trước-phải (theta 0..PI/2 mở hướng camera 3/4), dựng cung 270° từ PI/2 → 2*PI
  const TH_START = Math.PI * 0.5;
  const TH_LEN = Math.PI * 1.5;

  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p) => [Math.round(clamp(num(p.surfaceAreaM2, 30), 6, 220) / 3), p.operationMode].join('|'),

    build({ dyn, mats, params, layout, compact }) {
      const area = clamp(num(params.surfaceAreaM2, 30), 6, 220);
      const isMech = params.operationMode !== 'manual_hopper' && params.operationMode !== 'manual';
      const rad = clamp(Math.sqrt(area / Math.PI), 2.1, 5.6);
      const Hin = isMech ? 3.2 : 3.6;
      const hopperH = isMech ? 0.45 : 1.75; // manual_hopper có phễu chóp sâu rõ rệt
      const baseH = Y0 + hopperH;
      const wallTop = baseH + Hin;
      const weirY = wallTop - 0.48; // chân răng cưa V-notch khớp mực nước
      const launderW = 0.42;
      const rWeir = rad - launderW;

      const R = { rad, isMech, Hin, baseH, wallTop, weirY, rWeir, launderW, lv: null };

      // ĐÁY BỂ: phễu côn nhẹ (mechanical) hoặc phễu chóp sâu (manual_hopper)
      const coneCut = (rTop, rBot, h, mat, yPos, open = true) => {
        const g = new THREE.CylinderGeometry(rTop, rBot, h, 42, 1, open, TH_START, TH_LEN);
        return addMesh(dyn, g, mat, 0, yPos, 0);
      };
      // Vỏ ngoài đáy phễu + thành tròn 270°
      mats.structure.side = THREE.DoubleSide;
      coneCut(rad + T, 0.38 + T, hopperH, mats.structure, Y0 + hopperH / 2, false);
      // Thành trụ ngoài & thành trụ trong tạo độ dày tường bê tông thật
      const outerWall = new THREE.CylinderGeometry(rad + T, rad + T, Hin, 42, 1, true, TH_START, TH_LEN);
      const innerWall = new THREE.CylinderGeometry(rad, rad, Hin, 42, 1, true, TH_START, TH_LEN);
      addMesh(dyn, outerWall, mats.structure, 0, baseH + Hin / 2, 0);
      addMesh(dyn, innerWall, mats.structure, 0, baseH + Hin / 2, 0);
      // Vành đỉnh tường bê tông
      const topRimGeo = new THREE.RingGeometry(rad, rad + T, 42, 1, 0, TH_LEN);
      const topRim = addMesh(dyn, topRimGeo, mats.structure, 0, wallTop, 0);
      topRim.rotation.x = -Math.PI / 2;
      topRim.rotation.z = -Math.PI; // căn trùng góc 270° với CylinderGeometry (theta=PI/2 -> +X)
      // Mặt cắt dọc 2 mép tường (x = +rad tại z=0, và z = +rad tại x=0)
      box(dyn, T, Hin, 0.06, mats.structure, rad + T / 2, baseH + Hin / 2, 0);
      box(dyn, 0.06, Hin, T, mats.structure, 0, baseH + Hin / 2, rad + T / 2);

      // Kính cắt cong 90° phía trước-phải (x > 0, z > 0)
      const glassArc = new THREE.CylinderGeometry(rad + T * 0.5, rad + T * 0.5, Hin, 24, 1, true, 0, Math.PI * 0.5);
      const glassMesh = addMesh(dyn, glassArc, mats.glass, 0, baseH + Hin / 2, 0, { cast: false, receive: false });
      glassMesh.renderOrder = 6;

      // Bệ đỡ bên dưới phễu (để phễu chóp sâu đứng vững trên sàn CAD y = 0)
      cyl(dyn, 0.52, 0.62, Y0, mats.concrete, 0, Y0 / 2, 0, 20);
      for (let i = 0; i < 6; i++) {
        const a = TH_START + (i / 5) * TH_LEN;
        const sx = Math.sin(a) * (rad * 0.72), sz = Math.cos(a) * (rad * 0.72);
        cyl(dyn, 0.14, 0.18, baseH, mats.concrete, sx, baseH / 2, sz, 12);
      }

      // ỐNG PHÂN PHỐI TÂM ĐỨNG + ỐNG VÀO IN + MẶT BÍCH VAN KHÓA ĐỎ + ỐNG XẢ BÙN ĐÁY
      pipeBetween(dyn, [-rad - T - (compact ? 0.22 : 1.1), 0.24, 0], [0, 0.24, 0], 0.13, mats.pipeBlue);
      if (!compact) addPipeFlange(dyn, [-rad - T - 0.45, 0.24, 0], 'x', 0.13, mats.frame, { withValve: true, valveMat: mats.redValve });
      addFlowArrow(dyn, { pos: [-rad - T - 0.85, 0.68, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.95, mats, layout });
      // Ống tâm đứng dẫn lên đỉnh giếng phân phối
      cyl(dyn, 0.16, 0.18, weirY - 0.2, mats.equip, 0, 0.2 + (weirY - 0.2) / 2, 0, 20);
      // Ống hút bùn đáy (RAS/WAS) ra ngoài bên trái-trước + mặt bích van khóa đỏ
      pipeBetween(dyn, [0, 0.18, 0], [-rad - T - (compact ? 0.15 : 0.65), 0.18, compact ? 0.25 : 0.65], 0.08, mats.frame);
      if (!compact) addPipeFlange(dyn, [-rad * 0.7, 0.18, 0.42], 'x', 0.08, mats.frame, { withValve: true, valveMat: mats.redValve });

      // GIẾNG PHÂN PHỐI TRUNG TÂM (Stilling Well cắt 1/4 để thấy dòng nước bùn tràn từ ống tâm)
      const wellR = clamp(rad * 0.24, 0.55, 1.15);
      const wellH = 1.15;
      const wellGeo = new THREE.CylinderGeometry(wellR, wellR * 1.08, wellH, 28, 1, true, TH_START, TH_LEN);
      const wellMat = mats.equip.clone();
      wellMat.side = THREE.DoubleSide;
      mats.track(wellMat);
      addMesh(dyn, wellGeo, wellMat, 0, weirY - wellH * 0.32, 0);
      // Dòng nước bùn IN phun tràn từ miệng ống phân phối tâm vào giếng trung tâm (nhìn rõ qua góc cắt 1/4)
      R.jetIn = createFlowJet(dyn, {
        from: [0.14, weirY - 0.06, 0.08],
        to: [wellR * 0.62, weirY - 0.42, wellR * 0.35],
        radius: 0.052,
        colorHex: '#7a4f28',
        mats,
        layout,
      });
      // Thanh giằng treo giếng phân phối
      for (let i = 0; i < 4; i++) {
        const a = TH_START + (i / 3) * TH_LEN;
        pipeBetween(dyn, [0, weirY + 0.12, 0], [Math.sin(a) * wellR, weirY + 0.12, Math.cos(a) * wellR], 0.02, mats.inox);
      }

      // MÁNG THU NƯỚC TRONG QUANH THÀNH + MÁNG TRÀN RĂNG CƯA V-NOTCH + VÁCH CHẮN VÁNG (SCUM BAFFLE) INOX 270°
      const launderBotY = weirY - 0.34;
      const rBaffle = rWeir - 0.18; // cách máng răng cưa V-notch đúng 0.18m về phía tâm
      // Vách chắn váng (scum baffle) vòng cung 270° bằng inox, ngập sâu qua mặt nước 0.35m (nhô trên mặt nước 0.15m)
      const bafH = 0.5;
      const bafCenterY = weirY - 0.35 + bafH / 2;
      const scumBafMat = mats.inox.clone();
      scumBafMat.side = THREE.DoubleSide;
      mats.track(scumBafMat);
      addMesh(dyn, new THREE.CylinderGeometry(rBaffle, rBaffle, bafH, 42, 1, true, TH_START, TH_LEN), scumBafMat, 0, bafCenterY, 0);
      // Thanh giằng inox giữ vách chắn váng gắn vào thành máng V-notch
      for (let i = 0; i < 6; i++) {
        const a = TH_START + (i / 5) * TH_LEN;
        const sa = Math.sin(a), ca = Math.cos(a);
        pipeBetween(dyn, [sa * rBaffle, weirY + 0.11, ca * rBaffle], [sa * rWeir, weirY + 0.11, ca * rWeir], 0.014, mats.inox);
      }
      // Đáy máng thu quanh cung 270°
      const lFloor = new THREE.Mesh(new THREE.RingGeometry(rWeir, rad, 42, 1, 0, TH_LEN), mats.structure);
      lFloor.rotation.x = -Math.PI / 2;
      lFloor.rotation.z = -Math.PI;
      lFloor.position.y = launderBotY;
      dyn.add(lFloor);
      // Thành trong máng thu nước
      const lWall = new THREE.CylinderGeometry(rWeir, rWeir, 0.34, 42, 1, true, TH_START, TH_LEN);
      addMesh(dyn, lWall, mats.equip, 0, launderBotY + 0.17, 0);
      // Răng cưa V-notch Inox chạy dọc quanh thành trong máng thu (mực nước chạm đúng chân răng cưa!)
      const nTeeth = clamp(Math.round(rWeir * 16), 24, 72);
      const toothGeo = new THREE.ConeGeometry(0.055, 0.085, 3);
      const teeth = instanced(dyn, toothGeo, mats.inox, nTeeth);
      for (let i = 0; i < nTeeth; i++) {
        const a = TH_START + ((i + 0.5) / nTeeth) * TH_LEN;
        teeth.set(i, Math.sin(a) * (rWeir - 0.015), weirY + 0.035, Math.cos(a) * (rWeir - 0.015), 1, 1, 0.4, a);
      }
      teeth.commit();

      // Lớp nước trong chảy tràn vào máng thu + hộp thu & ống ra OUT
      const cleanWaterMat = mats.addWater('#38bdf8');
      cleanWaterMat.side = THREE.DoubleSide;
      R.cleanWaterMat = cleanWaterMat;
      const lWaterGeo = new THREE.CylinderGeometry(rad - 0.02, rad - 0.02, 0.18, 42, 1, true, TH_START, TH_LEN);
      addMesh(dyn, lWaterGeo, cleanWaterMat, 0, launderBotY + 0.12, 0, { cast: false, receive: false });
      const lWaterTop = new THREE.Mesh(new THREE.RingGeometry(rWeir + 0.01, rad - 0.01, 42, 1, 0, TH_LEN), cleanWaterMat);
      lWaterTop.rotation.x = -Math.PI / 2;
      lWaterTop.rotation.z = -Math.PI;
      lWaterTop.position.y = launderBotY + 0.21;
      lWaterTop.renderOrder = 4;
      dyn.add(lWaterTop);
      // Màng nước mỏng chảy tràn từ chân răng cưa V-notch xuống máng thu
      const crestRing = new THREE.Mesh(new THREE.RingGeometry(rWeir - 0.04, rWeir + 0.08, 42, 1, 0, TH_LEN), cleanWaterMat);
      crestRing.rotation.x = -Math.PI / 2;
      crestRing.rotation.z = -Math.PI;
      crestRing.position.y = weirY + 0.015;
      crestRing.renderOrder = 4;
      dyn.add(crestRing);

      // Ống ra OUT gắn bên phải-sau (x = +rad, z = -0.35) nối từ máng thu + mặt bích + dòng nước trong xanh OUT
      pipeBetween(dyn, [rad - 0.18, launderBotY + 0.14, -0.35], [rad + T + (compact ? 0.22 : 0.95), launderBotY + 0.14, -0.35], 0.11, mats.pipeBlue);
      if (!compact) addPipeFlange(dyn, [rad + T + 0.42, launderBotY + 0.14, -0.35], 'x', 0.11, mats.frame);
      R.jetOut = createFlowJet(dyn, {
        from: [rad + T + 0.95, launderBotY + 0.14, -0.35],
        to: [rad + T + 1.5, launderBotY - 0.62, -0.35],
        radius: 0.052,
        colorHex: '#38bdf8',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [rad + T + 0.72, launderBotY + 0.58, -0.35], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.95, mats, layout });
      // Luồng giọt nước CLAR: ống tâm -> dâng lên giếng phân phối trung tâm -> tỏa ngang hướng lên máng răng cưa V-notch -> OUT
      addWaterPathDrops(
        dyn,
        [
          [-rad - T - 0.75, 0.24, 0],
          [0, 0.24, 0],
          [0, weirY - 0.15, 0],
          [wellR * 0.65, weirY - wellH * 0.75, -0.15],
          [rWeir * 0.52, weirY - 0.62, -0.25],
          [rBaffle - 0.08, weirY - 0.44, -0.3],
          [rWeir - 0.02, weirY + 0.03, -0.35],
          [rad - 0.18, launderBotY + 0.16, -0.35],
          [rad + T + 0.95, launderBotY + 0.14, -0.35],
        ],
        { count: 16, radius: 0.068, speed: 0.17, colorHex: '#38bdf8', mats, layout }
      );
      addWaterPathDrops(
        dyn,
        [
          [0, weirY - 0.15, 0],
          [-wellR * 0.65, weirY - wellH * 0.75, -0.2],
          [-rWeir * 0.55, weirY - 0.58, -0.2],
          [-(rBaffle - 0.08), weirY - 0.44, -0.2],
          [-(rWeir - 0.02), weirY + 0.03, -0.2],
        ],
        { count: 10, radius: 0.06, speed: 0.18, colorHex: '#38bdf8', mats, layout }
      );

      // 2 TẦNG PHÂN LỚP SẮC NÉT BẰNG addCutCylinderLiquid (CÓ 2 MẶT CẮT ĐỨNG KHÉP KÍN, KHÔNG TÀNG HÌNH!)
      // 1) Tầng bùn nâu sẫm đặc #462f1a (opacity 0.94) ở dưới
      const slMat = new THREE.MeshStandardMaterial({
        color: '#462f1a', roughness: 0.92, transparent: true, opacity: 0.94, side: THREE.DoubleSide,
      });
      mats.track(slMat);
      R.sludgeMat = slMat;
      // Nón bùn trong phễu đáy + 2 mặt cắt hình thang khép kín ở 2 mép cắt góc 1/4
      coneCut(rad - 0.06, 0.32, hopperH * 0.96, slMat, Y0 + hopperH * 0.48, false);
      const mkHopperCutFace = (rotY) => {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(0.32, 0);
        shape.lineTo(rad - 0.06, hopperH * 0.96);
        shape.lineTo(0, hopperH * 0.96);
        shape.closePath();
        const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), slMat);
        m.position.set(0, Y0, 0);
        m.rotation.y = rotY;
        m.renderOrder = 2;
        dyn.add(m);
      };
      mkHopperCutFace(0);             // mép cắt +X (z = 0)
      mkHopperCutFace(-Math.PI / 2);  // mép cắt +Z (x = 0)

      R.sludgeBlanket = addCutCylinderLiquid(dyn, {
        rad: rWeir - 0.04,
        height: 0.35,
        y0: baseH,
        thStart: TH_START,
        thLen: TH_LEN,
        mat: slMat,
        seg: 42,
        renderOrder: 2,
      });

      // 2) Tầng nước trong xanh #38bdf8 (opacity 0.44) nằm ngay trên mặt tầng bùn
      R.water = addCutCylinderLiquid(dyn, {
        rad: rWeir - 0.02,
        height: Math.max(0.2, weirY - baseH - 0.35),
        y0: baseH + 0.35,
        thStart: TH_START,
        thLen: TH_LEN,
        mat: mats.water,
        seg: 42,
        renderOrder: 3,
      });

      // HẠT BÙN TRÔI TRÀN QUA MÁNG RĂNG CƯA KHI sludgeCarryover > 0.25
      R.carryN = 140;
      R.carryInst = instanced(dyn, new THREE.SphereGeometry(0.036, 6, 5), mats.flocBrown, R.carryN);
      const rnd = (i) => frac(Math.sin(i * 61.3 + 4.2) * 43758.5453);
      R.carryMeta = Array.from({ length: R.carryN }, (_, i) => ({
        a: TH_START + rnd(i + 1) * TH_LEN,
        o: rnd(i + 30),
        sp: 0.14 + rnd(i + 60) * 0.18,
        sz: 0.65 + rnd(i + 90) * 0.95,
      }));

      // CHẾ ĐỘ CƠ GIỚI (mechanical_scraper): CẦU CÔNG TÁC + MÔ-TƠ TÂM + CẦN GẠT BÙN & VÁNG QUAY LIÊN TỤC
      if (isMech) {
        // Cầu công tác từ thành trái (-X) vào tâm (0,0)
        const bridgeL = rad + T + 0.4;
        const bY = wallTop + 0.16;
        box(dyn, bridgeL, 0.08, 0.95, mats.frame, -bridgeL / 2 + 0.25, bY, 0, 0.6);
        makeRailing(dyn, bridgeL, 0.95, mats.safety, -bridgeL / 2 + 0.25, bY + 0.04, 0.45);
        makeRailing(dyn, bridgeL, 0.95, mats.safety, -bridgeL / 2 + 0.25, bY + 0.04, -0.45);
        // Sàn tâm + hộp giảm tốc + mô-tơ dẫn động tâm
        cyl(dyn, 0.68, 0.68, 0.1, mats.frame, 0, bY, 0, 20);
        cyl(dyn, 0.28, 0.34, 0.36, mats.blue, 0, bY + 0.23, 0, 18);
        const driveMotor = cyl(dyn, 0.13, 0.13, 0.42, mats.blueDrum, 0.34, bY + 0.28, 0, 16);
        driveMotor.rotation.z = Math.PI / 2;
        R.driveLed = addMesh(dyn, new THREE.SphereGeometry(0.024, 8, 6), mats.led, 0.25, bY + 0.44, 0.2);

        // CỤM QUAY TRUNG TÂM: Cần gạt bùn đáy + Tấm gạt váng mặt
        R.scraper = new THREE.Group();
        dyn.add(R.scraper);
        // Trục quay lồng ngoài ống phân phối tâm
        cyl(dyn, 0.21, 0.21, wallTop - baseH, mats.inox, 0, baseH + (wallTop - baseH) / 2, 0, 16);
        // 2 tay gạt bùn đáy đối xứng + lưỡi gạt nghiêng
        [-1, 1].forEach((dir) => {
          const armL = rWeir - 0.18;
          const arm = new THREE.Group();
          arm.rotation.y = dir === 1 ? 0 : Math.PI;
          R.scraper.add(arm);
          // Thanh giàn thép không gỉ
          pipeBetween(arm, [0.22, baseH + 0.42, 0], [armL, baseH + 0.32, 0], 0.032, mats.inox);
          pipeBetween(arm, [0.22, baseH + 0.12, 0], [armL, baseH + 0.1, 0], 0.032, mats.inox);
          const nBlades = clamp(Math.floor(armL / 0.55), 3, 8);
          for (let b = 0; b < nBlades; b++) {
            const bx = 0.45 + (b / Math.max(1, nBlades - 1)) * (armL - 0.55);
            const bl = box(arm, 0.28, 0.14, 0.03, mats.safety, bx, baseH + 0.07, 0);
            bl.rotation.y = 0.48; // lưỡi nghiêng dồn bùn về tâm
            pipeBetween(arm, [bx, baseH + 0.1, 0], [bx, baseH + 0.36, 0], 0.016, mats.inox);
          }
        });
        // Cần gạt váng bề mặt (surface scum skimmer) quay bên trong vòng vách chắn váng
        const skimL = rBaffle - 0.06;
        pipeBetween(R.scraper, [wellR, weirY + 0.1, 0], [skimL, weirY + 0.1, 0], 0.028, mats.inox);
        box(R.scraper, Math.max(0.2, skimL - wellR), 0.16, 0.025, mats.safety, (wellR + skimL) / 2, weirY + 0.02, 0);
        // Máng thu váng mặt cố định đặt sát mặt trong vách chắn váng
        box(dyn, 0.64, 0.18, 0.22, mats.equip, -rBaffle + 0.36, weirY - 0.02, -0.65);
      } else {
        // manual_hopper: chỉ lắp thang kiểm tra nhỏ ở mép ngoài (ẩn hoàn toàn cầu gạt cơ khí)
        const lx = -rad - T - 0.12;
        [-1, 1].forEach((s) => cyl(dyn, 0.02, 0.02, wallTop, mats.safety, lx, wallTop / 2, s * 0.2, 8));
        for (let y = 0.4; y < wallTop; y += 0.34) {
          cyl(dyn, 0.014, 0.014, 0.4, mats.safety, lx, y, 0, 6).rotation.x = Math.PI / 2;
        }
      }

      layout.extent = { minX: -rad - T - 1.25, maxX: rad + T + 1.15, minZ: -rad - T, maxZ: rad + T, maxY: wallTop + (isMech ? 1.35 : 0.6) };
      layout.front = { x0: -rad, x1: rad, z: rad + T, topY: wallTop };
      layout.water = { x0: -rWeir, x1: rWeir, z0: -rWeir, z1: rWeir, y: weirY };
      layout.noFoam = true;
      layout.focus = [0, baseH + Hin * 0.45, 0];
      return R;
    },

    tick(R, { mats, ve, layout, isDry }, dt, t) {
      const carryover = clamp(num(ve.sludgeCarryover, 0.04), 0, 1);
      const over = !!ve.isOverflowing;
      // Mực nước chạm đúng chân răng cưa V-notch (dâng nhỉnh nhẹ khi tràn)
      const targetH = (R.weirY - R.baseH) + 0.02 + (over ? 0.12 + 0.025 * Math.sin(t * 7) : 0);
      R.lv = R.lv == null ? targetH : smooth(R.lv, targetH, dt, 4);
      const waterY = R.baseH + R.lv;
      layout.water.y = waterY;

      // Tầng bùn đáy (nâu sẫm đặc #462f1a, opacity 0.94): dâng cao sát máng V-notch khi sludgeCarryover > 0.25!
      const maxBlanketH = Math.max(0.3, R.weirY - R.baseH - 0.08);
      const targetBlanket = carryover > 0.25 ? lerp(maxBlanketH * 0.45, maxBlanketH * 0.96, clamp((carryover - 0.25) / 0.6, 0, 1)) : 0.35 + carryover * 0.85;
      R.sludgeBlanket.scale.y = smooth(R.sludgeBlanket.scale.y, targetBlanket, dt, 2.2);
      const blanketH = clamp(R.sludgeBlanket.scale.y, 0.2, Math.max(0.25, R.lv - 0.08));

      // Tầng nước trong xanh #38bdf8 (opacity ~0.44) xếp khít trên mặt tầng bùn -> 2 tầng phân lớp sắc nét không z-fighting
      R.water.position.y = R.baseH + blanketH;
      R.water.scale.y = Math.max(0.06, R.lv - blanketH);

      const wash = clamp((carryover - 0.2) / 0.65, 0, 1);
      const clearHex = '#' + mixHex('#38bdf8', '#785633', wash * 0.68).getHexString();
      updateWaterMaterial(mats.water, { ...ve, waterQualityState: wash > 0.5 ? ve.waterQualityState : 'normal', turbidity: 0.1 + wash * 0.62 }, dt, 3, clearHex);
      if (wash < 0.05) mats.water.opacity = smooth(mats.water.opacity, 0.44, dt, 5);
      updateWaterMaterial(R.cleanWaterMat, { ...ve, waterQualityState: wash > 0.5 ? ve.waterQualityState : 'normal', turbidity: 0.08 + wash * 0.62 }, dt, 3, clearHex);
      R.jetOut?.setColor(clearHex);

      // Hạt bùn trôi tràn qua máng răng cưa V-notch vào máng thu nước trong
      const showCarry = carryover > 0.25 || over;
      R.carryInst.mesh.visible = showCarry;
      if (showCarry) {
        const vis = Math.ceil(R.carryN * clamp((carryover - 0.22) / 0.65 + (over ? 0.35 : 0), 0.2, 1));
        for (let i = 0; i < R.carryN; i++) {
          if (i >= vis) {
            R.carryInst.hide(i);
            continue;
          }
          const c = R.carryMeta[i];
          const p = frac(t * c.sp + c.o);
          let rr, yy;
          if (p < 0.65) {
            const u = p / 0.65;
            rr = lerp(R.rWeir * 0.42, R.rWeir - 0.04, u);
            yy = lerp(R.baseH + R.sludgeBlanket.scale.y * 0.85, R.weirY + 0.03, u);
          } else {
            // tràn qua đỉnh răng cưa rơi vào máng thu
            const u = (p - 0.65) / 0.35;
            rr = lerp(R.rWeir - 0.02, R.rWeir + R.launderW * 0.6, u);
            yy = lerp(R.weirY + 0.03, R.weirY - 0.16, u * u);
          }
          R.carryInst.set(i, Math.sin(c.a) * rr, yy, Math.cos(c.a) * rr, c.sz);
        }
        R.carryInst.commit();
      }

      // Cầu gạt bùn + gạt váng xoay chậm liên tục ở chế độ mechanical_scraper
      if (R.isMech && R.scraper) {
        R.scraper.rotation.y -= dt * (isDry || ve.equipmentBroken ? 0 : 0.28);
        if (R.driveLed) R.driveLed.material.emissiveIntensity = isDry ? 0.2 : 0.8 + 0.5 * Math.sin(t * 4);
      }
    },
  });
}

// ===========================================================================
// 9) LAMELLA — Bể Lắng Lamella:
//    - Khối tấm lắng tổ ong nghiêng (góc thay đổi trực tiếp theo plateAngleDeg 45°–60°).
//    - Phễu gom bùn đáy + van xả bùn + máng thu nước trong phía trên.
//    - Hạt bông cặn trượt dọc theo khe nghiêng rơi xuống đáy phễu, nước phía trên xanh trong.
// ===========================================================================
export function createLAMELLA(opts = {}) {
  const T = 0.16;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p) => [Math.round(clamp(num(p.surfaceAreaM2, 24), 4, 120) / 3), clamp(num(p.plateAngleDeg, 55), 45, 60)].join('|'),

    build({ dyn, mats, params, layout, compact }) {
      const area = clamp(num(params.surfaceAreaM2, 24), 4, 120);
      const angleDeg = clamp(num(params.plateAngleDeg, 55), 45, 60);
      const angleRad = (angleDeg * Math.PI) / 180;
      // Kích thước gọn gàng đặc trưng của Lamella
      const W = clamp(2.4 + Math.sqrt(area) * 0.36, 2.8, 6.2);
      const D = clamp(1.8 + Math.sqrt(area) * 0.24, 2.0, 4.2);
      const hopH = 1.35;
      const bodyH = 2.45;
      const yHopBot = 0.42;
      const yBodyBot = yHopBot + hopH;
      const top = yBodyBot + bodyH;
      const R = { W, D, angleDeg, angleRad, yHopBot, yBodyBot, bodyH, top, lv: null };

      // Khung chân thép đỡ toàn bộ bể lắng Lamella trên sàn
      [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
        box(dyn, 0.14, yBodyBot, 0.14, mats.frame, sx * (W / 2 + 0.04), yBodyBot / 2, sz * (D / 2 + 0.04));
      }));
      box(dyn, W + 0.3, 0.1, 0.12, mats.frame, 0, yBodyBot - 0.05, -D / 2 - 0.04);
      box(dyn, W + 0.3, 0.1, 0.12, mats.frame, 0, yBodyBot - 0.05, D / 2 + 0.04);

      // PHỄU GOM BÙN ĐÁY (dạng phễu vát 4 mặt, mặt trước cắt kính nhìn thấy bùn tụ đáy)
      const hopGeo = new THREE.CylinderGeometry(Math.max(W, D) * 0.56, 0.24, hopH, 4, 1, false);
      hopGeo.rotateY(Math.PI / 4);
      const hopMesh = addMesh(dyn, hopGeo, mats.structure, 0, yHopBot + hopH / 2, 0);
      hopMesh.scale.set(W / Math.max(W, D) * 1.16, 1, D / Math.max(W, D) * 1.16);
      // Ống xả bùn đáy + van xả bùn tay quay đỏ nổi bật
      pipeBetween(dyn, [0, yHopBot, 0], [0, 0.14, 0], 0.08, mats.frame);
      pipeBetween(dyn, [0, 0.16, 0], [W / 2 + 0.65, 0.16, 0], 0.08, mats.frame);
      cyl(dyn, 0.11, 0.11, 0.16, mats.redValve, W / 2 + 0.32, 0.16, 0, 12).rotation.z = Math.PI / 2;
      const wheel = addMesh(dyn, new THREE.TorusGeometry(0.11, 0.018, 8, 16), mats.safety, W / 2 + 0.32, 0.34, 0);
      wheel.rotation.x = Math.PI / 2;
      pipeBetween(dyn, [W / 2 + 0.32, 0.16, 0], [W / 2 + 0.32, 0.34, 0], 0.018, mats.inox);

      // THÂN BỂ TRÊN CẮT MẶT KÍNH TRƯỚC (có coping đỉnh & khung nẹp thép đen)
      const basin = buildBasin(dyn, { W, D, H: bodyH, t: T, y0: yBodyBot, mat: mats.structure, glass: mats.glass, mats });
      R.top = basin.top;

      // Vách phân phối đầu vào (bên trái): nước đi xuống qua khe đáy rồi dâng đều lên khối tấm nghiêng
      const xInBaf = -W / 2 + 0.52;
      box(dyn, 0.07, bodyH - 0.52, D - 0.04, mats.equip, xInBaf, yBodyBot + 0.52 + (bodyH - 0.52) / 2, 0);
      pipeBetween(dyn, [-W / 2 - T - (compact ? 0.22 : 0.9), top - 0.62, 0], [-W / 2 + 0.14, top - 0.62, 0], 0.1, mats.pipePvc);
      if (!compact) addPipeFlange(dyn, [-W / 2 - T - 0.35, top - 0.62, 0], 'x', 0.1, mats.frame);
      R.jetIn = createFlowJet(dyn, {
        from: [-W / 2 + 0.14, top - 0.62, 0],
        to: [-W / 2 + 0.36, top - 1.12, 0],
        radius: 0.046,
        colorHex: '#735c40',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-W / 2 - T - 0.65, top - 0.16, 0], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.9, mats, layout });

      // KHỐI TẤM LẮNG TỔ ONG NGHIÊNG (Góc nghiêng thay đổi trực tiếp theo plateAngleDeg!)
      const packX0 = xInBaf + 0.28;
      const packX1 = W / 2 - 0.36;
      const packW = Math.max(1.2, packX1 - packX0);
      const plateLen = 1.22;
      const packCenterY = yBodyBot + 0.98;
      const pitch = 0.14;
      const nPlates = clamp(Math.floor(packW / pitch), 6, 36);
      const plateMat = new THREE.MeshStandardMaterial({
        color: '#2d6b8e', roughness: 0.42, metalness: 0.25, transparent: true, opacity: 0.78, side: THREE.DoubleSide,
      });
      mats.track(plateMat);
      const plates = instanced(dyn, new THREE.BoxGeometry(plateLen, 0.016, D - 0.18), plateMat, nPlates);
      const plateXs = [];
      for (let i = 0; i < nPlates; i++) {
        const px = lerp(packX0 + 0.18, packX1 - 0.18, i / Math.max(1, nPlates - 1));
        plateXs.push(px);
        // Nghiêng đúng góc plateAngleDeg (45°–60°) so với phương ngang
        plates.set(i, px, packCenterY, 0, 1, 1, 1, 0, angleRad);
      }
      plates.commit();
      // Dầm inox đỡ khối tấm nghiêng
      const beamY = packCenterY - (plateLen * 0.5) * Math.sin(angleRad) - 0.04;
      [-D * 0.34, D * 0.34].forEach((bz) => box(dyn, packW + 0.15, 0.06, 0.06, mats.inox, (packX0 + packX1) / 2, beamY, bz));

      // MÁNG THU NƯỚC TRONG PHÍA TRÊN KHỐI TẤM + ỐNG RA OUT
      const launderY = top - 0.38;
      [-D * 0.26, D * 0.26].forEach((lz) => {
        box(dyn, packW + 0.2, 0.04, 0.22, mats.inox, (packX0 + packX1) / 2 + 0.08, launderY - 0.14, lz);
        [-0.11, 0.11].forEach((dz) => box(dyn, packW + 0.2, 0.16, 0.02, mats.inox, (packX0 + packX1) / 2 + 0.08, launderY - 0.06, lz + dz));
      });
      // Máng góp đầu ra nối ống OUT + mặt bích + dòng nước trong xanh #38bdf8
      box(dyn, 0.24, 0.22, D - 0.12, mats.equip, W / 2 - 0.14, launderY - 0.08, 0);
      pipeBetween(dyn, [W / 2 - 0.1, launderY - 0.08, 0], [W / 2 + T + (compact ? 0.22 : 0.9), launderY - 0.08, 0], 0.1, mats.pipeBlue);
      if (!compact) addPipeFlange(dyn, [W / 2 + T + 0.38, launderY - 0.08, 0], 'x', 0.1, mats.frame);
      R.jetOut = createFlowJet(dyn, {
        from: [W / 2 + T + 0.9, launderY - 0.08, 0],
        to: [W / 2 + T + 1.4, launderY - 0.72, 0],
        radius: 0.048,
        colorHex: '#38bdf8',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [W / 2 + T + 0.65, launderY + 0.36, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.9, mats, layout });
      // Luồng giọt nước LAMELLA: IN -> chui dưới vách phân phối -> dâng chéo dọc theo khe tấm nghiêng 45°-60° -> máng thu -> OUT
      const cosA = Math.cos(angleRad), sinA = Math.sin(angleRad);
      const packMidX = (packX0 + packX1) / 2;
      addWaterPathDrops(
        dyn,
        [
          [-W / 2 - T - 0.65, top - 0.62, 0],
          [-W / 2 + 0.25, top - 0.9, 0],
          [-W / 2 + 0.25, yBodyBot + 0.32, 0],
          [xInBaf + 0.16, yBodyBot + 0.28, 0],
          [packMidX - 0.48 * cosA, packCenterY - 0.48 * sinA, 0],
          [packMidX, packCenterY, 0],
          [packMidX + 0.52 * cosA, packCenterY + 0.52 * sinA, 0],
          [W / 2 - 0.2, launderY - 0.06, 0],
          [W / 2 + T + 0.9, launderY - 0.08, 0],
        ],
        { count: 16, radius: 0.062, speed: 0.18, colorHex: '#38bdf8', mats, layout }
      );

      // 2 TẦNG NƯỚC: tầng dưới mang bông cặn (đục hơn) → tầng trên tấm Lamella chuyển xanh trong rõ rệt
      const splitY = packCenterY + (plateLen * 0.5) * Math.sin(angleRad) - 0.04;
      R.splitY = splitY;
      R.waterLower = waterBox(dyn, -W / 2, W / 2, -D / 2, D / 2, yBodyBot, mats.water);
      const clearMat = mats.addWater('#38bdf8');
      R.clearMat = clearMat;
      R.waterUpper = waterBox(dyn, xInBaf + 0.04, W / 2, -D / 2, D / 2, splitY, clearMat);

      // HẠT BÔNG CẶN TRƯỢT DỌC THEO KHE NGHIÊNG RƠI XUỐNG ĐÁY PHỄU
      R.flocN = compact ? 55 : 150;
      R.flocInst = instanced(dyn, new THREE.SphereGeometry(0.025, 6, 5), mats.flocTan, R.flocN);
      const rnd = (i) => frac(Math.sin(i * 83.1 + 5.3) * 43758.5453);
      R.flocMeta = Array.from({ length: R.flocN }, (_, i) => ({
        px: plateXs[i % plateXs.length],
        z: lerp(-D / 2 + 0.16, D / 2 - 0.16, rnd(i + 10)),
        o: rnd(i + 40),
        sp: 0.16 + rnd(i + 70) * 0.16,
        sz: 0.65 + rnd(i + 100) * 0.85,
      }));
      R.packCenterY = packCenterY;
      R.plateLen = plateLen;

      layout.extent = { minX: -W / 2 - T - 1.05, maxX: W / 2 + T + 1.05, minZ: -D / 2 - T, maxZ: D / 2 + T, maxY: top + 0.6 };
      layout.front = { x0: -W / 2, x1: W / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2, y: launderY };
      layout.noFoam = true;
      layout.focus = [0, yBodyBot + bodyH * 0.45, 0];
      return R;
    },

    tick(R, { mats, ve, layout, isDry }, dt, t) {
      const carry = clamp(num(ve.sludgeCarryover, 0.04), 0, 1);
      const over = !!ve.isOverflowing;
      const lowerH = Math.max(0.2, R.splitY - R.yBodyBot);
      const targetUpper = Math.max(0.18, (R.top - 0.36) - R.splitY + (over ? 0.35 + 0.025 * Math.sin(t * 7) : 0));
      R.lv = R.lv == null ? targetUpper : smooth(R.lv, targetUpper, dt, 4);
      R.waterLower.scale.y = lowerH;
      R.waterUpper.scale.y = Math.max(0.02, R.lv);
      layout.water.y = R.splitY + R.lv;

      // Tầng dưới đục bông cặn, tầng trên chuyển xanh trong rõ rệt
      const lowerHex = '#' + mixHex(ve.waterColorHex || '#5f7680', '#70583c', 0.45 + carry * 0.3).getHexString();
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.min(0.92, (ve.turbidity || 0.25) + 0.28) }, dt, 3, lowerHex);
      const upperHex = '#' + mixHex('#38bdf8', '#785a38', clamp((carry - 0.22) * 0.9, 0, 0.72)).getHexString();
      updateWaterMaterial(R.clearMat, { ...ve, turbidity: 0.07 + clamp((carry - 0.2) * 0.65, 0, 0.65) }, dt, 3, upperHex);
      R.jetIn?.setColor(lowerHex);
      R.jetOut?.setColor(upperHex);

      // Bông cặn trượt dọc theo đúng góc nghiêng plateAngleDeg rồi rơi thẳng xuống đáy phễu
      const cosA = Math.cos(R.angleRad), sinA = Math.sin(R.angleRad);
      const halfL = R.plateLen * 0.48;
      for (let i = 0; i < R.flocN; i++) {
        const f = R.flocMeta[i];
        const p = frac(t * f.sp + f.o);
        let x, y;
        if (p < 0.72) {
          // trượt xuống dọc mặt trên tấm nghiêng (từ đầu trên bên phải xuống đầu dưới bên trái)
          const u = p / 0.72;
          const s = lerp(halfL, -halfL, u);
          x = f.px + s * cosA - 0.022 * sinA;
          y = R.packCenterY + s * sinA + 0.022 * cosA;
        } else {
          // rời mép dưới tấm nghiêng rơi vào phễu gom bùn
          const u = (p - 0.72) / 0.28;
          const xBot = f.px - halfL * cosA;
          const yBot = R.packCenterY - halfL * sinA;
          x = lerp(xBot, xBot * 0.35, u);
          y = lerp(yBot, R.yBodyBot + 0.08, u * u);
        }
        R.flocInst.set(i, x, y, f.z, f.sz);
      }
      R.flocInst.commit();
    },
  });
}

// ===========================================================================
// 10) FILTER — Bồn Lọc áp lực Cát – Than hoạt tính:
//     - Bồn trụ thép/composite cắt dọc 1/3 lộ 3 tầng vật liệu lọc (Sỏi đỡ → Cát → Than hoạt tính).
//     - Cây ống & van 5 ngả phía trước + đồng hồ chênh áp ΔP.
//     - Khi isOverflowing / clogRisk > 0.8: đồng hồ báo đỏ, rung nhẹ & nước rò/phun ở van xả áp.
// ===========================================================================
function createGaugeTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.arc(128, 128, 120, 0, TAU);
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = '#1e293b';
  g.stroke();
  // Cung xanh (an toàn), vàng (cảnh báo), đỏ (nghẹt tắc ΔP cao)
  const arc = (a0, a1, col) => {
    g.beginPath();
    g.arc(128, 128, 92, a0, a1);
    g.lineWidth = 18;
    g.strokeStyle = col;
    g.stroke();
  };
  arc(Math.PI * 0.75, Math.PI * 1.45, '#10b981');
  arc(Math.PI * 1.45, Math.PI * 1.85, '#f59e0b');
  arc(Math.PI * 1.85, Math.PI * 2.25, '#ef4444');
  g.fillStyle = '#0f172a';
  g.font = 'bold 34px monospace';
  g.textAlign = 'center';
  g.fillText('ΔP', 128, 178);
  g.font = 'bold 20px monospace';
  g.fillStyle = '#475569';
  g.fillText('bar', 128, 204);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFILTER(opts = {}) {
  // Mở cắt 1/3 mặt trước (góc -58°..+58° quanh +Z) → dựng thân từ theta = 1.02 rad với độ dài TAU - 2.04
  const CUT = 1.02;
  const TH_START = CUT;
  const TH_LEN = TAU - 2 * CUT;

  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [p.filterMedia, q(clamp(num(p.filtrationRateMh, 8), 4, 15), 1), Math.round(num(m.filterAreaM2, 1.2) * 3)].join('|'),

    build({ dyn, mats, params, metrics, layout, compact }) {
      const isCarbon = params.filterMedia !== 'sand_only';
      const fArea = clamp(num(metrics.filterAreaM2, 1.4), 0.4, 12);
      const rad = clamp(0.68 + Math.sqrt(fArea / Math.PI) * 0.45, 0.88, 1.85);
      const legH = 0.65;
      const domeH = rad * 0.38;
      const cylH = 2.65;
      const yCylBot = legH + domeH;
      const yCylTop = yCylBot + cylH;
      const topY = yCylTop + domeH;
      const R = { rad, isCarbon, yCylBot, yCylTop, topY };

      const vesselMat = mats.structure.clone();
      vesselMat.side = THREE.DoubleSide;
      mats.track(vesselMat);

      // 4 chân thép đỡ bồn áp lực
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        const lx = Math.sin(a) * (rad * 0.84), lz = Math.cos(a) * (rad * 0.84);
        cyl(dyn, 0.075, 0.095, legH + domeH * 0.6, mats.frame, lx, (legH + domeH * 0.6) / 2, lz, 12);
        box(dyn, 0.24, 0.04, 0.24, mats.frame, lx, 0.02, lz);
      }

      // Vỏ trụ áp lực cắt dọc 1/3 + chỏm cầu trên & dưới
      addMesh(dyn, new THREE.CylinderGeometry(rad, rad, cylH, 36, 1, true, TH_START, TH_LEN), vesselMat, 0, yCylBot + cylH / 2, 0);
      addMesh(dyn, new THREE.CylinderGeometry(rad + 0.05, rad + 0.05, cylH, 36, 1, true, TH_START, TH_LEN), vesselMat, 0, yCylBot + cylH / 2, 0);
      // Chỏm cầu đáy & đỉnh (nửa cầu dẹt)
      const botDome = new THREE.SphereGeometry(rad + 0.04, 32, 14, TH_START - Math.PI / 2, TH_LEN, Math.PI / 2, Math.PI / 2);
      const mBot = addMesh(dyn, botDome, vesselMat, 0, yCylBot, 0);
      mBot.scale.set(1, domeH / rad, 1);
      const topDome = new THREE.SphereGeometry(rad + 0.04, 32, 14, TH_START - Math.PI / 2, TH_LEN, 0, Math.PI / 2);
      const mTop = addMesh(dyn, topDome, vesselMat, 0, yCylTop, 0);
      mTop.scale.set(1, domeH / rad, 1);
      // Cửa kính cắt cong mặt trước để quan sát rõ 3 tầng vật liệu lọc
      const winGlass = addMesh(dyn, new THREE.CylinderGeometry(rad + 0.02, rad + 0.02, cylH, 20, 1, true, -CUT, 2 * CUT), mats.glass, 0, yCylBot + cylH / 2, 0, { cast: false, receive: false });
      winGlass.renderOrder = 6;
      // Nẹp viền cửa cắt 2 bên
      [-CUT, CUT].forEach((a) => {
        cyl(dyn, 0.028, 0.028, cylH, mats.frame, Math.sin(a) * (rad + 0.03), yCylBot + cylH / 2, Math.cos(a) * (rad + 0.03), 8);
      });

      // 3 TẦNG VẬT LIỆU LỌC PHÂN LỚP RÕ RỆT BÊN TRONG BỒN
      const rIn = rad - 0.03;
      const hGravel = 0.48;
      const hSand = isCarbon ? 0.72 : 1.18;
      const hCarbon = isCarbon ? 0.54 : 0;

      const makeLayerMat = (kind, fallbackHex) => {
        const tex = createMediaLayerTexture(kind);
        if (tex) tex.repeat.set(3, 1.5);
        const m = new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : fallbackHex, map: tex || null, roughness: 0.94, metalness: 0.02 });
        mats.track(m);
        return m;
      };
      // Sàn chụp lọc đáy (underdrain plate + strainer nozzles)
      cyl(dyn, rIn, rIn, 0.05, mats.inox, 0, yCylBot + 0.06, 0, 28);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        cyl(dyn, 0.024, 0.024, 0.07, mats.white, Math.sin(a) * rIn * 0.6, yCylBot + 0.11, Math.cos(a) * rIn * 0.6, 8);
      }
      // Tầng 1 (đáy): Sỏi đỡ
      cyl(dyn, rIn, rIn, hGravel, makeLayerMat('gravel', '#7c766b'), 0, yCylBot + 0.09 + hGravel / 2, 0, 32);
      // Tầng 2 (giữa): Cát thạch anh
      const ySandBot = yCylBot + 0.09 + hGravel;
      cyl(dyn, rIn, rIn, hSand, makeLayerMat('sand', '#d4b572'), 0, ySandBot + hSand / 2, 0, 32);
      // Tầng 3 (trên cùng): Than hoạt tính đen (khi chọn sand_carbon)
      const yMediaTop = ySandBot + hSand + hCarbon;
      if (isCarbon) {
        cyl(dyn, rIn, rIn, hCarbon, makeLayerMat('carbon', '#1a1d22'), 0, ySandBot + hSand + hCarbon / 2, 0, 32);
      }

      // Khoang nước áp lực trên mặt tầng lọc + giàn phân phối nước trên đỉnh
      const freeH = Math.max(0.35, yCylTop - yMediaTop - 0.06);
      R.upperWater = addMesh(dyn, new THREE.CylinderGeometry(rIn - 0.01, rIn - 0.01, freeH, 32), mats.water, 0, yMediaTop + freeH / 2, 0, { cast: false, receive: false });
      R.upperWater.renderOrder = 3;
      // Nấm phân phối nước vào đỉnh bồn + dòng nước phân phối IN bên trong nhìn qua cửa kính cắt
      pipeBetween(dyn, [0, topY + 0.25, 0], [0, yCylTop - 0.16, 0], 0.075, mats.inox);
      cyl(dyn, 0.26, 0.12, 0.1, mats.inox, 0, yCylTop - 0.18, 0, 16);
      R.jetInInner = createFlowJet(dyn, {
        from: [0.06, yCylTop - 0.2, 0.12],
        to: [0.18, yMediaTop + freeH - 0.04, 0.32],
        radius: 0.036,
        colorHex: '#679bb5',
        mats,
        layout,
      });

      // VAN XẢ ÁP AN TOÀN TRÊN ĐỈNH BỒN (phun rò nước khi nghẹt áp ΔP cao!)
      const prvPos = [rad * 0.42, topY + 0.08, 0];
      cyl(dyn, 0.055, 0.065, 0.28, mats.safety, prvPos[0], prvPos[1] + 0.12, prvPos[2], 12);
      cyl(dyn, 0.09, 0.09, 0.05, mats.redValve, prvPos[0], prvPos[1] + 0.28, prvPos[2], 12);
      R.prvPos = prvPos;
      R.leakN = 46;
      R.leakDrops = instanced(dyn, new THREE.SphereGeometry(0.026, 6, 5), mats.bubble, R.leakN);
      const rnd = (i) => frac(Math.sin(i * 51.7 + 1.3) * 43758.5453);
      R.leakMeta = Array.from({ length: R.leakN }, (_, i) => ({
        a: rnd(i + 1) * TAU,
        v: 0.55 + rnd(i + 30) * 0.95,
        o: rnd(i + 60),
        sz: 0.65 + rnd(i + 90) * 0.85,
      }));

      // CÂY ỐNG & VAN 5 NGẢ PHÍA TRƯỚC-BÊN (IN, OUT, Backwash In, Backwash Out, Rinse)
      const px = rad + (compact ? 0.34 : 0.56);
      const pz = 0.22;
      const yTopP = topY + 0.22;
      const yBotP = legH * 0.62;
      const yMidP = (yTopP + yBotP) * 0.5;
      // Nhánh ống đỉnh nối vào bồn + nhánh ống đáy nối ra bồn
      pipeBetween(dyn, [0, yTopP, 0], [px, yTopP, pz], 0.075, mats.pipeBlue);
      pipeBetween(dyn, [0, yBotP, 0], [px, yBotP, pz], 0.075, mats.pipeBlue);
      // Ống đứng chính cây van 5 ngả
      pipeBetween(dyn, [px, yBotP, pz], [px, yTopP, pz], 0.075, mats.pipeBlue);
      // Ống vào IN (trên) & ống ra OUT (dưới) + mặt bích + dòng nước trước/sau lọc IN / OUT
      const fStub = compact ? 0.24 : 0.95;
      pipeBetween(dyn, [px, yTopP - 0.55, pz], [px + fStub, yTopP - 0.55, pz], 0.08, mats.pipePvc); // IN cấp nước trước lọc
      pipeBetween(dyn, [px, yBotP + 0.42, pz], [px + fStub, yBotP + 0.42, pz], 0.08, mats.pipeBlue); // OUT nước sạch
      if (!compact) {
        pipeBetween(dyn, [px, yMidP, pz], [px + 0.55, yMidP, pz - 0.55], 0.065, mats.pipePvc); // Xả rửa ngược
        addPipeFlange(dyn, [px + 0.72, yTopP - 0.55, pz], 'x', 0.082, mats.frame);
        addPipeFlange(dyn, [px + 0.72, yBotP + 0.42, pz], 'x', 0.082, mats.frame);
      }
      R.jetIn = createFlowJet(dyn, {
        from: [px + 1.38, yTopP - 0.3, pz],
        to: [px + 0.94, yTopP - 0.55, pz],
        radius: 0.042,
        colorHex: '#679bb5',
        mats,
        layout,
        splash: false,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [px + 0.95, yBotP + 0.42, pz],
        to: [px + 1.44, yBotP - 0.22, pz],
        radius: 0.044,
        colorHex: '#38bdf8',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [px + 0.72, yTopP - 0.05, pz], dir: [-1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.85, mats, layout });
      addFlowArrow(dyn, { pos: [px + 0.72, yBotP + 0.82, pz], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.85, mats, layout });
      // Luồng giọt nước FILTER: nhánh IN -> đỉnh bồn -> thấm thẳng từ trên xuống xuyên qua 3 tầng vật liệu lọc -> thoát đáy -> OUT
      addWaterPathDrops(
        dyn,
        [
          [px + 0.92, yTopP - 0.55, pz],
          [px, yTopP - 0.35, pz],
          [px, yTopP, pz],
          [0, yTopP, 0],
          [0, yCylTop - 0.15, 0.22],
          [0, yMediaTop + 0.12, rad * 0.55],
          [0, ySandBot + hSand * 0.5, rad * 0.58],
          [0, yCylBot + 0.25, rad * 0.48],
          [0, yBotP, 0],
          [px, yBotP, pz],
          [px + 0.95, yBotP + 0.42, pz],
        ],
        { count: 16, radius: 0.056, speed: 0.17, colorHex: '#38bdf8', mats, layout }
      );

      // 5 Van tay quay trên cây van 5 ngả
      const valvePts = [
        [px, yTopP - 0.25, pz],
        [px + 0.42, yTopP - 0.55, pz],
        [px, yMidP, pz],
        [px + 0.42, yBotP + 0.42, pz],
        [px, yBotP + 0.16, pz],
      ];
      valvePts.forEach(([vx, vy, vz], idx) => {
        cyl(dyn, 0.1, 0.1, 0.07, mats.frame, vx, vy, vz, 12);
        const w = addMesh(dyn, new THREE.TorusGeometry(0.11, 0.018, 8, 16), idx % 2 === 0 ? mats.redValve : mats.safety, vx, vy, vz + 0.13);
        void w;
        pipeBetween(dyn, [vx, vy, vz], [vx, vy, vz + 0.13], 0.018, mats.inox);
      });

      // ĐỒNG HỒ CHÊNH ÁP ΔP CỠ LỚN GẮN MẶT TRƯỚC CÂY ỐNG
      const gx = px + 0.02, gy = yMidP + 0.65, gz = pz + 0.24;
      const gGroup = new THREE.Group();
      gGroup.position.set(gx, gy, gz);
      dyn.add(gGroup);
      cyl(gGroup, 0.22, 0.22, 0.08, mats.frame, 0, 0, 0, 24).rotation.x = Math.PI / 2;
      const gTex = createGaugeTexture();
      const faceMat = new THREE.MeshBasicMaterial({ map: gTex || null, color: gTex ? '#ffffff' : '#f1f5f9', toneMapped: false });
      mats.track(faceMat);
      addMesh(gGroup, new THREE.CircleGeometry(0.195, 24), faceMat, 0, 0, 0.044, { cast: false, receive: false });
      // Kim đồng hồ ΔP xoay thật
      R.needlePivot = new THREE.Group();
      R.needlePivot.position.set(0, 0, 0.052);
      addMesh(R.needlePivot, new THREE.BoxGeometry(0.018, 0.15, 0.01), mats.redValve, 0, 0.06, 0, { cast: false, receive: false });
      addMesh(R.needlePivot, new THREE.SphereGeometry(0.024, 8, 6), mats.black, 0, 0, 0, { cast: false, receive: false });
      gGroup.add(R.needlePivot);
      // Đèn báo quá áp đỏ ngay trên đỉnh đồng hồ ΔP
      R.dpLed = addMesh(gGroup, new THREE.SphereGeometry(0.045, 10, 8), mats.ledRed, 0, 0.28, 0);

      // Hạt nước thấm lọc đi từ trên xuống qua các tầng (trong dần từ đục → xanh sáng)
      R.flowN = 45;
      R.flowInst = instanced(dyn, new THREE.SphereGeometry(0.022, 6, 5), mats.bubble, R.flowN);
      R.flowMeta = Array.from({ length: R.flowN }, (_, i) => ({
        a: lerp(-CUT * 0.72, CUT * 0.72, rnd(i + 150)),
        o: rnd(i + 180),
        sp: 0.22 + rnd(i + 210) * 0.16,
      }));

      layout.extent = { minX: -rad - 0.5, maxX: px + 1.15, minZ: -rad - 0.4, maxZ: rad + 0.65, maxY: topY + 0.75 };
      layout.front = { x0: -rad, x1: rad, z: rad + 0.15, topY: yCylTop };
      layout.water = { x0: -rad * 0.8, x1: rad * 0.8, z0: -rad * 0.8, z1: rad * 0.8, y: yCylTop - 0.2 };
      layout.noFoam = true;
      layout.focus = [0.2, yCylBot + cylH * 0.5, 0];
      return R;
    },

    tick(R, { dyn, mats, ve }, dt, t) {
      const clog = clamp(num(ve.clogRisk, 0.1), 0, 1);
      const highDp = !!ve.isOverflowing || clog > 0.8 || !!ve.equipmentBroken;

      // Màu nước trên khoang lọc (đục khi tắc, trong xanh khi đạt)
      updateWaterMaterial(mats.water, ve, dt, 3);

      // Đồng hồ ΔP: góc kim từ +135° (áp thấp xanh) → -125° (áp cao vùng đỏ!)
      const dpNorm = highDp ? clamp(0.88 + 0.1 * Math.sin(t * 22), 0.82, 1.0) : clamp(0.15 + clog * 0.65, 0.12, 0.75);
      const targetAngle = lerp(Math.PI * 0.72, -Math.PI * 0.72, dpNorm);
      R.needlePivot.rotation.z = smooth(R.needlePivot.rotation.z, targetAngle, dt, 6);

      // Rung bồn nhẹ + đèn báo đỏ + phun rò nước ở van xả áp khi ΔP báo đỏ
      if (highDp) {
        dyn.position.x = Math.sin(t * 58) * 0.016;
        dyn.position.z = Math.cos(t * 49) * 0.012;
        R.dpLed.material.emissive.set('#ff1e1e');
        R.dpLed.material.emissiveIntensity = Math.sin(t * 11) > 0 ? 2.4 : 0.25;
      } else {
        dyn.position.x = smooth(dyn.position.x, 0, dt, 10);
        dyn.position.z = smooth(dyn.position.z, 0, dt, 10);
        R.dpLed.material.emissive.set('#22c55e');
        R.dpLed.material.emissiveIntensity = 0.8;
      }

      // Phun nước rò từ van xả áp đỉnh bồn khi nghẹt áp
      R.leakDrops.mesh.visible = highDp;
      if (highDp) {
        const [px, py, pz] = R.prvPos;
        for (let i = 0; i < R.leakN; i++) {
          const d = R.leakMeta[i];
          const p = frac(t * d.v + d.o);
          const r = 0.06 + p * 0.95;
          const y = py + 0.3 + p * 0.65 - 2.4 * p * p;
          R.leakDrops.set(i, px + Math.cos(d.a) * r, Math.max(0.05, y), pz + Math.sin(d.a) * r, d.sz * (1 - p * 0.4));
        }
        R.leakDrops.commit();
      }

      // Dòng nước lọc thấm từ trên xuống
      for (let i = 0; i < R.flowN; i++) {
        const f = R.flowMeta[i];
        const p = frac(t * (highDp ? 0.08 : f.sp) + f.o);
        const rr = R.rad - 0.015;
        const y = lerp(R.yCylTop - 0.14, R.yCylBot + 0.14, p);
        R.flowInst.set(i, Math.sin(f.a) * rr, y, Math.cos(f.a) * rr, 0.75 + 0.35 * (1 - p));
      }
      R.flowInst.commit();
    },
  });
}

// ===========================================================================
// 11) DISINF — Bể Khử trùng vách ngăn ziczac:
//     - Vách ngăn hướng dòng ziczac đặt so le (mở khe luân phiên trước/sau để nước uốn lượn
//       liên tục từ đầu đến cuối bể — KHÔNG bịt kín ngang dòng!).
//     - Bồn Javen (NaOCl) + bơm định lượng nhỏ giọt đầu bể + tủ cảm biến Clo dư cuối bể.
// ===========================================================================
export function createDISINF(opts = {}) {
  const Y0 = 0.25, T = 0.18, Hin = 2.0;
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: true,
    manualWater: true,
    geoKeyOf: (p, ve, m) => [clamp(num(p.contactTimeMin, 30), 15, 60), Math.round(num(m.volumeM3, 4) * 3)].join('|'),

    build({ dyn, mats, params, metrics, layout, compact }) {
      const vol = Math.max(1.5, num(metrics.volumeM3, 4));
      const contactMin = clamp(num(params.contactTimeMin, 30), 15, 60);
      const L = clamp(3.2 + Math.sqrt(vol) * 0.45 + contactMin * 0.025, 3.8, 7.6);
      const D = clamp(2.1 + Math.sqrt(vol) * 0.22, 2.2, 3.8);
      const nBaffles = clamp(Math.round(L / 0.85), 4, 7);
      const waterNomH = Hin * 0.72;
      const bafH = waterNomH + 0.16; // cao hơn mực nước để hướng dòng, chừa khe quay đầu rộng!
      const turnGap = Math.max(0.55, D * 0.28);
      const R = { L, D, Hin, waterNomH, nBaffles, turnGap, lv: null };

      const basin = buildBasin(dyn, { W: L, D, H: Hin, t: T, y0: Y0, mat: mats.structure, glass: mats.glass, mats });
      const top = basin.top;
      R.top = top;
      R.water = waterBox(dyn, -L / 2, L / 2, -D / 2, D / 2, Y0, mats.water);

      // CÁC VÁCH NGĂN HƯỚNG DÒNG ZICZAC (so le trước/sau, chừa khe quay đầu liên tục)
      const bafLen = D - turnGap;
      const segW = L / (nBaffles + 1);
      const pathPts = [];
      // Điểm bắt đầu tại ống vào IN (góc trái-sau)
      const zBack = -D / 2 + turnGap * 0.5;
      const zFront = D / 2 - turnGap * 0.5;
      pathPts.push([-L / 2 + 0.15, Y0 + waterNomH * 0.62, zBack]);

      for (let i = 0; i < nBaffles; i++) {
        const bx = -L / 2 + (i + 1) * segW;
        const fromBack = i % 2 === 0; // vách chẵn gắn tường sau, chừa khe phía trước; vách lẻ gắn phía trước, chừa khe tường sau
        const bz = fromBack ? -D / 2 + bafLen / 2 : D / 2 - bafLen / 2;
        box(dyn, 0.08, bafH, bafLen, mats.structure, bx, Y0 + bafH / 2, bz);
        // Nẹp đỉnh inox giúp nhìn rõ từng vách ngăn ziczac
        box(dyn, 0.09, 0.025, bafLen, mats.inox, bx, Y0 + bafH + 0.01, bz);

        // Quỹ đạo đường dòng uốn lượn vòng qua đầu vách ngăn
        const zTurn = fromBack ? zFront : zBack;
        pathPts.push([bx - segW * 0.28, Y0 + waterNomH * 0.62, zTurn]);
        pathPts.push([bx + segW * 0.28, Y0 + waterNomH * 0.62, zTurn]);
      }
      const endZ = nBaffles % 2 === 0 ? zBack : zFront;
      pathPts.push([L / 2 - 0.18, Y0 + waterNomH * 0.62, endZ]);

      R.flowCurve = new THREE.CatmullRomCurve3(pathPts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.25);
      // Hạt chỉ dòng chảy uốn lượn ziczac liên tục từ IN → OUT
      const tracerMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.85, toneMapped: false });
      mats.track(tracerMat);
      R.tracerN = 42;
      R.tracers = instanced(dyn, new THREE.SphereGeometry(0.036, 8, 6), tracerMat, R.tracerN);

      // Ống vào IN (trái) & Ống ra OUT (phải, khớp mực nước) + mặt bích + dòng chảy parabol IN / OUT
      const dStub = compact ? 0.22 : 0.9;
      pipeBetween(dyn, [-L / 2 - T - dStub, Y0 + waterNomH + 0.22, zBack], [-L / 2 + 0.16, Y0 + waterNomH + 0.22, zBack], 0.1, mats.pipePvc);
      pipeBetween(dyn, [L / 2 - 0.16, Y0 + waterNomH - 0.08, endZ], [L / 2 + T + dStub, Y0 + waterNomH - 0.08, endZ], 0.1, mats.pipeBlue);
      if (!compact) {
        addPipeFlange(dyn, [-L / 2 - T - 0.35, Y0 + waterNomH + 0.22, zBack], 'x', 0.1, mats.frame, { withValve: true, valveMat: mats.redValve });
        addPipeFlange(dyn, [L / 2 + T + 0.38, Y0 + waterNomH - 0.08, endZ], 'x', 0.1, mats.frame);
      }
      R.jetIn = createFlowJet(dyn, {
        from: [-L / 2 + 0.16, Y0 + waterNomH + 0.22, zBack],
        to: [-L / 2 + 0.56, Y0 + waterNomH, zBack],
        radius: 0.046,
        colorHex: '#6cb7d9',
        mats,
        layout,
      });
      R.jetOut = createFlowJet(dyn, {
        from: [L / 2 + T + 0.9, Y0 + waterNomH - 0.08, endZ],
        to: [L / 2 + T + 1.42, Y0 + waterNomH - 0.72, endZ],
        radius: 0.048,
        colorHex: '#38bdf8',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [-L / 2 - T - 0.65, Y0 + waterNomH + 0.65, zBack], dir: [1, 0, 0], label: 'IN', color: '#38bdf8', scale: 0.9, mats, layout });
      addFlowArrow(dyn, { pos: [L / 2 + T + 0.65, Y0 + waterNomH + 0.36, endZ], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.9, mats, layout });
      // Luồng giọt nước DISINF: IN -> uốn lượn liên tục theo đúng kênh ziczac từ đầu đến cuối bể -> OUT
      addWaterPathDrops(
        dyn,
        [
          [-L / 2 - T - 0.65, Y0 + waterNomH + 0.22, zBack],
          ...pathPts,
          [L / 2 + T + 0.9, Y0 + waterNomH - 0.08, endZ],
        ],
        { count: 22, radius: 0.06, speed: 0.13, colorHex: '#22d3ee', mats, layout }
      );

      // BỒN JAVEN (NaOCl) + BƠM ĐỊNH LƯỢNG NHỎ GIỌT ĐẦU BỂ (đặt gọn sau lưng bể trong compactMode)
      const tx = compact ? -L / 2 + 0.6 : -L / 2 - T - 1.05;
      const tz = compact ? -D / 2 - T - 0.36 : D * 0.22;
      const javR = compact ? 0.32 : 0.44;
      const javH = compact ? 1.02 : 1.18;
      cyl(dyn, javR, javR, javH, mats.safety, tx, javH * 0.5, tz, 20);
      cyl(dyn, javR + 0.02, javR + 0.02, 0.06, mats.frame, tx, javH + 0.02, tz, 20);
      // Nhãn NaOCl trên bồn Javen (chỉ dựng trong xưởng đầy đủ)
      if (!compact && typeof document !== 'undefined') {
        const cv = document.createElement('canvas');
        cv.width = 160; cv.height = 80;
        const c = cv.getContext('2d');
        c.fillStyle = '#0f172a'; c.fillRect(0, 0, 160, 80);
        c.strokeStyle = '#facc15'; c.lineWidth = 4; c.strokeRect(3, 3, 154, 74);
        c.fillStyle = '#fef08a'; c.font = 'bold 30px monospace'; c.textAlign = 'center';
        c.fillText('NaOCl', 80, 38);
        c.fillStyle = '#cbd5e1'; c.font = 'bold 18px sans-serif';
        c.fillText('JAVEN', 80, 64);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        const lbMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
        mats.track(lbMat);
        addMesh(dyn, new THREE.PlaneGeometry(0.42, 0.21), lbMat, tx, 0.65, tz + 0.45, { cast: false, receive: false });
      }
      // Bơm định lượng + ống nhỏ giọt vào ngăn đầu tiên
      const pxD = compact ? tx + 0.55 : tx + 0.72;
      box(dyn, 0.34, 0.26, 0.26, mats.blue, pxD, 0.13, tz);
      cyl(dyn, 0.06, 0.06, 0.14, mats.white, pxD, 0.33, tz, 12);
      R.doseLed = addMesh(dyn, new THREE.SphereGeometry(0.02, 8, 6), mats.led, pxD, 0.24, tz + 0.14);
      const dropX = -L / 2 + segW * 0.45;
      const dropY = top + 0.34;
      pipeCurve(dyn, [[tx, javH + 0.04, tz], [pxD, javH + 0.22, tz], [dropX, top + 0.55, zBack], [dropX, dropY, zBack]], 0.014, mats.hose, { tension: 0.3, seg: 36, radial: 6 });
      R.dropOrigin = [dropX, dropY, zBack];
      R.cl2Drops = Array.from({ length: 3 }, () => addMesh(dyn, new THREE.SphereGeometry(0.024, 8, 6), mats.safety, dropX, dropY, zBack, { cast: false }));

      // TỦ CẢM BIẾN CLO DƯ CUỐI BỂ
      const sx = L / 2 - segW * 0.45, sz = -D / 2 - T - 0.32;
      cyl(dyn, 0.025, 0.025, top + 0.75, mats.inox, sx, (top + 0.75) / 2, sz, 10);
      box(dyn, 0.46, 0.56, 0.24, mats.white, sx, top + 0.58, sz + 0.08);
      // Màn hình phân tích Clo dư
      if (!compact && typeof document !== 'undefined') {
        const cv = document.createElement('canvas');
        cv.width = 160; cv.height = 96;
        const c = cv.getContext('2d');
        c.fillStyle = '#061a26'; c.fillRect(0, 0, 160, 96);
        c.fillStyle = '#38bdf8'; c.font = 'bold 20px monospace'; c.fillText('Cl2 ANALYZER', 10, 28);
        c.fillStyle = '#34d399'; c.font = 'bold 34px monospace'; c.fillText('0.5 mg/L', 10, 74);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        const scrMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
        mats.track(scrMat);
        addMesh(dyn, new THREE.PlaneGeometry(0.36, 0.22), scrMat, sx, top + 0.64, sz + 0.205, { cast: false, receive: false });
      }
      // Đầu dò Clo dư nhúng xuống nước cuối kênh
      pipeCurve(dyn, [[sx, top + 0.32, sz + 0.08], [sx, top + 0.25, endZ], [sx, Y0 + 0.65, endZ]], 0.015, mats.inox, { tension: 0.2, seg: 28, radial: 6 });
      cyl(dyn, 0.035, 0.03, 0.24, mats.blue, sx, Y0 + 0.55, endZ, 12);

      layout.extent = { minX: tx - 0.65, maxX: L / 2 + T + 1.1, minZ: -D / 2 - T - 0.5, maxZ: D / 2 + T, maxY: top + 1.05 };
      layout.front = { x0: -L / 2, x1: L / 2, z: D / 2 + T, topY: top };
      layout.water = { x0: -L / 2, x1: L / 2, z0: -D / 2, z1: D / 2, y: Y0 + waterNomH };
      layout.noFoam = true;
      layout.focus = [0, 1.15, 0];
      return R;
    },

    tick(R, { mats, params, ve, layout, isDry, hasChem }, dt, t) {
      const cl2 = clamp(num(params.cl2DoseMgL, 4), 1, 15);
      const target = R.waterNomH + (ve.isOverflowing ? 0.52 + 0.025 * Math.sin(t * 7) : 0);
      R.lv = R.lv == null ? target : smooth(R.lv, target, dt, 4);
      R.water.scale.y = Math.max(0.05, R.lv);
      const waterY = Y0 + R.lv;
      layout.water.y = waterY;

      // Nước khử trùng trong xanh sáng (pha ánh xanh ngọc nhẹ khi liều Clo cao)
      const hex = '#' + mixHex(ve.waterColorHex || '#38bdf8', '#22d3ee', clamp(cl2 / 18, 0.15, 0.55)).getHexString();
      updateWaterMaterial(mats.water, { ...ve, turbidity: Math.min(0.45, (ve.turbidity || 0.08) * 0.7) }, dt, 3, hex);

      // Hạt chỉ dòng chảy uốn lượn liên tục theo kênh ziczac
      R.tracers.mesh.visible = !isDry;
      if (!isDry) {
        for (let i = 0; i < R.tracerN; i++) {
          const u = frac(t * 0.075 + i / R.tracerN);
          const P = R.flowCurve.getPointAt(u);
          R.tracers.set(i, P.x, Math.min(waterY - 0.06, P.y + Math.sin(t * 2.4 + i) * 0.04), P.z, 0.8 + 0.3 * Math.sin(t * 4 + i));
        }
        R.tracers.commit();
      }

      // Nhỏ giọt Javen đầu bể (nhịp tỉ lệ theo liều Clo)
      const rate = 0.6 + (cl2 / 15) * 1.6;
      const chemOn = !isDry && hasChem !== false;
      R.doseLed.material.emissiveIntensity = chemOn ? 0.7 + 0.7 * Math.sin(t * rate * 5) : 0.15;
      const [dx, dy, dz] = R.dropOrigin;
      R.cl2Drops.forEach((m, i) => {
        const p = frac(t * rate + i / 3);
        m.position.set(dx, dy - p * p * Math.max(0.08, dy - waterY), dz);
        m.visible = chemOn && p < 0.96;
      });
    },
  });
}

// ===========================================================================
// 12) SLUDGE — Cụm Xử lý bùn:
//     - Luôn có Bể Nén bùn trọng lực tròn nhỏ bên trái nối sang thiết bị tách nước tương ứng:
//       * drying_bed  : Sân phơi bùn thủ công rộng lớn (cát lọc + mảng bùn nứt phơi ngoài trời)
//       * belt_press  : Máy ép băng tải (khung thép, trục rulo quay thật, 2 băng vải, bánh bùn rơi thùng)
//       * filter_press: Máy ép khung bản (dầm ép thủy lực, loạt tấm khung bản xếp khít, máng nước tách bùn)
//       * screw_press : Máy ép trục vít đa đĩa (trục vít xoắn inox xoay trong lồng đĩa + máng xả bánh bùn)
//     - Khi isOverflowing === true: bùn lỏng dâng tràn thành bể nén/máy ép.
// ===========================================================================
export function createSLUDGE(opts = {}) {
  return createModelShell({
    compactMode: Boolean(opts.compactMode),
    structureFollowsMaterial: false,
    manualWater: true,
    geoKeyOf: (p) => [p.equipmentType || 'screw_press', Math.round(clamp(num(p.capacityKgDay, 550), 50, 2500) / 100)].join('|'),

    build({ dyn, mats, params, layout, compact }) {
      const eqType = params.equipmentType || 'screw_press';
      const cap = clamp(num(params.capacityKgDay, 550), 50, 2500);
      const capScale = clamp(0.85 + (cap / 1500) * 0.55, 0.85, 1.55);
      const R = { eqType, cap, lv: null, rollers: [], cakeDrops: [], filtrateDrops: [] };

      // =====================================================================
      // A) BỂ NÉN BÙN TRỌNG LỰC TRÒN NHỎ (luôn đặt bên trái, cắt góc 1/4)
      // =====================================================================
      const tRad = clamp(1.15 + (cap / 2500) * 0.45, 1.18, 1.65);
      const tH = 2.15;
      const tY0 = 0.25;
      const tx = -tRad - 1.1;
      R.thickener = { x: tx, rad: tRad, y0: tY0, h: tH, top: tY0 + tH };

      const TH_S = Math.PI * 0.5, TH_L = Math.PI * 1.5;
      const thickMat = mats.structure.clone();
      thickMat.side = THREE.DoubleSide;
      mats.track(thickMat);
      addMesh(dyn, new THREE.CylinderGeometry(tRad + 0.14, tRad + 0.14, tH, 32, 1, true, TH_S, TH_L), thickMat, tx, tY0 + tH / 2, 0);
      addMesh(dyn, new THREE.CylinderGeometry(tRad, tRad, tH, 32, 1, true, TH_S, TH_L), thickMat, tx, tY0 + tH / 2, 0);
      // Vành đỉnh tường bê tông & 2 mép cắt dọc tường bể nén
      const tRim = new THREE.Mesh(new THREE.RingGeometry(tRad, tRad + 0.14, 32, 1, 0, TH_L), mats.coping);
      tRim.rotation.x = -Math.PI / 2;
      tRim.rotation.z = -Math.PI;
      tRim.position.set(tx, tY0 + tH + 0.004, 0);
      dyn.add(tRim);
      box(dyn, 0.14, tH, 0.05, thickMat, tx + tRad + 0.07, tY0 + tH / 2, 0);
      box(dyn, 0.05, tH, 0.14, thickMat, tx, tY0 + tH / 2, tRad + 0.07);
      cyl(dyn, tRad + 0.14, tRad + 0.14, tY0, mats.structure, tx, tY0 / 2, 0, 32);
      addMesh(dyn, new THREE.CylinderGeometry(tRad + 0.08, tRad + 0.08, tH, 18, 1, true, 0, Math.PI * 0.5), mats.glass, tx, tY0 + tH / 2, 0, { cast: false, receive: false }).renderOrder = 6;
      // Ống bùn lỏng đầu vào IN + mặt bích + dòng bùn lỏng nâu đổ vào giếng trung tâm bể nén
      const yInSludge = tY0 + tH - 0.16;
      pipeBetween(dyn, [tx - tRad - (compact ? 0.2 : 0.95), yInSludge, 0], [tx - 0.14, yInSludge, 0], 0.085, mats.frame);
      if (!compact) addPipeFlange(dyn, [tx - tRad - 0.42, yInSludge, 0], 'x', 0.085, mats.frame, { withValve: true, valveMat: mats.redValve });
      const wellSlMat = mats.equip.clone();
      wellSlMat.side = THREE.DoubleSide;
      mats.track(wellSlMat);
      addMesh(dyn, new THREE.CylinderGeometry(0.26, 0.3, 0.68, 20, 1, true, TH_S, TH_L), wellSlMat, tx, tY0 + tH - 0.48, 0);
      R.jetIn = createFlowJet(dyn, {
        from: [tx - 0.14, yInSludge, 0],
        to: [tx + 0.05, tY0 + tH * 0.76, 0.04],
        radius: 0.044,
        colorHex: '#5a3b1e',
        mats,
        layout,
      });
      addFlowArrow(dyn, { pos: [tx - tRad - 0.72, yInSludge + 0.38, 0], dir: [1, 0, 0], label: 'IN', color: '#f59e0b', scale: 0.85, mats, layout });

      // Khối bùn đặc nâu sẫm chân thực #3b2615 (opacity 0.96) + lớp nước tách trong mỏng #60a5fa (opacity 0.45) bên trên
      // Dùng addCutCylinderLiquid để nhìn qua góc cắt 1/4 luôn đầy đặn sắc nét, tuyệt đối không trống trơn!
      const slLiquidMat = new THREE.MeshStandardMaterial({
        color: '#3b2615', roughness: 0.88, transparent: true, opacity: 0.96, side: THREE.DoubleSide,
      });
      mats.track(slLiquidMat);
      R.slLiquidMat = slLiquidMat;
      R.thickSludge = addCutCylinderLiquid(dyn, {
        rad: tRad - 0.03,
        height: tH * 0.62,
        y0: tY0,
        x: tx,
        z: 0,
        thStart: TH_S,
        thLen: TH_L,
        mat: slLiquidMat,
        seg: 32,
        renderOrder: 2,
      });
      const superMat = new THREE.MeshPhysicalMaterial({
        color: '#60a5fa',
        transparent: true,
        opacity: 0.45,
        roughness: 0.08,
        metalness: 0.02,
        clearcoat: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      mats.track(superMat);
      R.superMat = superMat;
      R.superH = 0.28;
      R.supernatant = addCutCylinderLiquid(dyn, {
        rad: tRad - 0.025,
        height: R.superH,
        y0: tY0 + tH * 0.62,
        x: tx,
        z: 0,
        thStart: TH_S,
        thLen: TH_L,
        mat: superMat,
        seg: 32,
        renderOrder: 3,
      });

      // Cầu nhỏ + cần khuấy nén bùn (picket-fence rake) quay rất chậm
      box(dyn, tRad * 2 + 0.4, 0.07, 0.42, mats.frame, tx, tY0 + tH + 0.08, 0);
      cyl(dyn, 0.15, 0.17, 0.24, mats.blue, tx, tY0 + tH + 0.22, 0, 14);
      R.picket = new THREE.Group();
      R.picket.position.set(tx, tY0, 0);
      cyl(R.picket, 0.035, 0.035, tH + 0.12, mats.inox, 0, (tH + 0.12) / 2, 0, 10);
      box(R.picket, tRad * 1.7, 0.05, 0.04, mats.inox, 0, 0.16, 0);
      [-0.65, -0.32, 0.32, 0.65].forEach((f) => cyl(R.picket, 0.014, 0.014, tH * 0.55, mats.inox, f * tRad, tH * 0.35, 0, 6));
      dyn.add(R.picket);

      // Bơm bùn + bồn Polymer nhỏ + MẶT BÍCH & VAN KHÓA TAY QUAY ĐỎ nối từ Bể nén sang Thiết bị tách nước
      const pumpX = tx + tRad + 0.58;
      box(dyn, 0.5, 0.26, 0.32, mats.blue, pumpX, 0.15, -0.35);
      pipeBetween(dyn, [tx, tY0 + 0.16, 0], [pumpX, 0.2, -0.35], 0.065, mats.frame);
      addPipeFlange(dyn, [pumpX - 0.32, 0.2, -0.35], 'x', 0.068, mats.inox, { withValve: true, valveMat: mats.redValve });
      addPipeFlange(dyn, [pumpX + 0.32, 0.22, -0.35], 'x', 0.068, mats.inox, { withValve: true, valveMat: mats.redValve });
      if (eqType !== 'drying_bed') {
        cyl(dyn, 0.32, 0.32, 0.9, mats.white, pumpX, 0.45, 0.65, 18); // bồn pha Polymer
        cyl(dyn, 0.08, 0.08, 0.16, mats.blue, pumpX, 0.98, 0.65, 12);
        // Ống định lượng Polymer có mặt bích & van khóa đỏ nối vào đầu đẩy bơm bùn
        pipeBetween(dyn, [pumpX, 0.22, 0.34], [pumpX + 0.28, 0.22, -0.35], 0.036, mats.pipePvc);
        addPipeFlange(dyn, [pumpX + 0.12, 0.22, 0.05], 'z', 0.042, mats.inox, { withValve: true, valveMat: mats.redValve });
      }

      // Hiệu ứng tràn bùn lỏng khi isOverflowing === true (quanh thành bể nén)
      R.spillN = 40;
      R.spillInst = instanced(dyn, new THREE.SphereGeometry(0.065, 7, 5), slLiquidMat, R.spillN);
      const rnd = (i) => frac(Math.sin(i * 47.9 + 3.1) * 43758.5453);
      R.spillMeta = Array.from({ length: R.spillN }, (_, i) => ({
        a: rnd(i + 1) * TAU,
        o: rnd(i + 30),
        sp: 0.45 + rnd(i + 60) * 0.55,
        sz: 0.7 + rnd(i + 90) * 0.9,
      }));

      // =====================================================================
      // B) THIẾT BỊ TÁCH NƯỚC TƯƠNG ỨNG THEO equipmentType
      // =====================================================================
      let maxX = 4.2, minZ = -2.2, maxZ = 2.2, maxY = 2.9;

      if (eqType === 'drying_bed') {
        // 1) SÂN PHƠI BÙN THỦ CÔNG (rộng lớn theo công suất để thấy trực quan tốn đất!)
        const bedL = clamp(3.6 + (cap / 500) * 1.9, 4.0, 10.5);
        const bedW = clamp(2.8 + (cap / 600) * 1.3, 3.2, 7.2);
        const bx = pumpX + 0.8 + bedL / 2;
        const wallH = 0.72;
        // Ống xả bùn vào sân phơi
        pipeBetween(dyn, [pumpX, 0.22, -0.35], [bx - bedL / 2 + 0.3, 0.68, 0], 0.065, mats.frame);
        // Sân gạch/bê tông chia 2 ô phơi + lớp cát lọc + mảng bùn nứt phơi khô
        const brickMat = mats.track(new THREE.MeshStandardMaterial({ color: '#9c5a44', roughness: 0.92 }));
        box(dyn, bedL + 0.32, 0.14, bedW + 0.32, mats.concrete, bx, 0.07, 0);
        // Thành bao gạch/bê tông 4 phía + tường ngăn giữa 2 ô
        box(dyn, bedL + 0.3, wallH, 0.18, brickMat, bx, wallH / 2, -bedW / 2 - 0.08);
        box(dyn, bedL + 0.3, wallH, 0.18, brickMat, bx, wallH / 2, bedW / 2 + 0.08);
        box(dyn, 0.18, wallH, bedW + 0.3, brickMat, bx - bedL / 2 - 0.08, wallH / 2, 0);
        box(dyn, 0.18, wallH, bedW + 0.3, brickMat, bx + bedL / 2 + 0.08, wallH / 2, 0);
        box(dyn, 0.14, wallH * 0.9, bedW, brickMat, bx, wallH * 0.45, 0);
        // Lớp cát lọc phía dưới (nhìn thấy một góc hở ở ô 2 đang cào bùn)
        box(dyn, bedL - 0.08, 0.18, bedW - 0.08, mats.sand, bx, 0.22, 0, 1.2);
        // Mảng bùn nứt phơi ngoài trời
        const crackTex = createCrackedSludgeTexture(91);
        if (crackTex) crackTex.repeat.set(Math.max(2, Math.round(bedL / 2)), Math.max(2, Math.round(bedW / 2)));
        const crackedMat = mats.track(new THREE.MeshStandardMaterial({ color: crackTex ? '#ffffff' : '#4a3828', map: crackTex || null, bumpMap: crackTex || null, bumpScale: 0.04, roughness: 0.96 }));
        R.bedSludge = box(dyn, bedL - 0.22, 0.22, bedW - 0.22, crackedMat, bx, 0.41, 0, 1);
        // Ống thu nước rỉ đáy sân phơi ra OUT + dòng nước tách
        pipeBetween(dyn, [bx + bedL / 2 + 0.08, 0.28, 0], [bx + bedL / 2 + 0.95, 0.28, 0], 0.08, mats.pipePvc);
        addPipeFlange(dyn, [bx + bedL / 2 + 0.48, 0.28, 0], 'x', 0.08, mats.frame);
        R.jetOut = createFlowJet(dyn, {
          from: [bx + bedL / 2 + 0.95, 0.28, 0],
          to: [bx + bedL / 2 + 1.38, 0.02, 0],
          radius: 0.04,
          colorHex: '#60a5fa',
          mats,
          layout,
        });
        addFlowArrow(dyn, { pos: [bx + bedL / 2 + 0.72, 0.72, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.9, mats, layout });
        addWaterPathDrops(
          dyn,
          [
            [tx - tRad - 0.75, yInSludge, 0],
            [tx, tY0 + tH * 0.65, 0],
            [tx, tY0 + 0.2, 0],
            [pumpX, 0.22, -0.35],
            [bx - bedL / 2 + 0.3, 0.68, 0],
            [bx, 0.35, 0],
            [bx + bedL / 2 + 0.95, 0.28, 0],
          ],
          { count: 16, radius: 0.06, speed: 0.16, colorHex: '#f59e0b', mats, layout }
        );
        maxX = bx + bedL / 2 + 1.1;
        minZ = -bedW / 2 - 0.5;
        maxZ = bedW / 2 + 0.5;
        maxY = tY0 + tH + 0.8;
      } else if (eqType === 'belt_press') {
        // 2) MÁY ÉP BÙN BĂNG TẢI (khung thép, rulo quay thật, 2 băng vải, bánh bùn rơi thùng)
        const mx = pumpX + 2.35;
        const fL = 3.1 * capScale, fW = 1.45, fH = 1.95;
        pipeBetween(dyn, [pumpX, 0.25, -0.35], [mx - fL * 0.42, fH + 0.1, 0], 0.06, mats.frame);
        // Khung máy thép không gỉ / sơn công nghiệp
        [-1, 1].forEach((sz) => {
          const z = sz * (fW / 2);
          box(dyn, fL, 0.1, 0.09, mats.equip, mx, 0.1, z);
          box(dyn, fL, 0.1, 0.09, mats.equip, mx, fH, z);
          [-0.48, 0, 0.48].forEach((fx) => box(dyn, 0.1, fH, 0.09, mats.equip, mx + fx * fL, fH / 2, z));
        });
        // Khay thu nước tách bùn đáy máy
        box(dyn, fL * 0.92, 0.12, fW - 0.12, mats.inox, mx, 0.24, 0);
        // Phễu cấp bùn đầu máy (vùng tách nước trọng lực)
        box(dyn, 0.65, 0.34, fW - 0.18, mats.blue, mx - fL * 0.36, fH + 0.18, 0);
        // Hệ 7 trục rulo inox QUAY THẬT xếp hình chữ S ép bùn
        const rollerDefs = [
          [-0.42, 0.82, 0.14], [-0.14, 0.82, 0.14], [0.14, 0.82, 0.18],
          [0.34, 0.64, 0.24], [0.06, 0.52, 0.2], [0.3, 0.34, 0.16], [0.46, 0.5, 0.13],
        ];
        rollerDefs.forEach(([rx, ry, rr], idx) => {
          const g = new THREE.Group();
          g.position.set(mx + rx * fL, ry * fH, 0);
          const cylR = addMesh(g, new THREE.CylinderGeometry(rr, rr, fW - 0.14, 18), idx % 2 === 0 ? mats.inox : mats.rubber);
          cylR.rotation.x = Math.PI / 2;
          // Vạch vàng đánh dấu quay rất dễ nhìn thấy rulo đang xoay
          addMesh(g, new THREE.BoxGeometry(rr * 1.95, 0.025, fW - 0.1), mats.safety, 0, 0, 0);
          dyn.add(g);
          R.rollers.push({ g, dir: idx % 2 === 0 ? -1 : 1, sp: 0.42 / rr });
        });
        // 2 băng vải lọc (xanh đậm & xám) quấn quanh hệ rulo
        const beltMat1 = mats.track(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.82 }));
        const beltMat2 = mats.track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 }));
        box(dyn, fL * 0.82, 0.028, fW - 0.24, beltMat1, mx - fL * 0.03, fH * 0.82 + 0.14, 0);
        box(dyn, fL * 0.78, 0.028, fW - 0.24, beltMat2, mx + fL * 0.04, fH * 0.52, 0);
        // Lớp bùn ép chạy trên băng tải + dao gạt bánh bùn đầu ra
        box(dyn, fL * 0.6, 0.055, fW - 0.34, mats.sludge, mx - fL * 0.1, fH * 0.82 + 0.175, 0);
        const chuteX = mx + fL * 0.52;
        const blade = box(dyn, 0.38, 0.03, fW - 0.22, mats.safety, chuteX + 0.05, fH * 0.46, 0);
        blade.rotation.z = -0.45;
        // Thùng/xe đẩy hứng bánh bùn khô
        const binX = chuteX + 0.52;
        box(dyn, 0.92, 0.62, fW * 0.86, mats.blueDrum, binX, 0.42, 0);
        box(dyn, 0.82, 0.18, fW * 0.76, mats.sludge, binX, 0.68, 0);
        [-0.32, 0.32].forEach((wx) => [-0.52, 0.52].forEach((wz) => cyl(dyn, 0.11, 0.11, 0.06, mats.black, binX + wx, 0.11, wz, 12).rotation.x = Math.PI / 2));
        // Bánh bùn khô tách ra rơi liên tục xuống thùng chứa!
        R.cakeOrigin = [chuteX + 0.18, fH * 0.42, 0];
        R.cakeTargetY = 0.74;
        R.cakeDrops = Array.from({ length: 12 }, (_, i) => {
          const m = addMesh(dyn, new THREE.BoxGeometry(0.11, 0.055, 0.14), mats.sludge, chuteX, 1, 0);
          return { m, o: i / 12, z: (rnd(i + 300) - 0.5) * (fW - 0.45) };
        });
        // Ống thoát nước tách bùn từ khay đáy + dòng nước tách OUT
        pipeBetween(dyn, [mx + fL * 0.44, 0.26, fW * 0.36], [binX + 0.45, 0.26, fW * 0.36], 0.055, mats.pipeBlue);
        R.jetOut = createFlowJet(dyn, {
          from: [binX + 0.45, 0.26, fW * 0.36],
          to: [binX + 0.85, 0.02, fW * 0.36],
          radius: 0.036,
          colorHex: '#60a5fa',
          mats,
          layout,
        });
        addFlowArrow(dyn, { pos: [binX + 0.65, 1.15, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.85, mats, layout });
        addWaterPathDrops(
          dyn,
          [
            [tx - tRad - 0.75, yInSludge, 0],
            [tx, tY0 + tH * 0.65, 0],
            [tx, tY0 + 0.2, 0],
            [pumpX, 0.25, -0.35],
            [mx - fL * 0.42, fH + 0.1, 0],
            [mx, fH * 0.82, 0],
            [mx + fL * 0.3, fH * 0.48, 0],
            [binX + 0.45, 0.26, fW * 0.36],
          ],
          { count: 16, radius: 0.058, speed: 0.17, colorHex: '#f59e0b', mats, layout }
        );
        maxX = binX + 0.95;
        maxY = fH + 0.85;
      } else if (eqType === 'filter_press') {
        // 3) MÁY ÉP BÙN KHUNG BẢN (khung dầm ép thủy lực + hàng loạt tấm khung bản + máng nước tách bùn)
        const mx = pumpX + 2.45;
        const fL = 3.2 * capScale, fW = 1.45, fH = 1.85;
        pipeBetween(dyn, [pumpX, 0.25, -0.35], [mx - fL * 0.48, fH * 0.65, 0], 0.065, mats.frame);
        // 2 chân trụ đầu cuối + 2 thanh dầm chịu lực ngang hai bên
        box(dyn, 0.26, fH, fW, mats.blue, mx - fL / 2, fH / 2, 0);
        box(dyn, 0.26, fH, fW, mats.blue, mx + fL / 2, fH / 2, 0);
        [-1, 1].forEach((sz) => box(dyn, fL, 0.18, 0.12, mats.equip, mx, fH * 0.62, sz * (fW / 2 - 0.06)));
        // Xy-lanh ép thủy lực lớn phía đầu phải
        cyl(dyn, 0.22, 0.22, 0.85, mats.safety, mx + fL / 2 + 0.48, fH * 0.62, 0, 18).rotation.z = Math.PI / 2;
        cyl(dyn, 0.1, 0.1, 0.55, mats.inox, mx + fL / 2 - 0.15, fH * 0.62, 0, 14).rotation.z = Math.PI / 2;
        // Hàng loạt tấm khung bản PP xếp khít (14–22 tấm) kèm tai gác lên thanh dầm
        const nPlates = clamp(Math.round(12 + (cap / 200)), 14, 24);
        const pSpan = fL - 0.85;
        const pThick = (pSpan / nPlates) * 0.72;
        const plateMatA = mats.track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 }));
        const plateMatB = mats.track(new THREE.MeshStandardMaterial({ color: '#0f4c81', roughness: 0.55 }));
        for (let i = 0; i < nPlates; i++) {
          const px = mx - fL / 2 + 0.34 + (i + 0.5) * (pSpan / nPlates);
          box(dyn, pThick, 1.08, fW - 0.26, i % 2 === 0 ? plateMatA : plateMatB, px, fH * 0.62, 0);
          box(dyn, pThick * 0.8, 0.12, fW + 0.16, mats.frame, px, fH * 0.62, 0); // tai treo khung bản
        }
        // Máng thu nước tách bùn inox bên dưới + giọt nước sạch nhỏ xuống
        box(dyn, pSpan + 0.3, 0.12, fW * 0.84, mats.inox, mx - 0.08, 0.55, 0);
        box(dyn, pSpan + 0.24, 0.03, fW * 0.78, mats.water, mx - 0.08, 0.62, 0);
        pipeBetween(dyn, [mx + pSpan * 0.45, 0.52, 0], [mx + fL / 2 + 1.0, 0.52, 0], 0.06, mats.pipeBlue);
        addPipeFlange(dyn, [mx + fL / 2 + 0.55, 0.52, 0], 'x', 0.062, mats.frame);
        R.jetOut = createFlowJet(dyn, {
          from: [mx + fL / 2 + 1.0, 0.52, 0],
          to: [mx + fL / 2 + 1.44, 0.04, 0],
          radius: 0.04,
          colorHex: '#38bdf8',
          mats,
          layout,
        });
        R.filtrateDrops = Array.from({ length: 16 }, (_, i) => ({
          m: addMesh(dyn, new THREE.SphereGeometry(0.022, 6, 5), mats.bubble, mx - pSpan * 0.42 + (i / 15) * pSpan * 0.84, 0.9, (rnd(i + 400) - 0.5) * 0.5, { cast: false }),
          o: rnd(i + 450),
          y0: fH * 0.62 - 0.54,
          y1: 0.63,
        }));
        addFlowArrow(dyn, { pos: [mx + fL / 2 + 0.85, 0.98, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.85, mats, layout });
        addWaterPathDrops(
          dyn,
          [
            [tx - tRad - 0.75, yInSludge, 0],
            [tx, tY0 + tH * 0.65, 0],
            [tx, tY0 + 0.2, 0],
            [pumpX, 0.25, -0.35],
            [mx - fL * 0.48, fH * 0.65, 0],
            [mx, fH * 0.62, 0],
            [mx, 0.62, 0],
            [mx + fL / 2 + 1.0, 0.52, 0],
          ],
          { count: 16, radius: 0.058, speed: 0.17, colorHex: '#f59e0b', mats, layout }
        );
        maxX = mx + fL / 2 + 1.25;
        maxY = fH + 0.65;
      } else {
        // 4) MÁY ÉP BÙN TRỤC VÍT ĐA ĐĨA (siêu gọn, trục vít xoắn inox xoay thật trong lồng đĩa!)
        const mx = pumpX + 2.0;
        const fL = 2.4 * capScale, fW = 1.15;
        pipeBetween(dyn, [pumpX, 0.25, -0.35], [mx - fL * 0.42, 1.52, 0], 0.055, mats.frame);
        // Khung chân đế Inox siêu gọn
        box(dyn, fL, 0.1, fW, mats.equip, mx, 0.05, 0);
        [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => box(dyn, 0.08, 0.95, 0.08, mats.equip, mx + sx * (fL * 0.44), 0.52, sz * (fW * 0.44))));
        // Ngăn khuấy tạo bông Polymer nhỏ đầu máy
        box(dyn, 0.68, 0.72, 0.72, mats.equip, mx - fL * 0.36, 1.28, 0);
        cyl(dyn, 0.09, 0.09, 0.22, mats.blue, mx - fL * 0.36, 1.75, 0, 14);
        // Khay gom nước lọc đáy nghiêng
        const pan = box(dyn, fL * 0.78, 0.08, fW * 0.76, mats.inox, mx + 0.12, 0.72, 0);
        pan.rotation.z = 0.08;
        // LỒNG ĐĨA NGHIÊNG + TRỤC VÍT XOẮN INOX XOAY THẬT BÊN TRONG
        const cageGroup = new THREE.Group();
        cageGroup.position.set(mx + 0.18, 1.25, 0);
        cageGroup.rotation.z = 0.16; // nghiêng nhẹ hướng xả bánh bùn
        dyn.add(cageGroup);
        const cLen = fL * 0.74;
        // 22 vòng đĩa cố định & di động xếp khe hở hẹp (cắt mặt kính nhẹ để thấy trục vít xoắn xoay bên trong!)
        const nRings = 20;
        for (let i = 0; i < nRings; i++) {
          const rx = -cLen / 2 + (i / (nRings - 1)) * cLen;
          const ring = addMesh(cageGroup, new THREE.TorusGeometry(0.24, 0.016, 8, 22, Math.PI * 1.45), mats.equip, rx, 0, 0);
          ring.rotation.y = Math.PI / 2;
          ring.rotation.x = 0.65;
        }
        // Thanh ty giằng lồng đĩa
        [0.8, 2.3, 3.8, 5.2].forEach((a) => pipeBetween(cageGroup, [-cLen / 2, Math.sin(a) * 0.27, Math.cos(a) * 0.27], [cLen / 2, Math.sin(a) * 0.27, Math.cos(a) * 0.27], 0.014, mats.inox));
        // Trục vít xoắn inox (helical auger) xoay thật quanh trục X cục bộ!
        R.screwAuger = new THREE.Group();
        cageGroup.add(R.screwAuger);
        cyl(R.screwAuger, 0.065, 0.095, cLen + 0.25, mats.inox, 0, 0, 0, 14).rotation.z = Math.PI / 2;
        const helixPts = [];
        const turns = 6.5;
        for (let i = 0; i <= 90; i++) {
          const u = i / 90;
          const a = u * turns * TAU;
          helixPts.push(new THREE.Vector3(-cLen / 2 + u * cLen, Math.sin(a) * 0.185, Math.cos(a) * 0.185));
        }
        const hCurve = new THREE.CatmullRomCurve3(helixPts);
        addMesh(R.screwAuger, new THREE.TubeGeometry(hCurve, 90, 0.024, 8, false), mats.safety);
        // Mô-tơ dẫn động trục vít
        const sMot = cyl(cageGroup, 0.15, 0.15, 0.42, mats.blue, -cLen / 2 - 0.34, 0, 0, 16);
        sMot.rotation.z = Math.PI / 2;
        // Máng xả bánh bùn đầu cuối + thùng chứa bánh bùn khô
        const binX = mx + fL * 0.56 + 0.42;
        const chute = box(dyn, 0.34, 0.04, 0.44, mats.inox, mx + fL * 0.52, 1.15, 0);
        chute.rotation.z = -0.5;
        box(dyn, 0.78, 0.58, 0.86, mats.blueDrum, binX, 0.38, 0);
        box(dyn, 0.68, 0.16, 0.76, mats.sludge, binX, 0.64, 0);
        R.cakeOrigin = [mx + fL * 0.56, 1.08, 0];
        R.cakeTargetY = 0.7;
        R.cakeDrops = Array.from({ length: 9 }, (_, i) => ({
          m: addMesh(dyn, new THREE.BoxGeometry(0.095, 0.055, 0.11), mats.sludge, binX, 0.9, 0),
          o: i / 9,
          z: (rnd(i + 500) - 0.5) * 0.24,
        }));
        // Ống thoát nước tách từ khay nghiêng đáy + dòng nước tách OUT
        pipeBetween(dyn, [mx + fL * 0.46, 0.64, 0.36], [binX + 0.38, 0.64, 0.36], 0.05, mats.pipeBlue);
        R.jetOut = createFlowJet(dyn, {
          from: [binX + 0.38, 0.64, 0.36],
          to: [binX + 0.82, 0.04, 0.36],
          radius: 0.036,
          colorHex: '#60a5fa',
          mats,
          layout,
        });
        addFlowArrow(dyn, { pos: [binX + 0.58, 1.12, 0], dir: [1, 0, 0], label: 'OUT', color: '#34d399', scale: 0.85, mats, layout });
        addWaterPathDrops(
          dyn,
          [
            [tx - tRad - 0.75, yInSludge, 0],
            [tx, tY0 + tH * 0.65, 0],
            [tx, tY0 + 0.2, 0],
            [pumpX, 0.25, -0.35],
            [mx - fL * 0.42, 1.52, 0],
            [mx + 0.18, 1.25, 0],
            [mx + fL * 0.45, 0.72, 0.25],
            [binX + 0.38, 0.64, 0.36],
          ],
          { count: 16, radius: 0.058, speed: 0.17, colorHex: '#f59e0b', mats, layout }
        );
        maxX = binX + 0.88;
        maxY = tY0 + tH + 0.7;
      }

      layout.extent = { minX: tx - tRad - 1.1, maxX, minZ: Math.min(-tRad - 0.5, minZ), maxZ: Math.max(tRad + 0.5, maxZ), maxY };
      layout.front = { x0: tx - tRad, x1: tx + tRad, z: tRad + 0.2, topY: tY0 + tH };
      layout.water = { x0: tx - tRad, x1: tx + tRad, z0: -tRad, z1: tRad, y: tY0 + tH * 0.75 };
      layout.noFoam = true;
      layout.focus = [0.6, 1.25, 0];
      return R;
    },

    tick(R, { ve, layout, isDry }, dt, t) {
      const over = !!ve.isOverflowing;
      const th = R.thickener;
      const targetTotal = over ? th.h + 0.06 + 0.03 * Math.sin(t * 7) : th.h * 0.78;
      R.lv = R.lv == null ? targetTotal : smooth(R.lv, targetTotal, dt, 4);
      const superH = over ? 0.16 : R.superH;
      const sludgeH = Math.max(0.25, R.lv - superH);
      R.thickSludge.scale.y = sludgeH;
      if (R.supernatant) {
        R.supernatant.position.y = th.y0 + sludgeH;
        R.supernatant.scale.y = Math.max(0.05, superH);
      }
      layout.water.y = th.y0 + R.lv;

      // Cần khuấy nén bùn quay chậm
      if (!isDry) R.picket.rotation.y -= dt * 0.35;

      // Hiệu ứng tràn bùn lỏng quá tải quanh bể nén
      R.spillInst.mesh.visible = over && !isDry;
      if (over && !isDry) {
        for (let i = 0; i < R.spillN; i++) {
          const s = R.spillMeta[i];
          const p = frac(t * s.sp + s.o);
          const rr = th.rad + 0.14 + p * 0.25;
          const y = th.top - p * p * th.top;
          R.spillInst.set(i, th.x + Math.sin(s.a) * rr, Math.max(0.04, y), Math.cos(s.a) * rr, s.sz);
        }
        R.spillInst.commit();
      }

      // Chuyển động cơ khí theo từng loại máy ép bùn
      if (!isDry) {
        if (R.eqType === 'belt_press') {
          R.rollers.forEach((r) => {
            r.g.rotation.z += dt * r.sp * r.dir;
          });
        } else if (R.eqType === 'screw_press' && R.screwAuger) {
          R.screwAuger.rotation.x -= dt * 2.8;
        }
      }

      // Bánh bùn khô rơi liên tục xuống thùng chứa (belt_press & screw_press)
      if (R.cakeDrops.length > 0 && R.cakeOrigin) {
        const [ox, oy, oz] = R.cakeOrigin;
        R.cakeDrops.forEach((c) => {
          c.m.visible = !isDry;
          if (isDry) return;
          const p = frac(t * 0.55 + c.o);
          c.m.position.set(ox + p * 0.34, lerp(oy, R.cakeTargetY, p * p), oz + c.z);
          c.m.rotation.set(p * 3.2, p * 2.1, p * 4.5);
        });
      }

      // Giọt nước tách bùn rơi xuống máng (filter_press)
      if (R.filtrateDrops.length > 0) {
        R.filtrateDrops.forEach((d) => {
          d.m.visible = !isDry;
          if (isDry) return;
          const p = frac(t * 1.15 + d.o);
          d.m.position.y = lerp(d.y0, d.y1, p * p);
        });
      }
    },
  });
}

// ---------------------------------------------------------------------------
export const STAGE2_FACTORIES = {
  AERO: createAERO,
  CLAR: createCLAR,
  LAMELLA: createLAMELLA,
  FILTER: createFILTER,
  DISINF: createDISINF,
  SLUDGE: createSLUDGE,
};

export const STAGE2_TYPES = Object.keys(STAGE2_FACTORIES);

export function createStage2Model(moduleType, opts = {}) {
  const f = STAGE2_FACTORIES[moduleType];
  if (!f) throw new Error(`Không tìm thấy mô hình 3D Phần 2 cho module ${moduleType}`);
  return f(opts);
}
