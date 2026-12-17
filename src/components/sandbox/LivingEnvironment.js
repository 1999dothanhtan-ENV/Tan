/**
 * WWTP Design 3D — Cảnh quan & Môi trường Sống động quanh Trạm (v9.0)
 * Phong cách Sa bàn Kiến trúc Ban ngày (Cities: Skylines / Two Point):
 *  1. Đường nhựa 2 làn + Cầu bê tông vượt sông hoàn chỉnh (2 mố cầu, dầm cầu, 2 hàng lan can, trụ cầu nổi, 2 hàng đèn cầu)
 *     nối sang Bờ sông xanh đối diện (tuyệt đối không có đường cụt lơ lửng trên mặt nước).
 *  2. Tuyến ống thu gom nước thải thực tế từ Trạm bơm Cửa xả Nhà máy phía sau -> chạy trên giá đỡ thép có mặt bích,
 *     biển mũi tên dòng chảy -> vươn qua Cầu ống thép vượt lối đi (cao 2.55m) -> uốn góc vuông đổ thẳng vào hố VÀO.
 *  3. Hàng rào công nghiệp kiên cố 4 mặt + Cổng chính "TRẠM XLNT" + Barie đỏ-trắng + Chốt bảo vệ & Nhân viên bảo vệ.
 *  4. 5 Kỹ sư / Công nhân môi trường (mũ bảo hộ, áo phản quang, cầm bảng kẹp) đi tuần tra & dừng kiểm tra quanh trạm.
 *  5. Tổ hợp Nhà máy / Khu đô thị quy mô lớn gấp 2.5 lần (sân bãi bê tông 45×23m, nhà xưởng lớn, kho bãi, xe tải,
 *     bồn silo, ống khói, biển hiệu sắc nét) riêng biệt cho cả 6 Màn chơi.
 *  6. Rừng cây bóng mát nhiều tầng tán (3 sắc xanh) + hàng rào cây bụi cắt tỉa & bồn hoa bằng InstancedMesh (mượt 60 FPS).
 */
import * as THREE from 'three';
import { GRID_WORLD_DEPTH, GRID_WORLD_WIDTH } from '../../sandbox/gridConfig.js';

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (nhẹ, sắc nét, tự giải phóng khi disposeObject3D)
// ---------------------------------------------------------------------------
function createSidewalkBrickTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const x = c * cw + offset;
      const y = r * rh;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f1f5f9' : '#e5edf5';
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
  ctx.lineWidth = 2;
  for (let r = 0; r <= rows; r += 1) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(256, r * rh);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWalkwaySafetyTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = '#dbe4ee';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, 112);
    ctx.stroke();
  }

  const drawHazardEdge = (y0, h) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, 256, h);
    ctx.clip();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, y0, 256, h);
    ctx.fillStyle = '#1e293b';
    for (let x = -32; x < 288; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + 16, y0);
      ctx.lineTo(x + 6, y0 + h);
      ctx.lineTo(x - 10, y0 + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
  drawHazardEdge(0, 14);
  drawHazardEdge(114, 14);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMainGateSignTexture({
  title = 'TRẠM XỬ LÝ NƯỚC THẢI',
  subText = 'Sinh viên Khoa Môi trường - Đại học Khoa học Tự nhiên',
  leftLogoUrls = ['/logos/logo-hcmus.png'],
  rightLogoUrls = ['/logos/logo-env.png', '/logos/logo-env.jpg'],
} = {}) {
  if (typeof document === 'undefined') return null;
  const W = 2048;
  const H = 480;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  const drawBadgePlate = (bx, by, bw, bh, placeholderTop, placeholderBot) => {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 34);
    ctx.fill();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx + 10, by + 10, bw - 20, bh - 20, 26);
    ctx.stroke();

    // Placeholder trang trọng hiển thị tức thì trước khi ảnh logo tải xong
    const cx = bx + bw * 0.5;
    const cy = by + bh * 0.5;
    ctx.fillStyle = '#0c4a6e';
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(placeholderTop, cx, cy - 26);
    ctx.fillStyle = '#0284c7';
    ctx.font = '800 32px Inter, system-ui, sans-serif';
    ctx.fillText(placeholderBot, cx, cy + 30);
    ctx.restore();
  };

  const drawLogoIntoBadge = (img, bx, by, bw, bh) => {
    const pad = 22;
    const innerW = bw - pad * 2;
    const innerH = bh - pad * 2;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const scale = Math.min(innerW / iw, innerH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = bx + (bw - dw) * 0.5;
    const dy = by + (bh - dh) * 0.5;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 34);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(bx + 10, by + 10, bw - 20, bh - 20, 26);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 34);
    ctx.stroke();
    ctx.restore();
  };

  // Nền xanh navy đậm trang trọng có gradient chiều sâu
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0b3963');
  grad.addColorStop(0.55, '#082747');
  grad.addColorStop(1, '#061a33');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(10, 10, W - 20, H - 20, 38);
  ctx.fill();

  // Viền đôi sáng (xanh cyan ngoài + chỉ vàng học thuật bên trong)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(26, 26, W - 52, H - 52, 28);
  ctx.stroke();

  // 2 ô huy hiệu nền trắng bo tròn sạch đẹp ở 2 đầu trái & phải
  const badgeW = 368;
  const badgeH = 368;
  const badgeY = (H - badgeH) * 0.5;
  const leftX = 48;
  const rightX = W - 48 - badgeW;

  drawBadgePlate(leftX, badgeY, badgeW, badgeH, 'ĐH KHTN', 'HCMUS');
  drawBadgePlate(rightX, badgeY, badgeW, badgeH, 'KHOA MT', 'ENV SCI');

  // Phần chữ ở giữa — căn giữa, chừa lề an toàn rộng hai bên, tuyệt đối không cắt chữ
  const centerX = W * 0.5;
  const maxTextW = rightX - (leftX + badgeW) - 84;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(title, centerX, 172, maxTextW);

  // Thanh gạch vàng mảnh phân tách 2 dòng chữ
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  const lineGrad = ctx.createLinearGradient(centerX - 380, 0, centerX + 380, 0);
  lineGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
  lineGrad.addColorStop(0.2, 'rgba(250, 204, 21, 0.9)');
  lineGrad.addColorStop(0.8, 'rgba(250, 204, 21, 0.9)');
  lineGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(centerX - 380, 244, 760, 5);

  ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#fde047';
  ctx.font = '800 41px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(subText, centerX, 322, maxTextW);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  // Tải 2 ảnh logo bất đồng bộ an toàn (không crash nếu thiếu file)
  const loadLogoSeq = (urls, bx) => {
    if (typeof Image === 'undefined' || !Array.isArray(urls) || urls.length === 0) return;
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) return;
      const url = urls[idx];
      idx += 1;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          drawLogoIntoBadge(img, bx, badgeY, badgeW, badgeH);
          tex.needsUpdate = true;
        } catch {
          // ignore canvas draw error
        }
      };
      img.onerror = () => {
        tryNext();
      };
      img.src = url;
    };
    tryNext();
  };

  loadLogoSeq(leftLogoUrls, leftX);
  loadLogoSeq(rightLogoUrls, rightX);

  return tex;
}

function createBannerSignTexture(text, subText = '', bgHex = '#0369a1', borderHex = '#bae6fd') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const ctx = cv.getContext('2d');

  // Nền xanh đại học trang trọng có gradient nhẹ
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(1, '#082f49');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(10, 10, 1004, 236, 26);
  ctx.fill();

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.stroke();

  // Viền chỉ vàng học thuật mảnh bên trong
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(24, 24, 976, 208, 18);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = subText ? '900 66px Inter, system-ui, sans-serif' : '900 78px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, subText ? 92 : 128);

  if (subText) {
    ctx.fillStyle = '#fde047';
    ctx.font = '800 34px Inter, system-ui, sans-serif';
    ctx.fillText(subText, 512, 178);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createFlowArrowSignTexture(label = 'NƯỚC THẢI ➤', bgHex = '#0f172a', accentHex = '#38bdf8') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 320;
  cv.height = 96;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(4, 4, 312, 88, 18);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 160, 50);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRedWhiteStripeTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#ef4444';
  for (let x = -32; x < 288; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x - 16, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createModernBuildingWindowTexture({
  wallHex = '#f8fafc',
  slabHex = '#cbd5e1',
  glassA = '#38bdf8',
  glassB = '#bae6fd',
  rows = 10,
  cols = 5,
} = {}) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 512);

  const rowH = 490 / rows;
  const colW = 228 / cols;
  for (let r = 0; r < rows; r += 1) {
    const y = 12 + r * rowH;
    ctx.fillStyle = slabHex;
    ctx.fillRect(0, y + rowH - 6, 256, 4);
    for (let c = 0; c < cols; c += 1) {
      const x = 16 + c * colW;
      ctx.fillStyle = (r + c) % 3 === 0 ? glassB : glassA;
      ctx.fillRect(x, y + 3, colW - 10, rowH - 13);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y + 3, colW - 10, rowH - 13);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Dựng mô hình 3 loại xe chạy trên đường (tối ưu số mesh, bánh xe quay thật)
// ---------------------------------------------------------------------------
function createVehicleModel(kind, palette, castShadow = true) {
  const root = new THREE.Group();
  const wheels = [];

  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.19, 8);
  hubGeo.rotateX(Math.PI / 2);

  const addAxle = (ax) => {
    const axle = new THREE.Group();
    axle.position.set(ax, 0.24, 0);
    const wL = new THREE.Mesh(wheelGeo, palette.tire);
    wL.position.z = -0.52;
    const wR = new THREE.Mesh(wheelGeo, palette.tire);
    wR.position.z = 0.52;
    const hL = new THREE.Mesh(hubGeo, palette.metalLight);
    hL.position.z = -0.52;
    const hR = new THREE.Mesh(hubGeo, palette.metalLight);
    hR.position.z = 0.52;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 1.08), palette.metalDark);
    axle.add(wL, wR, hL, hR, spoke);
    root.add(axle);
    wheels.push(axle);
  };

  if (kind === 'chem_truck') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 1.08), palette.metalDark);
    chassis.position.set(0, 0.34, 0);
    root.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.96, 1.12), palette.white);
    cab.position.set(1.15, 0.88, 0);
    cab.castShadow = castShadow;
    root.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.98), palette.glassDark);
    windshield.position.set(1.61, 1.02, 0);
    root.add(windshield);

    const boxCargo = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.24, 1.2), palette.white);
    boxCargo.position.set(-0.52, 1.04, 0);
    boxCargo.castShadow = castShadow;
    root.add(boxCargo);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.26, 1.22), palette.chemAmber);
    stripe.position.set(-0.52, 0.96, 0);
    root.add(stripe);

    addAxle(1.1);
    addAxle(-0.95);
  } else if (kind === 'sludge_tanker') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.08), palette.metalDark);
    chassis.position.set(0, 0.34, 0);
    root.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.95, 1.12), palette.orange);
    cab.position.set(1.22, 0.88, 0);
    cab.castShadow = castShadow;
    root.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.98), palette.glassDark);
    windshield.position.set(1.68, 1.02, 0);
    root.add(windshield);

    const tankGeo = new THREE.CylinderGeometry(0.54, 0.54, 2.15, 16);
    tankGeo.rotateZ(Math.PI / 2);
    const tank = new THREE.Mesh(tankGeo, palette.teal);
    tank.position.set(-0.52, 0.98, 0);
    tank.castShadow = castShadow;
    root.add(tank);

    const capBack = new THREE.Mesh(new THREE.SphereGeometry(0.53, 12, 10), palette.teal);
    capBack.scale.set(0.45, 1, 1);
    capBack.position.set(-1.59, 0.98, 0);
    root.add(capBack);

    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.16, 10), palette.metalLight);
    dome.position.set(-0.45, 1.54, 0);
    root.add(dome);

    addAxle(1.18);
    addAxle(-0.55);
    addAxle(-1.18);
  } else {
    const isPickup = kind === 'pickup';
    const bodyMat = isPickup ? palette.skyBlue : palette.redCar;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.42, 1.06), bodyMat);
    lower.position.set(0, 0.48, 0);
    lower.castShadow = castShadow;
    root.add(lower);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(isPickup ? 0.95 : 1.25, 0.44, 0.96),
      bodyMat
    );
    cabin.position.set(isPickup ? 0.28 : 0.05, 0.88, 0);
    cabin.castShadow = castShadow;
    root.add(cabin);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(isPickup ? 1.0 : 1.3, 0.32, 0.98),
      palette.glassDark
    );
    glass.position.set(isPickup ? 0.28 : 0.05, 0.89, 0);
    root.add(glass);

    if (isPickup) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.76), palette.chemAmber);
      crate.position.set(-0.62, 0.82, 0);
      root.add(crate);
    }

    addAxle(0.72);
    addAxle(-0.72);
  }

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.18), palette.headlight);
  const headR = headL.clone();
  const frontX = kind === 'sludge_tanker' ? 1.71 : kind === 'chem_truck' ? 1.63 : 1.18;
  headL.position.set(frontX, 0.56, -0.36);
  headR.position.set(frontX, 0.56, 0.36);
  root.add(headL, headR);

  return { group: root, wheels };
}

