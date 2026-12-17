/**
 * WWTP Design 3D — Sân chơi Sandbox Mặt bằng 3D v6.0
 *  - Camera Isometric 2.5D cố định thân thiện 100% với điện thoại (375×812 thấy trọn VÀO → RA SÔNG)
 *  - Khóa xoay mặc định, kéo vùng đất trống để trượt mặt bằng, 2 ngón phóng to/thu nhỏ, nút 🔄 Xoay 3D cho máy tính
 *  - Vuốt trực tiếp 1 ngón từ Bể A (hoặc VÀO) sang Bể B (hoặc RA SÔNG) chuẩn Mini Metro kèm ống dẫn hướng phát sáng
 *  - Tông nền bê tông tối công nghiệp (#1e293b / #263345) tương phản cao, lưới cyan tinh tế, sông xanh ngọc phát sáng
 *  - Nước chảy sống theo thời gian thực ngay khi nối thông từ VÀO (bể chưa nối khô cạn/tối mờ)
 *  - Trực ca Cứu trạm 15s: bể gặp nguy rung bần bật + chớp đỏ + bật nút cứu hộ tròn to đếm ngược 3.5s ngay trên đầu bể
 */
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Lock, RotateCw, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { disposeObject3D, setMaxAnisotropy } from '../three/materialFactory.js';
import { getMaterialNameVi, getModuleNameVi, getTechEduCard } from '../../utils/viLabels.js';
import { createStage1Model, STAGE1_TYPES } from '../three/models/stage1Models.js';
import { createStage2Model, STAGE2_TYPES } from '../three/models/stage2Models.js';
import { createStage3Model, STAGE3_TYPES } from '../three/models/stage3Models.js';
import {
  computeSafeTankFitTransform,
  getTankSizeFactor,
  sanitizeRecordFinite,
} from '../three/models/modelKit.js';
import { MODULE_SPECS } from '../../designEngine/modules.js';
import {
  AIR_TARGET_TYPES,
  CELL_SIZE,
  CHEM_TARGET_TYPES,
  evaluateSingleModule,
  FIXED_PORTALS,
  FIXED_UTILITIES,
  footprintToWorld,
  getObstaclesForLevel,
  getPortalPortWorldPosition,
  getRotatedDimensions,
  getTankPortWorldPositions,
  getTankWaterColorForLevel,
  getUtilityPortWorldPosition,
  GRID_COLS,
  GRID_ROWS,
  GRID_WORLD_DEPTH,
  GRID_WORLD_WIDTH,
  isFootprintValid,
  normalizeRotationDeg,
  SANDBOX_TANK_CATALOG,
  SLUDGE_SOURCE_TYPES,
  worldToSnappedOrigin,
} from '../../sandbox/gridConfig.js';
import { buildOrthogonalPipePoints, canAddPipe } from '../../sandbox/pipeGraph.js';
import { createLivingEnvironment } from './LivingEnvironment.js';
import { createFirstPersonController } from './FirstPersonController.js';
import { createFirstPersonHands } from './FirstPersonHands.js';

// ---------------------------------------------------------------------------
// Tính góc camera Isometric 2.5D bao trọn sân từ VÀO → RA SÔNG + Đường nhựa & Nhà máy (cả màn hình dọc 375×812)
// ---------------------------------------------------------------------------
function computeIsometricCameraPose(aspect) {
  const safeAspect = Math.max(0.45, Math.min(2.4, aspect || 1));
  const fovDeg = 44;
  const vTan = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
  const hTan = vTan * safeAspect;

  // Bao quát X từ tuyến ống nhà máy + cổng VÀO đến cửa RA SÔNG + Cầu bê tông, Z từ Tổ hợp Nhà máy lớn đến đường nhựa 2 làn
  const halfSpanX = safeAspect < 0.85 ? 15.5 : 17.0;
  const halfSpanZ = 14.4;

  const distW = halfSpanX / hTan;
  const distH = halfSpanZ / vTan;
  const dist = Math.max(29.0, Math.min(70, Math.max(distW, distH)));

  // Góc nhìn chéo sa bàn kiến trúc ~48.5° (thấy rõ cả mặt tiền nhà máy lớn phía Bắc & cầu đường phía Nam)
  const elevRad = THREE.MathUtils.degToRad(48.5);
  const targetX = safeAspect < 0.85 ? 0.2 : 0.45;
  const targetZ = -0.35;
  const pos = new THREE.Vector3(
    targetX,
    dist * Math.sin(elevRad),
    targetZ + dist * Math.cos(elevRad)
  );
  const target = new THREE.Vector3(targetX, 0, targetZ);
  return { pos, target };
}

// ---------------------------------------------------------------------------
// Canvas Texture Helpers (100% thủ tục, tương phản cao trên nền tối)
// ---------------------------------------------------------------------------
function createParkGrassTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');

  // Nền cỏ công viên ban ngày xanh dịu (#86efac / #6ee7b7) kiểu sa bàn kiến trúc
  ctx.fillStyle = '#86efac';
  ctx.fillRect(0, 0, 512, 512);

  // Các dải cỏ cắt mịn nhẹ nhàng tạo chiều sâu
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 231, 183, 0.42)' : 'rgba(134, 239, 172, 0.25)';
    ctx.fillRect(0, i * 32, 512, 16);
  }

  // Hạt cỏ mịn nhẹ cho cảm giác mô hình sa bàn cao cấp
  for (let i = 0; i < 1200; i += 1) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(34, 197, 94, 0.14)' : 'rgba(240, 253, 244, 0.18)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRiverTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const ctx = cv.getContext('2d');

  // Dòng sông ban ngày xanh ngọc trong trẻo (#22d3ee -> #06b6d4 -> #0284c7)
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#67e8f9');
  grad.addColorStop(0.24, '#22d3ee');
  grad.addColorStop(0.62, '#06b6d4');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Vệt sóng ánh nắng sáng trong chuyển động dọc dòng sông
  for (let i = 0; i < 64; i += 1) {
    const x = ((i * 53) % 234) + 12;
    const y = (i * 89) % 512;
    const len = 46 + (i % 5) * 22;
    const w = 2.0 + (i % 3) * 1.3;
    const g = ctx.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.62)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, len);
    if (y + len > 512) {
      ctx.fillRect(x, y - 512, w, len);
    }
  }

  // Viền bọt sóng nhẹ sát bờ kè đá sáng
  const shore = ctx.createLinearGradient(0, 0, 32, 0);
  shore.addColorStop(0, 'rgba(240,253,250,0.82)');
  shore.addColorStop(0.5, 'rgba(165,243,252,0.34)');
  shore.addColorStop(1, 'rgba(165,243,252,0)');
  ctx.fillStyle = shore;
  ctx.fillRect(0, 0, 32, 512);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPipeArrowTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 64);

  // Vệt mũi tên › › › tương phản siêu sắc chạy dọc lõi ống
  for (let i = 0; i < 4; i += 1) {
    const x0 = i * 64 + 10;
    ctx.beginPath();
    ctx.moveTo(x0, 9);
    ctx.lineTo(x0 + 28, 32);
    ctx.lineTo(x0, 55);
    ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x0 + 22, 14);
    ctx.lineTo(x0 + 44, 32);
    ctx.lineTo(x0 + 22, 50);
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.36)';
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildPadTexture(levelId) {
  if (typeof document === 'undefined') return null;
  const cellPx = 96;
  const cv = document.createElement('canvas');
  cv.width = GRID_COLS * cellPx;
  cv.height = GRID_ROWS * cellPx;
  const ctx = cv.getContext('2d');

  // Nền bê tông kiến trúc sáng ban ngày (#cbd5e1 / #d6e0ea) có chiều sâu tinh tế
  for (let c = 0; c < GRID_COLS; c += 1) {
    for (let r = 0; r < GRID_ROWS; r += 1) {
      const even = (c + r) % 2 === 0;
      ctx.fillStyle = even ? '#cbd5e1' : '#d5dfe9';
      ctx.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
    }
  }

  // Đánh dấu nhẹ vùng Cổng VÀO (trái) & Cửa RA SÔNG (phải)
  ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
  ctx.fillRect(0, 3 * cellPx, cellPx, 2 * cellPx);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
  ctx.fillRect(11 * cellPx, 3 * cellPx, cellPx, 2 * cellPx);

  // Vạch cảnh báo vàng-đen trên ô chướng ngại vật (Màn 6)
  const obstacles = getObstaclesForLevel(levelId);
  obstacles.forEach((obs) => {
    const ox = obs.col * cellPx;
    const oy = obs.row * cellPx;
    const ow = obs.gridW * cellPx;
    const oh = obs.gridD * cellPx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, ow, oh);
    ctx.clip();
    ctx.fillStyle = '#334155';
    ctx.fillRect(ox, oy, ow, oh);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 14;
    for (let d = -oh; d < ow + oh; d += 34) {
      ctx.beginPath();
      ctx.moveTo(ox + d, oy);
      ctx.lineTo(ox + d + oh, oy + oh);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.strokeRect(ox + 3, oy + 3, ow - 6, oh - 6);
    ctx.restore();
  });

  // Lưới ô vuông kiến trúc mảnh tinh tế trên nền bê tông sáng
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 1.8;
  for (let c = 0; c <= GRID_COLS; c += 1) {
    const x = c * cellPx;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, cv.height);
    ctx.stroke();
  }
  for (let r = 0; r <= GRID_ROWS; r += 1) {
    const y = r * cellPx;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(cv.width, y);
    ctx.stroke();
  }

  // Điểm giao lưới mảnh giúp căn ô siêu dễ
  ctx.fillStyle = 'rgba(51, 65, 85, 0.34)';
  for (let c = 1; c < GRID_COLS; c += 1) {
    for (let r = 1; r < GRID_ROWS; r += 1) {
      ctx.fillRect(c * cellPx - 3.5, r * cellPx - 1, 7, 2);
      ctx.fillRect(c * cellPx - 1, r * cellPx - 3.5, 2, 7);
    }
  }

  // Viền sân bê tông sáng gọn
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.58)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, cv.width - 5, cv.height - 5);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSignBoardTexture(title, subtitle, bgHex, borderHex) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 116, 22);
  ctx.fill();

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, subtitle ? 50 : 66);

  if (subtitle) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(subtitle, 128, 94);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGhostSlotTexture(labelVi, accentHex = '#38bdf8') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 384, 256);

  ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 364, 236, 22);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.roundRect(14, 14, 356, 228, 20);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
  ctx.beginPath();
  ctx.roundRect(22, 82, 340, 92, 18);
  ctx.fill();

  ctx.fillStyle = '#f0f9ff';
  ctx.font = '900 36px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelVi, 192, 128);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Thẻ tên bể siêu mảnh, nền trắng mờ tinh tế trên sa bàn ban ngày (không che bể).
 */
function createTankBadgeSprite(
  text,
  bgHex = 'rgba(255, 255, 255, 0.94)',
  borderHex = '#0284c7',
  scaleW = 2.05,
  textColor = '#0f172a'
) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 320;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 320, 64);

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(10, 8, 300, 48, 24);
  ctx.fill();

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = '800 26px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 33);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleW, scaleW * 0.2, 1);
  sprite.renderOrder = 22;
  return sprite;
}

/**
 * Chấm icon cảnh báo nhỏ gọn (💨 / 🧪 / 🧱) đặt gọn bên góc nhãn tên — không chồng chữ rối mắt.
 */
function createWarnDotSprite(emoji, bgHex = '#0284c7', borderHex = '#ffffff') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 96;
  cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 96, 96);

  ctx.beginPath();
  ctx.arc(48, 48, 38, 0, Math.PI * 2);
  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.font = '44px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 48, 51);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.56, 0.56, 1);
  sprite.renderOrder = 24;
  return sprite;
}

// ---------------------------------------------------------------------------
// Dựng đầu nối cổng trực quan trên thân bể (nhìn biết hướng Vào / Ra / Bùn)
// ---------------------------------------------------------------------------
function makeInteractivePort({
  nodeId,
  portRole,
  kind,
  hexMain,
  hexGlow,
  pos,
  dirVec,
  isGhost = false,
}) {
  const portGroup = new THREE.Group();
  portGroup.position.set(pos.x, pos.y, pos.z);
  portGroup.userData.portInfo = { nodeId, portRole, kind };
  portGroup.userData.connectNodeId = nodeId;

  const pipeMat = new THREE.MeshStandardMaterial({
    color: hexMain,
    roughness: 0.26,
    metalness: 0.32,
    emissive: new THREE.Color(hexGlow),
    emissiveIntensity: isGhost ? 0.15 : 0.65,
    transparent: isGhost,
    opacity: isGhost ? 0.5 : 1,
  });
  const flangeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.3,
    metalness: 0.72,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1,
  });

  const stubLen = 0.26;
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, stubLen, 14), pipeMat);
  if (Math.abs(dirVec.x) > 0.5) {
    stub.rotation.z = Math.PI / 2;
    stub.position.x = dirVec.x * (stubLen * 0.5);
  } else {
    stub.rotation.x = Math.PI / 2;
    stub.position.z = dirVec.z * (stubLen * 0.5);
  }
  portGroup.add(stub);

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 16), flangeMat);
  if (Math.abs(dirVec.x) > 0.5) {
    flange.rotation.z = Math.PI / 2;
    flange.position.x = dirVec.x * 0.03;
  } else {
    flange.rotation.x = Math.PI / 2;
    flange.position.z = dirVec.z * 0.03;
  }
  portGroup.add(flange);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), pipeMat);
  cap.position.set(dirVec.x * (stubLen + 0.02), 0, dirVec.z * (stubLen + 0.02));
  portGroup.add(cap);

  return portGroup;
}

const STAGE1_SET = new Set(STAGE1_TYPES);
const STAGE2_SET = new Set(STAGE2_TYPES);
const STAGE3_SET = new Set(STAGE3_TYPES);

function createPbrTankModel(moduleType) {
  if (STAGE1_SET.has(moduleType)) return createStage1Model(moduleType, { compactMode: true });
  if (STAGE2_SET.has(moduleType)) return createStage2Model(moduleType, { compactMode: true });
  if (STAGE3_SET.has(moduleType)) return createStage3Model(moduleType, { compactMode: true });
  return createStage1Model('EQ', { compactMode: true });
}

// ---------------------------------------------------------------------------
// Chuẩn hóa thông số & kết quả đánh giá chống NaN/undefined trước khi rebuild 3D
// ---------------------------------------------------------------------------
function sanitizeTankParamsForModule(moduleType, rawParams = {}) {
  const spec = MODULE_SPECS[moduleType];
  const defaults = spec?.defaultParams || {};
  const schema = spec?.paramSchema || {};
  const merged = { ...defaults, ...(rawParams || {}) };

  Object.keys(defaults).forEach((key) => {
    const defVal = defaults[key];
    const curVal = merged[key];
    if (typeof defVal === 'number') {
      const parsed = curVal === '' || curVal === null || curVal === undefined ? NaN : Number(curVal);
      let safe = Number.isFinite(parsed) ? parsed : defVal;
      const sc = schema[key];
      if (sc && Number.isFinite(sc.min) && Number.isFinite(sc.max)) {
        safe = Math.max(sc.min, Math.min(sc.max, safe));
      }
      merged[key] = safe;
    } else if (typeof defVal === 'boolean') {
      merged[key] = curVal === undefined || curVal === null ? defVal : Boolean(curVal);
    } else if (curVal === undefined || curVal === null || curVal === '') {
      merged[key] = defVal;
    }
  });

  return sanitizeRecordFinite(merged);
}

// ---------------------------------------------------------------------------
// Đo Box3 TUYỆT ĐỐI trong hệ tọa độ CỤC BỘ của modelGroup (loại bỏ hoàn toàn
// ma trận thế giới của outerAnchorGroup -> KHÔNG BAO GIỜ nhảy vị trí khi rebuild!)
// Chỉ đo các Mesh thân bể (bỏ qua Sprite, InstancedMesh, hạt rác/bọt ignoreAutoFit).
// ---------------------------------------------------------------------------
function computeLocalStructuralBox3(modelGroup) {
  modelGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(modelGroup.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();

  modelGroup.traverse((obj) => {
    if (!obj.visible) return;
    if (obj.isSprite || obj.isPoints || obj.isLine || obj.isLight) return;
    if (obj.userData?.ignoreAutoFit) return;
    if (obj.isInstancedMesh) return;
    if (obj.isMesh && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
        relMatrix.multiplyMatrices(invRoot, obj.matrixWorld);
        meshBox.copy(obj.geometry.boundingBox).applyMatrix4(relMatrix);
        if (
          Number.isFinite(meshBox.min.x) &&
          Number.isFinite(meshBox.min.y) &&
          Number.isFinite(meshBox.min.z) &&
          Number.isFinite(meshBox.max.x) &&
          Number.isFinite(meshBox.max.y) &&
          Number.isFinite(meshBox.max.z)
        ) {
          box.union(meshBox);
        }
      }
    }
  });

  return box;
}

// ---------------------------------------------------------------------------
// Định vị cổng nối ống (IN/OUT/AIR/CHEM/SLUDGE) bám sát thành bể thực tế của innerModelGroup
// ---------------------------------------------------------------------------
function syncTankPortsToBounds(outerAnchorGroup, realW, realD, realH) {
  const ports = outerAnchorGroup?.userData?.portGroups;
  if (!Array.isArray(ports) || ports.length === 0) return;

  const halfW = Math.max(0.28, realW * 0.5);
  const halfD = Math.max(0.28, realD * 0.5);
  const portY = Math.max(0.32, Math.min(0.68, realH * 0.42));
  outerAnchorGroup.userData.portY = portY;

  ports.forEach((pg) => {
    const role = pg.userData?.portInfo?.portRole;
    if (role === 'inlet') {
      pg.position.set(-halfW, portY, 0);
    } else if (role === 'outlet') {
      pg.position.set(halfW, portY, 0);
    } else if (role === 'sludgeIn') {
      pg.position.set(-halfW, Math.min(0.5, portY), 0);
    } else if (role === 'sludgeOut') {
      pg.position.set(0, Math.min(0.45, portY), halfD);
    } else if (role === 'airIn') {
      pg.position.set(0, Math.min(0.62, portY), -halfD);
    } else if (role === 'chemIn') {
      pg.position.set(0, Math.min(0.62, portY), -halfD);
    }
  });
}

// ---------------------------------------------------------------------------
// Tính tọa độ cổng nối ống thế giới bám trực tiếp vào biên thực tế của innerModelGroup
// bên trong outerAnchorGroup (tuyệt đối không để cổng bay lơ lửng ngoài thành bể!)
// ---------------------------------------------------------------------------
function getLiveTankPortWorldPositions(tank, tankEntry) {
  if (!tankEntry?.group?.userData?.realWorldW || !tankEntry?.group?.userData?.realWorldD) {
    return getTankPortWorldPositions(tank);
  }
  const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
  const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
  const ud = tankEntry.group.userData;
  const halfLocalX = Math.max(0.28, ud.realWorldW * 0.5) + 0.26;
  const halfLocalZ = Math.max(0.28, ud.realWorldD * 0.5) + 0.26;
  const portY = Number.isFinite(ud.portY) ? ud.portY : 0.52;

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

  return {
    inlet: { x: inPt.x, y: portY, z: inPt.z, ...inDir },
    outlet: { x: outPt.x, y: portY, z: outPt.z, ...outDir },
    sludgeOut: { x: sludgeOutPt.x, y: Math.min(0.45, portY), z: sludgeOutPt.z, ...sludgeOutDir },
    sludgeIn: { x: sludgeInPt.x, y: Math.min(0.5, portY), z: sludgeInPt.z, ...sludgeInDir },
    airIn: { x: utilityTopPt.x, y: Math.min(0.62, portY), z: utilityTopPt.z, ...utilityTopDir },
    chemIn: { x: utilityTopPt.x, y: Math.min(0.62, portY), z: utilityTopPt.z, ...utilityTopDir },
    rasOut: { x: sludgeOutPt.x, y: Math.min(0.45, portY), z: sludgeOutPt.z, ...sludgeOutDir },
    rasIn: { x: utilityTopPt.x, y: Math.min(0.45, portY), z: utilityTopPt.z, ...utilityTopDir },
  };
}

