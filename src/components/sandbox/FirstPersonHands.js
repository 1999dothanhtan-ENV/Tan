/**
 * WWTP Design 3D — Đôi Tay Kỹ sư 3D Góc nhìn Thứ 1 (v10.0)
 * Gắn trực tiếp vào Camera (camera.add(hands.group)):
 *  - Áo bảo hộ phản quang xanh chanh + dải phản quang bạc + găng tay kỹ thuật
 *  - Nhịp nhún bước chân tự nhiên theo walkCycle
 *  - 3 trạng thái dụng cụ rõ nét:
 *    1. 'design' : Tay trái cầm Máy tính bảng (Tablet bản vẽ 3D phát sáng)
 *    2. 'pipe'   : Cầm đoạn ống / cuộn dây màu tương ứng (Nước / Khí / Hóa chất / Bùn)
 *    3. 'repair' : Tay phải cầm Cờ-lê (Wrench) vặn liên tục kèm tia lửa / hiệu ứng sửa chữa!
 */
import * as THREE from 'three';

const PIPE_COLOR_PRESETS = {
  water: { main: 0x0ea5e9, emissive: 0x0284c7, ring: 0xbae6fd },
  air: { main: 0x38bdf8, emissive: 0x0ea5e9, ring: 0xe0f2fe },
  chemical: { main: 0xfacc15, emissive: 0xca8a04, ring: 0xfef08a },
  sludge: { main: 0xb45309, emissive: 0x78350f, ring: 0xfde68a },
};

function createTabletScreenTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 384;
  const ctx = cv.getContext('2d');

  // Nền bản vẽ CAD xanh đậm phát sáng
  ctx.fillStyle = '#08203a';
  ctx.fillRect(0, 0, 512, 384);

  // Lưới CAD mảnh
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 384);
    ctx.stroke();
  }
  for (let y = 0; y <= 384; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Thanh tiêu đề trên màn hình tablet
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(14, 14, 484, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BẢN VẼ TRẠM XLNT 3D', 28, 38);

  ctx.fillStyle = '#fde047';
  ctx.font = '800 18px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('QCVN OK', 484, 38);

  // Sơ đồ dây chuyền 5 bể minh họa sống động
  const boxes = [
    { x: 34, y: 120, w: 68, h: 52, c: '#64748b', t: 'SCR' },
    { x: 132, y: 108, w: 76, h: 74, c: '#0ea5e9', t: 'EQ' },
    { x: 240, y: 108, w: 82, h: 74, c: '#38bdf8', t: 'AERO' },
    { x: 354, y: 108, w: 68, h: 74, c: '#22c55e', t: 'CLAR' },
    { x: 438, y: 120, w: 54, h: 52, c: '#06b6d4', t: 'Cl2' },
  ];
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(16, 146);
  ctx.lineTo(498, 146);
  ctx.stroke();

  boxes.forEach((b) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = b.c;
    ctx.lineWidth = 4;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(b.t, b.x + b.w * 0.5, b.y + b.h * 0.5);
  });

  // Biểu đồ thanh tải trọng & thông số ở nửa dưới
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(24, 214, 464, 144);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 214, 464, 144);

  const bars = [
    { label: 'COD', val: 0.34, col: '#22d3ee' },
    { label: 'TSS', val: 0.28, col: '#34d399' },
    { label: 'DO', val: 0.78, col: '#38bdf8' },
    { label: 'VỐN', val: 0.62, col: '#facc15' },
  ];
  bars.forEach((bar, idx) => {
    const by = 234 + idx * 30;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(bar.label, 42, by + 9);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(102, by, 360, 16);
    ctx.fillStyle = bar.col;
    ctx.fillRect(102, by, Math.round(360 * bar.val), 16);
  });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildArmSegment(side = -1, mats) {
  const arm = new THREE.Group();

  // Ống tay áo bảo hộ phản quang xanh chanh (hướng từ vai phía sau về trước)
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.36, 12), mats.vest);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.02, 0.14);
  arm.add(sleeve);

  // 2 Dải phản quang bạc sáng quanh tay áo
  [-0.02, 0.08].forEach((zOff) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.059, 0.061, 0.026, 12), mats.reflect);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, -0.02, zOff);
    arm.add(band);
  });

  // Cổ tay áo bảo hộ xanh đen
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.055, 12), mats.cuff);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.02, -0.055);
  arm.add(cuff);

  // Găng tay kỹ thuật (lòng bàn tay + bảo vệ mu bàn tay + ngón nắm)
  const hand = new THREE.Group();
  hand.position.set(0, -0.015, -0.115);
  arm.add(hand);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.055, 0.098), mats.glove);
  hand.add(palm);

  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.02, 0.036), mats.gloveAccent);
  knuckle.position.set(0, 0.024, -0.018);
  hand.add(knuckle);

  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.058), mats.glove);
  thumb.position.set(-side * 0.048, 0.008, -0.028);
  thumb.rotation.y = side * 0.35;
  hand.add(thumb);

  const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.034, 0.046), mats.glove);
  fingers.position.set(0, -0.004, -0.064);
  fingers.rotation.x = 0.25;
  hand.add(fingers);

  return { arm, hand };
}