// ---------------------------------------------------------------------------
// Dựng Nhân vật 3D (Kỹ sư/Công nhân môi trường hoặc Nhân viên Bảo vệ)
// ---------------------------------------------------------------------------
function createPersonFigure({
  role = 'worker',
  vestMat,
  hatMat,
  pantsMat,
  skinMat,
  clipboardMat,
  castShadow = true,
}) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.44, 10), vestMat);
  torso.position.y = 0.66;
  torso.castShadow = castShadow;
  bodyPivot.add(torso);

  if (role === 'worker') {
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.142, 0.045, 10), bandMat);
    b1.position.y = 0.72;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.136, 0.045, 10), bandMat);
    b2.position.y = 0.57;
    bodyPivot.add(b1, b2);
  } else {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.04), pantsMat);
    tie.position.set(0, 0.7, 0.13);
    bodyPivot.add(tie);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.98, 0);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), skinMat);
  head.castShadow = castShadow;
  headPivot.add(head);

  if (role === 'guard') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.09, 12), pantsMat);
    crown.position.y = 0.1;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.12), pantsMat);
    visor.position.set(0, 0.06, 0.1);
    const badge = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    badge.position.set(0, 0.1, 0.125);
    headPivot.add(crown, visor, badge);
  } else {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat
    );
    dome.position.y = 0.04;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.02, 12), hatMat);
    brim.position.set(0, 0.05, 0.015);
    headPivot.add(dome, brim);
  }

  const legGeo = new THREE.CylinderGeometry(0.052, 0.046, 0.44, 8);
  legGeo.translate(0, -0.22, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.065, 0.44, 0);
  leftLeg.castShadow = castShadow;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.065, 0.44, 0);
  rightLeg.castShadow = castShadow;
  bodyPivot.add(leftLeg, rightLeg);

  const armGeo = new THREE.CylinderGeometry(0.04, 0.036, 0.36, 8);
  armGeo.translate(0, -0.18, 0);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.175, 0.84, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, vestMat);
  leftArm.add(leftArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.175, 0.84, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, vestMat);
  rightArm.add(rightArmMesh);

  if (role === 'worker' && clipboardMat) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.022), clipboardMat);
    board.position.set(0.02, -0.34, 0.09);
    board.rotation.x = -0.65;
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.18, 0.026),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    paper.position.copy(board.position);
    paper.rotation.copy(board.rotation);
    rightArm.add(board, paper);
  }

  bodyPivot.add(leftArm, rightArm);

  return {
    group: root,
    bodyPivot,
    headPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
  };
}

// ---------------------------------------------------------------------------
// Helper tạo InstancedMesh nhanh gọn từ danh sách ma trận biến đổi
// ---------------------------------------------------------------------------
function buildInstanced(geo, mat, transforms, { castShadow = false, receiveShadow = true } = {}) {
  if (!transforms || transforms.length === 0) return null;
  const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  const dummy = new THREE.Object3D();
  transforms.forEach((tr, i) => {
    dummy.position.set(tr.x || 0, tr.y || 0, tr.z || 0);
    dummy.rotation.set(tr.rx || 0, tr.ry || 0, tr.rz || 0);
    dummy.scale.set(tr.sx ?? 1, tr.sy ?? 1, tr.sz ?? 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  return inst;
}

// ---------------------------------------------------------------------------
// Helper dựng đoạn ống trụ nối giữa 2 điểm 3D bất kỳ + mặt bích
// ---------------------------------------------------------------------------
function addPipeSegment3D(parent, p1, p2, radius, pipeMat, flangeMat, addFlanges = true) {
  const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
  const dir = new THREE.Vector3().subVectors(v2, v1);
  const len = dir.length();
  if (len < 0.01) return;

  const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 14), pipeMat);
  cyl.position.copy(mid);
  cyl.quaternion.copy(quat);
  cyl.castShadow = true;
  parent.add(cyl);

  if (addFlanges && flangeMat && len > 0.9) {
    const count = Math.max(1, Math.floor(len / 2.8));
    for (let i = 1; i <= count; i += 1) {
      const t = i / (count + 1);
      const fp = new THREE.Vector3().lerpVectors(v1, v2, t);
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.32, radius * 1.32, 0.08, 14), flangeMat);
      fl.position.copy(fp);
      fl.quaternion.copy(quat);
      parent.add(fl);
    }
  }
}