// ---------------------------------------------------------------------------
// Chuẩn hóa tỷ lệ & căn tâm an toàn tuyệt đối cho innerModelGroup bên trong outerAnchorGroup (v10.1):
//  - Không bao giờ chạm vào outerAnchorGroup.position (cố định tuyệt đối tại tâm ô đất)
//  - sizeFactor ∈ [0.78, 1.18] phản ánh trực quan thanh trượt nhưng KHÓA CHẶT <= 92% kích thước ô đất
//  - Căn tâm XZ = (0, 0) & đáy chạm y = groundY: pos = (-center.x * scale, groundY - min.y * scale, -center.z * scale)
//  - Chống NaN / Box3 rỗng -> luôn giữ scale an toàn = 1, không bao giờ biến mất bể!
// ---------------------------------------------------------------------------
function applySafeTankSizing(
  outerAnchorGroup,
  moduleType,
  params = {},
  { immediate = true, liveBoundsMap = null, baseX = 0, baseZ = 0, rotationDeg = 0 } = {}
) {
  const pbrModel = outerAnchorGroup?.userData?.pbrModel;
  const innerModelGroup = outerAnchorGroup?.userData?.innerModelGroup || outerAnchorGroup?.userData?.fitGroup;
  if (!pbrModel || !innerModelGroup) return;

  const spec = SANDBOX_TANK_CATALOG[moduleType] || SANDBOX_TANK_CATALOG.EQ;
  const safeParams = sanitizeTankParamsForModule(moduleType, params);
  const groundY = 0.02;

  // Giữ pbrModel.group nguyên tại gốc cục bộ (0,0,0), tỷ lệ (1,1,1) bên trong innerModelGroup
  pbrModel.group.position.set(0, 0, 0);
  pbrModel.group.scale.set(1, 1, 1);

  // Đo Box3 THUẦN CỤC BỘ của pbrModel.group (bỏ qua hoàn toàn vị trí/góc xoay thế giới của outerAnchorGroup!)
  const bbox = computeLocalStructuralBox3(pbrModel.group);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  if (!bbox.isEmpty()) {
    bbox.getSize(rawSize);
    bbox.getCenter(rawCenter);
  }

  const sizeFactor = getTankSizeFactor(moduleType, safeParams);
  const cellW = spec.gridW * CELL_SIZE;
  const cellD = spec.gridD * CELL_SIZE;
  const fit = computeSafeTankFitTransform(rawSize, rawCenter, bbox.min.y, {
    cellW,
    cellD,
    sizeFactor,
    groundY,
    maxHeight: 4.5,
    fallbackH: spec.heightM || 1.5,
  });

  const prevScale = Number.isFinite(innerModelGroup.scale.x) ? innerModelGroup.scale.x : 0;
  const activeScale = immediate || prevScale <= 0.01 ? fit.scale : prevScale;

  // Căn lại tâm XZ về đúng (0, 0) và đáy về y = groundY trên innerModelGroup
  innerModelGroup.scale.setScalar(activeScale);
  innerModelGroup.position.set(
    -fit.centerX * activeScale,
    groundY - fit.minY * activeScale,
    -fit.centerZ * activeScale
  );

  const realW = Math.max(0.55, fit.realW);
  const realH = Math.max(0.85, fit.realH);
  const realD = Math.max(0.55, fit.realD);

  outerAnchorGroup.userData.targetScale = fit.scale;
  outerAnchorGroup.userData.localCenterX = fit.centerX;
  outerAnchorGroup.userData.localCenterZ = fit.centerZ;
  outerAnchorGroup.userData.localMinY = fit.minY;
  outerAnchorGroup.userData.groundY = groundY;
  outerAnchorGroup.userData.realWorldW = realW;
  outerAnchorGroup.userData.realWorldD = realD;
  const fittedH = Math.max(1.05, realH + groundY);
  outerAnchorGroup.userData.fittedHeight = fittedH;

  // Bám sát các cổng nối ống (IN/OUT/AIR/CHEM/SLUDGE) đúng biên thực tế của innerModelGroup
  syncTankPortsToBounds(outerAnchorGroup, realW, realD, realH);

  // Cập nhật tấm đế bê tông nở theo kích thước thực (khóa trong <= 96% ô lưới)
  if (outerAnchorGroup.userData.plinth && outerAnchorGroup.userData.plinthBaseW && outerAnchorGroup.userData.plinthBaseD) {
    const plinthW = Math.min(cellW * 0.96, realW + 0.16);
    const plinthD = Math.min(cellD * 0.96, realD + 0.16);
    outerAnchorGroup.userData.plinth.scale.set(
      Math.max(0.45, plinthW / outerAnchorGroup.userData.plinthBaseW),
      1,
      Math.max(0.45, plinthD / outerAnchorGroup.userData.plinthBaseD)
    );
  }

  // Cập nhật vòng cảnh báo đỏ theo kích thước thực
  if (outerAnchorGroup.userData.dangerRing?.mesh && outerAnchorGroup.userData.dangerRingBaseR) {
    const targetR = Math.max(realW, realD) * 0.56;
    outerAnchorGroup.userData.dangerRingScaleBase = Math.max(0.55, targetR / outerAnchorGroup.userData.dangerRingBaseR);
  }

  // Gắn connectNodeId lên mọi mesh con của mô hình PBR
  const tankId = outerAnchorGroup.userData.tankId;
  pbrModel.group.traverse((obj) => {
    if (obj.isMesh || obj.isInstancedMesh) {
      obj.userData.tankId = tankId;
      obj.userData.connectNodeId = tankId;
    }
  });

  // Cập nhật cao độ LED, thẻ tên, cảnh báo & hitbox
  if (outerAnchorGroup.userData.statusLed?.mesh) {
    outerAnchorGroup.userData.statusLed.mesh.position.y = fittedH + 0.28;
  }
  if (outerAnchorGroup.userData.nameBadge) {
    outerAnchorGroup.userData.nameBadge.position.set(0, fittedH + 0.72, 0);
  }
  if (outerAnchorGroup.userData.utilityWarnSprite?.sprite) {
    outerAnchorGroup.userData.utilityWarnSprite.baseY = fittedH + 0.78;
    outerAnchorGroup.userData.utilityWarnSprite.sprite.position.set(Math.max(0.75, realW * 0.35), fittedH + 0.78, 0);
  }
  if (outerAnchorGroup.userData.corrosionWarnSprite?.sprite) {
    outerAnchorGroup.userData.corrosionWarnSprite.baseY = fittedH + 0.78;
    outerAnchorGroup.userData.corrosionWarnSprite.sprite.position.set(Math.max(0.75, realW * 0.35), fittedH + 0.78, 0);
  }
  if (outerAnchorGroup.userData.hitBox && outerAnchorGroup.userData.hitBoxBaseW && outerAnchorGroup.userData.hitBoxBaseD) {
    const hBox = Math.max(1.65, fittedH + 0.35);
    outerAnchorGroup.userData.hitBox.scale.set(
      Math.max(0.55, Math.min(cellW * 0.98, realW + 0.32) / outerAnchorGroup.userData.hitBoxBaseW),
      hBox,
      Math.max(0.55, Math.min(cellD * 0.98, realD + 0.32) / outerAnchorGroup.userData.hitBoxBaseD)
    );
    outerAnchorGroup.userData.hitBox.position.y = hBox * 0.5;
  }

  // Cập nhật hộp va chạm AABB thế giới (xoay 90°/270° hoán đổi W ↔ D)
  if (liveBoundsMap && tankId) {
    const rot = normalizeRotationDeg(rotationDeg);
    const swapped = rot === 90 || rot === 270;
    const halfW = (swapped ? realD : realW) * 0.5;
    const halfD = (swapped ? realW : realD) * 0.5;
    liveBoundsMap.set(tankId, {
      cx: baseX,
      cz: baseZ,
      halfW,
      halfD,
      height: fittedH,
    });
  }
}

// ---------------------------------------------------------------------------
// Dựng bóng mờ nhẹ khi di chuyển chuột/tay chọn vị trí thả bể (không tốn GPU)
// ---------------------------------------------------------------------------
function buildGhostTankSilhouette(moduleType) {
  const spec = SANDBOX_TANK_CATALOG[moduleType] || SANDBOX_TANK_CATALOG.EQ;
  const root = new THREE.Group();
  const fullW = spec.gridW * CELL_SIZE - 0.3;
  const fullD = spec.gridD * CELL_SIZE - 0.3;
  const H = spec.heightM || 1.4;
  const placeholderMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 });

  if (moduleType === 'CLAR' || moduleType === 'FILTER' || moduleType === 'AER_TOWER' || moduleType === 'UF') {
    const rad = Math.min(fullW, fullD) * 0.45;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, H, 20), placeholderMat);
    mesh.position.y = H * 0.5 + 0.08;
    root.add(mesh);
  } else {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(fullW, H, fullD), placeholderMat);
    mesh.position.y = H * 0.5 + 0.08;
    root.add(mesh);
  }
  return root;
}

// ---------------------------------------------------------------------------
// Dựng bể 3D PBR Mặt cắt thật từ modelKit.js + materialFactory.js cho Sandbox
// ---------------------------------------------------------------------------
function buildSandboxTankModel(
  moduleType,
  { level = null, levelId = 'L1_DOMESTIC', params = {}, tankId = null, initialEval = null } = {}
) {
  const spec = SANDBOX_TANK_CATALOG[moduleType] || SANDBOX_TANK_CATALOG.EQ;
  const safeParams = sanitizeTankParamsForModule(moduleType, params);

  // TẦNG 1: outerAnchorGroup — khung neo cố định tuyệt đối tại tâm ô đất (worldX, 0, worldZ) & góc xoay tank.rotation
  const outerAnchorGroup = new THREE.Group();
  outerAnchorGroup.name = 'outerAnchorGroup';
  const root = outerAnchorGroup;
  root.userData.outerAnchorGroup = outerAnchorGroup;
  root.userData.moduleType = moduleType;
  root.userData.tankId = tankId;
  root.userData.connectNodeId = tankId;
  root.userData.portGroups = [];

  const fullW = spec.gridW * CELL_SIZE - 0.3;
  const fullD = spec.gridD * CELL_SIZE - 0.3;
  const H = spec.heightM;

  // Tấm đế bê tông kiến trúc sáng phẳng sát mặt sân (tự co giãn đồng bộ kích thước thực tế bể)
  const plinthBaseW = fullW + 0.12;
  const plinthBaseD = fullD + 0.12;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(plinthBaseW, 0.02, plinthBaseD),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.76, metalness: 0.08 })
  );
  plinth.position.y = 0.01;
  plinth.receiveShadow = true;
  plinth.userData.tankId = tankId;
  plinth.userData.connectNodeId = tankId;
  root.add(plinth);
  root.userData.plinth = plinth;
  root.userData.plinthBaseW = plinthBaseW;
  root.userData.plinthBaseD = plinthBaseD;

  // TẦNG 2: innerModelGroup — chứa mesh dựng từ modelKit.js, căn tâm XZ=(0,0) & khóa chặt <= 92% ô lưới
  const innerModelGroup = new THREE.Group();
  innerModelGroup.name = 'innerModelGroup';
  let pbrModel = null;
  const resolvedEval = initialEval || (level ? evaluateSingleModule(moduleType, safeParams, level) : null);
  root.userData.fallbackEval = resolvedEval;
  try {
    pbrModel = createPbrTankModel(moduleType);
    innerModelGroup.add(pbrModel.group);
    root.add(innerModelGroup);
    root.userData.innerModelGroup = innerModelGroup;
    root.userData.fitGroup = innerModelGroup;
    root.userData.pbrModel = pbrModel;

    // Dựng khung hình học ban đầu với đầy đủ visualEffects + metrics đã lọc hữu hạn
    const initVe = sanitizeRecordFinite({
      ...(resolvedEval?.visualEffects || {}),
      waterColorHex: resolvedEval?.visualEffects?.waterColorHex || getTankWaterColorForLevel(moduleType, levelId),
    });
    const initMetrics = sanitizeRecordFinite(resolvedEval?.calculatedMetrics || {});
    pbrModel.update(0.016, 0, safeParams, initVe, initMetrics, {
      compactMode: true,
      showFlowPath: false,
      showCutaway: true,
      isDry: true,
      hasAir: false,
      hasChem: false,
    });
  } catch (err) {
    console.error('[PlantSandbox3D] Lỗi dựng mô hình PBR cho bể:', moduleType, err);
  }

  // Cổng nối ống trực quan (Vào / Ra / Bùn) — giữ nguyên 100% cơ chế vuốt 4 loại ống
  const portY = Math.min(0.66, H * 0.46);
  if (moduleType === 'SLUDGE') {
    const sludgeInPort = makeInteractivePort({
      nodeId: tankId,
      portRole: 'sludgeIn',
      kind: 'sludge',
      hexMain: 0xd97706,
      hexGlow: 0xf59e0b,
      pos: { x: -fullW * 0.5, y: Math.min(0.5, portY), z: 0 },
      dirVec: { x: -1, z: 0 },
      isGhost: false,
    });
    root.add(sludgeInPort);
    root.userData.portGroups.push(sludgeInPort);
  } else {
    const inPort = makeInteractivePort({
      nodeId: tankId,
      portRole: 'inlet',
      kind: 'water',
      hexMain: 0x0ea5e9,
      hexGlow: 0x38bdf8,
      pos: { x: -fullW * 0.5, y: portY, z: 0 },
      dirVec: { x: -1, z: 0 },
      isGhost: false,
    });
    const outPort = makeInteractivePort({
      nodeId: tankId,
      portRole: 'outlet',
      kind: 'water',
      hexMain: 0x10b981,
      hexGlow: 0x34d399,
      pos: { x: fullW * 0.5, y: portY, z: 0 },
      dirVec: { x: 1, z: 0 },
      isGhost: false,
    });
    root.add(inPort, outPort);
    root.userData.portGroups.push(inPort, outPort);

    if (SLUDGE_SOURCE_TYPES.has(moduleType)) {
      const sludgeOutPort = makeInteractivePort({
        nodeId: tankId,
        portRole: 'sludgeOut',
        kind: 'sludge',
        hexMain: 0xb45309,
        hexGlow: 0xf59e0b,
        pos: { x: 0, y: Math.min(0.45, portY), z: fullD * 0.5 },
        dirVec: { x: 0, z: 1 },
        isGhost: false,
      });
      root.add(sludgeOutPort);
      root.userData.portGroups.push(sludgeOutPort);
    }

    if (AIR_TARGET_TYPES.has(moduleType)) {
      const airInPort = makeInteractivePort({
        nodeId: tankId,
        portRole: 'airIn',
        kind: 'air',
        hexMain: 0x38bdf8,
        hexGlow: 0x7dd3fc,
        pos: { x: 0, y: Math.min(0.62, portY), z: -fullD * 0.5 },
        dirVec: { x: 0, z: -1 },
        isGhost: false,
      });
      root.add(airInPort);
      root.userData.portGroups.push(airInPort);
    } else if (CHEM_TARGET_TYPES.has(moduleType)) {
      const chemInPort = makeInteractivePort({
        nodeId: tankId,
        portRole: 'chemIn',
        kind: 'chemical',
        hexMain: 0xfacc15,
        hexGlow: 0xfef08a,
        pos: { x: 0, y: Math.min(0.62, portY), z: -fullD * 0.5 },
        dirVec: { x: 0, z: -1 },
        isGhost: false,
      });
      root.add(chemInPort);
      root.userData.portGroups.push(chemInPort);
    }
  }

  // Hitbox vô hình rộng rãi cho 1 ngón tay chạm / vuốt nối ống cực dễ trên điện thoại
  const hitBoxBaseW = fullW + 0.52;
  const hitBoxBaseD = fullD + 0.52;
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(hitBoxBaseW, 1, hitBoxBaseD),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitBox.userData.tankId = tankId;
  hitBox.userData.connectNodeId = tankId;
  root.add(hitBox);
  root.userData.hitBox = hitBox;
  root.userData.hitBoxBaseW = hitBoxBaseW;
  root.userData.hitBoxBaseD = hitBoxBaseD;

  // Đèn LED trạng thái + đèn cứu hộ đỏ chớp khi gặp sự cố trong ca trực
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), ledMat);
  root.add(led);
  root.userData.statusLed = { mesh: led, mat: ledMat };

  // Vòng cảnh báo đỏ quanh chân bể + cột đèn báo động đỏ trên cao khi bể gặp sự cố
  const dangerRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dangerRingBaseR = Math.max(fullW, fullD) * 0.56;
  const dangerRing = new THREE.Mesh(
    new THREE.RingGeometry(dangerRingBaseR * 0.85, dangerRingBaseR * 1.14, 28),
    dangerRingMat
  );
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.09;
  root.add(dangerRing);
  root.userData.dangerRing = { mesh: dangerRing, mat: dangerRingMat };
  root.userData.dangerRingBaseR = dangerRingBaseR;
  root.userData.dangerRingScaleBase = 1;

  const alarmBeamMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const alarmBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 7.5, 16, 1, true), alarmBeamMat);
  alarmBeam.position.y = 3.8;
  alarmBeam.visible = false;
  root.add(alarmBeam);
  root.userData.alarmBeam = { mesh: alarmBeam, mat: alarmBeamMat };

  // Nhãn tên bể siêu mảnh, chữ sắc nét (1 thẻ gọn duy nhất + 1 chấm icon cảnh báo nhỏ)
  const badge = createTankBadgeSprite(
    spec.shortNameVi,
    'rgba(255, 255, 255, 0.94)',
    spec.accentHex || '#0284c7',
    2.0,
    '#0f172a'
  );
  if (badge) {
    root.add(badge);
    root.userData.nameBadge = badge;
  }

  // Chấm icon cảnh báo nhỏ gọn (💨 / 🧪) khi bể chưa nối ống Khí nén hoặc Hóa chất
  const needsAirBadge =
    moduleType === 'AERO' ||
    moduleType === 'SBR' ||
    moduleType === 'MBBR' ||
    moduleType === 'MBR' ||
    (moduleType === 'EQ' && params?.mixingType === 'air') ||
    (moduleType === 'AER_TOWER' && params?.fanMode === 'air_pipe');
  const needsChemBadge = moduleType === 'PHYS' || moduleType === 'FENTON' || moduleType === 'DISINF';
  if (needsAirBadge || needsChemBadge) {
    const warnSprite = createWarnDotSprite(
      needsAirBadge ? '💨' : '🧪',
      needsAirBadge ? '#0284c7' : '#d97706',
      '#ffffff'
    );
    if (warnSprite) {
      warnSprite.visible = false;
      root.add(warnSprite);
      root.userData.utilityWarnSprite = {
        sprite: warnSprite,
        kind: needsAirBadge ? 'air' : 'chemical',
        baseY: 2.2,
      };
    }
  }

  // Chấm icon cảnh báo ăn mòn (🧱) — chỉ hiển thị khi vật liệu bị ăn mòn
  const corrSprite = createWarnDotSprite('🧱', '#dc2626', '#fef2f2');
  if (corrSprite) {
    corrSprite.visible = false;
    root.add(corrSprite);
    root.userData.corrosionWarnSprite = {
      sprite: corrSprite,
      baseY: 2.2,
    };
  }

  // Áp tỷ lệ an toàn khóa biên <= 92% ô đất & căn tâm XZ=(0,0) ngay sau khi dựng
  applySafeTankSizing(root, moduleType, safeParams, { immediate: true });

  return root;
}