export function createFirstPersonHands() {
  const root = new THREE.Group();
  root.name = 'FirstPersonHands';
  // Đẩy toàn bộ cụm tay trước camera một chút
  root.position.set(0, -0.26, -0.44);

  const mats = {
    vest: new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x3f6212,
      emissiveIntensity: 0.22,
      roughness: 0.52,
      metalness: 0.08,
    }),
    reflect: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.65,
    }),
    cuff: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.68,
      metalness: 0.12,
    }),
    glove: new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.64,
      metalness: 0.15,
    }),
    gloveAccent: new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xc2410c,
      emissiveIntensity: 0.22,
      roughness: 0.4,
      metalness: 0.2,
    }),
    tabletBody: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.65,
    }),
    tabletBumper: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.45,
      metalness: 0.15,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.92,
    }),
    wrenchGrip: new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.42,
      metalness: 0.18,
    }),
    pipeMain: new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.32,
      roughness: 0.28,
      metalness: 0.35,
    }),
    pipeRing: new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.25,
      metalness: 0.72,
    }),
    spark: new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
    }),
  };

  // Đèn điểm dịu đi theo tay để tay & dụng cụ luôn sáng đẹp dù quay lưng về phía nắng
  const handLight = new THREE.PointLight(0xf8fafc, 0.75, 2.2);
  handLight.position.set(0, 0.25, 0.28);
  root.add(handLight);

  // ---- TAY TRÁI + MÁY TÍNH BẢNG (TABLET BẢN VẼ) ----
  const leftRig = new THREE.Group();
  leftRig.position.set(-0.27, -0.05, 0.04);
  leftRig.rotation.set(0.18, 0.36, -0.12);
  root.add(leftRig);

  const leftBuilt = buildArmSegment(-1, mats);
  leftRig.add(leftBuilt.arm);

  const tabletGroup = new THREE.Group();
  tabletGroup.position.set(0.06, 0.065, -0.155);
  tabletGroup.rotation.set(-0.46, 0.32, 0.08);
  leftRig.add(tabletGroup);

  const tabFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.175, 0.016), mats.tabletBody);
  tabletGroup.add(tabFrame);

  // Viền chống sốc vàng bảo hộ công trường ở 4 góc tablet
  [
    [-0.116, 0.082],
    [0.116, 0.082],
    [-0.116, -0.082],
    [0.116, -0.082],
  ].forEach(([cx, cy]) => {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.02), mats.tabletBumper);
    corner.position.set(cx, cy, 0);
    tabletGroup.add(corner);
  });

  const screenTex = createTabletScreenTexture();
  const screenMat = new THREE.MeshBasicMaterial({
    map: screenTex || null,
    color: 0xffffff,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.214, 0.152), screenMat);
  screenMesh.position.set(0, 0, 0.009);
  tabletGroup.add(screenMesh);

  // ---- TAY PHẢI + CỜ-LÊ (WRENCH) & TIA LỬA SỬA CHỮA ----
  const rightRig = new THREE.Group();
  rightRig.position.set(0.28, -0.07, 0.04);
  rightRig.rotation.set(0.14, -0.34, 0.12);
  root.add(rightRig);

  const rightBuilt = buildArmSegment(1, mats);
  rightRig.add(rightBuilt.arm);

  const wrenchGroup = new THREE.Group();
  wrenchGroup.position.set(-0.02, 0.055, -0.15);
  wrenchGroup.rotation.set(-0.35, -0.18, 0.45);
  wrenchGroup.visible = false;
  rightRig.add(wrenchGroup);

  // Cán cờ-lê thép crôm + tay cầm cao su đỏ + ngàm chữ C
  const wHandle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.24, 0.012), mats.chrome);
  wHandle.position.set(0, 0.06, 0);
  wrenchGroup.add(wHandle);

  const wGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.018), mats.wrenchGrip);
  wGrip.position.set(0, -0.02, 0);
  wrenchGroup.add(wGrip);

  const wHeadBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 14), mats.chrome);
  wHeadBase.rotation.x = Math.PI / 2;
  wHeadBase.position.set(0, 0.19, 0);
  wrenchGroup.add(wHeadBase);

  const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.016), mats.chrome);
  jawL.position.set(-0.024, 0.222, 0);
  jawL.rotation.z = 0.2;
  const jawR = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.016), mats.chrome);
  jawR.position.set(0.024, 0.222, 0);
  jawR.rotation.z = -0.2;
  wrenchGroup.add(jawL, jawR);

  // Cụm tia sáng / tia lửa sửa chữa bắn ra ở đầu cờ-lê
  const sparkGroup = new THREE.Group();
  sparkGroup.position.set(0, 0.23, -0.01);
  sparkGroup.visible = false;
  wrenchGroup.add(sparkGroup);

  const sparks = [];
  for (let i = 0; i < 10; i += 1) {
    const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), mats.spark);
    const angle = (i / 10) * Math.PI * 2;
    sp.userData.dir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), (i % 3 - 1) * 0.45).normalize();
    sp.userData.phase = (i * 0.37) % 1;
    sparkGroup.add(sp);
    sparks.push(sp);
  }

  // ---- ĐOẠN ỐNG + CUỘN DÂY MÀU TƯƠNG ỨNG KHI ĐI LẤY / LẮP ỐNG ----
  const pipeCarryGroup = new THREE.Group();
  pipeCarryGroup.position.set(0.01, -0.02, -0.15);
  pipeCarryGroup.visible = false;
  root.add(pipeCarryGroup);

  // Đoạn ống thẳng nằm ngang giữa 2 tay + 2 mặt bích + cuộn dây mềm xoắn
  const pipeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.48, 16), mats.pipeMain);
  pipeTube.rotation.z = Math.PI / 2;
  pipeCarryGroup.add(pipeTube);

  [-0.22, 0.22].forEach((fx) => {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.024, 16), mats.pipeRing);
    flange.rotation.z = Math.PI / 2;
    flange.position.x = fx;
    pipeCarryGroup.add(flange);
  });

  // 2 Vòng cuộn ống treo gọn trên đoạn ống
  [-0.08, 0.08].forEach((cx) => {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 10, 22), mats.pipeMain);
    coil.position.set(cx, -0.03, 0.01);
    coil.rotation.y = Math.PI * 0.14;
    pipeCarryGroup.add(coil);
  });

  // Tránh bị frustum culling khi gắn sát camera
  root.traverse((o) => {
    o.frustumCulled = false;
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  let currentMode = 'design'; // 'design' | 'pipe' | 'repair'
  let currentPipeKind = 'water';
  let repairTime = 0;

  function setMode(mode = 'design', { pipeKind = 'water' } = {}) {
    currentMode = mode;
    if (pipeKind && PIPE_COLOR_PRESETS[pipeKind]) {
      currentPipeKind = pipeKind;
      const preset = PIPE_COLOR_PRESETS[pipeKind];
      mats.pipeMain.color.setHex(preset.main);
      mats.pipeMain.emissive.setHex(preset.emissive);
      mats.pipeRing.color.setHex(preset.ring);
    }

    tabletGroup.visible = mode === 'design';
    pipeCarryGroup.visible = mode === 'pipe';
    wrenchGroup.visible = mode === 'repair';
    sparkGroup.visible = mode === 'repair';
  }

  function update(dt, elapsed, { walkCycle = 0, isMoving = false, isRepairing = false } = {}) {
    const bobAmp = isMoving ? 1 : 0.18;
    const bobY = Math.sin(walkCycle * 2) * 0.012 * bobAmp + Math.sin(elapsed * 2.1) * 0.003;
    const swayX = Math.cos(walkCycle) * 0.014 * bobAmp;

    root.position.set(swayX, -0.26 + bobY, -0.44);

    if (currentMode === 'design') {
      leftRig.position.set(-0.26, -0.035 + bobY * 0.4, 0.03);
      leftRig.rotation.set(0.18, 0.36, -0.1);
      rightRig.position.set(0.3, -0.12 - bobY * 0.35, 0.06);
      rightRig.rotation.set(0.08, -0.32, 0.15);
    } else if (currentMode === 'pipe') {
      leftRig.position.set(-0.22, -0.04 + bobY * 0.5, 0.0);
      leftRig.rotation.set(0.12, 0.2, -0.05);
      rightRig.position.set(0.22, -0.04 + bobY * 0.5, 0.0);
      rightRig.rotation.set(0.12, -0.2, 0.05);
      pipeCarryGroup.position.set(0, -0.025 + bobY * 0.6, -0.145);
      pipeCarryGroup.rotation.z = swayX * 1.4;
    } else if (currentMode === 'repair') {
      repairTime += dt;
      const crank = isRepairing ? Math.sin(repairTime * 15.5) : Math.sin(elapsed * 4.5) * 0.25;
      leftRig.position.set(-0.31, -0.11, 0.06);
      leftRig.rotation.set(0.12, 0.42, -0.18);

      rightRig.position.set(0.21 + crank * 0.018, -0.02 + Math.abs(crank) * 0.024, -0.04);
      rightRig.rotation.set(0.24 + crank * 0.12, -0.28, 0.16 + crank * 0.42);
      wrenchGroup.rotation.z = 0.45 + crank * 0.58;

      sparkGroup.visible = isRepairing;
      if (isRepairing) {
        sparks.forEach((sp, i) => {
          const p = (repairTime * 3.8 + sp.userData.phase) % 1;
          const dist = 0.015 + p * 0.11;
          sp.position.copy(sp.userData.dir).multiplyScalar(dist);
          sp.scale.setScalar(Math.max(0.05, (1 - p) * (0.9 + (i % 3) * 0.25)));
          sp.rotation.x += dt * 12;
          sp.rotation.y += dt * 10;
        });
        mats.spark.color.setHex(Math.floor(repairTime * 18) % 2 === 0 ? 0xfef08a : 0x38f2ff);
      }
    }
  }

  function dispose() {
    if (screenTex) screenTex.dispose();
    screenMat.dispose();
    Object.values(mats).forEach((m) => m.dispose?.());
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }

  setMode('design');

  return {
    group: root,
    setMode,
    update,
    dispose,
  };
}