// ===========================================================================
// HÀM CHÍNH: Dựng toàn bộ cảnh quan sống động quanh trạm cho từng màn
// ===========================================================================
export function createLivingEnvironment({ levelId = 'L1_DOMESTIC', isMobile = false } = {}) {
  const group = new THREE.Group();
  group.name = 'LivingEnvironment';

  const castPropShadow = !isMobile;

  const palette = {
    asphalt: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.04 }),
    roadMark: new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
    yellowMark: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }),
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68, metalness: 0.05 }),
    concreteMid: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.74, metalness: 0.06 }),
    concreteYard: new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.82, metalness: 0.04 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.12 }),
    eastGrass: new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.92, metalness: 0.02 }),
    fenceWall: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, metalness: 0.05 }),
    fenceTrim: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.2 }),
    fenceBar: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 }),
    metalLight: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.82 }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.65 }),
    sewerSteel: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.62 }),
    inoxShiny: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.16, metalness: 0.92 }),
    copperShiny: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.22, metalness: 0.86 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.08 }),
    skyBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.25 }),
    teal: new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.32, metalness: 0.35 }),
    chemAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.2 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.22 }),
    redCar: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, metalness: 0.28 }),
    violetRoof: new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.46, metalness: 0.18 }),
    crimsonRoof: new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.42, metalness: 0.18 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 }),
    glassClear: new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.5,
    }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.18, metalness: 0.45 }),
    headlight: new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.6,
      roughness: 0.25,
    }),
    wood: new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.85 }),
    woodLight: new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 }),
    brickWarm: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 }),
    leafDeep: new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }),
    leafMid: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 }),
    leafBright: new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.76 }),
    flowerRose: new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.65 }),
    flowerGold: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.65 }),
    vestLime: new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.45 }),
    vestOrange: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }),
    guardShirt: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.5 }),
    guardNavy: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
    hatYellow: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32 }),
    hatWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32 }),
  };

  // Tọa độ ranh giới hàng rào bao quanh toàn khu Trạm XLNT
  const fenceWestX = -15.15;
  const fenceEastX = 13.85;
  const fenceNorthZ = -12.65;
  const fenceSouthZ = 10.15;
  const gateMinX = -9.6;
  const gateMaxX = -5.0;
  const gateCenterX = (gateMinX + gateMaxX) * 0.5; // -7.3

  // =========================================================================
  // 1. BỜ SÔNG ĐỐI DIỆN + CẦU BÊ TÔNG HOÀN CHỈNH + ĐƯỜNG NHỰA 2 LÀN & LỐI ĐI NỘI BỘ
  // =========================================================================
  // Sông rộng 19.2m (X: +14.6 .. +33.8). Dựng bờ kè đá & thảm cỏ công viên bờ Đông (X: +33.8 .. +115)
  // để cầu bắc qua sông nối liền 2 bờ đất thật — tuyệt đối không có đường lơ lửng trên nước!
  const eastBankEdgeX = 33.8;
  const eastEmbankment = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 2.0, 130),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 })
  );
  eastEmbankment.position.set(eastBankEdgeX - 0.15, -1.4, -3);
  eastEmbankment.rotation.z = 0.35;
  eastEmbankment.receiveShadow = true;
  group.add(eastEmbankment);

  const eastLand = new THREE.Mesh(new THREE.PlaneGeometry(82, 130), palette.eastGrass);
  eastLand.rotation.x = -Math.PI / 2;
  eastLand.position.set(eastBankEdgeX + 41.0, -0.05, -3);
  eastLand.receiveShadow = true;
  group.add(eastLand);

  const roadCenterZ = 12.65;
  const roadWidth = 3.8; // Z: 10.75 .. 14.55

  // Đoạn đường nhựa bờ Tây (X: -54 .. +13.6) & Đoạn đường nhựa bờ Đông sau cầu (X: +34.4 .. +76)
  const westRoadLen = 67.6;
  const westRoad = new THREE.Mesh(new THREE.BoxGeometry(westRoadLen, 0.08, roadWidth), palette.asphalt);
  westRoad.position.set(-54 + westRoadLen * 0.5, 0.01, roadCenterZ);
  westRoad.receiveShadow = true;
  group.add(westRoad);

  const eastRoadLen = 44.0;
  const eastRoad = new THREE.Mesh(new THREE.BoxGeometry(eastRoadLen, 0.08, roadWidth), palette.asphalt);
  eastRoad.position.set(34.4 + eastRoadLen * 0.5, 0.01, roadCenterZ);
  eastRoad.receiveShadow = true;
  group.add(eastRoad);

  // --- CẦU BÊ TÔNG VƯỢT SÔNG HOÀN CHỈNH (X: +13.5 .. +34.5, dài 21.0m) ---
  const bridgeX1 = 13.5;
  const bridgeX2 = 34.5;
  const bridgeLen = bridgeX2 - bridgeX1; // 21.0m
  const bridgeMidX = (bridgeX1 + bridgeX2) * 0.5; // 24.0m

  const bridgeGroup = new THREE.Group();
  group.add(bridgeGroup);

  // 2 Mố cầu bê tông cốt thép bề thế ở hai đầu bờ Tây & bờ Đông
  [14.05, 33.95].forEach((ax) => {
    const abutment = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.35, roadWidth + 2.4),
      palette.concreteDark
    );
    abutment.position.set(ax, -0.56, roadCenterZ);
    abutment.castShadow = castPropShadow;
    abutment.receiveShadow = true;
    bridgeGroup.add(abutment);

    const wingCap = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.22, roadWidth + 2.6),
      palette.concreteLight
    );
    wingCap.position.set(ax, 0.14, roadCenterZ);
    bridgeGroup.add(wingCap);
  });

  // Dầm hộp bê tông chịu lực dưới gầm cầu + Bản mặt cầu + Lớp thảm nhựa mặt cầu
  const bridgeGirder = new THREE.Mesh(
    new THREE.BoxGeometry(bridgeLen, 0.44, roadWidth + 0.8),
    palette.concreteMid
  );
  bridgeGirder.position.set(bridgeMidX, -0.22, roadCenterZ);
  bridgeGirder.castShadow = true;
  bridgeGroup.add(bridgeGirder);

  const bridgeSlab = new THREE.Mesh(
    new THREE.BoxGeometry(bridgeLen + 0.3, 0.16, roadWidth + 1.9),
    palette.concreteLight
  );
  bridgeSlab.position.set(bridgeMidX, 0.01, roadCenterZ);
  bridgeSlab.castShadow = true;
  bridgeSlab.receiveShadow = true;
  bridgeGroup.add(bridgeSlab);

  const bridgeAsphalt = new THREE.Mesh(
    new THREE.BoxGeometry(bridgeLen + 0.4, 0.05, roadWidth),
    palette.asphalt
  );
  bridgeAsphalt.position.set(bridgeMidX, 0.085, roadCenterZ);
  bridgeAsphalt.receiveShadow = true;
  bridgeGroup.add(bridgeAsphalt);

  // 3 Cụm trụ cầu bê tông đúc nổi rõ trên mặt sông (X = 18.8, 24.0, 29.2)
  [18.8, 24.0, 29.2].forEach((px) => {
    // Bệ mũ trụ cầu chắn nước nổi trên mặt sông (mặt nước y = -0.58)
    const pileCap = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.38, roadWidth + 1.5),
      palette.concreteMid
    );
    pileCap.position.set(px, -0.46, roadCenterZ);
    pileCap.castShadow = castPropShadow;
    bridgeGroup.add(pileCap);

    // 2 Cột trụ tròn đỡ dầm cầu
    [-1.45, 1.45].forEach((pzOff) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.95, 14), palette.concreteDark);
      col.position.set(px, -0.45, roadCenterZ + pzOff);
      bridgeGroup.add(col);
    });
  });

  // 2 Hàng lan can cầu đàng hoàng (gờ chắn bánh bê tông + trụ lan can + 2 thanh tay vịn thép xanh)
  const bridgeRailZNorth = roadCenterZ - roadWidth * 0.5 - 0.76; // 9.99
  const bridgeRailZSouth = roadCenterZ + roadWidth * 0.5 + 0.76; // 15.31
  const bridgeBalusterTransforms = [];

  [bridgeRailZNorth, bridgeRailZSouth].forEach((rz, sideIdx) => {
    // Lề đi bộ trên cầu cao ráo hai bên
    const walkCurb = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen + 0.2, 0.12, 0.78), palette.concreteLight);
    walkCurb.position.set(bridgeMidX, 0.14, sideIdx === 0 ? rz + 0.38 : rz - 0.38);
    walkCurb.receiveShadow = true;
    bridgeGroup.add(walkCurb);

    // Gờ bê tông chân lan can
    const parapetBase = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen + 0.3, 0.32, 0.24), palette.concreteLight);
    parapetBase.position.set(bridgeMidX, 0.25, rz);
    parapetBase.castShadow = castPropShadow;
    bridgeGroup.add(parapetBase);

    // 2 Thanh tay vịn thép sơn xanh công nghiệp chạy suốt chiều dài cầu
    [0.64, 0.96].forEach((hy) => {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen + 0.24, 0.065, 0.09), palette.skyBlue);
      topRail.position.set(bridgeMidX, hy, rz);
      bridgeGroup.add(topRail);
    });

    // Trụ đầu cầu lớn ở 2 đầu mỗi bên lan can
    [bridgeX1 + 0.15, bridgeX2 - 0.15].forEach((endX) => {
      const endPillar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.18, 0.44), palette.concreteLight);
      endPillar.position.set(endX, 0.58, rz);
      endPillar.castShadow = castPropShadow;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.52), palette.skyBlue);
      cap.position.set(endX, 1.21, rz);
      bridgeGroup.add(endPillar, cap);
    });

    // Các cột lan can cách đều 1.4m suốt mặt cầu
    for (let bx = bridgeX1 + 1.25; bx <= bridgeX2 - 1.25; bx += 1.4) {
      bridgeBalusterTransforms.push({ x: bx, y: 0.68, z: rz });
    }
  });

  const bridgeBalusterInst = buildInstanced(
    new THREE.BoxGeometry(0.14, 0.62, 0.16),
    palette.concreteLight,
    bridgeBalusterTransforms,
    { castShadow: castPropShadow }
  );
  if (bridgeBalusterInst) bridgeGroup.add(bridgeBalusterInst);

  // Đường nhánh hậu cần bên hông trái kéo dài tới tận khu nhà máy mở rộng phía Bắc (Z: -34.5 .. +10.75)
  const sideRoadX = -18.35;
  const sideRoadLen = 45.4;
  const sideRoad = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.075, sideRoadLen), palette.asphalt);
  sideRoad.position.set(sideRoadX, 0.008, -11.95);
  sideRoad.receiveShadow = true;
  group.add(sideRoad);

  // Nhánh đường nội bộ rẽ phải từ đường nhánh vào sân bốc hàng Nhà máy (Z = -15.4)
  const factoryAccessRoad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.072, 3.4), palette.asphalt);
  factoryAccessRoad.position.set(-13.2, 0.009, -15.4);
  factoryAccessRoad.receiveShadow = true;
  group.add(factoryAccessRoad);

  // Sân đường dẫn từ đường nhựa mặt tiền rẽ vào Cổng chính Trạm XLNT
  const gateDriveway = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.075, 2.2), palette.asphalt);
  gateDriveway.position.set(gateCenterX, 0.009, 10.45);
  gateDriveway.receiveShadow = true;
  group.add(gateDriveway);

  // Vạch kẻ đường đứt nét trắng giữa 2 làn (trên cả đường chính, mặt cầu và đường nhánh)
  const dashTransforms = [];
  for (let x = -48; x <= 68; x += 2.6) {
    if (Math.abs(x - (gateMinX - 1.5)) < 1.8) continue;
    const onBridge = x >= bridgeX1 - 0.3 && x <= bridgeX2 + 0.3;
    dashTransforms.push({ x, y: onBridge ? 0.116 : 0.056, z: roadCenterZ, sx: 1.25, sy: 1, sz: 0.13 });
  }
  for (let z = -32.5; z <= 9.2; z += 2.6) {
    dashTransforms.push({ x: sideRoadX, y: 0.054, z, sx: 0.13, sy: 1, sz: 1.2 });
  }
  for (let i = 0; i < 6; i += 1) {
    dashTransforms.push({
      x: gateMinX - 1.65,
      y: 0.057,
      z: roadCenterZ - 1.35 + i * 0.54,
      sx: 1.35,
      sy: 1,
      sz: 0.26,
    });
  }
  const dashGeo = new THREE.PlaneGeometry(1, 1);
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = buildInstanced(dashGeo, palette.roadMark, dashTransforms, { receiveShadow: false });
  if (dashInst) group.add(dashInst);

  // Vỉa hè lát gạch sáng dọc hai bên đường nhựa (bờ Tây & bờ Đông)
  const brickTex = createSidewalkBrickTexture();
  if (brickTex) brickTex.repeat.set(22, 1);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: brickTex || null,
    color: 0xffffff,
    roughness: 0.78,
  });

  const addSidewalkStrip = (x1, x2, zCenter, widthZ) => {
    const w = x2 - x1;
    if (w <= 0.2) return;
    const sw = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, widthZ), sidewalkMat);
    sw.position.set((x1 + x2) * 0.5, 0.035, zCenter);
    sw.receiveShadow = true;
    group.add(sw);
  };
  addSidewalkStrip(-50, sideRoadX - 1.85, 10.42, 0.74);
  addSidewalkStrip(sideRoadX + 1.85, gateMinX - 0.1, 10.42, 0.74);
  addSidewalkStrip(gateMaxX + 0.1, bridgeX1, 10.42, 0.74);
  addSidewalkStrip(-50, bridgeX1, 14.95, 0.84);
  // Vỉa hè bờ Đông nối tiếp từ đầu cầu Đông
  addSidewalkStrip(bridgeX2, 68, 10.42, 0.74);
  addSidewalkStrip(bridgeX2, 68, 14.95, 0.84);

  // Hàng cột đèn đường dọc vỉa hè + 2 HÀNG ĐÈN CẦU ĐỐI XỨNG TRÊN CẦU BÊ TÔNG (InstancedMesh)
  const poleTransforms = [];
  const armTransforms = [];
  const headTransforms = [];

  // Đèn đường vỉa hè bờ Tây & bờ Đông
  [-26.5, -13.2, -2.5, 5.2, 11.8, 37.5, 46.5].forEach((lx) => {
    const lz = 10.42;
    poleTransforms.push({ x: lx, y: 1.65, z: lz });
    armTransforms.push({ x: lx, y: 3.28, z: lz + 0.36 });
    headTransforms.push({ x: lx, y: 3.24, z: lz + 0.68 });
  });

  // 2 Hàng đèn cầu (4 cặp = 8 cột đèn cầu gắn dọc 2 lan can Bắc & Nam của cầu bê tông)
  [16.3, 21.4, 26.6, 31.7].forEach((bx) => {
    // Hàng đèn cầu Bắc (vươn cần đèn vào lòng cầu +Z)
    poleTransforms.push({ x: bx, y: 1.95, z: bridgeRailZNorth });
    armTransforms.push({ x: bx, y: 3.58, z: bridgeRailZNorth + 0.38 });
    headTransforms.push({ x: bx, y: 3.54, z: bridgeRailZNorth + 0.72 });

    // Hàng đèn cầu Nam (vươn cần đèn vào lòng cầu -Z)
    poleTransforms.push({ x: bx, y: 1.95, z: bridgeRailZSouth });
    armTransforms.push({ x: bx, y: 3.58, z: bridgeRailZSouth - 0.38 });
    headTransforms.push({ x: bx, y: 3.54, z: bridgeRailZSouth - 0.72 });
  });

  // Đèn cao áp chiếu sáng sân Nhà máy phía sau
  [-28.5, -16.2, 12.8].forEach((fx) => {
    poleTransforms.push({ x: fx, y: 2.1, z: -14.6, sy: 1.25 });
    armTransforms.push({ x: fx, y: 4.1, z: -14.95 });
    headTransforms.push({ x: fx, y: 4.05, z: -15.25 });
  });

  const poleInst = buildInstanced(
    new THREE.CylinderGeometry(0.055, 0.085, 3.3, 8),
    palette.metalDark,
    poleTransforms,
    { castShadow: castPropShadow }
  );
  const armInst = buildInstanced(new THREE.BoxGeometry(0.07, 0.07, 0.78), palette.metalDark, armTransforms);
  const headInst = buildInstanced(new THREE.BoxGeometry(0.24, 0.09, 0.36), palette.lampGlow, headTransforms);
  if (poleInst) group.add(poleInst, armInst, headInst);

  // LỐI ĐI NỘI BỘ VIỀN AN TOÀN VÀNG-ĐEN nối Cổng chính -> quanh sân bể -> Trạm Thổi khí & Trạm Hóa chất
  const walkwayBaseTex = createWalkwaySafetyTexture();
  const addWalkwaySegment = (x1, z1, x2, z2, width = 0.96) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(z2 - z1, x2 - x1);
    let segMat = palette.concreteLight;
    if (walkwayBaseTex) {
      const t = walkwayBaseTex.clone();
      t.needsUpdate = true;
      t.repeat.set(Math.max(1, len / 1.8), 1);
      segMat = new THREE.MeshStandardMaterial({
        map: t,
        roughness: 0.76,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, width), segMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -ang;
    mesh.position.set((x1 + x2) * 0.5, 0.014, (z1 + z2) * 0.5);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const walkSouthZ = GRID_WORLD_DEPTH * 0.5 + 0.72; // +9.52
  const walkNorthZ = -GRID_WORLD_DEPTH * 0.5 - 0.42; // -9.22
  const walkUtilBackZ = -12.05;
  const walkWestX = -GRID_WORLD_WIDTH * 0.5 - 1.12; // -14.32
  const walkEastX = GRID_WORLD_WIDTH * 0.5 + 0.18; // +13.38

  addWalkwaySegment(gateCenterX + 1.4, 10.1, gateCenterX + 1.4, walkSouthZ, 1.05);
  addWalkwaySegment(walkWestX - 0.4, walkSouthZ, walkEastX + 0.3, walkSouthZ, 0.92);
  addWalkwaySegment(walkWestX, walkSouthZ, walkWestX, walkUtilBackZ, 0.92);
  addWalkwaySegment(walkEastX, walkSouthZ, walkEastX, walkNorthZ, 0.82);
  addWalkwaySegment(walkWestX - 0.4, walkUtilBackZ, 8.8, walkUtilBackZ, 0.88);
  addWalkwaySegment(-8.2, walkUtilBackZ, -8.2, walkNorthZ, 0.82);
  addWalkwaySegment(0.0, walkUtilBackZ, 0.0, walkNorthZ, 0.82);
  addWalkwaySegment(8.4, walkUtilBackZ, 8.4, walkNorthZ, 0.82);
  addWalkwaySegment(-13.4, walkNorthZ, 13.4, walkNorthZ, 0.76);

  // =========================================================================
  // 1B. TUYẾN ỐNG THU GOM NƯỚC THẢI THỰC TẾ TỪ NHÀ MÁY -> CẦU ỐNG -> HỐ "VÀO"
  // =========================================================================
  const sewerSystem = new THREE.Group();
  group.add(sewerSystem);

  const rawAccentHex = levelId === 'L4_TEXTILE' ? 0x9333ea : 0x0ea5e9;
  const pipeBandMat = new THREE.MeshStandardMaterial({
    color: rawAccentHex,
    emissive: new THREE.Color(rawAccentHex),
    emissiveIntensity: 0.2,
    roughness: 0.32,
  });

  // 1) Trạm bơm thu gom cửa xả ngay sát chân Nhà máy phía Bắc (X = -15.65, Z = -15.4)
  const pumpStX = -15.65;
  const pumpStZ = -15.4;
  const sumpPit = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.82, 2.1), palette.concreteMid);
  sumpPit.position.set(pumpStX, 0.41, pumpStZ);
  sumpPit.castShadow = true;
  sumpPit.receiveShadow = true;
  sewerSystem.add(sumpPit);

  const sumpWater = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.1, 1.7),
    new THREE.MeshStandardMaterial({
      color: levelId === 'L4_TEXTILE' ? 0x581c87 : 0x4a3525,
      roughness: 0.28,
    })
  );
  sumpWater.position.set(pumpStX, 0.79, pumpStZ);
  sewerSystem.add(sumpWater);

  // Cụm 2 máy bơm ly tâm công nghiệp đặt trên nắp trạm bơm cửa xả nhà máy
  [-0.45, 0.45].forEach((pxOff) => {
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 12), palette.skyBlue);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(pumpStX + pxOff, 1.04, pumpStZ - 0.15);
    motor.castShadow = castPropShadow;
    sewerSystem.add(motor);
  });

  const factoryOutSignTex = createFlowArrowSignTexture('CỬA XẢ NHÀ MÁY ➤', '#0f172a', '#38bdf8');
  if (factoryOutSignTex) {
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.62, 0.08),
      [
        palette.metalDark,
        palette.metalDark,
        palette.metalDark,
        palette.metalDark,
        new THREE.MeshBasicMaterial({ map: factoryOutSignTex }),
        new THREE.MeshBasicMaterial({ map: factoryOutSignTex }),
      ]
    );
    signMesh.position.set(pumpStX, 1.88, pumpStZ + 0.85);
    sewerSystem.add(signMesh);
  }

  // 2) Tuyến ống thép thu gom DN450 chạy từ Nhà máy (Z = -18.8) qua Trạm bơm (Z = -15.4),
  //    dọc hành lang kỹ thuật ngoài hàng rào Tây (X = -15.65, cao độ Y = 1.12m),
  //    vươn lên Cầu ống vượt lối đi bộ tại Z = 0 (cao độ Y = 2.58m > tầm đầu người 1.75m!)
  //    rồi uốn góc vuông đổ thẳng xuống tâm hố thu "VÀO" (X = -12.76, Z = 0, Y = 0.62m)!
  const pR = 0.23;
  const pipeWaypoints = [
    [pumpStX, 1.12, -19.2], // Xuất phát trực tiếp từ thân Nhà máy phía sau
    [pumpStX, 1.12, pumpStZ], // Qua Trạm bơm thu gom cửa xả
    [pumpStX, 1.12, -1.15], // Chạy dọc theo mép ngoài hàng rào bên trái trên giá đỡ thép
    [pumpStX, 2.58, -1.15], // Nâng cao độ lên Cầu ống vượt lối đi nội bộ
    [pumpStX, 2.58, 0.0], // Uốn vào đúng tim trục Z = 0 của hố VÀO
    [-12.76, 2.58, 0.0], // Vượt ngang qua trên hàng rào & lối đi tuần tra (chiều cao thông thủy 2.35m)
    [-12.76, 0.58, 0.0], // Đổ thẳng từ trên xuống hố thu nước thải thô VÀO!
  ];

  for (let i = 0; i < pipeWaypoints.length - 1; i += 1) {
    addPipeSegment3D(
      sewerSystem,
      pipeWaypoints[i],
      pipeWaypoints[i + 1],
      pR,
      palette.sewerSteel,
      palette.metalLight,
      true
    );
  }

  // Khớp cút vuông (Elbows) + Vòng đai nhận diện màu dòng chảy tại các điểm uốn
  pipeWaypoints.forEach((pt, idx) => {
    if (idx === 0 || idx === pipeWaypoints.length - 1) return;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(pR * 1.18, 12, 10), palette.sewerSteel);
    elbow.position.set(pt[0], pt[1], pt[2]);
    elbow.castShadow = castPropShadow;
    sewerSystem.add(elbow);

    const collar = new THREE.Mesh(new THREE.SphereGeometry(pR * 1.22, 10, 8), pipeBandMat);
    collar.scale.set(0.6, 0.6, 0.6);
    collar.position.set(pt[0], pt[1], pt[2]);
    sewerSystem.add(collar);
  });

  // Van cổng tay quay đỏ trên nhánh đổ xuống hố VÀO
  const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 16), palette.redCar);
  valveWheel.position.set(-12.76, 1.52, 0.28);
  sewerSystem.add(valveWheel);

  // Giá đỡ ống chữ T dọc hành lang Tây + Khung cổng thép đỡ Cầu ống vượt lối đi tại Z = 0
  [-13.0, -10.2, -7.4, -4.6, -2.0].forEach((sz) => {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.05, 8), palette.metalDark);
    stanchion.position.set(pumpStX, 0.52, sz);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.22), palette.metalLight);
    saddle.position.set(pumpStX, 0.9, sz);
    sewerSystem.add(stanchion, saddle);
  });

  // 2 Trụ cổng thép chịu lực cho Cầu ống vượt lối đi (đặt hai bên lối đi X = -14.32 để không cản kỹ sư đi bộ!)
  [-15.65, -13.52].forEach((gx) => {
    [-0.45, 0.45].forEach((gz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.52, 0.12), palette.metalDark);
      leg.position.set(gx, 1.26, gz);
      sewerSystem.add(leg);
    });
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 1.06), palette.yellowMark);
    cross.position.set(gx, 2.34, 0);
    sewerSystem.add(cross);
  });

  // Biển mũi tên chỉ hướng chảy gắn dọc tuyến ống và trên đỉnh Cầu ống vào trạm
  const pipeFlowTex = createFlowArrowSignTexture('NƯỚC THẢI VÀO ➤', '#0369a1', '#7dd3fc');
  if (pipeFlowTex) {
    const flowSignMat = new THREE.MeshBasicMaterial({ map: pipeFlowTex, side: THREE.DoubleSide });
    const bridgeBanner = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.56), flowSignMat);
    bridgeBanner.position.set(-14.35, 3.05, 0.0);
    sewerSystem.add(bridgeBanner);

    [-9.2, -4.8].forEach((az) => {
      const sideArrow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.44), flowSignMat);
      sideArrow.position.set(pumpStX - 0.28, 1.52, az);
      sideArrow.rotation.y = -Math.PI / 2;
      sewerSystem.add(sideArrow);
    });
  }

  // =========================================================================
  // 2. HÀNG RÀO KIÊN CỐ, CỔNG CHÍNH "TRẠM XLNT", BARIE & CHỐT BẢO VỆ + BẢO VỆ
  // =========================================================================
  const postTransforms = [];
  const picketTransforms = [];

  const addFenceSpan = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.4) return;
    const ang = Math.atan2(z2 - z1, x2 - x1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;

    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.32, 0.16), palette.fenceWall);
    lowWall.position.set(midX, 0.16, midZ);
    lowWall.rotation.y = -ang;
    lowWall.castShadow = castPropShadow;
    lowWall.receiveShadow = true;
    group.add(lowWall);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(len + 0.02, 0.05, 0.18), palette.fenceTrim);
    trim.position.set(midX, 0.33, midZ);
    trim.rotation.y = -ang;
    group.add(trim);

    [0.52, 0.86].forEach((ry) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, 0.04), palette.fenceBar);
      rail.position.set(midX, ry, midZ);
      rail.rotation.y = -ang;
      group.add(rail);
    });

    const postSteps = Math.max(1, Math.round(len / 2.4));
    for (let i = 0; i <= postSteps; i += 1) {
      const t = i / postSteps;
      postTransforms.push({
        x: x1 + (x2 - x1) * t,
        y: 0.49,
        z: z1 + (z2 - z1) * t,
        ry: -ang,
      });
    }

    const picketCount = Math.floor(len / 0.36);
    for (let i = 1; i < picketCount; i += 1) {
      const t = i / picketCount;
      const nearPost = Math.abs(t * postSteps - Math.round(t * postSteps)) < 0.08;
      if (!nearPost) {
        picketTransforms.push({
          x: x1 + (x2 - x1) * t,
          y: 0.62,
          z: z1 + (z2 - z1) * t,
          ry: -ang,
        });
      }
    }
  };

  addFenceSpan(fenceWestX, fenceSouthZ, gateMinX, fenceSouthZ);
  addFenceSpan(gateMaxX, fenceSouthZ, fenceEastX, fenceSouthZ);
  addFenceSpan(fenceWestX, fenceNorthZ, fenceEastX, fenceNorthZ);
  addFenceSpan(fenceWestX, fenceNorthZ, fenceWestX, -1.35);
  addFenceSpan(fenceWestX, 1.35, fenceWestX, fenceSouthZ);
  addFenceSpan(fenceEastX, fenceNorthZ, fenceEastX, -1.65);
  addFenceSpan(fenceEastX, 1.65, fenceEastX, fenceSouthZ);

  const fencePostInst = buildInstanced(
    new THREE.BoxGeometry(0.24, 0.98, 0.24),
    palette.concreteLight,
    postTransforms,
    { castShadow: castPropShadow }
  );
  const fencePicketInst = buildInstanced(
    new THREE.BoxGeometry(0.032, 0.56, 0.032),
    palette.fenceBar,
    picketTransforms
  );
  if (fencePostInst) group.add(fencePostInst);
  if (fencePicketInst) group.add(fencePicketInst);

  // Cổng chính + Cổng chào 3D trang trọng (v10.1):
  // Đặt biển hiệu nằm HẲN PHÍA TRÊN đỉnh 2 trụ cổng (mép dưới biển y=3.74m > đỉnh nắp trụ y=3.43m, chênh 0.31m >= 0.25m)
  // bảo đảm 100% dòng chữ & 2 logo lộ rõ hoàn toàn ở cả 2 mặt trước-sau, KHÔNG BAO GIỜ bị trụ cổng cắt đè!
  const gateGroup = new THREE.Group();
  group.add(gateGroup);

  const pillarH = 3.3;
  const capTopY = pillarH + 0.13; // 3.43m
  [gateMinX, gateMaxX].forEach((gx) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, pillarH, 0.62), palette.concreteLight);
    pillar.position.set(gx, pillarH * 0.5, fenceSouthZ);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    gateGroup.add(pillar);

    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.15, 0.66), palette.fenceTrim);
    trimBand.position.set(gx, 2.62, fenceSouthZ);
    gateGroup.add(trimBand);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.74), palette.fenceTrim);
    cap.position.set(gx, pillarH + 0.06, fenceSouthZ); // đỉnh nắp = 3.43m
    gateGroup.add(cap);

    // 2 chân cột thép ngắn nối từ nắp trụ lên đỡ đáy bảng hiệu (nằm hẳn dưới bảng hiệu)
    const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.2), palette.fenceTrim);
    stanchion.position.set(gx, capTopY + 0.19, fenceSouthZ);
    gateGroup.add(stanchion);
  });

  // Dầm cổng chào bắc ngang trên nắp 2 trụ (nằm trọn phía dưới biển hiệu)
  const gateSpanW = gateMaxX - gateMinX + 0.74;
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(gateSpanW, 0.18, 0.42), palette.fenceTrim);
  archBeam.position.set(gateCenterX, capTopY + 0.09, fenceSouthZ);
  archBeam.castShadow = castPropShadow;
  gateGroup.add(archBeam);

  const gateSignTex = createMainGateSignTexture({
    title: 'TRẠM XỬ LÝ NƯỚC THẢI',
    subText: 'Sinh viên Khoa Môi trường - Đại học Khoa học Tự nhiên',
    leftLogoUrls: ['/logos/logo-hcmus.png'],
    rightLogoUrls: ['/logos/logo-env.png', '/logos/logo-env.jpg'],
  });
  if (gateSignTex) {
    const signFaceMat = new THREE.MeshBasicMaterial({ map: gateSignTex });
    // Biển hiệu chính tỷ lệ chuẩn 2048×480 (7.36m × 1.72m), đặt đáy tại y = 3.74m (cao hơn đỉnh nắp trụ 0.31m!)
    const signW = 7.36;
    const signH = 1.72;
    const signBottomY = capTopY + 0.31; // 3.74m
    const signCenterY = signBottomY + signH * 0.5; // 4.60m
    const mainArchSign = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.2), [
      palette.fenceTrim,
      palette.fenceTrim,
      palette.fenceTrim,
      palette.fenceTrim,
      signFaceMat,
      signFaceMat,
    ]);
    mainArchSign.position.set(gateCenterX, signCenterY, fenceSouthZ);
    mainArchSign.castShadow = castPropShadow;
    gateGroup.add(mainArchSign);

    // Thanh viền đỉnh trang trí + 2 quả cầu đèn đặt hẳn trên đỉnh biển (không chạm mặt chữ)
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.24, 0.09, 0.28), palette.fenceTrim);
    cornice.position.set(gateCenterX, signBottomY + signH + 0.045, fenceSouthZ);
    gateGroup.add(cornice);

    [gateMinX, gateMaxX].forEach((gx) => {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), palette.lampGlow);
      globe.position.set(gx, signBottomY + signH + 0.23, fenceSouthZ);
      gateGroup.add(globe);
    });

    // Biển phụ bên cạnh chốt bảo vệ ở tầm mắt (tỷ lệ chuẩn 2048×480, đẩy hẳn ra phía trước hàng rào)
    const sideSignBox = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.66, 0.1), [
      palette.concreteLight,
      palette.concreteLight,
      palette.concreteLight,
      palette.concreteLight,
      signFaceMat,
      signFaceMat,
    ]);
    sideSignBox.position.set(gateMaxX + 1.56, 1.42, fenceSouthZ + 0.16);
    sideSignBox.castShadow = castPropShadow;
    gateGroup.add(sideSignBox);
  }

  [10.05, 10.62].forEach((bz) => {
    const bump = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.055, 0.22), palette.yellowMark);
    bump.position.set(gateCenterX, 0.04, bz);
    gateGroup.add(bump);
  });

  const barrierBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.95, 0.36), palette.chemAmber);
  barrierBase.position.set(gateMaxX - 0.38, 0.475, fenceSouthZ - 0.08);
  barrierBase.castShadow = castPropShadow;
  gateGroup.add(barrierBase);

  const stripeTex = createRedWhiteStripeTexture();
  if (stripeTex) stripeTex.repeat.set(5, 1);
  const barrierArmMat = new THREE.MeshStandardMaterial({
    map: stripeTex || null,
    color: 0xffffff,
    roughness: 0.4,
  });
  const barrierPivot = new THREE.Group();
  barrierPivot.position.set(gateMaxX - 0.38, 0.84, fenceSouthZ - 0.08);
  const armLen = 3.65;
  const barrierArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, armLen, 10), barrierArmMat);
  barrierArm.rotation.z = Math.PI / 2;
  barrierArm.position.x = -armLen * 0.5;
  barrierArm.castShadow = castPropShadow;
  barrierPivot.add(barrierArm);
  gateGroup.add(barrierPivot);

  // Chốt Bảo vệ & Nhân viên Bảo vệ
  const boothX = gateMaxX + 1.22;
  const boothZ = fenceSouthZ - 0.98;
  const booth = new THREE.Group();
  booth.position.set(boothX, 0, boothZ);
  group.add(booth);

  const boothBase = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.48), palette.concreteDark);
  boothBase.position.y = 0.07;
  booth.add(boothBase);

  const boothLower = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.82, 1.32), palette.concreteLight);
  boothLower.position.y = 0.55;
  boothLower.castShadow = true;
  boothLower.receiveShadow = true;
  booth.add(boothLower);

  const boothDesk = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.48), palette.woodLight);
  boothDesk.position.set(0, 0.78, 0.22);
  booth.add(boothDesk);

  const boothMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.05), palette.glassDark);
  boothMonitor.position.set(0.12, 0.94, 0.22);
  booth.add(boothMonitor);

  const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 1.26), palette.glassClear);
  boothGlass.position.y = 1.38;
  booth.add(boothGlass);

  [-0.66, 0.66].forEach((cx) => {
    [-0.61, 0.61].forEach((cz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), palette.fenceBar);
      post.position.set(cx, 1.38, cz);
      booth.add(post);
    });
  });
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 1.68), palette.skyBlue);
  boothRoof.position.y = 1.88;
  boothRoof.castShadow = true;
  booth.add(boothRoof);
  const boothRoofCap = new THREE.Mesh(new THREE.ConeGeometry(1.08, 0.34, 4), palette.skyBlue);
  boothRoofCap.position.y = 2.12;
  boothRoofCap.rotation.y = Math.PI / 4;
  booth.add(boothRoofCap);

  const securityGuard = createPersonFigure({
    role: 'guard',
    vestMat: palette.guardShirt,
    hatMat: palette.guardNavy,
    pantsMat: palette.guardNavy,
    skinMat: palette.skin,
    castShadow: castPropShadow,
  });
  securityGuard.group.position.set(gateMaxX + 0.18, 0.02, fenceSouthZ - 0.52);
  securityGuard.group.rotation.y = -0.25;
  group.add(securityGuard.group);

  // =========================================================================
  // 3. XE CỘ CHẠY QUA LẠI 2 CHIỀU TRÊN ĐƯỜNG NHỰA & QUA CẦU BÊ TÔNG (5 XE)
  // =========================================================================
  const vehicles = [];
  const vehicleSpecs = [
    { kind: 'chem_truck', laneZ: roadCenterZ + 0.92, dir: 1, startX: -32, speed: 5.2 },
    { kind: 'pickup', laneZ: roadCenterZ + 0.92, dir: 1, startX: -6, speed: 6.4 },
    { kind: 'sedan', laneZ: roadCenterZ + 0.92, dir: 1, startX: 20, speed: 7.1 },
    { kind: 'sludge_tanker', laneZ: roadCenterZ - 0.92, dir: -1, startX: 30, speed: 4.9 },
    { kind: 'pickup', laneZ: roadCenterZ - 0.92, dir: -1, startX: -8, speed: 6.1 },
  ];
  vehicleSpecs.forEach((vs) => {
    const built = createVehicleModel(vs.kind, palette, castPropShadow);
    built.group.position.set(vs.startX, 0.05, vs.laneZ);
    built.group.rotation.y = vs.dir > 0 ? 0 : Math.PI;
    group.add(built.group);
    vehicles.push({
      ...vs,
      x: vs.startX,
      group: built.group,
      wheels: built.wheels,
    });
  });

  // =========================================================================
  // 4. 5 CÔNG NHÂN & KỸ SƯ ĐI TUẦN TRA VÒNG QUANH TRẠM + DỪNG KIỂM TRA BỂ
  // =========================================================================
  const perimeterLoop = [
    { x: -12.5, z: walkSouthZ, pause: true, lookAt: [-8, 0] },
    { x: 2.5, z: walkSouthZ, pause: true, lookAt: [2.5, 2] },
    { x: walkEastX, z: walkSouthZ, pause: false },
    { x: walkEastX, z: 3.2, pause: true, lookAt: [8, 3.2] },
    { x: walkEastX, z: walkNorthZ, pause: false },
    { x: 4.4, z: walkNorthZ, pause: true, lookAt: [4.4, -4] },
    { x: -4.4, z: walkNorthZ, pause: true, lookAt: [-4.4, -4] },
    { x: walkWestX, z: walkNorthZ, pause: false },
    { x: walkWestX, z: -2.2, pause: true, lookAt: [-8, -2.2] },
    { x: walkWestX, z: walkSouthZ, pause: false },
  ];

  const utilityLoop = [
    { x: -8.2, z: walkUtilBackZ, pause: false },
    { x: -4.4, z: walkUtilBackZ, pause: true, lookAt: [-4.4, -10.5] },
    { x: 0.0, z: walkUtilBackZ, pause: false },
    { x: 4.4, z: walkUtilBackZ, pause: true, lookAt: [4.4, -10.5] },
    { x: 8.4, z: walkUtilBackZ, pause: false },
    { x: 8.4, z: walkNorthZ, pause: true, lookAt: [6.0, -5.0] },
    { x: 0.0, z: walkNorthZ, pause: true, lookAt: [0.0, -4.0] },
    { x: -8.2, z: walkNorthZ, pause: false },
  ];

  const workers = [];
  const workerConfigs = [
    { route: perimeterLoop, startIdx: 0, speed: 1.55, vest: palette.vestLime, hat: palette.hatYellow },
    { route: perimeterLoop, startIdx: 3, speed: 1.45, vest: palette.vestOrange, hat: palette.hatWhite },
    { route: perimeterLoop, startIdx: 7, speed: 1.62, vest: palette.vestLime, hat: palette.hatWhite },
    { route: utilityLoop, startIdx: 1, speed: 1.4, vest: palette.vestOrange, hat: palette.hatYellow },
    { route: utilityLoop, startIdx: 5, speed: 1.5, vest: palette.vestLime, hat: palette.hatYellow },
  ];

  workerConfigs.forEach((wc, idx) => {
    const fig = createPersonFigure({
      role: 'worker',
      vestMat: wc.vest,
      hatMat: wc.hat,
      pantsMat: palette.guardNavy,
      skinMat: palette.skin,
      clipboardMat: palette.woodLight,
      castShadow: castPropShadow,
    });
    const pt0 = wc.route[wc.startIdx % wc.route.length];
    const nextIdx = (wc.startIdx + 1) % wc.route.length;
    fig.group.position.set(pt0.x, 0.02, pt0.z);
    group.add(fig.group);
    workers.push({
      fig,
      route: wc.route,
      segIdx: wc.startIdx % wc.route.length,
      nextIdx,
      progress: 0.2 * idx,
      speed: wc.speed,
      pauseTimer: 0,
      lookTarget: null,
      phaseOffset: idx * 1.7,
    });
  });

  // =========================================================================
  // 5. TỔ HỢP NHÀ MÁY / ĐÔ THỊ QUY MÔ LỚN GẤP 2.5 LẦN (SÂN BÃI 46×24M, 6 MÀN)
  // =========================================================================
  const animContext = {
    boats: [],
    spinningFans: [],
    smokeStacks: [],
    smokePuffs: [],
    smokeRoot: new THREE.Group(),
  };
  group.add(animContext.smokeRoot);

  const backdropGroup = new THREE.Group();
  group.add(backdropGroup);

  // Nền sân bãi bê tông quy mô lớn (46.2m × 23.6m: X từ -32.4 đến +13.8, Z từ -13.4 đến -37.0)
  // xóa bỏ hoàn toàn cảm giác nhà máy nhỏ lọt thỏm giữa bãi cỏ trống!
  const campusSlab = new THREE.Mesh(new THREE.BoxGeometry(46.2, 0.07, 23.6), palette.concreteYard);
  campusSlab.position.set(-9.3, 0.004, -25.2);
  campusSlab.receiveShadow = true;
  backdropGroup.add(campusSlab);

  // Viền bó vỉa bê tông bao quanh khu tổ hợp nhà máy + đường nội bộ sân bãi
  const campusRoadStrip = new THREE.Mesh(new THREE.BoxGeometry(43.5, 0.03, 3.2), palette.asphalt);
  campusRoadStrip.position.set(-8.6, 0.032, -15.6);
  campusRoadStrip.receiveShadow = true;
  backdropGroup.add(campusRoadStrip);

  // Helper đặt xe tải / xe con đậu trong bãi hậu cần nhà máy
  const addParkedVehicle = (kind, x, z, rotY) => {
    const v = createVehicleModel(kind, palette, castPropShadow);
    v.group.position.set(x, 0.06, z);
    v.group.rotation.y = rotY;
    backdropGroup.add(v.group);
    return v;
  };

  if (levelId === 'L1_DOMESTIC') {
    // --- MÀN 1: ĐẠI ĐÔ THỊ CHUNG CƯ VEN SÔNG (4 TÒA THÁP CAO TẦNG + TRUNG TÂM THƯƠNG MẠI + QUẢNG TRƯỜNG) ---
    const aptTex = createModernBuildingWindowTexture({
      wallHex: '#f8fafc',
      slabHex: '#cbd5e1',
      glassA: '#0ea5e9',
      glassB: '#bae6fd',
      rows: 13,
      cols: 6,
    });
    const facadeMat = new THREE.MeshStandardMaterial({
      map: aptTex || null,
      color: 0xffffff,
      roughness: 0.44,
    });

    // Khối đế Trung tâm Thương mại & Siêu thị Khu đô thị bên trái (X = -25.2, Z = -21.5)
    const mallW = 10.6;
    const mallH = 7.2;
    const mallD = 9.2;
    const mall = new THREE.Mesh(new THREE.BoxGeometry(mallW, mallH, mallD), facadeMat);
    mall.position.set(-25.2, mallH * 0.5, -21.5);
    mall.castShadow = true;
    mall.receiveShadow = true;
    backdropGroup.add(mall);

    const mallRoof = new THREE.Mesh(new THREE.BoxGeometry(mallW + 0.5, 0.36, mallD + 0.5), palette.skyBlue);
    mallRoof.position.set(-25.2, mallH + 0.18, -21.5);
    backdropGroup.add(mallRoof);

    const mallSignTex = createBannerSignTexture('KHU ĐÔ THỊ VEN SÔNG', 'TRUNG TÂM DỊCH VỤ & CƯ DÂN', '#0284c7', '#bae6fd');
    if (mallSignTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(7.6, 1.75),
        new THREE.MeshBasicMaterial({ map: mallSignTex })
      );
      sign.position.set(-25.2, mallH + 1.15, -21.5 + mallD * 0.5 + 0.05);
      backdropGroup.add(sign);
    }

    // 4 Tòa tháp chung cư cao tầng đồ sộ xếp lớp tạo skyline đô thị hiện đại
    const towers = [
      { x: -12.6, z: -21.6, w: 8.6, h: 20.5, d: 7.0, accent: 0x0284c7 },
      { x: -1.6, z: -23.4, w: 9.8, h: 24.8, d: 7.6, accent: 0x0ea5e9 },
      { x: 8.6, z: -21.2, w: 8.2, h: 19.2, d: 6.8, accent: 0x06b6d4 },
      { x: -18.5, z: -31.2, w: 9.4, h: 22.0, d: 6.8, accent: 0x0284c7 },
      { x: 3.4, z: -31.8, w: 10.2, h: 21.5, d: 6.8, accent: 0x0d9488 },
    ];

    const balconyTransforms = [];
    const balconyRailTransforms = [];

    towers.forEach((tw) => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(tw.w, tw.h, tw.d), facadeMat);
      body.position.set(tw.x, tw.h * 0.5, tw.z);
      body.castShadow = true;
      body.receiveShadow = true;
      backdropGroup.add(body);

      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(tw.w * 0.52, 0.2, 1.65),
        new THREE.MeshStandardMaterial({ color: tw.accent, roughness: 0.35 })
      );
      canopy.position.set(tw.x, 2.35, tw.z + tw.d * 0.5 + 0.78);
      canopy.castShadow = castPropShadow;
      backdropGroup.add(canopy);

      const lobbyGlass = new THREE.Mesh(
        new THREE.BoxGeometry(tw.w * 0.48, 2.25, 0.14),
        palette.glassClear
      );
      lobbyGlass.position.set(tw.x, 1.15, tw.z + tw.d * 0.5 + 0.06);
      backdropGroup.add(lobbyGlass);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(tw.w + 0.45, 0.5, tw.d + 0.45), palette.concreteMid);
      crown.position.set(tw.x, tw.h + 0.25, tw.z);
      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(tw.w * 0.55, 1.75, tw.d * 0.55), palette.concreteLight);
      penthouse.position.set(tw.x, tw.h + 1.35, tw.z);
      backdropGroup.add(crown, penthouse);

      const floors = Math.floor((tw.h - 3.2) / 1.85);
      for (let f = 1; f <= floors; f += 1) {
        const by = 1.8 + f * 1.82;
        [-tw.w * 0.27, tw.w * 0.27].forEach((bxOff) => {
          balconyTransforms.push({
            x: tw.x + bxOff,
            y: by,
            z: tw.z + tw.d * 0.5 + 0.34,
            sx: tw.w * 0.34,
            sy: 0.14,
            sz: 0.68,
          });
          balconyRailTransforms.push({
            x: tw.x + bxOff,
            y: by + 0.3,
            z: tw.z + tw.d * 0.5 + 0.64,
            sx: tw.w * 0.34,
            sy: 0.44,
            sz: 0.06,
          });
        });
      }
    });

    const balInst = buildInstanced(new THREE.BoxGeometry(1, 1, 1), palette.concreteLight, balconyTransforms, {
      castShadow: castPropShadow,
    });
    const railInst = buildInstanced(new THREE.BoxGeometry(1, 1, 1), palette.glassClear, balconyRailTransforms);
    if (balInst) backdropGroup.add(balInst, railInst);

    // Đài phun nước tiểu cảnh sân chung cư + xe cư dân đậu
    const fountainRim = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.0, 0.36, 20), palette.concreteLight);
    fountainRim.position.set(-5.8, 0.22, -16.8);
    const fountainWater = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.38, 20), palette.skyBlue);
    fountainWater.position.set(-5.8, 0.25, -16.8);
    backdropGroup.add(fountainRim, fountainWater);

    addParkedVehicle('sedan', -22.5, -15.6, 0);
    addParkedVehicle('pickup', 3.5, -15.6, Math.PI);

    // Công viên ghế đá & 2 thuyền du lịch ven sông
    const parkWalk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 15.5), palette.concreteLight);
    parkWalk.position.set(14.35, 0.01, -4.5);
    backdropGroup.add(parkWalk);
    [-9.5, -6.5, -3.5, 4.2, 7.2].forEach((bz) => {
      const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 1.15), palette.concreteMid);
      benchSeat.position.set(14.2, 0.34, bz);
      const benchBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 1.15), palette.concreteLight);
      benchBack.position.set(14.04, 0.52, bz);
      backdropGroup.add(benchSeat, benchBack);
    });

    [
      { x: 20.5, z: -4.8, phase: 0 },
      { x: 26.8, z: 3.2, phase: 1.9 },
    ].forEach((bt) => {
      const boat = new THREE.Group();
      boat.position.set(bt.x, -0.44, bt.z);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.44, 3.2), palette.white);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 3.24), palette.skyBlue);
      trim.position.y = 0.12;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 1.35), palette.glassClear);
      cabin.position.set(0, 0.48, -0.15);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 1.5), palette.white);
      roof.position.set(0, 0.78, -0.15);
      boat.add(hull, trim, cabin, roof);
      backdropGroup.add(boat);
      animContext.boats.push({ mesh: boat, baseY: -0.44, phase: bt.phase });
    });
  } else if (levelId === 'L2_FOOD') {
    // --- MÀN 2: TỔ HỢP NHÀ MÁY CHẾ BIẾN THỰC PHẨM QUY MÔ LỚN (GẤP 2.5 LẦN) ---
    // 1) Đại xưởng chế biến chính mái vòm đôi (24.6m × 7.6m × 11.6m)
    const hallW = 24.6;
    const hallH = 7.6;
    const hallD = 11.6;
    const hallX = -5.4;
    const hallZ = -23.6;
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallD), palette.concreteLight);
    hallBody.position.set(hallX, hallH * 0.5, hallZ);
    hallBody.castShadow = true;
    hallBody.receiveShadow = true;
    backdropGroup.add(hallBody);

    const archGeo = new THREE.CylinderGeometry(
      hallD * 0.52,
      hallD * 0.52,
      hallW + 0.6,
      24,
      1,
      false,
      -Math.PI * 0.5,
      Math.PI
    );
    archGeo.rotateZ(Math.PI / 2);
    const archRoof = new THREE.Mesh(archGeo, palette.chemAmber);
    archRoof.position.set(hallX, hallH, hallZ);
    archRoof.scale.set(1, 0.44, 1);
    archRoof.castShadow = true;
    backdropGroup.add(archRoof);

    // 2) Kho nguyên liệu & Bao bì bên trái (-24.8, -23.2) + Khu đóng gói hậu cần phía sau (Z = -33.0)
    const westWh = new THREE.Mesh(new THREE.BoxGeometry(11.6, 6.6, 10.4), palette.white);
    westWh.position.set(-24.8, 3.3, -23.2);
    westWh.castShadow = true;
    const westWhRoof = new THREE.Mesh(new THREE.BoxGeometry(12.1, 0.36, 10.9), palette.orange);
    westWhRoof.position.set(-24.8, 6.78, -23.2);
    backdropGroup.add(westWh, westWhRoof);

    const rearHall = new THREE.Mesh(new THREE.BoxGeometry(28.0, 6.8, 5.8), palette.concreteMid);
    rearHall.position.set(-10.5, 3.4, -33.2);
    rearHall.castShadow = true;
    const rearRoof = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.35, 6.2), palette.chemAmber);
    rearRoof.position.set(-10.5, 6.95, -33.2);
    backdropGroup.add(rearHall, rearRoof);

    // 5 Cửa cuốn xuất hàng công nghiệp + Mái che dock dài 21m
    [-8.0, -4.0, 0, 4.0, 8.0].forEach((dx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.2, 0.16), palette.concreteMid);
      door.position.set(hallX + dx, 1.6, hallZ + hallD * 0.5 + 0.05);
      backdropGroup.add(door);
      for (let s = 0; s < 7; s += 1) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.07, 0.2), palette.concreteDark);
        slat.position.set(hallX + dx, 0.42 + s * 0.44, hallZ + hallD * 0.5 + 0.06);
        backdropGroup.add(slat);
      }
    });
    const dockCanopy = new THREE.Mesh(new THREE.BoxGeometry(21.5, 0.22, 2.4), palette.orange);
    dockCanopy.position.set(hallX, 3.65, hallZ + hallD * 0.5 + 1.15);
    backdropGroup.add(dockCanopy);

    // Biển tên nhà máy cỡ lớn sắc nét trên mặt đứng chính
    const signTex = createBannerSignTexture(
      'NHÀ MÁY CHẾ BIẾN THỰC PHẨM',
      'KHU SẢN XUẤT & ĐÓNG GÓI XUẤT KHẨU',
      '#c2410c',
      '#fed7aa'
    );
    if (signTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(10.4, 2.2),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(hallX, hallH + 0.95, hallZ + hallD * 0.5 + 0.16);
      backdropGroup.add(sign);
    }

    // 2 Xe tải đông lạnh (1 xe đang lùi cửa dock bốc hàng, 1 xe đậu chờ ở bãi xe tải)
    [-4.0, 4.0].forEach((dx, idx) => {
      const reefer = addParkedVehicle(
        'chem_truck',
        idx === 0 ? hallX + dx : -23.5,
        idx === 0 ? hallZ + hallD * 0.5 + 2.45 : -15.6,
        idx === 0 ? Math.PI * 0.5 : 0
      );
      const chiller = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.72), palette.skyBlue);
      chiller.position.set(0.7, 1.42, 0);
      reefer.group.add(chiller);
    });

    // Cụm 6 bồn chứa nguyên liệu sữa / siro Inox khổng lồ bên phải xưởng (2 hàng × 3 bồn)
    const tankPad = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 11.4), palette.concreteMid);
    tankPad.position.set(10.2, 0.11, -22.8);
    backdropGroup.add(tankPad);

    [8.6, 11.6].forEach((tx) => {
      [-18.8, -22.8, -26.8].forEach((tz) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.28, 6.8, 18), palette.inoxShiny);
        tank.position.set(tx, 3.5, tz);
        tank.castShadow = true;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          palette.inoxShiny
        );
        dome.position.set(tx, 6.9, tz);
        backdropGroup.add(tank, dome);
      });
    });
  } else if (levelId === 'L3_SEAFOOD') {
    // --- MÀN 3: TỔ HỢP NHÀ MÁY THỦY SẢN ĐÔNG LẠNH XUẤT KHẨU (GẤP 2.5 LẦN) ---
    // Xưởng cấp đông IQF trung tâm (25.5m × 8.2m × 11.8m)
    const coldW = 25.5;
    const coldH = 8.2;
    const coldD = 11.8;
    const coldX = -4.6;
    const coldZ = -23.6;
    const coldHall = new THREE.Mesh(new THREE.BoxGeometry(coldW, coldH, coldD), palette.white);
    coldHall.position.set(coldX, coldH * 0.5, coldZ);
    coldHall.castShadow = true;
    coldHall.receiveShadow = true;
    backdropGroup.add(coldHall);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(coldW + 0.6, 0.42, coldD + 0.6), palette.teal);
    roof.position.set(coldX, coldH + 0.21, coldZ);
    const stripeBand = new THREE.Mesh(new THREE.BoxGeometry(coldW + 0.15, 0.78, coldD + 0.15), palette.skyBlue);
    stripeBand.position.set(coldX, coldH - 1.45, coldZ);
    backdropGroup.add(roof, stripeBand);

    // Kho lạnh bảo quản xuất khẩu bên trái (-24.6, -23.2) + Xưởng sơ chế phía sau (Z = -33.2)
    const westCold = new THREE.Mesh(new THREE.BoxGeometry(11.6, 7.0, 10.6), palette.concreteLight);
    westCold.position.set(-24.6, 3.5, -23.2);
    westCold.castShadow = true;
    const westColdRoof = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.36, 11.0), palette.skyBlue);
    westColdRoof.position.set(-24.6, 7.18, -23.2);
    backdropGroup.add(westCold, westColdRoof);

    const rearCold = new THREE.Mesh(new THREE.BoxGeometry(27.0, 6.8, 5.6), palette.white);
    rearCold.position.set(-9.5, 3.4, -33.2);
    rearCold.castShadow = true;
    backdropGroup.add(rearCold);

    const signTex = createBannerSignTexture(
      'TỔ HỢP THỦY SẢN XUẤT KHẨU',
      'CHẾ BIẾN & KHO LẠNH CẤP ĐÔNG IQF',
      '#0f766e',
      '#99f6e4'
    );
    if (signTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(10.8, 2.25),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(coldX, 6.1, coldZ + coldD * 0.5 + 0.12);
      backdropGroup.add(sign);
    }

    // Dàn 6 quạt dàn nóng làm mát kho lạnh cỡ lớn quay tít trên mặt tường trước
    [-13.2, -9.8, -6.4, -1.2, 2.2, 5.6].forEach((fx) => {
      const fz = coldZ + coldD * 0.5 + 0.26;
      const boxUnit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 0.55), palette.concreteMid);
      boxUnit.position.set(fx, 3.1, fz);
      boxUnit.castShadow = castPropShadow;
      backdropGroup.add(boxUnit);

      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.14, 16), palette.metalDark);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(fx, 3.1, fz + 0.3);
      backdropGroup.add(shroud);

      const fanRotor = new THREE.Group();
      fanRotor.position.set(fx, 3.1, fz + 0.38);
      for (let b = 0; b < 4; b += 1) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.18, 0.04), palette.metalLight);
        blade.rotation.z = (b * Math.PI) / 2;
        fanRotor.add(blade);
      }
      backdropGroup.add(fanRotor);
      animContext.spinningFans.push(fanRotor);
    });

    // Cụm 2 Tháp sản xuất đá vảy Inox cao 9.6m bên phải kho lạnh
    [-20.4, -26.2].forEach((iz) => {
      const iceTower = new THREE.Mesh(new THREE.BoxGeometry(3.8, 9.6, 3.8), palette.inoxShiny);
      iceTower.position.set(10.8, 4.8, iz);
      iceTower.castShadow = true;
      backdropGroup.add(iceTower);
    });

    addParkedVehicle('chem_truck', -21.5, -15.6, 0);
    addParkedVehicle('pickup', 4.5, -15.6, Math.PI);

    // Cầu cảng gỗ tiếp nhận cá tươi mở rộng bên bờ sông phía Đông + 2 tàu cá neo bờ
    const pier = new THREE.Group();
    pier.position.set(16.6, -0.08, -6.2);
    backdropGroup.add(pier);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 3.4), palette.woodLight);
    deck.castShadow = castPropShadow;
    deck.receiveShadow = true;
    pier.add(deck);

    [-2.2, 0, 2.2].forEach((px) => {
      [-1.35, 1.35].forEach((pz) => {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.35, 8), palette.wood);
        pile.position.set(px, -0.38, pz);
        pier.add(pile);
      });
    });
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.5, 0.65), palette.skyBlue);
    crate1.position.set(1.4, 0.34, -0.65);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.6), palette.chemAmber);
    crate2.position.set(1.5, 0.32, 0.45);
    pier.add(crate1, crate2);

    [
      { x: 20.4, z: -6.0, phase: 1.1 },
      { x: 24.2, z: -12.5, phase: 2.6 },
    ].forEach((fb) => {
      const fishBoat = new THREE.Group();
      fishBoat.position.set(fb.x, -0.42, fb.z);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.48, 3.9), palette.wood);
      const prow = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.2, 4), palette.wood);
      prow.rotation.x = Math.PI / 2;
      prow.rotation.z = Math.PI / 4;
      prow.position.set(0, 0.04, 2.38);
      const wheelHouse = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.82, 1.25), palette.white);
      wheelHouse.position.set(0, 0.6, -0.45);
      const roofB = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 1.38), palette.teal);
      roofB.position.set(0, 1.04, -0.45);
      fishBoat.add(hull, prow, wheelHouse, roofB);
      backdropGroup.add(fishBoat);
      animContext.boats.push({ mesh: fishBoat, baseY: -0.42, phase: fb.phase });
    });
  } else if (levelId === 'L4_TEXTILE') {
    // --- MÀN 4: KHU LIÊN HỢP DỆT NHUỘM MÁI RĂNG CƯA KHỔNG LỒ (7 NHỊP MÁI + 2 ỐNG KHÓI CAO + 8 BỒN NHUỘM) ---
    const millX = -8.4;
    const millZ = -23.8;
    const bayW = 4.2;
    const bayCount = 7;
    const totalW = bayW * bayCount; // 29.4m!
    const baseH = 6.8;
    const millD = 12.2;

    const millBase = new THREE.Mesh(new THREE.BoxGeometry(totalW, baseH, millD), palette.concreteLight);
    millBase.position.set(millX, baseH * 0.5, millZ);
    millBase.castShadow = true;
    millBase.receiveShadow = true;
    backdropGroup.add(millBase);

    const toothShape = new THREE.Shape();
    toothShape.moveTo(0, 0);
    toothShape.lineTo(bayW, 0);
    toothShape.lineTo(0.4, 2.35);
    toothShape.closePath();
    const toothGeo = new THREE.ExtrudeGeometry(toothShape, { depth: millD, bevelEnabled: false });

    for (let i = 0; i < bayCount; i += 1) {
      const bx0 = millX - totalW * 0.5 + i * bayW;
      const tooth = new THREE.Mesh(toothGeo, palette.violetRoof);
      tooth.position.set(bx0, baseH, millZ - millD * 0.5);
      tooth.castShadow = true;
      backdropGroup.add(tooth);

      const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, millD - 0.4), palette.glassClear);
      skylight.position.set(bx0 + 0.22, baseH + 1.08, millZ);
      backdropGroup.add(skylight);
    }

    // Xưởng kéo sợi & Kho vải hoàn tất phía sau (Z = -33.4) + Nhà lò hơi bên trái (-27.2, -23.5)
    const spinHall = new THREE.Mesh(new THREE.BoxGeometry(30.0, 6.6, 5.6), palette.white);
    spinHall.position.set(-8.5, 3.3, -33.4);
    spinHall.castShadow = true;
    const boilerHouse = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.6, 8.8), palette.concreteMid);
    boilerHouse.position.set(-27.2, 3.8, -23.5);
    boilerHouse.castShadow = true;
    backdropGroup.add(spinHall, boilerHouse);

    const signTex = createBannerSignTexture(
      'KHU LIÊN HỢP DỆT NHUỘM',
      'XƯỞNG DỆT • NHUỘM MÀU • HOÀN TẤT VẢI',
      '#5b21b6',
      '#ddd6fe'
    );
    if (signTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(11.0, 2.25),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(millX, 4.8, millZ + millD * 0.5 + 0.12);
      backdropGroup.add(sign);
    }

    // 2 Ống khói lò hơi cao vút (17.6m & 15.4m) nhả làn khói trắng bay lên trời
    [
      { x: -27.2, z: -29.2, h: 17.6 },
      { x: 5.4, z: -30.2, h: 15.4 },
    ].forEach((st) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.96, st.h, 16), palette.brickWarm);
      stack.position.set(st.x, st.h * 0.5, st.z);
      stack.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.63, 0.65, 16), palette.white);
      band1.position.set(st.x, st.h - 1.3, st.z);
      const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.69, 0.65, 16), palette.violetRoof);
      band2.position.set(st.x, st.h - 2.7, st.z);
      backdropGroup.add(stack, band1, band2);
      animContext.smokeStacks.push({ x: st.x, y: st.h + 0.2, z: st.z, timer: Math.random() * 0.6 });
    });

    // Khu bồn chứa dung dịch nhuộm & nước mềm công nghiệp (8 bồn lớn xếp 2 hàng bên phải)
    const bundPad = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.26, 12.2), palette.concreteMid);
    bundPad.position.set(9.8, 0.13, -23.2);
    backdropGroup.add(bundPad);

    const dyeColors = [0x7c3aed, 0xdb2777, 0x0284c7, 0xf1f5f9];
    [8.2, 11.4].forEach((tx, rIdx) => {
      dyeColors.forEach((hex, cIdx) => {
        const tz = -18.4 - cIdx * 3.1;
        const tMat =
          rIdx === 1
            ? palette.inoxShiny
            : new THREE.MeshStandardMaterial({ color: hex, roughness: 0.32, metalness: 0.28 });
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 5.4, 16), tMat);
        cyl.position.set(tx, 2.8, tz);
        cyl.castShadow = castPropShadow;
        backdropGroup.add(cyl);
      });
    });

    addParkedVehicle('chem_truck', -18.5, -15.6, 0);
  } else if (levelId === 'L5_BREWERY') {
    // --- MÀN 5: ĐẠI NHÀ MÁY BIA & NƯỚC GIẢI KHÁT (XƯỞNG NẤU ĐỒNG + 10 SILO LÊN MEN INOX CAO 11.2M) ---
    // Xưởng nấu bia gạch đỏ kiến trúc châu Âu công nghiệp (18.2m × 8.8m × 11.2m)
    const brewW = 18.2;
    const brewH = 8.8;
    const brewD = 11.2;
    const brewX = -9.4;
    const brewZ = -23.6;
    const brewHall = new THREE.Mesh(new THREE.BoxGeometry(brewW, brewH, brewD), palette.brickWarm);
    brewHall.position.set(brewX, brewH * 0.5, brewZ);
    brewHall.castShadow = true;
    brewHall.receiveShadow = true;
    backdropGroup.add(brewHall);

    const brewRoof = new THREE.Mesh(new THREE.BoxGeometry(brewW + 0.7, 0.52, brewD + 0.7), palette.metalDark);
    brewRoof.position.set(brewX, brewH + 0.26, brewZ);
    backdropGroup.add(brewRoof);

    // 4 Khung cửa kính lớn để lộ 4 Nồi nấu hoa bia bằng đồng bóng loáng bên trong
    [-15.2, -11.3, -7.5, -3.6].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.2, 0.16), palette.glassClear);
      win.position.set(wx, 3.4, brewZ + brewD * 0.5 + 0.04);
      const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), palette.copperShiny);
      kettle.position.set(wx, 2.3, brewZ + brewD * 0.5 - 0.85);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.2, 10), palette.copperShiny);
      chimney.position.set(wx, 3.8, brewZ + brewD * 0.5 - 0.85);
      backdropGroup.add(win, kettle, chimney);
    });

    // Nhà máy chiết rót & Đóng chai bên trái (-25.6, -23.4) + 4 Silo chứa lúa mạch Malt phía sau (Z = -33.2)
    const bottleHall = new THREE.Mesh(new THREE.BoxGeometry(11.4, 7.0, 10.6), palette.concreteLight);
    bottleHall.position.set(-25.6, 3.5, -23.4);
    bottleHall.castShadow = true;
    const bottleRoof = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.36, 11.0), palette.chemAmber);
    bottleRoof.position.set(-25.6, 7.18, -23.4);
    backdropGroup.add(bottleHall, bottleRoof);

    [-16.0, -11.5, -7.0, -2.5].forEach((mx) => {
      const maltSilo = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 9.6, 16), palette.concreteMid);
      maltSilo.position.set(mx, 4.8, -33.2);
      maltSilo.castShadow = true;
      const maltCone = new THREE.Mesh(new THREE.ConeGeometry(1.82, 1.4, 16), palette.metalDark);
      maltCone.position.set(mx, 10.3, -33.2);
      backdropGroup.add(maltSilo, maltCone);
    });

    const signTex = createBannerSignTexture(
      'TỔ HỢP NHÀ MÁY BIA',
      'XƯỞNG NẤU HOA BIA & KHU LÊN MEN INOX',
      '#92400e',
      '#fde68a'
    );
    if (signTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(10.2, 2.15),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(brewX, 7.15, brewZ + brewD * 0.5 + 0.14);
      backdropGroup.add(sign);
    }

    // DÃY 10 BỒN INOX LÊN MEN ĐÁY CÔN CHÓP NÓN SÁNG BÓNG (2 hàng × 5 bồn cao 11.2m cực hoành tráng!)
    const siloPad = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.28, 9.6), palette.concreteMid);
    siloPad.position.set(6.8, 0.14, -22.2);
    siloPad.receiveShadow = true;
    backdropGroup.add(siloPad);

    [-19.6, -24.6].forEach((sz) => {
      for (let i = 0; i < 5; i += 1) {
        const sx = 1.6 + i * 2.6;

        const bottomCone = new THREE.Mesh(new THREE.ConeGeometry(1.14, 2.1, 18), palette.inoxShiny);
        bottomCone.rotation.x = Math.PI;
        bottomCone.position.set(sx, 2.25, sz);
        bottomCone.castShadow = true;

        const bodyCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 6.8, 18), palette.inoxShiny);
        bodyCyl.position.set(sx, 6.7, sz);
        bodyCyl.castShadow = true;

        const topDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.14, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          palette.inoxShiny
        );
        topDome.position.set(sx, 10.1, sz);

        const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.32, 18), palette.chemAmber);
        goldBand.position.set(sx, 8.6, sz);

        for (let l = 0; l < 3; l += 1) {
          const ang = (l * Math.PI * 2) / 3;
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 8), palette.metalDark);
          leg.position.set(sx + Math.cos(ang) * 0.88, 1.6, sz + Math.sin(ang) * 0.88);
          backdropGroup.add(leg);
        }

        backdropGroup.add(bottomCone, bodyCyl, topDome, goldBand);
      }

      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 0.9), palette.fenceBar);
      catwalk.position.set(6.8, 11.1, sz);
      backdropGroup.add(catwalk);
    });

    const wortPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 16.5, 10), palette.inoxShiny);
    wortPipe.rotation.z = Math.PI / 2;
    wortPipe.position.set(1.2, 7.4, -19.6 + 1.2);
    backdropGroup.add(wortPipe);

    addParkedVehicle('chem_truck', -23.5, -15.6, 0);
  } else {
    // --- MÀN 6: TỔ HỢP KHU CÔNG NGHIỆP ĐA NGÀNH QUY MÔ LỚN + NHÀ ĐIỀU HÀNH KÍNH 3 TẦNG + TRẠM BIẾN ÁP 110KV ---
    const factories = [
      { x: -10.8, z: -23.8, w: 15.8, h: 8.2, d: 10.8, roofMat: palette.crimsonRoof },
      { x: -25.8, z: -24.6, w: 11.2, h: 7.6, d: 10.2, roofMat: palette.skyBlue },
      { x: -8.6, z: -33.4, w: 28.5, h: 8.6, d: 5.8, roofMat: palette.teal },
    ];
    factories.forEach((f) => {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.d), palette.concreteLight);
      hall.position.set(f.x, f.h * 0.5, f.z);
      hall.castShadow = true;
      hall.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.5, 0.42, f.d + 0.5), f.roofMat);
      roof.position.set(f.x, f.h + 0.21, f.z);
      const clerestory = new THREE.Mesh(new THREE.BoxGeometry(f.w - 1.2, 1.15, 0.14), palette.glassClear);
      clerestory.position.set(f.x, f.h * 0.68, f.z + f.d * 0.5 + 0.05);
      backdropGroup.add(hall, roof, clerestory);
    });

    // 2 Ống khói nhà máy nhiệt điện / hơi KCN phía sau
    [
      { x: -20.5, z: -33.8, h: 17.2 },
      { x: 2.5, z: -33.8, h: 15.5 },
    ].forEach((st) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.9, st.h, 14), palette.concreteDark);
      stack.position.set(st.x, st.h * 0.5, st.z);
      stack.castShadow = true;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.6, 0.65, 14), palette.crimsonRoof);
      ring.position.set(st.x, st.h - 1.3, st.z);
      backdropGroup.add(stack, ring);
      animContext.smokeStacks.push({ x: st.x, y: st.h + 0.2, z: st.z, timer: Math.random() * 0.6 });
    });

    // Nhà điều hành Trung tâm KCN 3 tầng mặt dựng kính xanh hiện đại (bên phải: X = +6.8, Z = -22.2)
    const adminX = 6.8;
    const adminZ = -22.2;
    const adminW = 10.6;
    const adminH = 9.2;
    const adminD = 8.2;
    const adminTex = createModernBuildingWindowTexture({
      wallHex: '#e2e8f0',
      slabHex: '#94a3b8',
      glassA: '#0284c7',
      glassB: '#7dd3fc',
      rows: 4,
      cols: 6,
    });
    const adminBody = new THREE.Mesh(
      new THREE.BoxGeometry(adminW, adminH, adminD),
      new THREE.MeshStandardMaterial({ map: adminTex || null, color: 0xffffff, roughness: 0.28 })
    );
    adminBody.position.set(adminX, adminH * 0.5, adminZ);
    adminBody.castShadow = true;
    backdropGroup.add(adminBody);

    [3.0, 6.0].forEach((sy) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(adminW + 0.35, 0.22, adminD + 0.35), palette.concreteLight);
      slab.position.set(adminX, sy, adminZ);
      backdropGroup.add(slab);
    });
    const adminRoof = new THREE.Mesh(new THREE.BoxGeometry(adminW + 0.5, 0.32, adminD + 0.5), palette.skyBlue);
    adminRoof.position.set(adminX, adminH + 0.16, adminZ);
    const adminCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.8), palette.skyBlue);
    adminCanopy.position.set(adminX, 2.45, adminZ + adminD * 0.5 + 0.85);
    backdropGroup.add(adminRoof, adminCanopy);

    const signTex = createBannerSignTexture(
      'KHU CÔNG NGHIỆP TẬP TRUNG',
      'TRUNG TÂM ĐIỀU HÀNH & HẠ TẦNG KỸ THUẬT',
      '#0369a1',
      '#7dd3fc'
    );
    if (signTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(9.6, 2.05),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(adminX, adminH + 1.25, adminZ + adminD * 0.5 - 0.15);
      backdropGroup.add(sign);
    }

    // Trạm biến áp cao thế 110kV KCN ngoài trời (X = -24.5, Z = -16.8)
    const subX = -24.5;
    const subZ = -16.8;
    const subPad = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 4.8), palette.concreteMid);
    subPad.position.set(subX, 0.11, subZ);
    backdropGroup.add(subPad);

    [-1.8, 0, 1.8].forEach((tx) => {
      const xfmr = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.75, 1.55), palette.concreteDark);
      xfmr.position.set(subX + tx, 1.05, subZ);
      xfmr.castShadow = castPropShadow;
      backdropGroup.add(xfmr);
      [-0.4, 0, 0.4].forEach((bz) => {
        const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.72, 8), palette.brickWarm);
        bushing.position.set(subX + tx, 2.25, subZ + bz);
        backdropGroup.add(bushing);
      });
    });
    [-2.8, 2.8].forEach((gx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 8), palette.metalLight);
      col.position.set(subX + gx, 2.3, subZ - 1.1);
      backdropGroup.add(col);
    });
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.16, 0.18), palette.metalLight);
    crossBeam.position.set(subX, 4.35, subZ - 1.1);
    backdropGroup.add(crossBeam);

    addParkedVehicle('chem_truck', -11.5, -15.6, 0);
    addParkedVehicle('sedan', 5.2, -15.6, Math.PI);
  }

  // =========================================================================
  // 6. RỪNG CÂY BÓNG MÁT DÀY NHIỀU TẦNG, BỤI CÂY CẮT TỈA & BỒN HOA (INSTANCEDMESH)
  // =========================================================================
  const treeSpots = [
    // Hàng cây bóng mát dọc vỉa hè phía Nam bên kia đường (kéo dài cả 2 bờ Tây & Đông)
    [-31.5, 16.0, 1.2],
    [-25.5, 15.8, 1.15],
    [-19.5, 15.8, 0.98],
    [-13.5, 15.8, 1.18],
    [-7.5, 15.8, 0.95],
    [-1.5, 15.8, 1.14],
    [4.5, 15.8, 1.0],
    [10.5, 15.8, 1.16],
    [37.2, 15.8, 1.18],
    [43.2, 15.8, 1.05],
    [49.5, 15.8, 1.22],
    // Hàng cây bên hông trái dọc hành lang Tây (X = -21.2 .. -33.8)
    [-21.2, 8.2, 1.12],
    [-21.2, 3.0, 1.24],
    [-21.2, -2.4, 0.98],
    [-21.2, -7.8, 1.16],
    [-25.5, 7.5, 1.28],
    [-26.2, 0.5, 1.18],
    [-25.8, -6.5, 1.22],
    [-33.6, -15.5, 1.3],
    [-33.8, -21.5, 1.25],
    [-33.6, -27.5, 1.35],
    [-33.4, -33.5, 1.28],
    // Dải cây xanh ngăn cách mềm giữa Trạm XLNT và Khu nhà máy phía Bắc
    [-11.8, -13.3, 0.92],
    [-0.2, -13.3, 0.96],
    [9.8, -13.3, 0.92],
    [13.0, -13.5, 1.08],
    // Cảnh quan ven sông bờ Tây (tránh vùng cửa xả Z = -2..+2)
    [14.1, -11.2, 1.12],
    [14.2, -8.2, 0.94],
    [14.2, 4.8, 0.96],
    [14.1, 8.2, 1.1],
    // Rừng cây ven sông bờ Đông đối diện (X = 35.5 .. 46.0) tạo chiều sâu tự nhiên khi nhìn qua cầu & góc nhìn thứ 1!
    [35.8, 7.2, 1.22],
    [36.2, 1.8, 1.08],
    [35.6, -3.8, 1.28],
    [36.4, -9.5, 1.15],
    [35.9, -15.8, 1.32],
    [36.5, -22.5, 1.24],
    [41.5, 5.5, 1.35],
    [42.2, -2.0, 1.2],
    [41.8, -11.5, 1.38],
    [42.5, -19.5, 1.3],
    // Vành đai rừng cây lớn bọc hậu cảnh phía sau Tổ hợp Nhà máy (Z = -37.8 .. -39.5)
    [-29.5, -38.2, 1.42],
    [-23.5, -38.6, 1.34],
    [-17.5, -38.4, 1.46],
    [-11.5, -38.8, 1.36],
    [-5.5, -38.5, 1.44],
    [0.5, -38.8, 1.38],
    [6.5, -38.4, 1.42],
    [12.2, -37.8, 1.32],
    [14.2, -29.5, 1.22],
    [14.2, -21.5, 1.16],
  ];

  const trunkTransforms = [];
  const leafBuckets = [[], [], []];

  treeSpots.forEach(([tx, tz, sc], idx) => {
    trunkTransforms.push({ x: tx, y: 0.75 * sc, z: tz, sx: sc, sy: sc, sz: sc });

    const b0 = idx % 3;
    const b1 = (idx + 1) % 3;
    const b2 = (idx + 2) % 3;

    leafBuckets[b0].push({
      x: tx,
      y: 1.85 * sc,
      z: tz,
      sx: 1.05 * sc,
      sy: 0.88 * sc,
      sz: 1.05 * sc,
      ry: idx * 0.7,
    });
    leafBuckets[b1].push({
      x: tx + 0.28 * sc,
      y: 2.32 * sc,
      z: tz - 0.2 * sc,
      sx: 0.82 * sc,
      sy: 0.78 * sc,
      sz: 0.82 * sc,
      ry: idx * 1.3,
    });
    leafBuckets[b2].push({
      x: tx - 0.22 * sc,
      y: 2.58 * sc,
      z: tz + 0.18 * sc,
      sx: 0.68 * sc,
      sy: 0.72 * sc,
      sz: 0.68 * sc,
      ry: idx * 2.1,
    });
  });

  const trunkInst = buildInstanced(
    new THREE.CylinderGeometry(0.13, 0.21, 1.5, 8),
    palette.trunk,
    trunkTransforms,
    { castShadow: castPropShadow }
  );
  const crownGeo = new THREE.DodecahedronGeometry(0.95, 1);
  const leafMats = [palette.leafDeep, palette.leafMid, palette.leafBright];
  if (trunkInst) group.add(trunkInst);
  leafBuckets.forEach((arr, bIdx) => {
    const inst = buildInstanced(crownGeo, leafMats[bIdx], arr, {
      castShadow: castPropShadow,
      receiveShadow: true,
    });
    if (inst) group.add(inst);
  });

  // Hàng rào cây bụi cắt tỉa & Bồn hoa nhỏ dọc chân hàng rào, cổng bảo vệ & lối đi
  const hedgeTransforms = [];
  const flowerATransforms = [];
  const flowerBTransforms = [];

  for (let hx = fenceWestX + 0.9; hx <= gateMinX - 0.7; hx += 1.35) {
    hedgeTransforms.push({ x: hx, y: 0.24, z: fenceSouthZ + 0.28, sx: 1.22, sy: 0.44, sz: 0.36 });
  }
  for (let hx = gateMaxX + 0.8; hx <= fenceEastX - 0.8; hx += 1.35) {
    hedgeTransforms.push({ x: hx, y: 0.24, z: fenceSouthZ + 0.28, sx: 1.22, sy: 0.44, sz: 0.36 });
  }
  for (let hz = -11.2; hz <= 8.8; hz += 1.6) {
    if (Math.abs(hz) < 1.9) continue;
    hedgeTransforms.push({ x: fenceWestX - 0.22, y: 0.24, z: hz, sx: 0.3, sy: 0.44, sz: 1.35 });
  }

  const flowerBedCoords = [
    [gateMinX - 0.85, fenceSouthZ + 0.32],
    [gateMaxX + 0.95, fenceSouthZ + 0.32],
    [boothX + 1.05, boothZ + 0.15],
    [-9.8, walkUtilBackZ - 0.48],
    [0.0, walkUtilBackZ - 0.48],
    [9.8, walkUtilBackZ - 0.48],
  ];
  flowerBedCoords.forEach(([fx, fz], idx) => {
    hedgeTransforms.push({ x: fx, y: 0.18, z: fz, sx: 1.15, sy: 0.32, sz: 0.52 });
    for (let k = -1; k <= 1; k += 1) {
      const targetArr = (idx + k) % 2 === 0 ? flowerATransforms : flowerBTransforms;
      targetArr.push({ x: fx + k * 0.32, y: 0.38, z: fz, sx: 0.16, sy: 0.14, sz: 0.16 });
    }
  });

  const hedgeInst = buildInstanced(new THREE.BoxGeometry(1, 1, 1), palette.leafMid, hedgeTransforms, {
    castShadow: false,
  });
  const flowerGeo = new THREE.DodecahedronGeometry(1, 0);
  const flowerAInst = buildInstanced(flowerGeo, palette.flowerRose, flowerATransforms);
  const flowerBInst = buildInstanced(flowerGeo, palette.flowerGold, flowerBTransforms);
  if (hedgeInst) group.add(hedgeInst);
  if (flowerAInst) group.add(flowerAInst);
  if (flowerBInst) group.add(flowerBInst);

  // =========================================================================
  // VÒNG LẶP CHUYỂN ĐỘNG MƯỢT 60 FPS: update(dt, elapsed)
  // =========================================================================
  const smokeGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const smokeBaseMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  function update(dt, elapsed) {
    // 1) Xe cộ chạy 2 chiều liên tục (tự nâng nhẹ cốt cao độ mặt đường khi lăn bánh qua Cầu bê tông X: 13.5..34.5)
    const wrapLimit = 52;
    for (let i = 0; i < vehicles.length; i += 1) {
      const v = vehicles[i];
      const ds = v.speed * dt;
      v.x += v.dir * ds;
      if (v.dir > 0 && v.x > wrapLimit) v.x = -wrapLimit;
      else if (v.dir < 0 && v.x < -wrapLimit) v.x = wrapLimit;

      const onBridge = v.x >= bridgeX1 - 0.8 && v.x <= bridgeX2 + 0.8;
      const deckY = onBridge ? 0.11 : 0.05;
      v.group.position.x = v.x;
      v.group.position.y = deckY + Math.sin(elapsed * 9 + i * 2.1) * 0.008;

      const wheelSpin = ds / 0.24;
      for (let w = 0; w < v.wheels.length; w += 1) {
        v.wheels[w].rotation.z -= wheelSpin;
      }
    }

    // 2) Nhân viên Bảo vệ đứng trực + Thanh Barie cổng chính
    securityGuard.headPivot.rotation.y = Math.sin(elapsed * 1.15) * 0.48;
    securityGuard.bodyPivot.position.y = Math.sin(elapsed * 2.2) * 0.012;
    securityGuard.rightArm.rotation.x = -0.15 + Math.sin(elapsed * 1.5) * 0.06;

    const barCycle = elapsed % 18;
    let targetBarAngle = 0;
    if (barCycle > 13.5 && barCycle < 17.0) {
      const p = barCycle < 14.5 ? barCycle - 13.5 : barCycle > 16.0 ? 17.0 - barCycle : 1;
      targetBarAngle = Math.min(1, Math.max(0, p)) * 1.18;
    }
    barrierPivot.rotation.z += (targetBarAngle - barrierPivot.rotation.z) * Math.min(1, dt * 6);

    // 3) 5 Kỹ sư & Công nhân đi bộ tuần tra dọc lối đi nội bộ + dừng kiểm tra thông số
    for (let i = 0; i < workers.length; i += 1) {
      const wk = workers[i];
      const { fig, route } = wk;

      if (wk.pauseTimer > 0) {
        wk.pauseTimer -= dt;
        fig.leftLeg.rotation.x *= 0.85;
        fig.rightLeg.rotation.x *= 0.85;
        fig.leftArm.rotation.x = -0.2;
        fig.rightArm.rotation.x = -0.85 + Math.sin(elapsed * 6 + wk.phaseOffset) * 0.12;
        fig.headPivot.rotation.x = 0.18 + Math.sin(elapsed * 3.5 + wk.phaseOffset) * 0.08;
        fig.bodyPivot.position.y = 0;

        if (wk.lookTarget) {
          const dx = wk.lookTarget[0] - fig.group.position.x;
          const dz = wk.lookTarget[1] - fig.group.position.z;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = ((desiredYaw - fig.group.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          fig.group.rotation.y += diff * Math.min(1, dt * 7);
        }
        continue;
      }

      const pA = route[wk.segIdx];
      const pB = route[wk.nextIdx];
      const segLen = Math.max(0.1, Math.hypot(pB.x - pA.x, pB.z - pA.z));
      wk.progress += (wk.speed * dt) / segLen;

      if (wk.progress >= 1) {
        wk.progress = 0;
        wk.segIdx = wk.nextIdx;
        wk.nextIdx = (wk.segIdx + 1) % route.length;
        const arrived = route[wk.segIdx];
        fig.group.position.set(arrived.x, 0.02, arrived.z);
        if (arrived.pause) {
          wk.pauseTimer = 2.2 + (i % 3) * 0.35;
          wk.lookTarget = arrived.lookAt || [0, 0];
          continue;
        }
      } else {
        const curX = pA.x + (pB.x - pA.x) * wk.progress;
        const curZ = pA.z + (pB.z - pA.z) * wk.progress;
        fig.group.position.set(curX, 0.02, curZ);

        const desiredYaw = Math.atan2(pB.x - pA.x, pB.z - pA.z);
        let diff = ((desiredYaw - fig.group.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        fig.group.rotation.y += diff * Math.min(1, dt * 10);
      }

      const stride = elapsed * wk.speed * 5.2 + wk.phaseOffset;
      const swing = Math.sin(stride) * 0.55;
      fig.leftLeg.rotation.x = swing;
      fig.rightLeg.rotation.x = -swing;
      fig.leftArm.rotation.x = -swing * 0.8;
      fig.rightArm.rotation.x = -0.35 + swing * 0.35;
      fig.headPivot.rotation.x = 0;
      fig.bodyPivot.position.y = Math.abs(Math.cos(stride)) * 0.035;
    }

    // 4) Chuyển động đặc trưng từng màn: Thuyền nhấp nhô, Quạt kho lạnh quay, Ống khói nhả khói trắng
    for (let i = 0; i < animContext.boats.length; i += 1) {
      const b = animContext.boats[i];
      b.mesh.position.y = b.baseY + Math.sin(elapsed * 2.0 + b.phase) * 0.07;
      b.mesh.rotation.z = Math.sin(elapsed * 1.5 + b.phase) * 0.045;
    }

    for (let i = 0; i < animContext.spinningFans.length; i += 1) {
      animContext.spinningFans[i].rotation.z -= dt * 9.5;
    }

    for (let i = 0; i < animContext.smokeStacks.length; i += 1) {
      const st = animContext.smokeStacks[i];
      st.timer -= dt;
      if (st.timer <= 0 && animContext.smokePuffs.length < 24) {
        st.timer = 0.52;
        const puffMat = smokeBaseMat.clone();
        const puff = new THREE.Mesh(smokeGeo, puffMat);
        puff.position.set(st.x, st.y, st.z);
        animContext.smokeRoot.add(puff);
        animContext.smokePuffs.push({
          mesh: puff,
          mat: puffMat,
          age: 0,
          maxAge: 3.6,
          vx: 0.45 + Math.random() * 0.25,
          vy: 1.25 + Math.random() * 0.35,
          vz: -0.15 + (Math.random() - 0.5) * 0.2,
        });
      }
    }

    for (let i = animContext.smokePuffs.length - 1; i >= 0; i -= 1) {
      const sp = animContext.smokePuffs[i];
      sp.age += dt;
      const p = sp.age / sp.maxAge;
      if (p >= 1) {
        animContext.smokeRoot.remove(sp.mesh);
        sp.mat.dispose();
        animContext.smokePuffs.splice(i, 1);
      } else {
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.scale.setScalar(0.85 + p * 2.3);
        sp.mat.opacity = (1 - p) * 0.52;
      }
    }
  }

  function dispose() {
    smokeGeo.dispose();
    smokeBaseMat.dispose();
    if (walkwayBaseTex) walkwayBaseTex.dispose();
    animContext.smokePuffs.forEach((sp) => sp.mat?.dispose());
    animContext.smokePuffs.length = 0;
  }

  return { group, update, dispose };
}