// ---------------------------------------------------------------------------
// 2 Công trình hạ tầng cố định mép trên sân: Trạm Thổi khí & Trạm Hóa chất
// ---------------------------------------------------------------------------
function buildFixedUtilitiesGroup() {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.06 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
  const skyPipeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.45,
  });
  const chemPipeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.35,
  });

  // 1) TRẠM THỔI KHÍ (BLOWER HOUSE) — 3 máy thổi khí trụ xanh trên bệ bê tông + cổng Khí nén #38bdf8
  const bCfg = FIXED_UTILITIES.BLOWER;
  const blowerGroup = new THREE.Group();
  blowerGroup.position.set(bCfg.worldX, 0, bCfg.worldZ);
  blowerGroup.userData.connectNodeId = 'BLOWER';

  const bPad = new THREE.Mesh(new THREE.BoxGeometry(bCfg.width, 0.28, bCfg.depth), concreteMat);
  bPad.position.y = 0.14;
  bPad.castShadow = true;
  bPad.receiveShadow = true;
  blowerGroup.add(bPad);

  const bBorder = new THREE.Mesh(new THREE.BoxGeometry(bCfg.width + 0.14, 0.08, bCfg.depth + 0.14), skyPipeMat);
  bBorder.position.y = 0.04;
  blowerGroup.add(bBorder);

  const blowerBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.55,
  });

  // 3 máy thổi khí trụ xanh đặt song song
  [-1.4, 0, 1.4].forEach((bx) => {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 1.4), darkMetalMat);
    skid.position.set(bx, 0.34, 0);
    blowerGroup.add(skid);

    const cylBody = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 18), blowerBlueMat);
    cylBody.rotation.x = Math.PI / 2;
    cylBody.position.set(bx, 0.78, -0.05);
    cylBody.castShadow = true;
    blowerGroup.add(cylBody);

    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 14), steelMat);
    intake.position.set(bx, 1.24, -0.25);
    blowerGroup.add(intake);

    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 12), skyPipeMat);
    riser.position.set(bx, 1.15, 0.42);
    blowerGroup.add(riser);
  });

  // Ống góp khí nén chính màu xanh dương sáng (#38bdf8)
  const bHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.2, 14), skyPipeMat);
  bHeader.rotation.z = Math.PI / 2;
  bHeader.position.set(0, 1.38, 0.42);
  blowerGroup.add(bHeader);

  // Cổng xuất khí nén nhô về phía sân (Z dương)
  const bPort = makeInteractivePort({
    nodeId: 'BLOWER',
    portRole: 'airOut',
    kind: 'air',
    hexMain: 0x38bdf8,
    hexGlow: 0x7dd3fc,
    pos: { x: 0, y: 1.25, z: bCfg.depth * 0.5 + 0.12 },
    dirVec: { x: 0, z: 1 },
  });
  blowerGroup.add(bPort);

  // Mái che thép mở gọn đẹp
  [-2.15, 2.15].forEach((px) => {
    [-0.95, 0.95].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.05, 8), darkMetalMat);
      col.position.set(px, 1.18, pz);
      blowerGroup.add(col);
    });
  });
  const bRoof = new THREE.Mesh(new THREE.BoxGeometry(bCfg.width + 0.25, 0.14, bCfg.depth + 0.2), darkMetalMat);
  bRoof.position.set(0, 2.24, 0);
  bRoof.castShadow = true;
  blowerGroup.add(bRoof);

  const signBlowerTex = createSignBoardTexture('💨 THỔI KHÍ', 'Kéo nối khí nén', '#0369a1', '#38bdf8');
  if (signBlowerTex) {
    const signB = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.0, 0.1), [
      rimMat, rimMat, rimMat, rimMat,
      new THREE.MeshBasicMaterial({ map: signBlowerTex }),
      new THREE.MeshBasicMaterial({ map: signBlowerTex }),
    ]);
    signB.position.set(0, 2.95, 0.25);
    blowerGroup.add(signB);
  }

  // Hitbox rộng rãi để vuốt 1 ngón trên mobile cực dễ
  const bHit = new THREE.Mesh(
    new THREE.BoxGeometry(bCfg.width + 1.0, 3.4, bCfg.depth + 1.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  bHit.position.set(0, 1.5, 0.35);
  blowerGroup.add(bHit);

  blowerGroup.traverse((o) => {
    o.userData.connectNodeId = 'BLOWER';
  });
  group.add(blowerGroup);

  // 2) TRẠM HÓA CHẤT (CHEMICAL STATION) — 4 bồn màu vàng/tím/xanh/trắng + mái che + cổng vàng #facc15
  const cCfg = FIXED_UTILITIES.CHEM;
  const chemGroup = new THREE.Group();
  chemGroup.position.set(cCfg.worldX, 0, cCfg.worldZ);
  chemGroup.userData.connectNodeId = 'CHEM';

  const cPad = new THREE.Mesh(new THREE.BoxGeometry(cCfg.width, 0.28, cCfg.depth), concreteMat);
  cPad.position.y = 0.14;
  cPad.castShadow = true;
  cPad.receiveShadow = true;
  chemGroup.add(cPad);

  const cBorder = new THREE.Mesh(new THREE.BoxGeometry(cCfg.width + 0.14, 0.08, cCfg.depth + 0.14), chemPipeMat);
  cBorder.position.y = 0.04;
  chemGroup.add(cBorder);

  // Dãy 4 bồn hóa chất: PAC (vàng), Javen (tím), Axit/Kiềm (xanh), Fenton H2O2 (trắng)
  const chemTankColors = [0xfacc15, 0xa855f7, 0x38bdf8, 0xf8fafc];
  chemTankColors.forEach((hex, idx) => {
    const tx = -1.72 + idx * 1.15;
    const tMat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex === 0xf8fafc ? 0xf97316 : hex,
      emissiveIntensity: 0.16,
      roughness: 0.32,
      metalness: 0.22,
    });
    const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.42, 18), tMat);
    tankCyl.position.set(tx, 0.99, -0.1);
    tankCyl.castShadow = true;
    chemGroup.add(tankCyl);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.09, 18), darkMetalMat);
    lid.position.set(tx, 1.72, -0.1);
    chemGroup.add(lid);

    // Dải cam nhận diện riêng cho bồn Fenton H2O2 (trắng)
    if (idx === 3) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.435, 0.435, 0.22, 18),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 })
      );
      band.position.set(tx, 1.05, -0.1);
      chemGroup.add(band);
    }

    const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10), chemPipeMat);
    drop.position.set(tx, 0.72, 0.52);
    chemGroup.add(drop);
  });

  // Ống góp hóa chất màu vàng rực (#facc15)
  const cHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.7, 12), chemPipeMat);
  cHeader.rotation.z = Math.PI / 2;
  cHeader.position.set(0, 0.88, 0.56);
  chemGroup.add(cHeader);

  const cPort = makeInteractivePort({
    nodeId: 'CHEM',
    portRole: 'chemOut',
    kind: 'chemical',
    hexMain: 0xfacc15,
    hexGlow: 0xfef08a,
    pos: { x: 0, y: 0.88, z: cCfg.depth * 0.5 + 0.12 },
    dirVec: { x: 0, z: 1 },
  });
  chemGroup.add(cPort);

  // Mái che Trạm Hóa chất
  [-2.35, 2.35].forEach((px) => {
    [-0.95, 0.95].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.15, 8), darkMetalMat);
      col.position.set(px, 1.22, pz);
      chemGroup.add(col);
    });
  });
  const cRoof = new THREE.Mesh(new THREE.BoxGeometry(cCfg.width + 0.25, 0.14, cCfg.depth + 0.2), darkMetalMat);
  cRoof.position.set(0, 2.32, 0);
  cRoof.castShadow = true;
  chemGroup.add(cRoof);

  const signChemTex = createSignBoardTexture('🧪 HÓA CHẤT', 'Kéo nối hóa chất', '#a16207', '#facc15');
  if (signChemTex) {
    const signC = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.0, 0.1), [
      rimMat, rimMat, rimMat, rimMat,
      new THREE.MeshBasicMaterial({ map: signChemTex }),
      new THREE.MeshBasicMaterial({ map: signChemTex }),
    ]);
    signC.position.set(0, 3.02, 0.25);
    chemGroup.add(signC);
  }

  const cHit = new THREE.Mesh(
    new THREE.BoxGeometry(cCfg.width + 1.0, 3.4, cCfg.depth + 1.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  cHit.position.set(0, 1.5, 0.35);
  chemGroup.add(cHit);

  chemGroup.traverse((o) => {
    o.userData.connectNodeId = 'CHEM';
  });
  group.add(chemGroup);

  return { group, blowerGroup, chemGroup };
}

// ---------------------------------------------------------------------------
// Cổng VÀO (mép trái) và Cửa RA SÔNG (mép phải) hỗ trợ vuốt 1 ngón trực tiếp
// ---------------------------------------------------------------------------
function buildFixedPortalsGroup(levelId) {
  const group = new THREE.Group();
  const portGroups = [];

  const inFp = footprintToWorld(
    FIXED_PORTALS.IN.col,
    FIXED_PORTALS.IN.row,
    FIXED_PORTALS.IN.gridW,
    FIXED_PORTALS.IN.gridD
  );
  const inGroup = new THREE.Group();
  inGroup.position.set(inFp.x, 0, inFp.z);
  inGroup.userData.connectNodeId = 'IN';

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const rawWaterHex = levelId === 'L4_TEXTILE' ? '#581c87' : '#4a3525';
  const rawWaterMat = new THREE.MeshStandardMaterial({
    color: rawWaterHex,
    emissive: new THREE.Color(rawWaterHex),
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });

  const pitBody = new THREE.Mesh(new THREE.BoxGeometry(inFp.width - 0.18, 0.78, inFp.depth - 0.24), concreteMat);
  pitBody.position.y = 0.39;
  pitBody.castShadow = true;
  pitBody.receiveShadow = true;
  inGroup.add(pitBody);

  const pitWater = new THREE.Mesh(new THREE.BoxGeometry(inFp.width - 0.48, 0.1, inFp.depth - 0.52), rawWaterMat);
  pitWater.position.y = 0.78;
  inGroup.add(pitWater);

  // Tuyến ống thu gom nước thải thực tế từ Nhà máy đổ thẳng từ trên xuống hố VÀO (dựng đồng bộ trong LivingEnvironment.js)
  const inPort = makeInteractivePort({
    nodeId: 'IN',
    portRole: 'outlet',
    kind: 'water',
    hexMain: 0x0ea5e9,
    hexGlow: 0x38bdf8,
    pos: { x: inFp.width * 0.5 - 0.04, y: 0.54, z: 0 },
    dirVec: { x: 1, z: 0 },
  });
  inGroup.add(inPort);
  portGroups.push(inPort);

  // Hitbox rộng cho hố VÀO để vuốt nối ống bằng 1 ngón cực dễ
  const inHit = new THREE.Mesh(
    new THREE.BoxGeometry(inFp.width + 0.9, 2.8, inFp.depth + 0.9),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  inHit.position.set(0.1, 1.3, 0);
  inHit.userData.connectNodeId = 'IN';
  inGroup.add(inHit);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
  const postIn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.35, 10), postMat);
  postIn.position.set(-0.2, 1.18, -inFp.depth * 0.36);
  inGroup.add(postIn);

  const signInTex = createSignBoardTexture('VÀO', 'Kéo nối ống', '#0369a1', '#38bdf8');
  if (signInTex) {
    const signIn = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.96, 0.1), [
      rimMat,
      rimMat,
      rimMat,
      rimMat,
      new THREE.MeshBasicMaterial({ map: signInTex }),
      new THREE.MeshBasicMaterial({ map: signInTex }),
    ]);
    signIn.position.set(-0.15, 2.55, -inFp.depth * 0.36);
    signIn.rotation.y = 0.14;
    inGroup.add(signIn);
  }
  inGroup.traverse((o) => {
    o.userData.connectNodeId = 'IN';
  });
  group.add(inGroup);

  // Cửa RA SÔNG
  const outFp = footprintToWorld(
    FIXED_PORTALS.OUT.col,
    FIXED_PORTALS.OUT.row,
    FIXED_PORTALS.OUT.gridW,
    FIXED_PORTALS.OUT.gridD
  );
  const outGroup = new THREE.Group();
  outGroup.position.set(outFp.x, 0, outFp.z);
  outGroup.userData.connectNodeId = 'OUT';

  const outPit = new THREE.Mesh(new THREE.BoxGeometry(outFp.width - 0.18, 0.76, outFp.depth - 0.24), concreteMat);
  outPit.position.y = 0.38;
  outPit.castShadow = true;
  outPit.receiveShadow = true;
  outGroup.add(outPit);

  const cleanWaterMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.05,
    roughness: 0.18,
  });
  const outWater = new THREE.Mesh(new THREE.BoxGeometry(outFp.width - 0.48, 0.1, outFp.depth - 0.52), cleanWaterMat);
  outWater.position.y = 0.76;
  outGroup.add(outWater);

  const chute = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 1.45), concreteMat);
  chute.position.set(2.1, 0.12, 0);
  chute.rotation.z = -0.18;
  outGroup.add(chute);

  const chuteWater = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.13, 1.05), cleanWaterMat);
  chuteWater.position.set(2.15, 0.36, 0);
  chuteWater.rotation.z = -0.18;
  outGroup.add(chuteWater);

  const outPort = makeInteractivePort({
    nodeId: 'OUT',
    portRole: 'inlet',
    kind: 'water',
    hexMain: 0x10b981,
    hexGlow: 0x34d399,
    pos: { x: -outFp.width * 0.5 + 0.04, y: 0.54, z: 0 },
    dirVec: { x: -1, z: 0 },
  });
  outGroup.add(outPort);
  portGroups.push(outPort);

  const outHit = new THREE.Mesh(
    new THREE.BoxGeometry(outFp.width + 0.9, 2.8, outFp.depth + 0.9),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  outHit.position.set(-0.1, 1.3, 0);
  outHit.userData.connectNodeId = 'OUT';
  outGroup.add(outHit);

  const postOut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.35, 10), postMat);
  postOut.position.set(0.2, 1.18, -outFp.depth * 0.36);
  outGroup.add(postOut);

  const signOutTex = createSignBoardTexture('RA SÔNG', 'Cửa xả', '#047857', '#34d399');
  if (signOutTex) {
    const signOut = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.96, 0.1), [
      rimMat,
      rimMat,
      rimMat,
      rimMat,
      new THREE.MeshBasicMaterial({ map: signOutTex }),
      new THREE.MeshBasicMaterial({ map: signOutTex }),
    ]);
    signOut.position.set(0.15, 2.55, -outFp.depth * 0.36);
    signOut.rotation.y = -0.14;
    outGroup.add(signOut);
  }
  outGroup.traverse((o) => {
    o.userData.connectNodeId = 'OUT';
  });
  group.add(outGroup);

  return { group, inGroup, outGroup, portGroups, outWaterMat: cleanWaterMat };
}

// ---------------------------------------------------------------------------
// Dựng chướng ngại vật 3D trên lưới Màn 6
// ---------------------------------------------------------------------------
function buildObstaclesGroup(levelId) {
  const group = new THREE.Group();
  const obstacles = getObstaclesForLevel(levelId);
  if (obstacles.length === 0) return group;

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.58 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.72 });

  obstacles.forEach((obs) => {
    const fp = footprintToWorld(obs.col, obs.row, obs.gridW, obs.gridD);
    const g = new THREE.Group();
    g.position.set(fp.x, 0, fp.z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(fp.width - 0.18, 0.22, fp.depth - 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    base.position.y = 0.11;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    if (obs.kind === 'substation') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(fp.width - 0.55, 1.65, fp.depth - 0.65), darkMat);
      box.position.y = 1.04;
      box.castShadow = true;
      g.add(box);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(fp.width - 0.5, 0.24, fp.depth - 0.6), yellowMat);
      stripe.position.y = 1.75;
      g.add(stripe);
      [-0.85, 0, 0.85].forEach((cz) => {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.65, 10), redMat);
        ins.position.set(0, 2.2, cz);
        g.add(ins);
      });
    } else if (obs.kind === 'pylon') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 4.2, 4), steelMat);
      tower.position.y = 2.2;
      tower.rotation.y = Math.PI / 4;
      tower.castShadow = true;
      g.add(tower);
      const arm1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.18), steelMat);
      arm1.position.y = 3.55;
      const arm2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.16), steelMat);
      arm2.position.y = 4.15;
      g.add(arm1, arm2);
      const warnBand = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.95), yellowMat);
      warnBand.position.y = 0.55;
      g.add(warnBand);
    } else {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.9, 16), redMat);
      col.position.y = 1.08;
      col.castShadow = true;
      g.add(col);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.43, 14, 10), yellowMat);
      cap.position.y = 2.02;
      g.add(cap);
    }

    const badge = createTankBadgeSprite(`⛔ ${obs.labelVi}`, 'rgba(127,29,29,0.95)', '#fca5a5', 2.25, '#ffffff');
    if (badge) {
      badge.position.set(0, obs.kind === 'pylon' ? 4.65 : 2.75, 0);
      g.add(badge);
    }
    group.add(g);
  });

  return group;
}

// ---------------------------------------------------------------------------
// Dựng đường ống 3D to, nổi bật trên nền tối + lõi nước phát sáng + mũi tên › › ›
// ---------------------------------------------------------------------------
function build3DPipeMesh(pipe, points, arrowBaseTex, isSelected = false) {
  const group = new THREE.Group();
  group.userData.pipeId = pipe.id;
  if (!points || points.length < 2) {
    return { group, coreMat: null, shellMat: null, coreTex: null, midPoint: new THREE.Vector3() };
  }

  const vecs = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CurvePath();
  for (let i = 0; i < vecs.length - 1; i += 1) {
    if (vecs[i].distanceTo(vecs[i + 1]) > 0.02) {
      curve.add(new THREE.LineCurve3(vecs[i], vecs[i + 1]));
    }
  }
  const totalLen = Math.max(0.5, curve.getLength());
  const tubularSegs = Math.max(16, Math.min(84, Math.round(totalLen * 6)));

  const isSludge = pipe.kind === 'sludge';
  const isAir = pipe.kind === 'air';
  const isChem = pipe.kind === 'chemical';
  // Đường kính ống tinh tế hài hòa trên nền sa bàn kiến trúc ban ngày
  const outerRadius = isAir ? 0.092 : isChem ? 0.085 : isSludge ? 0.11 : 0.142;
  const coreRadius = isAir ? 0.066 : isChem ? 0.06 : isSludge ? 0.078 : 0.102;

  const shellDefaultColor = isAir ? 0x0284c7 : isChem ? 0xd97706 : isSludge ? 0xb45309 : 0x0369a1;
  const shellDefaultEmissive = isAir ? 0x0284c7 : isChem ? 0xb45309 : isSludge ? 0x78350f : 0x0284c7;
  const coreDefaultColor = isAir ? 0x0ea5e9 : isChem ? 0xeab308 : isSludge ? 0xb45309 : 0x0284c7;
  const coreDefaultEmissive = isAir ? 0x0284c7 : isChem ? 0xca8a04 : isSludge ? 0x78350f : 0x0369a1;

  // Vỏ ống trong mờ thanh lịch hài hòa trên nền bê tông sáng (#cbd5e1)
  const shellGeo = new THREE.TubeGeometry(curve, tubularSegs, outerRadius, 10, false);
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: isSelected ? 0xfacc15 : shellDefaultColor,
    emissive: isSelected ? 0xeab308 : shellDefaultEmissive,
    emissiveIntensity: isSelected ? 0.45 : isAir || isChem ? 0.14 : 0.08,
    roughness: 0.22,
    metalness: 0.22,
    transparent: true,
    opacity: isSelected ? 0.65 : 0.28,
    depthWrite: false,
  });
  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.userData.pipeId = pipe.id;
  group.add(shellMesh);

  // Lõi ống sắc nét + mũi tên › › › cuộn dọc thân ống
  const coreTex = arrowBaseTex ? arrowBaseTex.clone() : null;
  if (coreTex) {
    coreTex.needsUpdate = true;
    coreTex.repeat.set(Math.max(2, Math.round(totalLen * 1.15)), 1);
  }
  const coreGeo = new THREE.TubeGeometry(curve, tubularSegs, coreRadius, 10, false);
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreDefaultColor,
    emissive: isSelected ? 0xeab308 : coreDefaultEmissive,
    emissiveIntensity: isSelected ? 0.7 : 0.24,
    map: coreTex,
    roughness: 0.26,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.castShadow = true;
  coreMesh.userData.pipeId = pipe.id;
  group.add(coreMesh);

  // Khớp nối mặt bích mảnh + cột giá đỡ thép sáng cho ống Khí nén & Hóa chất
  const jointMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xfacc15 : isAir ? 0x38bdf8 : isChem ? 0xfacc15 : isSludge ? 0xb45309 : 0x94a3b8,
    roughness: 0.32,
    metalness: 0.62,
  });
  const stanchionMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.45,
    metalness: 0.55,
  });
  vecs.forEach((v, idx) => {
    const isEnd = idx === 0 || idx === vecs.length - 1;
    const joint = new THREE.Mesh(
      new THREE.SphereGeometry(isEnd ? outerRadius * 1.12 : outerRadius * 1.06, 10, 8),
      jointMat
    );
    joint.position.copy(v);
    joint.userData.pipeId = pipe.id;
    group.add(joint);

    // Giá đỡ ống trên cao cho ống Khí nén & Hóa chất ở các điểm gấp khúc
    if ((isAir || isChem) && !isEnd && v.y > 0.75) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, v.y, 8), stanchionMat);
      post.position.set(v.x, v.y * 0.5, v.z);
      group.add(post);
    }
  });

  const midPoint = curve.getPoint(0.5);
  return { group, coreMat, shellMat, coreTex, midPoint };
}

// ---------------------------------------------------------------------------
// Helper lấy tâm & bán kính nút (IN, OUT, hoặc bể) để vuốt nối ống
// ---------------------------------------------------------------------------
function getNodeWorldAnchor(nodeId, placedTanks) {
  if (nodeId === 'IN') {
    const p = getPortalPortWorldPosition('IN');
    return { x: p.x, y: 0.62, z: p.z, radius: 1.5 };
  }
  if (nodeId === 'OUT') {
    const p = getPortalPortWorldPosition('OUT');
    return { x: p.x, y: 0.62, z: p.z, radius: 1.5 };
  }
  if (nodeId === 'BLOWER' || nodeId === 'CHEM') {
    const u = FIXED_UTILITIES[nodeId];
    return { x: u.worldX, y: 1.1, z: u.worldZ + 0.6, radius: 2.3 };
  }
  const tank = placedTanks.find((t) => t.id === nodeId);
  if (!tank) return null;
  const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
  const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
  return {
    x: fp.x,
    y: 0.68,
    z: fp.z,
    radius: Math.max(fp.width, fp.depth) * 0.56,
  };
}

// Kiểm tra hướng nối thông minh 4 loại ống khi người chơi vuốt từ node A sang node B
function resolveSmartPipeCandidate(placedTanks, pipes, startNodeId, endNodeId) {
  if (!startNodeId || !endNodeId || startNodeId === endNodeId) {
    return { ok: false, kind: 'water' };
  }
  const check = canAddPipe(placedTanks, pipes, startNodeId, endNodeId);
  return {
    ok: check.ok,
    kind: check.kind || 'water',
    fromId: check.fromId || startNodeId,
    toId: check.toId || endNodeId,
    reasonVi: check.reasonVi,
  };
}

// ---------------------------------------------------------------------------
// Dựng Mô hình 3D Nhân vật Kỹ sư của Người chơi (PlayerAvatar v10.1)
//  - Mũ bảo hộ trắng, áo gi-lê phản quang xanh chuối sáng + dải phản quang bạc
//  - Tay cầm Máy tính bảng / Cờ-lê / Ống (đồng bộ 100% với trạng thái tay góc nhìn thứ 1)
//  - Vòng tròn phát sáng xanh ngọc dưới chân + nhãn nổi "Bạn" phía trên đầu
//  - Hướng mặt mặc định theo -Z cục bộ để khớp chính xác rotation.y = playerYaw!
// ---------------------------------------------------------------------------
const AVATAR_PIPE_COLORS = {
  water: { main: 0x0ea5e9, emissive: 0x0284c7 },
  air: { main: 0x38bdf8, emissive: 0x0ea5e9 },
  chemical: { main: 0xfacc15, emissive: 0xca8a04 },
  sludge: { main: 0xb45309, emissive: 0x78350f },
};

function createPlayerNameSprite(label = 'Bạn') {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 72;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 192, 72);

  ctx.fillStyle = 'rgba(2, 26, 36, 0.92)';
  ctx.beginPath();
  ctx.roundRect(14, 10, 164, 52, 26);
  ctx.fill();

  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 96, 37);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.22, 0.46, 1);
  sprite.renderOrder = 32;
  return { sprite, tex, mat };
}

function createPlayerAvatar() {
  const root = new THREE.Group();
  root.name = 'PlayerAvatar';

  const mats = {
    vest: new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.34,
      roughness: 0.42,
      metalness: 0.08,
    }),
    reflect: new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
    shirt: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.65 }),
    pants: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 }),
    boot: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.2 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf6c59f, roughness: 0.62 }),
    helmet: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.2,
      roughness: 0.24,
      metalness: 0.12,
    }),
    helmetStripe: new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.4,
      roughness: 0.3,
    }),
    glove: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
    tabletBody: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 }),
    tabletScreen: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    wrenchMetal: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.9 }),
    wrenchGrip: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }),
    pipeMat: new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.35,
    }),
    ringOuter: new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    ringFill: new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    dirArrow: new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };

  // Vòng tròn phát sáng xanh ngọc dưới chân + mũi tên hướng mặt (-Z)
  const footRingGroup = new THREE.Group();
  footRingGroup.position.y = 0.06;
  root.add(footRingGroup);

  const ringOuter = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.62, 32), mats.ringOuter);
  ringOuter.rotation.x = -Math.PI / 2;
  footRingGroup.add(ringOuter);

  const ringFill = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), mats.ringFill);
  ringFill.rotation.x = -Math.PI / 2;
  ringFill.position.y = -0.005;
  footRingGroup.add(ringFill);

  const dirArrowShape = new THREE.Shape();
  dirArrowShape.moveTo(0, 0.26);
  dirArrowShape.lineTo(-0.16, 0);
  dirArrowShape.lineTo(0.16, 0);
  dirArrowShape.closePath();
  const dirArrow = new THREE.Mesh(new THREE.ShapeGeometry(dirArrowShape), mats.dirArrow);
  dirArrow.rotation.x = -Math.PI / 2;
  dirArrow.position.set(0, 0.01, -0.66);
  footRingGroup.add(dirArrow);

  // Thân nhân vật (~1.76m, tỉ lệ nổi bật rõ từ góc nhìn toàn cảnh)
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Chân trái & chân phải (pivot tại hông y = 0.74)
  const makeLeg = (sx) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx * 0.125, 0.74, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.62, 10), mats.pants);
    leg.position.y = -0.31;
    leg.castShadow = true;
    legPivot.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.24), mats.boot);
    boot.position.set(0, -0.67, -0.03);
    boot.castShadow = true;
    legPivot.add(boot);
    bodyPivot.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Thân áo gi-lê phản quang xanh chuối sáng + 2 dải phản quang bạc sáng nổi bật
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.62, 12), mats.vest);
  torso.position.y = 1.05;
  torso.castShadow = true;
  bodyPivot.add(torso);

  [1.14, 0.94].forEach((by) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.238, 0.065, 12), mats.reflect);
    band.position.y = by;
    bodyPivot.add(band);
  });

  // Cổ áo & 2 dải phản quang vai
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.09, 10), mats.shirt);
  collar.position.y = 1.38;
  bodyPivot.add(collar);

  [-0.12, 0.12].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.44), mats.reflect);
    strap.position.set(sx, 1.28, 0);
    bodyPivot.add(strap);
  });

  // Đầu + Mũ bảo hộ trắng nổi bật (lưỡi trai hướng -Z)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), mats.skin);
  head.castShadow = true;
  headGroup.add(head);

  // Mắt kính bảo hộ ở mặt trước (-Z) giúp nhận ra hướng nhìn tức thì
  const visorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.05), mats.tabletBody);
  visorGlass.position.set(0, 0.015, -0.15);
  headGroup.add(visorGlass);

  // Mũ bảo hộ trắng
  const helmetDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mats.helmet
  );
  helmetDome.position.y = 0.055;
  helmetDome.castShadow = true;
  headGroup.add(helmetDome);

  const helmetBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.03, 14), mats.helmet);
  helmetBrim.position.set(0, 0.065, -0.025);
  headGroup.add(helmetBrim);

  const helmetPeak = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.12), mats.helmet);
  helmetPeak.position.set(0, 0.06, -0.21);
  headGroup.add(helmetPeak);

  const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.34), mats.helmetStripe);
  helmetStripe.position.set(0, 0.18, -0.01);
  headGroup.add(helmetStripe);

  // Tay trái & tay phải (pivot tại vai y = 1.30)
  const makeArm = (sx) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(sx * 0.3, 1.3, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.46, 10), mats.vest);
    sleeve.position.y = -0.23;
    sleeve.castShadow = true;
    armPivot.add(sleeve);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), mats.glove);
    glove.position.y = -0.49;
    armPivot.add(glove);
    bodyPivot.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Dụng cụ 1: Máy tính bảng bản vẽ trên tay trái (chế độ 'design')
  const tabletProp = new THREE.Group();
  tabletProp.position.set(0.04, -0.46, -0.14);
  tabletProp.rotation.set(-0.55, 0.25, 0);
  const tabFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.03), mats.tabletBody);
  const tabScreen = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.035), mats.tabletScreen);
  tabletProp.add(tabFrame, tabScreen);
  leftArm.add(tabletProp);

  // Dụng cụ 2: Cờ-lê sửa chữa trên tay phải (chế độ 'repair')
  const wrenchProp = new THREE.Group();
  wrenchProp.position.set(-0.02, -0.46, -0.15);
  wrenchProp.rotation.set(Math.PI * 0.35, 0, 0.2);
  const wShaft = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.38, 0.028), mats.wrenchMetal);
  wShaft.position.y = 0.08;
  const wGrip = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.15, 0.038), mats.wrenchGrip);
  wGrip.position.y = -0.08;
  const wHead = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 8, 14, Math.PI * 1.4), mats.wrenchMetal);
  wHead.position.y = 0.28;
  wrenchProp.add(wShaft, wGrip, wHead);
  wrenchProp.visible = false;
  rightArm.add(wrenchProp);

  // Dụng cụ 3: Đoạn ống đang ôm trước ngực (chế độ 'pipe')
  const pipeProp = new THREE.Group();
  pipeProp.position.set(0, 1.02, -0.34);
  const pipeCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.88, 12), mats.pipeMat);
  pipeCyl.rotation.z = Math.PI / 2;
  pipeProp.add(pipeCyl);
  [-0.38, 0.38].forEach((fx) => {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), mats.reflect);
    fl.rotation.z = Math.PI / 2;
    fl.position.x = fx;
    pipeProp.add(fl);
  });
  pipeProp.visible = false;
  bodyPivot.add(pipeProp);

  // Nhãn nổi "Bạn" phía trên đầu
  const nameBadge = createPlayerNameSprite('Bạn');
  if (nameBadge?.sprite) {
    nameBadge.sprite.position.set(0, 2.28, 0);
    root.add(nameBadge.sprite);
  }

  let repairAnimT = 0;

  function update(
    dt,
    elapsed,
    { x = 0, z = 0, yaw = 0, walkCycle = 0, isMoving = false, handsMode = 'design', pipeKind = 'water', isRepairing = false } = {}
  ) {
    if (Number.isFinite(x) && Number.isFinite(z)) {
      root.position.set(x, 0, z);
    }
    if (Number.isFinite(yaw)) {
      root.rotation.y = yaw;
    }

    // Đồng bộ dụng cụ cầm tay với trạng thái góc nhìn thứ 1
    tabletProp.visible = handsMode === 'design';
    wrenchProp.visible = handsMode === 'repair';
    pipeProp.visible = handsMode === 'pipe';
    if (handsMode === 'pipe') {
      const preset = AVATAR_PIPE_COLORS[pipeKind] || AVATAR_PIPE_COLORS.water;
      mats.pipeMat.color.setHex(preset.main);
      mats.pipeMat.emissive.setHex(preset.emissive);
    }

    // Hoạt ảnh bước chân + vung tay mượt mà
    const swing = isMoving ? Math.sin(walkCycle) : 0;
    const damp = Math.min(1, dt * 14);
    const targetLeg = swing * 0.62;
    leftLeg.rotation.x += (targetLeg - leftLeg.rotation.x) * damp;
    rightLeg.rotation.x += (-targetLeg - rightLeg.rotation.x) * damp;

    if (handsMode === 'pipe') {
      leftArm.rotation.x += (0.85 - leftArm.rotation.x) * damp;
      rightArm.rotation.x += (0.85 - rightArm.rotation.x) * damp;
      leftArm.rotation.z += (0.18 - leftArm.rotation.z) * damp;
      rightArm.rotation.z += (-0.18 - rightArm.rotation.z) * damp;
    } else if (handsMode === 'repair') {
      repairAnimT += dt;
      const crank = isRepairing ? Math.sin(repairAnimT * 15) * 0.55 : Math.sin(elapsed * 3.5) * 0.12;
      leftArm.rotation.x += (-swing * 0.45 - leftArm.rotation.x) * damp;
      rightArm.rotation.x += (0.95 + crank - rightArm.rotation.x) * damp;
      leftArm.rotation.z += (0 - leftArm.rotation.z) * damp;
      rightArm.rotation.z += (0 - rightArm.rotation.z) * damp;
    } else {
      // Cầm máy tính bảng tay trái, tay phải vung theo nhịp chạy
      const targetLeftArm = isMoving ? 0.62 + swing * 0.14 : 0.68;
      const targetRightArm = isMoving ? swing * 0.55 : Math.sin(elapsed * 2.2) * 0.05;
      leftArm.rotation.x += (targetLeftArm - leftArm.rotation.x) * damp;
      rightArm.rotation.x += (targetRightArm - rightArm.rotation.x) * damp;
      leftArm.rotation.z += (0.08 - leftArm.rotation.z) * damp;
      rightArm.rotation.z += (0 - rightArm.rotation.z) * damp;
    }

    const bob = isMoving ? Math.abs(Math.sin(walkCycle)) * 0.065 : Math.sin(elapsed * 2.4) * 0.015;
    bodyPivot.position.y = bob;

    // Nhịp thở vòng sáng xanh ngọc dưới chân + nhãn "Bạn"
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
    const ringSc = 0.96 + pulse * 0.12;
    footRingGroup.scale.set(ringSc, 1, ringSc);
    mats.ringOuter.opacity = 0.72 + pulse * 0.28;
    if (nameBadge?.sprite) {
      nameBadge.sprite.position.y = 2.28 + bob + Math.sin(elapsed * 3.2) * 0.04;
    }
  }

  function dispose() {
    if (nameBadge?.tex) nameBadge.tex.dispose();
    if (nameBadge?.mat) nameBadge.mat.dispose();
    Object.values(mats).forEach((m) => m.dispose?.());
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }

  return { group: root, update, dispose };
}

// ---------------------------------------------------------------------------
// Component chính: PlantSandbox3D
// ---------------------------------------------------------------------------
export default function PlantSandbox3D({
  level,
  placedTanks = [],
  pipes = [],
  blueprintSlots = [],
  targetBeacon = null,
  handsMode = 'design',
  carriedPipeKind = 'water',
  isRepairing = false,
  fpPaused = false,
  fpLookTarget = null,
  playerPoseRef = null,
  tankBoundsRef = null,
  selectedPipeId = null,
  placingType = null,
  placingRotationDeg = 0,
  selectedTankId = null,
  movingTankId = null,
  tankStatusMap = {},
  tankEvalMap = {},
  liveFlowState = null,
  simVisualState = null,
  walkthroughMode = true,
  canWalkthrough = true,
  onToggleWalkthrough,
  onPlaceTank,
  onSelectTank,
  onEditSelected,
  onInspectSelected,
  onMoveTank,
  onRotateSelected,
  onDeleteSelected,
  onConnectNodes,
  onSelectPipe,
  onDeletePipe,
  onInvalidPlacement,
  onRescueTap,
  onDragHint,
}) {
  const containerRef = useRef(null);
  const floatingActionsRef = useRef(null);
  const floatingPipeDelRef = useRef(null);
  const rescueBtnRefs = useRef(new Map());
  const floatPopupRefs = useRef(new Map());
  const joyPadRef = useRef(null);
  const joyKnobRef = useRef(null);
  const joyPointerIdRef = useRef(null);
  const fallbackBoundsMapRef = useRef(new Map());

  const [freeRotate3D, setFreeRotate3D] = useState(false);
  const [nearbyTankInfo, setNearbyTankInfo] = useState(null);
  const [isTouchDevice] = useState(
    () =>
      typeof window !== 'undefined' &&
      ('ontouchstart' in window ||
        (navigator && navigator.maxTouchPoints > 0) ||
        window.matchMedia?.('(pointer: coarse)')?.matches)
  );

  const stateRef = useRef({});
  stateRef.current = {
    level,
    placedTanks,
    pipes,
    blueprintSlots,
    targetBeacon,
    handsMode,
    carriedPipeKind,
    isRepairing,
    fpPaused,
    playerPoseRef,
    tankBoundsRef,
    selectedPipeId,
    placingType,
    placingRotationDeg,
    selectedTankId,
    movingTankId,
    tankStatusMap,
    tankEvalMap,
    liveFlowState,
    simVisualState,
    walkthroughMode,
    freeRotate3D,
    onToggleWalkthrough,
    onPlaceTank,
    onSelectTank,
    onInspectSelected,
    onMoveTank,
    onConnectNodes,
    onSelectPipe,
    onInvalidPlacement,
    onRescueTap,
    onDragHint,
  };

  const sceneRefs = useRef({
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    tanksRoot: null,
    pipesRoot: null,
    ghostSlotsRoot: null,
    beaconGroup: null,
    previewRoot: null,
    effectsRoot: null,
    simFxRoot: null,
    dragGuideRoot: null,
    dragGuideLine: null,
    dragTargetRing: null,
    dragStartRing: null,
    selectionRing: null,
    portalGroups: [],
    outWaterMat: null,
    riverMat: null,
    tankMeshes: new Map(),
    pipeMeshes: new Map(),
    ghostPreview: null,
    dustEffects: [],
    explosions: [],
    rescueBursts: [],
    smokePuffs: [],
    fireworks: [],
    alertSprites: new Map(),
    triggeredExplosions: new Set(),
    triggeredRescues: new Set(),
    fireworkTimer: 0,
    shakePower: 0,
    riverTex: null,
    arrowTex: null,
    outfallRipple: null,
    livingEnv: null,
    fpController: null,
    fpHands: null,
    cameraTween: null,
    wasSimRunning: false,
  });

  // 1) Khởi tạo Scene 3D tương phản cao + Camera 2.5D cố định
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    const aspect = width / height;
    const isMobile =
      typeof window !== 'undefined' &&
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768);

    const scene = new THREE.Scene();
    // Phong cách Sa bàn Kiến trúc Ban ngày (Daylight Architectural Diorama) sáng đẹp, có chiều sâu
    scene.background = new THREE.Color('#dbeafe');
    scene.fog = new THREE.FogExp2(0xe2e8f0, 0.0024);

    const camera = new THREE.PerspectiveCamera(44, aspect, 0.05, 240);
    const isoPose = computeIsometricCameraPose(aspect);
    camera.position.copy(isoPose.pos);
    // Đưa camera vào scene để Tay Kỹ sư 3D (con của camera) luôn hiển thị sắc nét
    scene.add(camera);
    const fpHands = createFirstPersonHands();
    fpHands.group.visible = Boolean(stateRef.current.walkthroughMode);
    camera.add(fpHands.group);

    // Nhân vật 3D của người chơi (hiện ở góc nhìn Toàn cảnh, ẩn khi ở góc nhìn Thứ 1)
    const playerAvatar = createPlayerAvatar();
    playerAvatar.group.visible = !stateRef.current.walkthroughMode;
    scene.add(playerAvatar.group);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const maxAniso = renderer.capabilities.getMaxAnisotropy?.() || 4;
    setMaxAnisotropy(maxAniso);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Giữ RoomEnvironment nhẹ để bề mặt Inox 304/316, Thép sơn & kính mặt cắt phản chiếu trong trẻo không bị đen
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader?.();
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.88;
    roomEnv.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    pmremGenerator.dispose();

    // Hệ đèn Ban ngày Sa bàn Kiến trúc: bầu trời sáng dịu + nắng xiên ấm (#fffbeb, cường độ 1.4) đổ bóng mềm sắc nét
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x86efac, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.4);
    sunLight.position.set(18, 28, 16);
    sunLight.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 105;
    sunLight.shadow.camera.left = -38;
    sunLight.shadow.camera.right = 38;
    sunLight.shadow.camera.top = 34;
    sunLight.shadow.camera.bottom = -32;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    // Đèn rọi nhẹ phía trước (+Z) làm sáng trong trẻo các mặt cắt kính bể
    const cutawayFillLight = new THREE.DirectionalLight(0xe0f2fe, 0.62);
    cutawayFillLight.position.set(-14, 15, 22);
    scene.add(cutawayFillLight);

    const riverRimLight = new THREE.DirectionalLight(0xbae6fd, 0.42);
    riverRimLight.position.set(22, 12, -10);
    scene.add(riverRimLight);

    // OrbitControls khóa xoay mặc định (chuẩn 2.5D di động: kéo vùng đất trống = trượt, 2 ngón = phóng to/thu nhỏ)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(isoPose.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.screenSpacePanning = false; // Luôn trượt êm trên mặt phẳng ngang XZ
    controls.enableRotate = false;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.minDistance = 12;
    controls.maxDistance = 68;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    // Thảm cỏ công viên xanh dịu (#86efac / #6ee7b7) dừng đúng mép bờ kè đá + Dòng sông xanh ngọc trong có vệt sóng sáng
    const grassTex = createParkGrassTexture();
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 130),
      new THREE.MeshStandardMaterial({
        map: grassTex || null,
        color: grassTex ? 0xffffff : 0x86efac,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.set(-46.12, -0.06, -3);
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    const embankment = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 2.0, 130),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 })
    );
    embankment.position.set(GRID_WORLD_WIDTH * 0.5 + 1.45, -1.4, -3);
    embankment.rotation.z = -0.35;
    embankment.receiveShadow = true;
    scene.add(embankment);

    const riverTex = createRiverTexture();
    const arrowTex = createPipeArrowTexture();
    const riverMat = new THREE.MeshStandardMaterial({
      map: riverTex,
      color: 0xffffff,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.16,
      roughness: 0.14,
      metalness: 0.08,
    });
    const river = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 130), riverMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(24.2, -0.58, -3);
    river.receiveShadow = true;
    scene.add(river);

    const outfallRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 1.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outfallRipple.rotation.x = -Math.PI / 2;
    outfallRipple.position.set(GRID_WORLD_WIDTH * 0.5 + 2.95, -0.51, 0);
    scene.add(outfallRipple);

    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(GRID_WORLD_WIDTH + 0.85, 0.24, GRID_WORLD_DEPTH + 0.85),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.06 })
    );
    curb.position.y = -0.14;
    curb.receiveShadow = true;
    scene.add(curb);

    const levelId = level?.id || 'L1_DOMESTIC';
    const padTex = createBuildPadTexture(levelId);
    const buildPad = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID_WORLD_WIDTH, GRID_WORLD_DEPTH),
      new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.86, metalness: 0.05 })
    );
    buildPad.rotation.x = -Math.PI / 2;
    buildPad.position.y = 0.002;
    buildPad.receiveShadow = true;
    scene.add(buildPad);

    const livingEnv = createLivingEnvironment({ levelId, isMobile });
    scene.add(livingEnv.group);
    const portalsRes = buildFixedPortalsGroup(levelId);
    scene.add(portalsRes.group);
    const utilitiesRes = buildFixedUtilitiesGroup();
    scene.add(utilitiesRes.group);
    scene.add(buildObstaclesGroup(levelId));

    const ghostSlotsRoot = new THREE.Group();
    const tanksRoot = new THREE.Group();
    const pipesRoot = new THREE.Group();
    const previewRoot = new THREE.Group();
    const effectsRoot = new THREE.Group();
    const simFxRoot = new THREE.Group();
    const dragGuideRoot = new THREE.Group();
    scene.add(ghostSlotsRoot, tanksRoot, pipesRoot, previewRoot, effectsRoot, simFxRoot, dragGuideRoot);

    // Cột sáng định vị 3D (Beacon + khung hologram mờ) cho mục tiêu hiện tại ở Góc nhìn Thứ 1
    const beaconGroup = new THREE.Group();
    beaconGroup.visible = false;
    const beaconBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.56, 7.2, 18, 1, true), beaconBeamMat);
    beaconBeam.position.y = 3.6;
    beaconBeam.name = 'beaconBeam';
    beaconGroup.add(beaconBeam);

    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.24, 32), beaconRingMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.08;
    beaconRing.name = 'beaconRing';
    beaconGroup.add(beaconRing);

    const beaconHoloMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const beaconHolo = new THREE.Mesh(new THREE.BoxGeometry(1, 1.35, 1), beaconHoloMat);
    beaconHolo.position.y = 0.7;
    beaconHolo.name = 'beaconHolo';
    beaconGroup.add(beaconHolo);
    scene.add(beaconGroup);

    // Các ô vị trí dự kiến trên mặt bằng cho mọi màn chơi (theo blueprintSlots)
    (stateRef.current.blueprintSlots || []).forEach((slot) => {
      const spec = SANDBOX_TANK_CATALOG[slot.moduleType];
      if (!spec) return;
      const dims = getRotatedDimensions(slot.moduleType, slot.rotationDeg);
      const fp = footprintToWorld(slot.col, slot.row, dims.gridW, dims.gridD);
      const tex = createGhostSlotTexture(slot.labelVi, spec.accentHex);
      if (!tex) return;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(fp.width - 0.14, fp.depth - 0.14),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.88, depthWrite: false })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(fp.x, 0.032, fp.z);
      mesh.userData.slot = slot;
      ghostSlotsRoot.add(mesh);
    });

    // Vòng sáng dẫn hướng khi vuốt nối ống từ Bể A -> Bể B (chuẩn Mini Metro)
    const dragStartRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.18, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    dragStartRing.rotation.x = -Math.PI / 2;
    dragStartRing.position.y = 0.12;
    dragStartRing.visible = false;
    dragGuideRoot.add(dragStartRing);

    const dragTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.32, 28),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    dragTargetRing.rotation.x = -Math.PI / 2;
    dragTargetRing.position.y = 0.14;
    dragTargetRing.visible = false;
    dragGuideRoot.add(dragTargetRing);

    // Viền chọn bể phát sáng
    const selectionRing = new THREE.Group();
    selectionRing.visible = false;
    const selBorderMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
    const selGlowMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), selGlowMat);
    selFill.rotation.x = -Math.PI / 2;
    selFill.position.y = 0.045;
    selFill.name = 'selFill';
    selectionRing.add(selFill);

    const edgesBarGeo = new THREE.BoxGeometry(1, 0.1, 0.1);
    ['top', 'bottom', 'left', 'right'].forEach((edgeName) => {
      const bar = new THREE.Mesh(edgesBarGeo, selBorderMat);
      bar.name = edgeName;
      bar.position.y = 0.07;
      selectionRing.add(bar);
    });
    scene.add(selectionRing);

    const fpController = createFirstPersonController({
      camera,
      domElement: renderer.domElement,
      onExitRequest: () => stateRef.current.onToggleWalkthrough?.(false),
      onNearbyTankChange: (info) => setNearbyTankInfo(info),
    });

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      tanksRoot,
      pipesRoot,
      ghostSlotsRoot,
      beaconGroup,
      previewRoot,
      effectsRoot,
      simFxRoot,
      dragGuideRoot,
      dragGuideLine: null,
      dragTargetRing,
      dragStartRing,
      selectionRing,
      portalGroups: [portalsRes.inGroup, portalsRes.outGroup, utilitiesRes.blowerGroup, utilitiesRes.chemGroup],
      outWaterMat: portalsRes.outWaterMat,
      riverMat,
      tankMeshes: new Map(),
      pipeMeshes: new Map(),
      ghostPreview: null,
      dustEffects: [],
      explosions: [],
      rescueBursts: [],
      smokePuffs: [],
      fireworks: [],
      alertSprites: new Map(),
      triggeredExplosions: new Set(),
      triggeredRescues: new Set(),
      fireworkTimer: 0,
      shakePower: 0,
      riverTex,
      arrowTex,
      outfallRipple,
      livingEnv,
      fpController,
      fpHands,
      playerAvatar,
      cameraTween: null,
      wasSimRunning: false,
    };

    if (stateRef.current.walkthroughMode) {
      controls.enabled = false;
      ghostSlotsRoot.visible = true;
      camera.fov = 60;
      camera.near = 0.05;
      camera.far = 240;
      camera.updateProjectionMatrix();
      fpHands.group.visible = true;
      playerAvatar.group.visible = false;
      fpController.enable({ resetPose: true, smoothFromCamera: false, mode: 'first_person' });
    } else {
      controls.enabled = true;
      fpHands.group.visible = false;
      playerAvatar.group.visible = true;
      fpController.enable({ resetPose: true, smoothFromCamera: false, mode: 'overview' });
    }
    const initPose = fpController.getPosition();
    if (stateRef.current.playerPoseRef) {
      stateRef.current.playerPoseRef.current = initPose;
    }
    playerAvatar.update(0.016, 0, {
      x: initPose.x,
      z: initPose.z,
      yaw: initPose.yaw,
      walkCycle: 0,
      isMoving: false,
      handsMode: stateRef.current.handsMode || 'design',
      pipeKind: stateRef.current.carriedPipeKind || 'water',
      isRepairing: false,
    });

    // ---- Helper hiệu ứng nổ, tia sáng cứu bể & pháo hoa ----
    const spawnExplosion = (x, y, z) => {
      const refs = sceneRefs.current;
      const count = 30;
      const geo = new THREE.DodecahedronGeometry(0.2, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xef4444,
        emissiveIntensity: 0.95,
        roughness: 0.35,
      });
      const inst = new THREE.InstancedMesh(geo, mat, count);
      const particles = [];
      for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const speed = 2.8 + Math.random() * 4.8;
        particles.push({
          x,
          y: y + 0.35,
          z,
          vx: Math.cos(ang) * speed,
          vy: 3.6 + Math.random() * 5.0,
          vz: Math.sin(ang) * speed,
          scale: 0.75 + Math.random() * 1.15,
        });
      }
      refs.simFxRoot.add(inst);
      refs.explosions.push({ instMesh: inst, particles, age: 0, maxAge: 1.45 });
      refs.shakePower = Math.max(refs.shakePower, 0.65);
    };

    const spawnRescueBurst = (x, y, z) => {
      const refs = sceneRefs.current;
      const count = 26;
      const geo = new THREE.SphereGeometry(0.16, 8, 6);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 1,
      });
      const inst = new THREE.InstancedMesh(geo, mat, count);
      const particles = [];
      for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2;
        const speed = 2.2 + Math.random() * 3.4;
        particles.push({
          x,
          y: y + 0.4,
          z,
          vx: Math.cos(ang) * speed,
          vy: 2.8 + Math.random() * 3.6,
          vz: Math.sin(ang) * speed,
          scale: 0.8 + Math.random() * 0.9,
        });
      }
      // Thêm vòng sáng cứu hộ nở tung
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 1.05, 28),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.16, z);
      refs.simFxRoot.add(inst, ring);
      refs.rescueBursts.push({ instMesh: inst, mat, ring, particles, age: 0, maxAge: 0.95 });
    };

    const spawnFireworkBurst = () => {
      const refs = sceneRefs.current;
      const cx = GRID_WORLD_WIDTH * 0.5 + 7 + Math.random() * 10;
      const cy = 7.5 + Math.random() * 6.5;
      const cz = -7 + Math.random() * 14;
      const palette = [0x38bdf8, 0xfacc15, 0x34d399, 0xf472b6, 0xa78bfa, 0xfb923c];
      const hex = palette[Math.floor(Math.random() * palette.length)];

      const count = 34;
      const geo = new THREE.SphereGeometry(0.17, 6, 6);
      const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 });
      const inst = new THREE.InstancedMesh(geo, mat, count);
      const particles = [];
      for (let i = 0; i < count; i += 1) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 3.4 + Math.random() * 4.4;
        particles.push({
          x: cx,
          y: cy,
          z: cz,
          vx: Math.sin(phi) * Math.cos(theta) * speed,
          vy: Math.cos(phi) * speed,
          vz: Math.sin(phi) * Math.sin(theta) * speed,
          scale: 0.8 + Math.random() * 0.9,
        });
      }
      refs.simFxRoot.add(inst);
      refs.fireworks.push({ instMesh: inst, mat, particles, age: 0, maxAge: 1.35 });
    };

    // ---- RAYCASTER & HỆ THỐNG VUỐT 1 NGÓN NỐI ỐNG CHUẨN MINI METRO ----
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointerNdc = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();

    const activePointers = new Map();
    let tapCandidate = null;
    let dragPipe = null;

    const getNdc = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const clearDragGuideVisual = () => {
      const refs = sceneRefs.current;
      if (refs.dragGuideLine) {
        refs.dragGuideRoot.remove(refs.dragGuideLine.mesh);
        disposeObject3D(refs.dragGuideLine.mesh);
        refs.dragGuideLine = null;
      }
      if (refs.dragStartRing) refs.dragStartRing.visible = false;
      if (refs.dragTargetRing) refs.dragTargetRing.visible = false;
    };

    const updateDragGuideVisual = (dp) => {
      const refs = sceneRefs.current;
      const st = stateRef.current;
      const startAnchor = getNodeWorldAnchor(dp.startNodeId, st.placedTanks);
      if (!startAnchor) {
        clearDragGuideVisual();
        return;
      }

      // Hiện vòng sáng quanh bể nguồn
      refs.dragStartRing.visible = true;
      refs.dragStartRing.position.set(startAnchor.x, 0.14, startAnchor.z);
      const sScale = Math.max(1.0, startAnchor.radius * 0.92);
      refs.dragStartRing.scale.set(sScale, sScale, 1);

      let endX = dp.groundX;
      let endZ = dp.groundZ;
      let lineHex =
        dp.startNodeId === 'BLOWER'
          ? 0x38bdf8
          : dp.startNodeId === 'CHEM'
            ? 0xfacc15
            : 0x38bdf8;

      if (dp.hoverNodeId && dp.hoverNodeId !== dp.startNodeId) {
        const endAnchor = getNodeWorldAnchor(dp.hoverNodeId, st.placedTanks);
        if (endAnchor) {
          endX = endAnchor.x;
          endZ = endAnchor.z;
          const check = resolveSmartPipeCandidate(st.placedTanks, st.pipes, dp.startNodeId, dp.hoverNodeId);
          lineHex = check.ok
            ? check.kind === 'air'
              ? 0x38bdf8
              : check.kind === 'chemical'
                ? 0xfacc15
                : check.kind === 'sludge'
                  ? 0xf59e0b
                  : 0x34d399
            : 0xf43f5e;
          refs.dragTargetRing.visible = true;
          refs.dragTargetRing.position.set(endAnchor.x, 0.16, endAnchor.z);
          const eScale = Math.max(1.05, endAnchor.radius * 0.98);
          refs.dragTargetRing.scale.set(eScale, eScale, 1);
          refs.dragTargetRing.material.color.setHex(lineHex);
        }
      } else {
        refs.dragTargetRing.visible = true;
        refs.dragTargetRing.position.set(endX, 0.14, endZ);
        refs.dragTargetRing.scale.set(0.55, 0.55, 1);
        refs.dragTargetRing.material.color.setHex(lineHex);
      }

      // Dựng ống dẫn hướng phát sáng nối từ nguồn tới đầu ngón tay / bể đích
      if (refs.dragGuideLine) {
        refs.dragGuideRoot.remove(refs.dragGuideLine.mesh);
        disposeObject3D(refs.dragGuideLine.mesh);
        refs.dragGuideLine = null;
      }

      const p0 = new THREE.Vector3(startAnchor.x, 0.72, startAnchor.z);
      const pEnd = new THREE.Vector3(endX, 0.72, endZ);
      const dist = p0.distanceTo(pEnd);
      if (dist > 0.25) {
        const mid = p0.clone().lerp(pEnd, 0.5);
        mid.y = 1.05 + Math.min(0.65, dist * 0.06);
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, pEnd);
        const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.18, 10, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: lineHex,
          transparent: true,
          opacity: 0.92,
        });
        const mesh = new THREE.Mesh(tubeGeo, tubeMat);
        refs.dragGuideRoot.add(mesh);
        refs.dragGuideLine = { mesh };
      }
    };

    const findNodeAtPointer = (clientX, clientY, snapRadiusM = 0) => {
      const refs = sceneRefs.current;
      const st = stateRef.current;
      getNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      const candidates = [
        ...refs.portalGroups,
        ...Array.from(refs.tankMeshes.values()).map((entry) => entry.group),
      ];
      const hits = raycaster.intersectObjects(candidates, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.connectNodeId) obj = obj.parent;
        if (obj?.userData?.connectNodeId) {
          return obj.userData.connectNodeId;
        }
      }

      // Fallback hút nam châm trên mặt đất khi vuốt bằng ngón tay (cực dễ trúng trên điện thoại)
      if (snapRadiusM > 0 && raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        let bestId = null;
        let bestDist = Infinity;
        const allIds = ['IN', 'OUT', 'BLOWER', 'CHEM', ...st.placedTanks.map((t) => t.id)];
        for (const nid of allIds) {
          const anchor = getNodeWorldAnchor(nid, st.placedTanks);
          if (!anchor) continue;
          const d = Math.hypot(hitPoint.x - anchor.x, hitPoint.z - anchor.z) - anchor.radius;
          if (d < snapRadiusM && d < bestDist) {
            bestDist = d;
            bestId = nid;
          }
        }
        return bestId;
      }
      return null;
    };

    const ensureGhostPreview = (moduleType) => {
      const refs = sceneRefs.current;
      if (refs.ghostPreview && refs.ghostPreview.moduleType === moduleType) {
        return refs.ghostPreview;
      }
      if (refs.ghostPreview) {
        refs.previewRoot.remove(refs.ghostPreview.group);
        disposeObject3D(refs.ghostPreview.group);
        refs.ghostPreview = null;
      }
      if (!moduleType) return null;

      const wrapper = new THREE.Group();
      const model = buildGhostTankSilhouette(moduleType);
      const ghostMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.62,
        roughness: 0.3,
        depthWrite: false,
      });
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.material = ghostMat;
          obj.castShadow = false;
        }
      });
      wrapper.add(model);

      const spec = SANDBOX_TANK_CATALOG[moduleType] || { gridW: 1, gridD: 1 };
      const padMat = new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const padMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(spec.gridW * CELL_SIZE - 0.1, spec.gridD * CELL_SIZE - 0.1),
        padMat
      );
      padMesh.rotation.x = -Math.PI / 2;
      padMesh.position.y = 0.055;
      wrapper.add(padMesh);

      wrapper.visible = false;
      refs.previewRoot.add(wrapper);

      refs.ghostPreview = {
        group: wrapper,
        model,
        ghostMat,
        padMat,
        moduleType,
        valid: false,
        lastCol: -1,
        lastRow: -1,
        flashRedUntil: 0,
      };
      return refs.ghostPreview;
    };

    const getActivePlacementInfo = () => {
      const st = stateRef.current;
      if (st.simVisualState?.active) return null;
      if (st.movingTankId) {
        const tank = st.placedTanks.find((t) => t.id === st.movingTankId);
        if (tank) {
          return {
            mode: 'move',
            moduleType: tank.moduleType,
            rotationDeg: tank.rotationDeg,
            ignoreTankId: tank.id,
          };
        }
      }
      if (st.placingType) {
        return {
          mode: 'place',
          moduleType: st.placingType,
          rotationDeg: st.placingRotationDeg || 0,
          ignoreTankId: null,
        };
      }
      return null;
    };

    const updateGhostAtClientPos = (clientX, clientY, showEvenIfInvalid = false) => {
      const info = getActivePlacementInfo();
      const refs = sceneRefs.current;
      if (!info) {
        if (refs.ghostPreview) refs.ghostPreview.group.visible = false;
        return null;
      }

      getNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hit = raycaster.ray.intersectPlane(groundPlane, hitPoint);
      if (!hit) return null;

      const dims = getRotatedDimensions(info.moduleType, info.rotationDeg);
      const snapped = worldToSnappedOrigin(hitPoint.x, hitPoint.z, dims.gridW, dims.gridD);
      const valid = isFootprintValid(
        snapped.col,
        snapped.row,
        dims.gridW,
        dims.gridD,
        stateRef.current.placedTanks,
        info.ignoreTankId,
        levelId
      );

      const farOutside =
        snapped.col < -2 ||
        snapped.row < -2 ||
        snapped.col > GRID_COLS + 1 ||
        snapped.row > GRID_ROWS + 1;

      const preview = ensureGhostPreview(info.moduleType);
      if (!preview) return null;

      if (farOutside && !showEvenIfInvalid) {
        preview.group.visible = false;
        return { ...snapped, valid: false, info };
      }

      const fp = footprintToWorld(snapped.col, snapped.row, dims.gridW, dims.gridD);
      preview.group.visible = true;
      preview.group.position.set(fp.x, 0.02, fp.z);
      preview.group.rotation.y = (-normalizeRotationDeg(info.rotationDeg) * Math.PI) / 180;
      preview.valid = valid;
      preview.lastCol = snapped.col;
      preview.lastRow = snapped.row;

      const colorHex = valid ? 0x22c55e : 0xef4444;
      const emissiveHex = valid ? 0x16a34a : 0xdc2626;
      preview.ghostMat.color.setHex(colorHex);
      preview.ghostMat.emissive.setHex(emissiveHex);
      preview.padMat.color.setHex(colorHex);
      preview.padMat.opacity = valid ? 0.42 : 0.52;

      return { col: snapped.col, row: snapped.row, valid, info };
    };

    const handlePointerDown = (e) => {
      if (stateRef.current.walkthroughMode) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Nếu chạm 2 ngón -> lập tức hủy vuốt ống & nhường quyền cho pinch-zoom / pan
      if (activePointers.size > 1) {
        tapCandidate = null;
        if (dragPipe) {
          dragPipe = null;
          clearDragGuideVisual();
        }
        controls.enabled = true;
        return;
      }

      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') {
        tapCandidate = null;
        return;
      }

      const st = stateRef.current;
      if (st.simVisualState?.active) {
        controls.enabled = true;
        return;
      }

      // Khi KHÔNG đang chọn đặt bể mới -> chạm vào bất kỳ bể nào hoặc VÀO/RA SÔNG sẽ sẵn sàng vuốt nối ống 1 ngón!
      const placingInfo = getActivePlacementInfo();
      if (!placingInfo) {
        const hitNodeId = findNodeAtPointer(e.clientX, e.clientY, 0);
        if (hitNodeId) {
          e.stopImmediatePropagation();
          controls.enabled = false;
          getNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, camera);
          raycaster.ray.intersectPlane(groundPlane, hitPoint);
          dragPipe = {
            pointerId: e.pointerId,
            startNodeId: hitNodeId,
            startX: e.clientX,
            startY: e.clientY,
            startTime: performance.now(),
            isDragging: false,
            hoverNodeId: null,
            groundX: hitPoint.x,
            groundZ: hitPoint.z,
          };
          tapCandidate = null;
          return;
        }
      }

      controls.enabled = true;
      tapCandidate = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        moved: false,
      };
    };

    const handlePointerMove = (e) => {
      if (stateRef.current.walkthroughMode) return;
      if (dragPipe && dragPipe.pointerId === e.pointerId) {
        const dist = Math.hypot(e.clientX - dragPipe.startX, e.clientY - dragPipe.startY);
        if (!dragPipe.isDragging && dist >= 10) {
          dragPipe.isDragging = true;
          stateRef.current.onSelectTank?.(null);
          stateRef.current.onSelectPipe?.(null);
        }
        if (dragPipe.isDragging) {
          getNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
            dragPipe.groundX = hitPoint.x;
            dragPipe.groundZ = hitPoint.z;
          }
          const destId = findNodeAtPointer(e.clientX, e.clientY, 1.35);
          dragPipe.hoverNodeId = destId && destId !== dragPipe.startNodeId ? destId : null;
          updateDragGuideVisual(dragPipe);
        }
        return;
      }

      if (tapCandidate && tapCandidate.pointerId === e.pointerId) {
        const dist = Math.hypot(e.clientX - tapCandidate.startX, e.clientY - tapCandidate.startY);
        if (dist > 10) tapCandidate.moved = true;
      }
      if (e.pointerType === 'mouse' && activePointers.size === 0) {
        updateGhostAtClientPos(e.clientX, e.clientY, false);
      }
    };

    const handlePointerUp = (e) => {
      if (stateRef.current.walkthroughMode) {
        activePointers.delete(e.pointerId);
        return;
      }
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        controls.enabled = true;
      }

      const st = stateRef.current;

      // 1) Kết thúc thao tác nhấn / vuốt trên bể hoặc cổng VÀO / RA SÔNG
      if (dragPipe && dragPipe.pointerId === e.pointerId) {
        const dp = dragPipe;
        dragPipe = null;
        clearDragGuideVisual();

        if (e.type === 'pointercancel' || st.simVisualState?.active) return;

        if (dp.isDragging) {
          const finalDest = dp.hoverNodeId || findNodeAtPointer(e.clientX, e.clientY, 1.45);
          if (finalDest && finalDest !== dp.startNodeId) {
            st.onConnectNodes?.(dp.startNodeId, finalDest);
          }
          return;
        }

        // Không kéo -> kiểm tra chạm nhanh (< 220ms) mở menu nổi gọn [Chỉnh | Xoay | Xóa]
        const holdMs = performance.now() - dp.startTime;
        if (dp.startNodeId === 'BLOWER') {
          st.onDragHint?.('Giữ Trạm Thổi khí rồi vuốt sang bể Hiếu khí để nối ống Khí nén!');
        } else if (dp.startNodeId === 'CHEM') {
          st.onDragHint?.('Giữ Trạm Hóa chất rồi vuốt sang Hóa lý / Fenton / Khử trùng!');
        } else if (dp.startNodeId !== 'IN' && dp.startNodeId !== 'OUT') {
          if (holdMs <= 240) {
            st.onSelectPipe?.(null);
            st.onSelectTank?.(dp.startNodeId);
          } else {
            st.onDragHint?.('Giữ và kéo sang bể khác để nối ống trực tiếp!');
          }
        } else {
          st.onDragHint?.('Giữ vào cổng VÀO rồi kéo ngón tay sang bể đầu tiên để nối ống!');
        }
        return;
      }

      // 2) Kết thúc thao tác chạm trên mặt sân / ống
      const cand = tapCandidate;
      if (!cand || cand.pointerId !== e.pointerId) return;
      tapCandidate = null;
      if (cand.moved || e.type === 'pointercancel' || st.simVisualState?.active) return;

      // Đang chọn đặt bể hoặc di chuyển bể -> thả xuống ô xanh
      const info = getActivePlacementInfo();
      if (info) {
        const res = updateGhostAtClientPos(e.clientX, e.clientY, true);
        if (res && res.valid) {
          if (info.mode === 'move') {
            st.onMoveTank?.(info.ignoreTankId, res.col, res.row);
          } else {
            st.onPlaceTank?.(info.moduleType, res.col, res.row, info.rotationDeg);
          }
          if (sceneRefs.current.ghostPreview) {
            sceneRefs.current.ghostPreview.group.visible = false;
          }
        } else {
          if (sceneRefs.current.ghostPreview) {
            sceneRefs.current.ghostPreview.flashRedUntil = performance.now() + 550;
          }
          st.onInvalidPlacement?.();
        }
        return;
      }

      // Chạm vào đoạn ống -> hiện nút nhỏ Xóa ống
      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const pipeGroups = Array.from(sceneRefs.current.pipeMeshes.values()).map((p) => p.group);
      const pipeHits = raycaster.intersectObjects(pipeGroups, true);
      if (pipeHits.length > 0) {
        let obj = pipeHits[0].object;
        while (obj && !obj.userData?.pipeId) obj = obj.parent;
        if (obj?.userData?.pipeId) {
          st.onSelectTank?.(null);
          st.onSelectPipe?.(obj.userData.pipeId);
          return;
        }
      }

      st.onSelectTank?.(null);
      st.onSelectPipe?.(null);
    };

    const handlePointerLeave = () => {
      if (sceneRefs.current.ghostPreview && performance.now() > sceneRefs.current.ghostPreview.flashRedUntil) {
        sceneRefs.current.ghostPreview.group.visible = false;
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', handlePointerDown, { capture: true });
    dom.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    dom.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // ---- ANIMATION LOOP (60fps) ----
    let rafId = 0;
    const clock = new THREE.Clock();
    const tmpVec = new THREE.Vector3();
    const dummyInst = new THREE.Object3D();
    const healthyRiverColor = new THREE.Color('#ffffff');
    const healthyRiverEmissive = new THREE.Color('#06b6d4');
    const murkyRiverColor = new THREE.Color('#b45309');
    const murkyRiverEmissive = new THREE.Color('#713f12');

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const nowMs = performance.now();
      const refs = sceneRefs.current;
      const st = stateRef.current;
      const sim = st.simVisualState;
      const liveFlow = st.liveFlowState;

      // Khi nhấn giữ bể > 180ms chưa kéo -> bật vòng sáng gợi ý kéo nối ống
      if (dragPipe && !dragPipe.isDragging && nowMs - dragPipe.startTime > 170) {
        const anchor = getNodeWorldAnchor(dragPipe.startNodeId, st.placedTanks);
        if (anchor && refs.dragStartRing) {
          refs.dragStartRing.visible = true;
          refs.dragStartRing.position.set(anchor.x, 0.14, anchor.z);
          const pulse = Math.max(1, anchor.radius * 0.92) * (1 + Math.sin(elapsed * 10) * 0.08);
          refs.dragStartRing.scale.set(pulse, pulse, 1);
        }
      }

      // Luôn cập nhật FirstPersonController ở CẢ Góc nhìn Thứ 1 lẫn Toàn cảnh
      // để người chơi điều khiển nhân vật chạy bằng WASD / Joystick ngay khi xem Toàn cảnh!
      const isSimNow = Boolean(sim?.active);
      const liveBoundsMap = st.tankBoundsRef?.current || fallbackBoundsMapRef.current;

      if (refs.fpController?.isActive()) {
        refs.fpController.update(dt, {
          placedTanks: st.placedTanks,
          levelId: st.level?.id || 'L1_DOMESTIC',
          liveTankBoundsMap: liveBoundsMap,
          overviewCamera: st.walkthroughMode ? null : camera,
        });
      }
      const fpPose = refs.fpController?.getPosition?.() || {
        x: -6.8,
        y: 1.75,
        z: 9.25,
        yaw: -0.5,
        pitch: -0.05,
        isMoving: false,
        walkCycle: 0,
      };
      if (st.playerPoseRef) {
        st.playerPoseRef.current = fpPose;
      }

      if (st.walkthroughMode && refs.fpController?.isActive()) {
        if (refs.playerAvatar) refs.playerAvatar.group.visible = false;
        if (refs.fpHands) {
          refs.fpHands.group.visible = true;
          refs.fpHands.setMode(st.handsMode || 'design', { pipeKind: st.carriedPipeKind || 'water' });
          refs.fpHands.update(dt, elapsed, {
            walkCycle: fpPose.walkCycle || 0,
            isMoving: Boolean(fpPose.isMoving),
            isRepairing: Boolean(st.isRepairing),
          });
        }
        // Rung nhẹ camera khi có sự cố nổ gần kỹ sư
        if (refs.shakePower > 0.005) {
          camera.position.x += (Math.random() - 0.5) * refs.shakePower * 0.35;
          camera.position.y += (Math.random() - 0.5) * refs.shakePower * 0.25;
          refs.shakePower = Math.max(0, refs.shakePower - dt * 1.4);
        }
      } else {
        if (refs.fpHands) refs.fpHands.group.visible = false;
        if (refs.playerAvatar) {
          refs.playerAvatar.group.visible = true;
          refs.playerAvatar.update(dt, elapsed, {
            x: fpPose.x,
            z: fpPose.z,
            yaw: fpPose.yaw,
            walkCycle: fpPose.walkCycle || 0,
            isMoving: Boolean(fpPose.isMoving),
            handsMode: st.handsMode || 'design',
            pipeKind: st.carriedPipeKind || 'water',
            isRepairing: Boolean(st.isRepairing),
          });
        }
        if (isSimNow && !refs.wasSimRunning) {
          const pose = computeIsometricCameraPose(camera.aspect);
          refs.cameraTween = {
            t: 0,
            dur: 0.75,
            fromPos: camera.position.clone(),
            toPos: pose.pos,
            fromTarget: controls.target.clone(),
            toTarget: pose.target,
          };
        }
        refs.wasSimRunning = isSimNow;

        if (refs.cameraTween) {
          refs.cameraTween.t += dt / refs.cameraTween.dur;
          const p = Math.min(1, refs.cameraTween.t);
          const ease = 1 - Math.pow(1 - p, 3);
          camera.position.lerpVectors(refs.cameraTween.fromPos, refs.cameraTween.toPos, ease);
          controls.target.lerpVectors(refs.cameraTween.fromTarget, refs.cameraTween.toTarget, ease);
          if (p >= 1) refs.cameraTween = null;
        }

        controls.update();

        // Giới hạn vùng kéo trượt để người chơi không bao giờ kéo lạc khỏi sân
        controls.target.x = Math.max(-15, Math.min(16, controls.target.x));
        controls.target.z = Math.max(-14, Math.min(11, controls.target.z));

        // Rung camera khi bể nổ
        if (refs.shakePower > 0.005) {
          camera.position.x += (Math.random() - 0.5) * refs.shakePower;
          camera.position.y += (Math.random() - 0.5) * refs.shakePower * 0.7;
          refs.shakePower = Math.max(0, refs.shakePower - dt * 1.15);
        }
      }

      // Cập nhật Cột sáng định vị 3D (Beacon + khung hologram mờ) cho mục tiêu hiện tại
      if (refs.beaconGroup) {
        const tb = st.targetBeacon;
        if (tb && Number.isFinite(tb.x) && Number.isFinite(tb.z) && !isSimNow) {
          refs.beaconGroup.visible = true;
          refs.beaconGroup.position.set(tb.x, 0, tb.z);
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
          const hexColor = new THREE.Color(tb.colorHex || '#facc15');
          const beam = refs.beaconGroup.getObjectByName('beaconBeam');
          const ring = refs.beaconGroup.getObjectByName('beaconRing');
          const holo = refs.beaconGroup.getObjectByName('beaconHolo');
          if (beam?.material) {
            beam.material.color.copy(hexColor);
            beam.material.opacity = 0.16 + pulse * 0.22;
          }
          if (ring?.material) {
            ring.material.color.copy(hexColor);
            ring.material.opacity = 0.55 + pulse * 0.4;
            const rs = Math.max(0.95, Math.max(tb.width || 2.2, tb.depth || 2.2) * 0.48) * (0.94 + pulse * 0.14);
            ring.scale.set(rs, rs, 1);
          }
          if (holo?.material) {
            holo.visible = Boolean(tb.showHoloBox);
            holo.material.color.copy(hexColor);
            holo.material.opacity = 0.32 + pulse * 0.28;
            holo.scale.set(tb.width || 2.0, 1.35 + pulse * 0.12, tb.depth || 2.0);
          }
        } else {
          refs.beaconGroup.visible = false;
        }
      }

      // 1) Dòng sông, cảnh quan sống động (xe cộ 2 chiều, bảo vệ, kỹ sư tuần tra, quạt/khói/thuyền) & màu nước sông
      if (refs.riverTex) refs.riverTex.offset.y -= dt * 0.26;
      refs.livingEnv?.update(dt, elapsed);
      if (refs.riverMat) {
        const isMurky = Boolean(sim?.active && sim.riverMurky);
        refs.riverMat.color.lerp(isMurky ? murkyRiverColor : healthyRiverColor, dt * 3.5);
        refs.riverMat.emissive.lerp(isMurky ? murkyRiverEmissive : healthyRiverEmissive, dt * 3.5);
      }

      // Cửa xả RA SÔNG + sóng đổ ra sông (sáng rực ngay khi nối thông tới RA SÔNG!)
      const outfallFlowing = sim?.active ? Boolean(sim.outfallFlowing) : Boolean(liveFlow?.reachedOut);
      const outHex = sim?.active
        ? sim.outfallColorHex || '#22d3ee'
        : outfallFlowing
          ? liveFlow?.outfallColorHex || '#22d3ee'
          : '#94a3b8';

      if (refs.outWaterMat) {
        refs.outWaterMat.color.lerp(new THREE.Color(outHex), dt * 5);
        refs.outWaterMat.emissive.lerp(new THREE.Color(outfallFlowing ? outHex : '#475569'), dt * 5);
        refs.outWaterMat.emissiveIntensity = outfallFlowing ? 0.3 : 0.04;
      }
      if (refs.outfallRipple) {
        if (outfallFlowing) {
          const phase = (elapsed * 0.95) % 1;
          const s = 0.85 + phase * 1.65;
          refs.outfallRipple.scale.set(s, s, 1);
          refs.outfallRipple.material.color.lerp(new THREE.Color(outHex), dt * 5);
          refs.outfallRipple.material.opacity = Math.max(0, 0.72 * (1 - phase));
        } else {
          refs.outfallRipple.material.opacity = 0;
        }
      }

      // 2) Ô gợi ý mờ Màn 1
      refs.ghostSlotsRoot.children.forEach((slotMesh, i) => {
        if (slotMesh.visible && slotMesh.material) {
          slotMesh.material.opacity = 0.72 + Math.sin(elapsed * 2.6 + i * 0.9) * 0.2;
        }
      });

      // 3) Hiệu ứng NƯỚC / KHÍ / HÓA CHẤT / BÙN CHẢY SỐNG NGAY LẬP TỨC trên ống 3D
      refs.pipeMeshes.forEach((entry, pipeId) => {
        const isSelected = st.selectedPipeId === pipeId;
        let flowing = false;
        let targetHex =
          entry.kind === 'air'
            ? '#0284c7'
            : entry.kind === 'chemical'
              ? '#eab308'
              : entry.kind === 'sludge'
                ? '#92400e'
                : '#64748b';

        if (sim?.active) {
          const sp = sim.pipeStates?.[pipeId];
          flowing = Boolean(sp?.flowing);
          if (sp?.colorHex) targetHex = sp.colorHex;
        } else if (liveFlow) {
          flowing = Boolean(liveFlow.pipeFlowing?.[pipeId]);
          if (flowing && liveFlow.pipeColors?.[pipeId]) {
            targetHex = liveFlow.pipeColors[pipeId];
          }
        }

        const speed = flowing ? (entry.kind === 'air' ? 2.6 : sim?.active ? 2.05 : 1.45) : 0;
        if (entry.coreTex && speed > 0) {
          entry.coreTex.offset.x -= dt * speed;
        }

        if (entry.coreMat) {
          if (isSelected && !sim?.active) {
            entry.coreMat.color.setHex(0xfacc15);
            entry.coreMat.emissive.setHex(0xfacc15);
            entry.coreMat.emissiveIntensity = 0.9;
          } else {
            const c = new THREE.Color(targetHex);
            entry.coreMat.color.lerp(c, dt * 6);
            entry.coreMat.emissive.lerp(flowing ? c : new THREE.Color('#334155'), dt * 6);
            entry.coreMat.emissiveIntensity = flowing
              ? targetHex === '#38f2ff' || entry.kind === 'air' || entry.kind === 'chemical'
                ? 0.36
                : 0.24
              : 0.04;
          }
        }
      });

      // Bản đồ bể đang có sự cố cần cứu hộ (Active Rescues)
      const activeRescueByTank = new Map();
      if (sim?.active && Array.isArray(sim.activeRescues)) {
        sim.activeRescues.forEach((r) => activeRescueByTank.set(r.tankId, r));
      }

      // Kích hoạt tia sáng cứu bể nếu người chơi vừa bấm cứu thành công
      if (sim?.active && Array.isArray(sim.rescueTriggerIds)) {
        sim.rescueTriggerIds.forEach((item) => {
          if (!refs.triggeredRescues.has(item.id)) {
            refs.triggeredRescues.add(item.id);
            const tEntry = refs.tankMeshes.get(item.tankId);
            if (tEntry) {
              const spec = SANDBOX_TANK_CATALOG[tEntry.moduleType] || { heightM: 1.4 };
              spawnRescueBurst(tEntry.group.position.x, spec.heightM * 0.9, tEntry.group.position.z);
            }
          }
        });
      }

      // 4) Cập nhật từng bể PBR mặt cắt: khô/ướt tức thì + vật liệu PBR thật + ăn mòn + rung chớp đỏ cứu hộ + nổ
      const tankById = new Map();
      if (Array.isArray(st.placedTanks)) {
        st.placedTanks.forEach((tk) => tankById.set(tk.id, tk));
      }

      refs.tankMeshes.forEach((entry, tankId) => {
        const { group, animT } = entry;
        const baseX = entry.baseX ?? group.position.x;
        const baseZ = entry.baseZ ?? group.position.z;
        const tankData = tankById.get(tankId);
        const tankEval = st.tankEvalMap?.[tankId] || group.userData.fallbackEval || null;
        const fittedH = group.userData.fittedHeight || SANDBOX_TANK_CATALOG[entry.moduleType]?.heightM || 1.5;

        if (animT < 1) {
          entry.animT = Math.min(1, animT + dt / 0.36);
          const t = entry.animT;
          let sc;
          if (t < 0.6) {
            const p = t / 0.6;
            sc = 0.2 + 0.9 * (1 - Math.pow(1 - p, 3));
          } else {
            const p = (t - 0.6) / 0.4;
            sc = 1.0 + Math.sin((1 - p) * Math.PI * 1.2) * 0.08 * (1 - p);
          }
          group.scale.set(sc, sc, sc);
          group.position.set(baseX, Math.max(0, (1 - t) * (1 - t) * 0.55), baseZ);
        } else {
          group.scale.set(1, 1, 1);
          group.position.set(baseX, 0, baseZ);
        }

        const tSim = sim?.active ? sim.tankStates?.[tankId] : null;
        const activeRescue = activeRescueByTank.get(tankId) || null;
        const isLiveWet = sim?.active ? Boolean(tSim?.hasWater) : Boolean(liveFlow?.tankWet?.[tankId]);
        const hasAir = Boolean(liveFlow?.tankAir?.[tankId]);
        const hasChem = Boolean(liveFlow?.tankChem?.[tankId]);

        // Cập nhật trực tiếp mô hình mặt cắt 3D PBR từ modelKit (vân vật liệu, ăn mòn, mực nước khô/ướt, cánh khuấy, bọt khí, lửa Flare)
        const pbrModel = group.userData.pbrModel;
        if (pbrModel) {
          const liveParams = sanitizeTankParamsForModule(
            entry.moduleType,
            tankData?.params || entry.lastParams || {}
          );
          const evalVe = tankEval?.visualEffects || {};
          const matStatus = tankEval?.materialEval?.status || 'optimal';
          const isCorrodedNow =
            matStatus === 'severe_corrosion' ||
            matStatus === 'moderate_corrosion' ||
            Boolean(tSim?.corroded);

          const liveVe = sanitizeRecordFinite({
            ...evalVe,
            waterColorHex:
              tSim?.waterColorHex ||
              (isLiveWet ? liveFlow?.tankColors?.[tankId] || evalVe.waterColorHex : '#93c5fd'),
            corrosionVisual: tSim?.corroded
              ? tSim.corrosionVisual || evalVe.corrosionVisual || 'heavy_rust'
              : evalVe.corrosionVisual || 'none',
            corrosionLevel: tSim?.corroded
              ? Math.max(0.78, evalVe.corrosionLevel || 0)
              : evalVe.corrosionLevel || 0,
            isOverflowing: Boolean(tSim?.failed || activeRescue || (isLiveWet && evalVe.isOverflowing)),
            equipmentBroken: Boolean(tSim?.failed || evalVe.equipmentBroken),
            waterQualityState: tSim?.failed ? 'septic_black_dead' : evalVe.waterQualityState || 'normal',
          });

          const liveMetrics = sanitizeRecordFinite({ ...(tankEval?.calculatedMetrics || {}) });
          if (entry.moduleType === 'UASB') {
            liveMetrics.biogasNm3Day =
              isLiveWet && !tSim?.flareExtinguished && !tSim?.failed
                ? Math.max(liveMetrics.biogasNm3Day || 0, 140)
                : 0;
          }

          try {
            pbrModel.update(dt, elapsed, liveParams, liveVe, liveMetrics, {
              compactMode: true,
              showFlowPath: false,
              showCutaway: true,
              isDry: !isLiveWet,
              hasAir,
              hasChem,
            });
          } catch (err) {
            if (!entry.errLogged) {
              entry.errLogged = true;
              console.error('[PlantSandbox3D] Lỗi cập nhật mô hình PBR cho bể:', entry.moduleType, err);
            }
          }

          // Chuẩn hóa scale & căn tâm an toàn trên innerModelGroup (outerAnchorGroup đứng yên 100%!)
          const gv = pbrModel.group.userData.getGeoVersion?.() ?? 0;
          const nextSizeFactor = getTankSizeFactor(entry.moduleType, liveParams);
          if (gv !== entry.lastGeoVersion) {
            applySafeTankSizing(group, entry.moduleType, liveParams, {
              immediate: true,
              liveBoundsMap,
              baseX,
              baseZ,
              rotationDeg: entry.rotationDeg,
            });
            entry.lastGeoVersion = gv;
            entry.lastSizeFactor = nextSizeFactor;
          } else if (group.userData.innerModelGroup) {
            if (Math.abs(nextSizeFactor - (entry.lastSizeFactor ?? nextSizeFactor)) > 0.002) {
              applySafeTankSizing(group, entry.moduleType, liveParams, {
                immediate: false,
                liveBoundsMap,
                baseX,
                baseZ,
                rotationDeg: entry.rotationDeg,
              });
              entry.lastSizeFactor = nextSizeFactor;
            }
            const ig = group.userData.innerModelGroup;
            const targetSc = Number.isFinite(group.userData.targetScale) ? group.userData.targetScale : 1;
            const curSc = Number.isFinite(ig.scale.x) && ig.scale.x > 0.01 ? ig.scale.x : targetSc;
            const kLerp = Math.min(1, dt * 12);
            const nextSc = curSc + (targetSc - curSc) * kLerp;
            const lcx = Number.isFinite(group.userData.localCenterX) ? group.userData.localCenterX : 0;
            const lcz = Number.isFinite(group.userData.localCenterZ) ? group.userData.localCenterZ : 0;
            const lmy = Number.isFinite(group.userData.localMinY) ? group.userData.localMinY : 0;
            const gY = Number.isFinite(group.userData.groundY) ? group.userData.groundY : 0.02;
            ig.scale.setScalar(nextSc);
            ig.position.set(-lcx * nextSc, gY - lmy * nextSc, -lcz * nextSc);
          }

          // Hiện biểu tượng cảnh báo ăn mòn khi vật liệu bị ăn mòn (nhường chỗ cho cảnh báo thiếu khí/thuốc nếu trùng)
          const corrWarn = group.userData.corrosionWarnSprite;
          const utilWarn = group.userData.utilityWarnSprite;
          const utilMissing = utilWarn ? (utilWarn.kind === 'air' ? !hasAir : !hasChem) : false;
          if (corrWarn?.sprite) {
            const showCorr = isCorrodedNow && !utilMissing && !tSim?.failed && !activeRescue;
            corrWarn.sprite.visible = showCorr;
            if (showCorr) {
              corrWarn.sprite.material.opacity = 0.65 + 0.35 * Math.sin(elapsed * 6.5);
              corrWarn.sprite.position.y = corrWarn.baseY + Math.sin(elapsed * 4) * 0.06;
            }
          }
        }

        // Hiện icon nhỏ nhấp nháy "💨 Thiếu khí!" hoặc "🧪 Thiếu thuốc!" khi bể chưa nối hạ tầng
        const utilWarn = group.userData.utilityWarnSprite;
        if (utilWarn && utilWarn.sprite) {
          const missing = utilWarn.kind === 'air' ? !hasAir : !hasChem;
          const showWarn = missing && !tSim?.failed && !activeRescue;
          utilWarn.sprite.visible = showWarn;
          if (showWarn) {
            const blink = 0.55 + 0.45 * Math.sin(elapsed * 7.5);
            utilWarn.sprite.material.opacity = blink;
            utilWarn.sprite.position.y = utilWarn.baseY + Math.sin(elapsed * 4.5) * 0.08;
          }
        }

        // Rung bần bật + chớp vòng đỏ + cột đèn báo động + bốc khói/bọt khi bể đang có sự cố!
        if (activeRescue && !tSim?.failed) {
          group.position.x = baseX + Math.sin(elapsed * 38) * 0.07;
          group.position.z = baseZ + Math.cos(elapsed * 33) * 0.07;
          group.position.y = Math.abs(Math.sin(elapsed * 22)) * 0.04;

          // Bốc khói / bọt cảnh báo liên tục để nhìn rõ từ góc nhìn thứ 1
          if (Math.random() < dt * 6.5) {
            const isFoam = activeRescue.moduleType === 'AERO' || activeRescue.moduleType === 'SBR' || activeRescue.moduleType === 'MBBR';
            const puff = new THREE.Mesh(
              new THREE.SphereGeometry(isFoam ? 0.24 + Math.random() * 0.16 : 0.28 + Math.random() * 0.18, 8, 6),
              new THREE.MeshBasicMaterial({
                color: isFoam ? 0xfef9c3 : 0x475569,
                transparent: true,
                opacity: 0.72,
                depthWrite: false,
              })
            );
            puff.position.set(
              baseX + (Math.random() - 0.5) * 1.1,
              fittedH + 0.15,
              baseZ + (Math.random() - 0.5) * 1.1
            );
            refs.simFxRoot.add(puff);
            refs.smokePuffs.push({
              mesh: puff,
              vx: (Math.random() - 0.5) * 0.45,
              vy: 1.35 + Math.random() * 0.7,
              vz: (Math.random() - 0.5) * 0.45,
              age: 0,
              maxAge: 1.55,
            });
          }
        }

        const dangerRing = group.userData.dangerRing;
        if (dangerRing) {
          if (activeRescue || tSim?.failed) {
            const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
            dangerRing.mat.opacity = 0.45 + pulse * 0.55;
            const baseRSc = group.userData.dangerRingScaleBase || 1;
            const sc = baseRSc * (0.95 + pulse * 0.14);
            dangerRing.mesh.scale.set(sc, sc, 1);
          } else {
            dangerRing.mat.opacity = 0;
          }
        }

        const alarmBeam = group.userData.alarmBeam;
        if (alarmBeam) {
          if (activeRescue || tSim?.failed) {
            alarmBeam.mesh.visible = true;
            const pulse = 0.5 + 0.5 * Math.sin(elapsed * 12);
            alarmBeam.mat.opacity = 0.15 + pulse * 0.25;
          } else {
            alarmBeam.mesh.visible = false;
            alarmBeam.mat.opacity = 0;
          }
        }

        // Đèn LED trạng thái nổi
        const led = group.userData.statusLed;
        if (led) {
          const status = sim?.active
            ? tSim?.failed || activeRescue
              ? 'bad'
              : tSim?.corroded
                ? 'warn'
                : 'ok'
            : st.tankStatusMap?.[tankId] || 'ok';
          const ledHex = status === 'bad' ? 0xef4444 : status === 'warn' ? 0xf59e0b : isLiveWet ? 0x22c55e : 0x64748b;
          led.mat.color.setHex(ledHex);
          led.mat.emissive.setHex(ledHex);
          led.mat.emissiveIntensity = status === 'bad' ? 1.0 + Math.sin(elapsed * 18) * 0.7 : isLiveWet ? 0.95 : 0.35;
        }

        // Kích hoạt nổ bể 💥 BÙM + khói đen khi hụt nút cứu hoặc lỗi chí mạng
        if (tSim?.failed) {
          if (!refs.triggeredExplosions.has(tankId)) {
            refs.triggeredExplosions.add(tankId);
            spawnExplosion(baseX, fittedH * 0.85, baseZ);

            const label = tSim.alertLabel || '💥 BÙM! QUÁ TẢI!';
            const spr = createTankBadgeSprite(label, '#b91c1c', '#fecaca', 2.8, '#ffffff');
            if (spr) {
              spr.position.set(baseX, fittedH + 1.85, baseZ);
              refs.simFxRoot.add(spr);
              refs.alertSprites.set(tankId, spr);
            }
          }
          group.position.y = Math.abs(Math.sin(elapsed * 22)) * 0.08;
          if (Math.random() < dt * 8) {
            const puff = new THREE.Mesh(
              new THREE.SphereGeometry(0.3 + Math.random() * 0.2, 8, 6),
              new THREE.MeshBasicMaterial({
                color: 0x0f172a,
                transparent: true,
                opacity: 0.78,
                depthWrite: false,
              })
            );
            puff.position.set(
              baseX + (Math.random() - 0.5) * 0.95,
              fittedH + 0.25,
              baseZ + (Math.random() - 0.5) * 0.95
            );
            refs.simFxRoot.add(puff);
            refs.smokePuffs.push({
              mesh: puff,
              vx: (Math.random() - 0.5) * 0.5,
              vy: 1.55 + Math.random() * 0.8,
              vz: (Math.random() - 0.5) * 0.5,
              age: 0,
              maxAge: 1.85,
            });
          }
        }
      });

      refs.alertSprites.forEach((spr) => {
        spr.position.y += Math.sin(elapsed * 6) * 0.004;
      });

      // 5) Pháo hoa rực trời trên sông khi ĐẠT CHUẨN!
      if (sim?.active && sim.celebrate) {
        refs.fireworkTimer -= dt;
        if (refs.fireworkTimer <= 0) {
          spawnFireworkBurst();
          refs.fireworkTimer = 0.38;
        }
      }

      // Cập nhật hạt nổ
      for (let i = refs.explosions.length - 1; i >= 0; i -= 1) {
        const ex = refs.explosions[i];
        ex.age += dt;
        const p = ex.age / ex.maxAge;
        if (p >= 1) {
          refs.simFxRoot.remove(ex.instMesh);
          disposeObject3D(ex.instMesh);
          refs.explosions.splice(i, 1);
        } else {
          ex.particles.forEach((pt, idx) => {
            pt.vy -= 9.8 * dt;
            pt.x += pt.vx * dt;
            pt.y = Math.max(0.1, pt.y + pt.vy * dt);
            pt.z += pt.vz * dt;
            const s = Math.max(0.01, pt.scale * (1 - p));
            dummyInst.position.set(pt.x, pt.y, pt.z);
            dummyInst.rotation.set(ex.age * 4 + idx, ex.age * 3, 0);
            dummyInst.scale.setScalar(s);
            dummyInst.updateMatrix();
            ex.instMesh.setMatrixAt(idx, dummyInst.matrix);
          });
          ex.instMesh.instanceMatrix.needsUpdate = true;
        }
      }

      // Cập nhật tia sáng cứu bể
      for (let i = refs.rescueBursts.length - 1; i >= 0; i -= 1) {
        const rb = refs.rescueBursts[i];
        rb.age += dt;
        const p = rb.age / rb.maxAge;
        if (p >= 1) {
          refs.simFxRoot.remove(rb.instMesh, rb.ring);
          disposeObject3D(rb.instMesh);
          disposeObject3D(rb.ring);
          refs.rescueBursts.splice(i, 1);
        } else {
          rb.mat.opacity = Math.max(0, 1 - p);
          const ringSc = 0.8 + p * 2.4;
          rb.ring.scale.set(ringSc, ringSc, 1);
          rb.ring.material.opacity = Math.max(0, 0.9 * (1 - p));
          rb.particles.forEach((pt, idx) => {
            pt.vy -= 4.5 * dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.z += pt.vz * dt;
            dummyInst.position.set(pt.x, pt.y, pt.z);
            dummyInst.scale.setScalar(Math.max(0.01, pt.scale * (1 - p * 0.7)));
            dummyInst.updateMatrix();
            rb.instMesh.setMatrixAt(idx, dummyInst.matrix);
          });
          rb.instMesh.instanceMatrix.needsUpdate = true;
        }
      }

      // Cập nhật khói đen
      for (let i = refs.smokePuffs.length - 1; i >= 0; i -= 1) {
        const sm = refs.smokePuffs[i];
        sm.age += dt;
        const p = sm.age / sm.maxAge;
        if (p >= 1) {
          refs.simFxRoot.remove(sm.mesh);
          disposeObject3D(sm.mesh);
          refs.smokePuffs.splice(i, 1);
        } else {
          sm.mesh.position.x += sm.vx * dt;
          sm.mesh.position.y += sm.vy * dt;
          sm.mesh.position.z += sm.vz * dt;
          const sc = 0.8 + p * 2.2;
          sm.mesh.scale.setScalar(sc);
          sm.mesh.material.opacity = (1 - p) * 0.72;
        }
      }

      // Cập nhật pháo hoa 3D
      for (let i = refs.fireworks.length - 1; i >= 0; i -= 1) {
        const fw = refs.fireworks[i];
        fw.age += dt;
        const p = fw.age / fw.maxAge;
        if (p >= 1) {
          refs.simFxRoot.remove(fw.instMesh);
          disposeObject3D(fw.instMesh);
          refs.fireworks.splice(i, 1);
        } else {
          fw.mat.opacity = Math.max(0, 1 - p * p);
          fw.particles.forEach((pt, idx) => {
            pt.vy -= 4.2 * dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.z += pt.vz * dt;
            dummyInst.position.set(pt.x, pt.y, pt.z);
            dummyInst.scale.setScalar(Math.max(0.01, pt.scale * (1 - p * 0.6)));
            dummyInst.updateMatrix();
            fw.instMesh.setMatrixAt(idx, dummyInst.matrix);
          });
          fw.instMesh.instanceMatrix.needsUpdate = true;
        }
      }

      // Hiệu ứng bụi chân bể khi thả
      for (let i = refs.dustEffects.length - 1; i >= 0; i -= 1) {
        const fx = refs.dustEffects[i];
        fx.age += dt;
        const p = fx.age / fx.maxAge;
        if (p >= 1) {
          refs.effectsRoot.remove(fx.group);
          disposeObject3D(fx.group);
          refs.dustEffects.splice(i, 1);
        } else {
          const ease = 1 - Math.pow(1 - p, 3);
          fx.ring.scale.set(0.6 + ease * 1.35, 0.6 + ease * 1.35, 1);
          fx.ring.material.opacity = (1 - p) * 0.75;
          fx.puffs.forEach((puff) => {
            const d = puff.userData.dir;
            puff.position.x = d.x * ease * 1.15;
            puff.position.z = d.z * ease * 1.15;
            puff.position.y = 0.16 + ease * 0.48;
            const s = (1 - p * 0.6) * puff.userData.baseScale;
            puff.scale.set(s, s, s);
            puff.material.opacity = (1 - p) * 0.65;
          });
        }
      }

      if (refs.ghostPreview && refs.ghostPreview.flashRedUntil > 0 && nowMs > refs.ghostPreview.flashRedUntil) {
        refs.ghostPreview.flashRedUntil = 0;
        if (st.placingType == null && st.movingTankId == null) {
          refs.ghostPreview.group.visible = false;
        }
      }

      const cw = container.clientWidth || 1;
      const ch = container.clientHeight || 1;

      // 6) Viền sáng bể đang chọn + Menu nổi gọn [⚙️ Chỉnh | 🔄 Xoay | 🗑️ Xóa]
      const selId = st.selectedTankId;
      const selEntry = selId ? refs.tankMeshes.get(selId) : null;
      const floatEl = floatingActionsRef.current;

      if (selEntry && !st.movingTankId && !sim?.active && !st.walkthroughMode) {
        const pulse = 0.68 + Math.sin(elapsed * 5.2) * 0.32;
        refs.selectionRing.visible = true;
        refs.selectionRing.children.forEach((child) => {
          if (child.name === 'selFill') child.material.opacity = 0.16 + pulse * 0.14;
          else child.material.opacity = 0.7 + pulse * 0.3;
        });

        if (floatEl) {
          const hTop = selEntry.group.userData.fittedHeight || SANDBOX_TANK_CATALOG[selEntry.moduleType]?.heightM || 1.6;
          tmpVec.set(selEntry.baseX, hTop + 1.25, selEntry.baseZ);
          tmpVec.project(camera);
          const sx = (tmpVec.x * 0.5 + 0.5) * cw;
          const sy = (-tmpVec.y * 0.5 + 0.5) * ch;
          const clampedX = Math.max(150, Math.min(cw - 150, sx));
          const clampedY = Math.max(66, Math.min(ch - 52, sy));

          floatEl.style.opacity = tmpVec.z < 1 ? '1' : '0';
          floatEl.style.pointerEvents = tmpVec.z < 1 ? 'auto' : 'none';
          floatEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
        }
      } else {
        refs.selectionRing.visible = false;
        if (floatEl) {
          floatEl.style.opacity = '0';
          floatEl.style.pointerEvents = 'none';
        }
      }

      // 7) Nút nổi Xóa ống bám theo điểm giữa đoạn ống
      const pipeDelEl = floatingPipeDelRef.current;
      const selPipeEntry = st.selectedPipeId ? refs.pipeMeshes.get(st.selectedPipeId) : null;
      if (selPipeEntry && pipeDelEl && !sim?.active && !st.walkthroughMode) {
        tmpVec.copy(selPipeEntry.midPoint);
        tmpVec.y += 0.65;
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * cw;
        const sy = (-tmpVec.y * 0.5 + 0.5) * ch;
        const clampedX = Math.max(70, Math.min(cw - 70, sx));
        const clampedY = Math.max(48, Math.min(ch - 48, sy));
        pipeDelEl.style.opacity = tmpVec.z < 1 ? '1' : '0';
        pipeDelEl.style.pointerEvents = tmpVec.z < 1 ? 'auto' : 'none';
        pipeDelEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
      } else if (pipeDelEl) {
        pipeDelEl.style.opacity = '0';
        pipeDelEl.style.pointerEvents = 'none';
      }

      // 8) Chiếu tọa độ 3D cho các NÚT CỨU HỘ TRÒN TO nổi ngay trên đầu bể đang gặp nguy!
      if (sim?.active && Array.isArray(sim.activeRescues)) {
        sim.activeRescues.forEach((rescue) => {
          const el = rescueBtnRefs.current.get(rescue.id);
          const tEntry = refs.tankMeshes.get(rescue.tankId);
          if (!el || !tEntry) return;
          const hTop = tEntry.group.userData.fittedHeight || SANDBOX_TANK_CATALOG[tEntry.moduleType]?.heightM || 1.6;
          tmpVec.set(tEntry.baseX, hTop + 1.35, tEntry.baseZ);
          tmpVec.project(camera);
          const sx = (tmpVec.x * 0.5 + 0.5) * cw;
          const sy = (-tmpVec.y * 0.5 + 0.5) * ch;
          const clampedX = Math.max(54, Math.min(cw - 54, sx));
          const clampedY = Math.max(72, Math.min(ch - 56, sy));
          el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -50%)`;
          el.style.opacity = tmpVec.z < 1 ? '1' : '0';
        });
      }

      // 9) Chiếu tọa độ cho chữ bay lên "+200 tr vận hành" khi cứu bể kịp lúc
      if (sim?.active && Array.isArray(sim.recentRescuePopups)) {
        sim.recentRescuePopups.forEach((pop) => {
          const el = floatPopupRefs.current.get(pop.id);
          const tEntry = refs.tankMeshes.get(pop.tankId);
          if (!el || !tEntry) return;
          const hTop = tEntry.group.userData.fittedHeight || SANDBOX_TANK_CATALOG[tEntry.moduleType]?.heightM || 1.6;
          tmpVec.set(tEntry.baseX, hTop + 1.55, tEntry.baseZ);
          tmpVec.project(camera);
          const sx = (tmpVec.x * 0.5 + 0.5) * cw;
          const sy = (-tmpVec.y * 0.5 + 0.5) * ch;
          const clampedX = Math.max(76, Math.min(cw - 76, sx));
          const clampedY = Math.max(58, Math.min(ch - 48, sy));
          el.style.left = `${clampedX}px`;
          el.style.top = `${clampedY}px`;
        });
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      dom.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      dom.removeEventListener('pointerleave', handlePointerLeave);
      fpController.dispose();
      fpHands.dispose();
      playerAvatar.dispose();
      controls.dispose();
      livingEnv.dispose?.();
      if (arrowTex) arrowTex.dispose();
      disposeObject3D(scene);
      envRT.dispose();
      scene.environment = null;
      renderer.dispose();
      renderer.forceContextLoss?.();
    };
  }, [level?.id]);

  // 2A) Đồng bộ trạng thái tạm dừng FP (khi mở modal quyết định / soi mặt cắt) & hướng nhìn tới bể
  useEffect(() => {
    sceneRefs.current.fpController?.setPaused(Boolean(fpPaused));
  }, [fpPaused]);

  useEffect(() => {
    if (!fpLookTarget || !walkthroughMode) return;
    sceneRefs.current.fpController?.lookAtWorldPoint(
      fpLookTarget.x,
      fpLookTarget.y ?? 1.2,
      fpLookTarget.z
    );
  }, [fpLookTarget, walkthroughMode]);

  // 2) Đồng bộ nút 🔄 Xoay 3D <-> Khóa 2.5D
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.controls || !refs.camera || walkthroughMode) return;
    refs.controls.enableRotate = freeRotate3D;
    refs.controls.mouseButtons = freeRotate3D
      ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      : { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    refs.controls.touches = freeRotate3D
      ? { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
      : { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };

    if (!freeRotate3D) {
      const pose = computeIsometricCameraPose(refs.camera.aspect);
      refs.cameraTween = {
        t: 0,
        dur: 0.55,
        fromPos: refs.camera.position.clone(),
        toPos: pose.pos,
        fromTarget: refs.controls.target.clone(),
        toTarget: pose.target,
      };
    }
  }, [freeRotate3D, walkthroughMode]);

  // 2B) Bật / tắt mượt Chế độ Góc nhìn Thứ 1 (y = 1.75m <-> Toàn cảnh trên cao)
  // Giữ nguyên vị trí đang đứng khi quay lại Góc nhìn Thứ 1 (không reset về cổng mỗi lần ngó toàn cảnh!)
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.camera || !refs.controls || !refs.fpController) return;

    if (walkthroughMode) {
      refs.cameraTween = null;
      refs.controls.enabled = false;
      if (refs.ghostSlotsRoot) refs.ghostSlotsRoot.visible = true;
      if (refs.selectionRing) refs.selectionRing.visible = false;
      if (refs.ghostPreview) refs.ghostPreview.group.visible = false;
      if (refs.fpHands) refs.fpHands.group.visible = true;
      if (refs.playerAvatar) refs.playerAvatar.group.visible = false;

      refs.camera.fov = 60;
      refs.camera.near = 0.05;
      refs.camera.far = 240;
      refs.camera.updateProjectionMatrix();

      // Nhập camera lập tức vào đúng vị trí & hướng mặt mới nhất của nhân vật đang đứng!
      refs.fpController.setControlMode('first_person', { smoothFromCamera: true });
    } else {
      // Giữ hoạt động WASD / Phím mũi tên / Joystick ảo ở góc nhìn Toàn cảnh và hiện PlayerAvatar 3D!
      refs.fpController.setControlMode('overview');
      if (refs.fpHands) refs.fpHands.group.visible = false;
      if (refs.playerAvatar) refs.playerAvatar.group.visible = true;
      joyPointerIdRef.current = null;
      if (joyKnobRef.current) {
        joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      }

      if (refs.ghostSlotsRoot) refs.ghostSlotsRoot.visible = true;
      refs.camera.fov = 44;
      refs.camera.near = 0.2;
      refs.camera.far = 200;
      refs.camera.updateProjectionMatrix();

      refs.controls.enabled = true;
      const pose = computeIsometricCameraPose(refs.camera.aspect);
      refs.cameraTween = {
        t: 0,
        dur: 0.6,
        fromPos: refs.camera.position.clone(),
        toPos: pose.pos,
        fromTarget: refs.controls.target.clone(),
        toTarget: pose.target,
      };
    }
  }, [walkthroughMode]);

  // 3) Dọn hiệu ứng mô phỏng khi tắt hoặc bắt đầu lượt mới
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.simFxRoot) return;
    while (refs.simFxRoot.children.length > 0) {
      const ch = refs.simFxRoot.children[0];
      refs.simFxRoot.remove(ch);
      disposeObject3D(ch);
    }
    refs.explosions = [];
    refs.rescueBursts = [];
    refs.smokePuffs = [];
    refs.fireworks = [];
    refs.alertSprites.clear();
    refs.triggeredExplosions.clear();
    refs.triggeredRescues.clear();
    refs.shakePower = 0;
  }, [simVisualState?.active, simVisualState?.runId]);

  // 4) Đồng bộ danh sách bể đã đặt
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.tanksRoot) return;
    const levelId = level?.id || 'L1_DOMESTIC';

    const spawnDustBurst = (x, z, radius) => {
      const fxGroup = new THREE.Group();
      fxGroup.position.set(x, 0.04, z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.55, radius * 0.78, 28),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      fxGroup.add(ring);

      const puffs = [];
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2;
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 6),
          new THREE.MeshBasicMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
          })
        );
        puff.userData.dir = { x: Math.cos(ang) * radius * 0.75, z: Math.sin(ang) * radius * 0.75 };
        puff.userData.baseScale = 0.8 + (i % 3) * 0.22;
        fxGroup.add(puff);
        puffs.push(puff);
      }

      refs.effectsRoot.add(fxGroup);
      refs.dustEffects.push({ group: fxGroup, ring, puffs, age: 0, maxAge: 0.44 });
    };

    const liveBoundsMap = tankBoundsRef?.current || fallbackBoundsMapRef.current;
    const incomingIds = new Set(placedTanks.map((t) => t.id));
    refs.tankMeshes.forEach((entry, id) => {
      if (!incomingIds.has(id)) {
        refs.tanksRoot.remove(entry.group);
        disposeObject3D(entry.group);
        refs.tankMeshes.delete(id);
        liveBoundsMap.delete(id);
      }
    });

    placedTanks.forEach((tank) => {
      const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
      const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
      const rotRad = (-normalizeRotationDeg(tank.rotationDeg) * Math.PI) / 180;
      const existing = refs.tankMeshes.get(tank.id);

      // Chỉ rebuild nguyên cụm khi bể mới đặt hoặc EQ / AER_TOWER đổi chế độ cần/không cần ống khí
      const badgeSignature =
        tank.moduleType === 'EQ'
          ? `${tank.params?.mixingType || 'submersible_mixer'}`
          : tank.moduleType === 'AER_TOWER'
            ? `${tank.params?.fanMode || 'top_blower'}`
            : 'static';

      if (!existing || existing.badgeSignature !== badgeSignature) {
        const isRebuild = Boolean(existing);
        if (existing) {
          refs.tanksRoot.remove(existing.group);
          disposeObject3D(existing.group);
        }
        const safeTankParams = sanitizeTankParamsForModule(tank.moduleType, tank.params);
        const model = buildSandboxTankModel(tank.moduleType, {
          level,
          levelId,
          params: safeTankParams,
          tankId: tank.id,
          initialEval: stateRef.current.tankEvalMap?.[tank.id] || null,
        });
        // Khóa cố định outerAnchorGroup đúng tâm ô đất (fp.x, 0, fp.z) và góc xoay rotRad
        model.position.set(fp.x, isRebuild ? 0 : 0.4, fp.z);
        model.rotation.y = rotRad;
        if (!isRebuild) model.scale.set(0.2, 0.2, 0.2);
        model.visible = tank.id !== movingTankId;
        refs.tanksRoot.add(model);

        applySafeTankSizing(model, tank.moduleType, safeTankParams, {
          immediate: true,
          liveBoundsMap,
          baseX: fp.x,
          baseZ: fp.z,
          rotationDeg: tank.rotationDeg,
        });

        refs.tankMeshes.set(tank.id, {
          group: model,
          moduleType: tank.moduleType,
          col: tank.col,
          row: tank.row,
          baseX: fp.x,
          baseZ: fp.z,
          rotationDeg: tank.rotationDeg,
          badgeSignature,
          lastParams: safeTankParams,
          lastSizeFactor: getTankSizeFactor(tank.moduleType, safeTankParams),
          lastGeoVersion: model.userData.pbrModel?.group?.userData?.getGeoVersion?.() ?? 0,
          animT: isRebuild ? 1 : 0,
        });

        if (!isRebuild) {
          spawnDustBurst(fp.x, fp.z, Math.max(fp.width, fp.depth) * 0.55);
        }
      } else {
        const movedOrRotated =
          existing.col !== tank.col ||
          existing.row !== tank.row ||
          existing.rotationDeg !== tank.rotationDeg;
        const safeTankParams = sanitizeTankParamsForModule(tank.moduleType, tank.params);
        const paramsChanged =
          JSON.stringify(existing.lastParams || {}) !== JSON.stringify(safeTankParams);

        existing.baseX = fp.x;
        existing.baseZ = fp.z;
        existing.group.position.set(fp.x, 0, fp.z);
        existing.group.rotation.y = rotRad;
        existing.col = tank.col;
        existing.row = tank.row;
        existing.rotationDeg = tank.rotationDeg;
        existing.lastParams = safeTankParams;
        existing.group.visible = tank.id !== movingTankId;

        if (paramsChanged && existing.group.userData.pbrModel) {
          const evalNow = stateRef.current.tankEvalMap?.[tank.id] || existing.group.userData.fallbackEval || null;
          const initVe = sanitizeRecordFinite({
            ...(evalNow?.visualEffects || {}),
            waterColorHex:
              evalNow?.visualEffects?.waterColorHex || getTankWaterColorForLevel(tank.moduleType, levelId),
          });
          const initMetrics = sanitizeRecordFinite(evalNow?.calculatedMetrics || {});
          try {
            existing.group.userData.pbrModel.update(0.016, 0, safeTankParams, initVe, initMetrics, {
              compactMode: true,
              showFlowPath: false,
              showCutaway: true,
              isDry: !stateRef.current.liveFlowState?.tankWet?.[tank.id],
              hasAir: Boolean(stateRef.current.liveFlowState?.tankAir?.[tank.id]),
              hasChem: Boolean(stateRef.current.liveFlowState?.tankChem?.[tank.id]),
            });
          } catch (err) {
            console.error('[PlantSandbox3D] Lỗi đồng bộ thông số bể:', tank.moduleType, err);
          }
          const newGv = existing.group.userData.pbrModel.group.userData.getGeoVersion?.() ?? 0;
          const geoRebuilt = newGv !== existing.lastGeoVersion;
          existing.lastGeoVersion = newGv;
          existing.lastSizeFactor = getTankSizeFactor(tank.moduleType, safeTankParams);
          applySafeTankSizing(existing.group, tank.moduleType, safeTankParams, {
            immediate: geoRebuilt,
            liveBoundsMap,
            baseX: fp.x,
            baseZ: fp.z,
            rotationDeg: tank.rotationDeg,
          });
        } else if (movedOrRotated) {
          applySafeTankSizing(existing.group, tank.moduleType, safeTankParams, {
            immediate: true,
            liveBoundsMap,
            baseX: fp.x,
            baseZ: fp.z,
            rotationDeg: tank.rotationDeg,
          });
          existing.animT = 0.22;
          spawnDustBurst(fp.x, fp.z, Math.max(fp.width, fp.depth) * 0.5);
        }
      }
    });

    if (selectedTankId && refs.selectionRing) {
      const selTank = placedTanks.find((t) => t.id === selectedTankId);
      if (selTank) {
        const dims = getRotatedDimensions(selTank.moduleType, selTank.rotationDeg);
        const fp = footprintToWorld(selTank.col, selTank.row, dims.gridW, dims.gridD);
        const w = fp.width + 0.08;
        const d = fp.depth + 0.08;
        refs.selectionRing.position.set(fp.x, 0, fp.z);
        refs.selectionRing.children.forEach((child) => {
          if (child.name === 'selFill') child.scale.set(w, d, 1);
          else if (child.name === 'top') {
            child.scale.set(w, 1, 1);
            child.position.set(0, 0.07, -d * 0.5);
          } else if (child.name === 'bottom') {
            child.scale.set(w, 1, 1);
            child.position.set(0, 0.07, d * 0.5);
          } else if (child.name === 'left') {
            child.scale.set(0.1, 1, d * 10);
            child.position.set(-w * 0.5, 0.07, 0);
          } else if (child.name === 'right') {
            child.scale.set(0.1, 1, d * 10);
            child.position.set(w * 0.5, 0.07, 0);
          }
        });
      }
    }

    if (refs.ghostSlotsRoot) {
      const occupied = new Set();
      placedTanks.forEach((t) => {
        if (t.id === movingTankId) return;
        const dims = getRotatedDimensions(t.moduleType, t.rotationDeg);
        for (let c = t.col; c < t.col + dims.gridW; c += 1) {
          for (let r = t.row; r < t.row + dims.gridD; r += 1) {
            occupied.add(`${c},${r}`);
          }
        }
      });

      refs.ghostSlotsRoot.children.forEach((slotMesh) => {
        const slot = slotMesh.userData.slot;
        if (!slot) return;
        const dims = getRotatedDimensions(slot.moduleType, slot.rotationDeg);
        let covered = false;
        for (let c = slot.col; c < slot.col + dims.gridW; c += 1) {
          for (let r = slot.row; r < slot.row + dims.gridD; r += 1) {
            if (occupied.has(`${c},${r}`)) covered = true;
          }
        }
        slotMesh.visible = !covered;
      });
    }
  }, [placedTanks, selectedTankId, movingTankId, level?.id]);

  // 5) Đồng bộ mạng lưới ống 3D to rõ
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.pipesRoot) return;

    refs.pipeMeshes.forEach((entry) => {
      refs.pipesRoot.remove(entry.group);
      if (entry.coreTex) entry.coreTex.dispose();
      disposeObject3D(entry.group);
    });
    refs.pipeMeshes.clear();

    const tankMap = new Map(placedTanks.map((t) => [t.id, t]));
    const existingPolylines = [];

    pipes.forEach((pipe) => {
      if (!pipe) return;
      let startPos = null;
      let endPos = null;

      if (pipe.fromId === 'IN') {
        startPos = getPortalPortWorldPosition('IN');
      } else if (pipe.fromId === 'BLOWER' || pipe.fromId === 'CHEM') {
        startPos = getUtilityPortWorldPosition(pipe.fromId);
      } else {
        const ft = tankMap.get(pipe.fromId);
        if (ft) {
          const ports = getLiveTankPortWorldPositions(ft, refs.tankMeshes.get(ft.id));
          if (pipe.kind === 'sludge' && pipe.isRecycle) {
            startPos = ports.rasOut || ports.outlet;
          } else if (pipe.kind === 'sludge') {
            startPos = ports.sludgeOut || ports.outlet;
          } else {
            startPos = ports.outlet;
          }
        }
      }

      if (pipe.toId === 'OUT') {
        endPos = getPortalPortWorldPosition('OUT');
      } else {
        const tt = tankMap.get(pipe.toId);
        if (tt) {
          const ports = getLiveTankPortWorldPositions(tt, refs.tankMeshes.get(tt.id));
          if (pipe.kind === 'air') {
            endPos = ports.airIn || ports.inlet;
          } else if (pipe.kind === 'chemical') {
            endPos = ports.chemIn || ports.inlet;
          } else if (pipe.kind === 'sludge' && pipe.isRecycle) {
            endPos = ports.rasIn || ports.inlet;
          } else if (pipe.kind === 'sludge') {
            endPos = ports.sludgeIn || ports.inlet;
          } else {
            endPos = ports.inlet;
          }
        }
      }

      if (!startPos || !endPos) return;

      const pts = buildOrthogonalPipePoints(startPos, endPos, existingPolylines, pipe.kind);
      existingPolylines.push(pts);

      const built = build3DPipeMesh(pipe, pts, refs.arrowTex, selectedPipeId === pipe.id);
      refs.pipesRoot.add(built.group);
      refs.pipeMeshes.set(pipe.id, { ...built, kind: pipe.kind });
    });
  }, [pipes, placedTanks, selectedPipeId]);

  // 6) Cập nhật Ghost Preview khi xoay hoặc đổi loại bể
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.ghostPreview) return;
    if (!placingType && !movingTankId) {
      refs.ghostPreview.group.visible = false;
      return;
    }
    if (refs.ghostPreview.group.visible) {
      const movingTank = movingTankId ? placedTanks.find((t) => t.id === movingTankId) : null;
      const activeType = movingTank ? movingTank.moduleType : placingType;
      const activeRot = movingTank ? movingTank.rotationDeg : placingRotationDeg;
      if (activeType && refs.ghostPreview.moduleType === activeType) {
        const dims = getRotatedDimensions(activeType, activeRot);
        const col = refs.ghostPreview.lastCol;
        const row = refs.ghostPreview.lastRow;
        if (col >= -1 && row >= -1) {
          const fp = footprintToWorld(col, row, dims.gridW, dims.gridD);
          const valid = isFootprintValid(
            col,
            row,
            dims.gridW,
            dims.gridD,
            placedTanks,
            movingTank?.id || null,
            level?.id
          );
          refs.ghostPreview.group.position.set(fp.x, 0.02, fp.z);
          refs.ghostPreview.group.rotation.y = (-normalizeRotationDeg(activeRot) * Math.PI) / 180;
          refs.ghostPreview.valid = valid;
          const colorHex = valid ? 0x22c55e : 0xef4444;
          const emissiveHex = valid ? 0x16a34a : 0xdc2626;
          refs.ghostPreview.ghostMat.color.setHex(colorHex);
          refs.ghostPreview.ghostMat.emissive.setHex(emissiveHex);
          refs.ghostPreview.padMat.color.setHex(colorHex);
          refs.ghostPreview.padMat.opacity = valid ? 0.42 : 0.52;
        }
      }
    }
  }, [placingType, placingRotationDeg, movingTankId, placedTanks, level?.id]);

  const selectedTank = placedTanks.find((t) => t.id === selectedTankId) || null;
  const selectedSpec = selectedTank ? SANDBOX_TANK_CATALOG[selectedTank.moduleType] : null;
  const activeRescues = !walkthroughMode && simVisualState?.active ? simVisualState.activeRescues || [] : [];
  const recentRescuePopups = simVisualState?.active ? simVisualState.recentRescuePopups || [] : [];
  void nearbyTankInfo;
  void getMaterialNameVi;
  void getModuleNameVi;
  void getTechEduCard;

  const updateJoystickFromEvent = (clientX, clientY) => {
    const padEl = joyPadRef.current;
    if (!padEl) return;
    const rect = padEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0.001) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
    sceneRefs.current.fpController?.setJoystickInput(dx / maxR, -dy / maxR);
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    sceneRefs.current.fpController?.setJoystickInput(0, 0);
  };

  return (
    <div data-tour="sandbox-canvas" className="relative w-full h-full overflow-hidden select-none touch-canvas">
      <div ref={containerRef} className="w-full h-full touch-canvas" />

      {/* Góc phải trên khi ở chế độ Toàn cảnh: [👷 Góc nhìn Thứ 1] + [🔄 Xoay 3D <-> 🔒 Khóa 2.5D] */}
      {!walkthroughMode && (
        <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
          {canWalkthrough && (
            <button
              type="button"
              onClick={() => onToggleWalkthrough?.(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl border border-emerald-300/80 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 text-xs font-black shadow-lg backdrop-blur-md cursor-pointer transition active:scale-95 whitespace-nowrap"
              title="Quay lại Góc nhìn Thứ 1 để đi bộ thiết kế & vận hành"
            >
              <span>👷 Góc nhìn Thứ 1</span>
            </button>
          )}

          {!simVisualState?.active && (
            <button
              type="button"
              onClick={() => setFreeRotate3D((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl border text-[11px] font-bold shadow-lg backdrop-blur-md cursor-pointer transition active:scale-95 whitespace-nowrap ${
                freeRotate3D
                  ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                  : 'bg-slate-950/82 border-slate-700/90 text-slate-200 hover:border-sky-400/50'
              }`}
              title={freeRotate3D ? 'Đang bật xoay 3D tự do — chạm để khóa góc 2.5D' : 'Bật xoay 3D tự do'}
            >
              {freeRotate3D ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  <span>Khóa 2.5D</span>
                </>
              ) : (
                <>
                  <RotateCw className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  <span>Xoay 3D</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* ================= ĐIỀU KHIỂN CẢM ỨNG & PHÍM (HOẠT ĐỘNG Ở CẢ GÓC NHÌN THỨ 1 & TOÀN CẢNH) ================= */}
      <>
        {/* Joystick ảo tròn gọn góc dưới trái cho Điện thoại / Máy tính bảng */}
        <div
          ref={joyPadRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (joyPointerIdRef.current !== null) return;
            joyPointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            updateJoystickFromEvent(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== joyPointerIdRef.current) return;
            e.stopPropagation();
            updateJoystickFromEvent(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== joyPointerIdRef.current) return;
            e.stopPropagation();
            resetJoystick();
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== joyPointerIdRef.current) return;
            e.stopPropagation();
            resetJoystick();
          }}
          style={{ touchAction: 'none' }}
          className={`${
            isTouchDevice ? 'flex' : 'flex lg:hidden'
          } absolute ${
            walkthroughMode || simVisualState?.active ? 'bottom-5' : 'bottom-24'
          } left-5 z-20 h-[100px] w-[100px] rounded-full bg-slate-950/55 border-2 border-teal-300/65 shadow-[0_8px_28px_rgba(2,6,23,0.65)] backdrop-blur-md items-center justify-center`}
          aria-label="Cần điều khiển đi bộ"
        >
          <div className="pointer-events-none absolute inset-2.5 rounded-full border border-teal-400/30" />
          <div
            ref={joyKnobRef}
            style={{ transform: 'translate3d(0px, 0px, 0)' }}
            className="pointer-events-none h-11 w-11 rounded-full bg-gradient-to-b from-teal-300 to-cyan-500 border-2 border-white/85 shadow-lg will-change-transform"
          />
        </div>

        {/* Gợi ý điều khiển siêu mảnh dưới đáy */}
        <div className={`pointer-events-none absolute ${walkthroughMode ? 'bottom-2' : 'bottom-20'} left-1/2 -translate-x-1/2 z-10`}>
          <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/78 border border-slate-700/80 text-[10px] font-semibold text-slate-200 backdrop-blur-md whitespace-nowrap">
            <span>🚶 WASD: Di chuyển nhân vật (Shift chạy)</span>
            <span className="text-slate-500">•</span>
            <span>{walkthroughMode ? '🖱️ Kéo chuột: Xoay 360°' : '🖱️ Chuột: Kéo / Zoom toàn cảnh'}</span>
            <span className="text-slate-500">•</span>
            <span>⌨️ Phím E: Tương tác / Giữ sửa</span>
          </div>
        </div>
      </>

      {/* Menu nổi gọn 4 nút ngay cạnh bể: [⚙️ Chỉnh | 🔍 Mặt cắt 3D | 🔄 Xoay | 🗑️ Xóa] */}
      <div
        ref={floatingActionsRef}
        style={{ opacity: 0, pointerEvents: 'none', left: 0, top: 0 }}
        className="absolute z-20 will-change-transform transition-opacity duration-150 max-w-[96vw]"
      >
        {selectedTank && selectedSpec && !movingTankId && !simVisualState?.active && (
          <div className="flex flex-col items-center gap-1">
            <div className="px-2.5 py-0.5 rounded-full bg-slate-950/94 border border-sky-400/55 text-[11px] font-extrabold text-sky-200 shadow-lg backdrop-blur whitespace-nowrap">
              {selectedSpec.shortNameVi}
            </div>
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-950/95 border border-sky-400/50 shadow-[0_12px_28px_-6px_rgba(2,6,23,0.92)] backdrop-blur-md">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditSelected?.();
                }}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-xl bg-emerald-500/24 hover:bg-emerald-500/38 active:scale-95 text-emerald-100 border border-emerald-400/55 text-[11px] font-bold whitespace-nowrap cursor-pointer transition"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                <span>Chỉnh</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectSelected?.();
                }}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-xl bg-cyan-500/24 hover:bg-cyan-500/38 active:scale-95 text-cyan-100 border border-cyan-400/55 text-[11px] font-bold whitespace-nowrap cursor-pointer transition"
                title="Soi mặt cắt 3D chi tiết"
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span>Mặt cắt 3D</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRotateSelected?.();
                }}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-xl bg-sky-500/22 hover:bg-sky-500/38 active:scale-95 text-sky-100 border border-sky-400/50 text-[11px] font-bold whitespace-nowrap cursor-pointer transition"
                title="Xoay 90 độ"
              >
                <RotateCw className="h-3.5 w-3.5 shrink-0" />
                <span>Xoay</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSelected?.();
                }}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-xl bg-rose-500/24 hover:bg-rose-500/38 active:scale-95 text-rose-100 border border-rose-400/55 text-[11px] font-bold whitespace-nowrap cursor-pointer transition"
                title="Xóa bể"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>Xóa</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nút nổi Xóa ống bám theo điểm giữa đoạn ống */}
      <div
        ref={floatingPipeDelRef}
        style={{ opacity: 0, pointerEvents: 'none', left: 0, top: 0 }}
        className="absolute z-20 will-change-transform transition-opacity duration-150"
      >
        {selectedPipeId && !simVisualState?.active && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeletePipe?.(selectedPipeId);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600/95 hover:bg-rose-500 active:scale-95 text-white border border-rose-300/75 text-xs font-extrabold shadow-xl whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Xóa ống</span>
          </button>
        )}
      </div>

      {/* CÁC NÚT CỨU HỘ TRÒN TO NỔI NGAY TRÊN ĐẦU BỂ ĐANG GẶP NGUY (TRỰC CA 15S) */}
      {activeRescues.map((rescue) => {
        const radius = 34;
        const circum = 2 * Math.PI * radius;
        const dashOffset = circum * (1 - Math.max(0, Math.min(1, rescue.progress)));
        return (
          <div
            key={rescue.id}
            ref={(el) => {
              if (el) rescueBtnRefs.current.set(rescue.id, el);
              else rescueBtnRefs.current.delete(rescue.id);
            }}
            style={{ left: 0, top: 0, opacity: 0 }}
            className="absolute z-30 will-change-transform"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onRescueTap?.(rescue.id);
              }}
              onClick={(e) => {
                e.stopPropagation();
              }}
              className="wwtp-rescue-btn relative h-[84px] w-[84px] rounded-full bg-gradient-to-b from-rose-500 to-red-700 border-2 border-amber-300 text-white flex flex-col items-center justify-center cursor-pointer active:scale-90 select-none"
            >
              {/* Vòng đếm ngược 3.5 giây */}
              <svg
                className="pointer-events-none absolute -inset-1.5 h-[94px] w-[94px] -rotate-90"
                viewBox="0 0 80 80"
              >
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="rgba(15,23,42,0.7)"
                  strokeWidth="6"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke={rescue.progress < 0.35 ? '#fde047' : '#38f2ff'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circum}
                  strokeDashoffset={dashOffset}
                />
              </svg>

              <span className="text-xl leading-none drop-shadow">{rescue.emoji}</span>
              <span className="text-[11px] font-black leading-tight mt-0.5 px-1 text-center drop-shadow">
                {rescue.shortActionVi}
              </span>
              <span className="font-tech text-[10px] font-bold text-amber-200 leading-none mt-0.5">
                {rescue.remainingSec.toFixed(1)}s
              </span>
            </button>
          </div>
        );
      })}

      {/* CHỮ BAY LÊN "+120 tr vận hành" KHI CỨU BỂ THÀNH CÔNG */}
      {recentRescuePopups.map((pop) => (
        <div
          key={pop.id}
          ref={(el) => {
            if (el) floatPopupRefs.current.set(pop.id, el);
            else floatPopupRefs.current.delete(pop.id);
          }}
          className="pointer-events-none absolute z-30 wwtp-float-cost"
        >
          <div className="px-2.5 py-1 rounded-full bg-amber-500/95 border border-amber-200 text-slate-950 font-tech text-xs font-black shadow-xl whitespace-nowrap">
            {pop.text}
          </div>
        </div>
      ))}
    </div>
  );
}
