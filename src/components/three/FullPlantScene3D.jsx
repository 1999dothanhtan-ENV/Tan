/**
 * WWTP Design 3D — Chặng 4.8
 * Mặt bằng 3D Toàn Trạm chuẩn Hợp khối Công nghiệp & Bối cảnh Thực tế (FullPlantScene3D.jsx)
 *  - Hợp khối các bể bê tông liên hoàn (Monolithic Block) chung vách + sàn thao tác + cầu thang thép + lan can vàng
 *  - Bể tròn (CLAR, UASB), FILTER & SLUDGE đặt áp sát theo layout công trường thực tế
 *  - Đầy đủ đường ống công nghệ phân màu có giá đỡ & mặt bích:
 *      + Nước thải chính (xám-xanh dương) + giọt nước đổi màu theo độ sạch
 *      + Khí nén (xanh dương nhạt) từ Nhà Máy thổi khí -> AERO & EQ
 *      + Hóa chất (vàng PAC / xanh lá Polymer & Javen) từ Nhà Hóa chất -> PHYS, DISINF, SLUDGE
 *      + Tuần hoàn bùn RAS & xả bùn WAS (nâu sẫm) từ CLAR/LAMELLA quay ngược về đầu AERO & nhánh SLUDGE
 *  - Bối cảnh thực tế theo từng Màn chơi (levelId): Chung cư Ven Sông, Xưởng Thực phẩm/Thủy sản + Xe lạnh,
 *    Nhà máy Dệt/Bia + Ống khói & Bồn Inox lên men, KCN Đa ngành + Tháp nước + Đại lộ cây xanh
 *  - Tối ưu GPU/Mobile: InstancedMesh cho cửa sổ, hàng rào, cây xanh, giọt nước + DPR ≤ 1.5 trên điện thoại
 */
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Compass, Eye } from 'lucide-react';
import {
  createConcreteTexture,
  createCrackedSludgeTexture,
  createWaterNormalTexture,
  disposeObject3D,
  mulberry32,
} from './materialFactory.js';
import { getModuleNameVi } from '../../utils/viLabels.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const frac = (v) => v - Math.floor(v);

// Các bể chữ nhật bê tông được ghép sát hợp khối chung vách
const RECT_BLOCK_TYPES = new Set(['SCR', 'OIL', 'EQ', 'PHYS', 'ANOX', 'AERO', 'LAMELLA', 'DISINF']);

// ---------------------------------------------------------------------------
// Texture dòng chảy lõi nước có vệt sóng + mũi tên mảnh sáng › › › cuộn theo uv.offset.x
// ---------------------------------------------------------------------------
function createPipeFlowTextures() {
  if (typeof document === 'undefined') return { colorMap: null, emissiveMap: null };

  // 1) Color map: nền lỏng trắng-xám sáng (nhân với material.color ra đúng màu nước) + vệt sóng mượt + mũi tên mảnh
  const cvColor = document.createElement('canvas');
  cvColor.width = 256;
  cvColor.height = 128;
  const ctxC = cvColor.getContext('2d');

  ctxC.fillStyle = '#d4dde6';
  ctxC.fillRect(0, 0, 256, 128);

  // Vệt sóng chảy dọc mềm mại tạo cảm giác chất lỏng chuyển động thật
  for (let row = 0; row < 4; row++) {
    const yBase = 16 + row * 32;
    const grad = ctxC.createLinearGradient(0, yBase - 12, 0, yBase + 12);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.5, row % 2 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(15, 23, 42, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(0, yBase - 12, 256, 24);
  }

  // Vệt dòng mảnh sáng nối đuôi
  ctxC.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctxC.lineWidth = 2;
  [22, 64, 106].forEach((y, i) => {
    ctxC.beginPath();
    ctxC.moveTo(14 + i * 24, y);
    ctxC.lineTo(74 + i * 24, y);
    ctxC.moveTo(142 + i * 16, y);
    ctxC.lineTo(198 + i * 16, y);
    ctxC.stroke();
  });

  // 2) Emissive map: nền đen tuyền + mũi tên › › › mảnh sắc nét phát sáng nhẹ (rõ ngay cả trên nước nâu đục)
  const cvEm = document.createElement('canvas');
  cvEm.width = 256;
  cvEm.height = 128;
  const ctxE = cvEm.getContext('2d');
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, 256, 128);

  const drawChevrons = (ctx, strokeCol, glowCol, lineW) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lineW;
    if (glowCol) {
      ctx.shadowColor = glowCol;
      ctx.shadowBlur = 7;
    }
    const bandYs = [32, 96];
    const xStarts = [28, 70, 112, 168, 210];
    bandYs.forEach((cy, bIdx) => {
      const shift = bIdx === 1 ? 22 : 0;
      xStarts.forEach((x0) => {
        const cx = (x0 + shift) % 256;
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy - 13);
        ctx.lineTo(cx + 6, cy);
        ctx.lineTo(cx - 11, cy + 13);
        ctx.stroke();
      });
    });
    ctx.restore();
  };

  drawChevrons(ctxC, 'rgba(255, 255, 255, 0.92)', null, 3.2);
  drawChevrons(ctxE, '#f0f9ff', '#7dd3fc', 3.4);

  const colorMap = new THREE.CanvasTexture(cvColor);
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(cvEm);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  return { colorMap, emissiveMap };
}

// ---------------------------------------------------------------------------
// Texture mũi tên chỉ hướng phẳng gọn trên mặt nước (dùng trong cụm hợp khối chung vách)
// ---------------------------------------------------------------------------
function createSurfaceArrowTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 96);

  // Dải vệt sóng mềm mảnh ở giữa
  const streak = ctx.createLinearGradient(0, 0, 256, 0);
  streak.addColorStop(0, 'rgba(224, 242, 254, 0.05)');
  streak.addColorStop(0.5, 'rgba(224, 242, 254, 0.30)');
  streak.addColorStop(1, 'rgba(224, 242, 254, 0.05)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, 38, 256, 20);

  // 3 mũi tên › › › mảnh sáng sắc nét, sạch mắt
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#7dd3fc';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 6.5;

  [56, 128, 200].forEach((cx) => {
    ctx.beginPath();
    ctx.moveTo(cx - 22, 20);
    ctx.lineTo(cx + 12, 48);
    ctx.lineTo(cx - 22, 76);
    ctx.stroke();
  });
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// Dải Màu Nước Chuyển Biến Thực Tế (Bẩn Tối → Sạch Sáng Trong + Phản ứng QCVN)
// ---------------------------------------------------------------------------
function inferQcvnFailedFallback(effluentHex, stages, isShock) {
  const liquid = (stages || []).filter((s) => s.moduleType !== 'SLUDGE');
  const last = liquid[liquid.length - 1];
  if (last) {
    const ve = isShock ? last.shockVisualEffects || last.visualEffects : last.visualEffects;
    const stStatus = isShock ? last.shockStatus : last.nominalStatus;
    if (stStatus === 'blocked' || (isShock && last.hasShockIncident)) return true;
    if (ve) {
      if (ve.waterQualityState === 'septic_black_dead' || ve.waterQualityState === 'rising_sludge') return true;
      if (Number.isFinite(ve.clarityPct) && ve.clarityPct < 74) return true;
      if (Number.isFinite(ve.turbidity) && ve.turbidity > 0.28) return true;
    }
  }
  if (effluentHex && typeof effluentHex === 'string' && effluentHex.startsWith('#') && effluentHex.length === 7) {
    const r = parseInt(effluentHex.slice(1, 3), 16);
    const g = parseInt(effluentHex.slice(3, 5), 16);
    const b = parseInt(effluentHex.slice(5, 7), 16);
    // Nước sạch chuẩn có kênh xanh dương trội rõ so với đỏ; rớt QCVN bị ngả vàng/nâu/tím
    if (b < 155 || r > g * 0.85 || r > 110) return true;
  }
  return false;
}

function getStageWaterVisualProfile(moduleType, levelId, { isShock = false, stage = null, qcvnFailed = false } = {}) {
  const isTextile = levelId === 'L4_TEXTILE';
  const ve = stage ? (isShock ? stage.shockVisualEffects || stage.visualEffects : stage.visualEffects) : null;
  const isDead = ve?.waterQualityState === 'septic_black_dead';
  const isSevereBad =
    isDead ||
    (isShock && (stage?.hasShockIncident || stage?.shockStatus === 'blocked')) ||
    ve?.waterQualityState === 'rising_sludge';

  if (isDead) {
    return {
      colorHex: '#1f261e',
      roughness: 0.82,
      clearcoat: 0.04,
      opacity: 0.98,
      emissiveHex: '#0a0f0a',
      emissiveIntensity: 0.02,
      arrowTintHex: '#fca5a5',
    };
  }

  switch (moduleType) {
    case 'INFLUENT':
    case 'SCR':
      return {
        colorHex: isTextile ? '#3b1d4a' : '#3a3228',
        roughness: 0.78,
        clearcoat: 0.05,
        opacity: 0.97,
        emissiveHex: isTextile ? '#271133' : '#1f1a14',
        emissiveIntensity: 0.02,
        arrowTintHex: isTextile ? '#e9d5ff' : '#fde68a',
      };
    case 'OIL':
      return {
        colorHex: isTextile ? '#432054' : '#3f362b',
        roughness: 0.72,
        clearcoat: 0.08,
        opacity: 0.96,
        emissiveHex: '#231d15',
        emissiveIntensity: 0.02,
        arrowTintHex: '#fde68a',
      };
    case 'EQ':
      return {
        colorHex: isTextile ? '#49265c' : '#453b2f',
        roughness: 0.68,
        clearcoat: 0.1,
        opacity: 0.96,
        emissiveHex: '#241e17',
        emissiveIntensity: 0.03,
        arrowTintHex: '#fef3c7',
      };
    case 'PHYS':
      return {
        colorHex: '#524634',
        roughness: 0.54,
        clearcoat: 0.22,
        opacity: 0.94,
        emissiveHex: '#2b2419',
        emissiveIntensity: 0.04,
        arrowTintHex: '#fef3c7',
      };
    case 'UASB':
      return {
        colorHex: '#635842',
        roughness: 0.48,
        clearcoat: 0.28,
        opacity: 0.93,
        emissiveHex: '#332d21',
        emissiveIntensity: 0.05,
        arrowTintHex: '#fef9c3',
      };
    case 'ANOX':
      return {
        colorHex: '#6e4726',
        roughness: 0.58,
        clearcoat: 0.16,
        opacity: 0.96,
        emissiveHex: '#331f0f',
        emissiveIntensity: 0.03,
        arrowTintHex: '#fed7aa',
      };
    case 'AERO':
      return {
        colorHex: '#6e4726',
        roughness: 0.52,
        clearcoat: 0.2,
        opacity: 0.95,
        emissiveHex: '#382210',
        emissiveIntensity: 0.04,
        arrowTintHex: '#ffedd5',
      };
    case 'CLAR':
    case 'LAMELLA':
      if (isSevereBad || ve?.waterQualityState === 'bulking_brown_foam') {
        return {
          colorHex: '#7d6338',
          roughness: 0.58,
          clearcoat: 0.18,
          opacity: 0.95,
          emissiveHex: '#3b2d15',
          emissiveIntensity: 0.05,
          arrowTintHex: '#fde68a',
        };
      }
      return {
        colorHex: '#2e9cca',
        roughness: 0.18,
        clearcoat: 0.74,
        opacity: 0.87,
        emissiveHex: '#0c4a6e',
        emissiveIntensity: 0.12,
        arrowTintHex: '#e0f2fe',
      };
    case 'FILTER':
    case 'DISINF':
    case 'EFFLUENT':
      if (qcvnFailed || isSevereBad) {
        return {
          colorHex: isShock ? '#6e4b22' : '#8f6f2c',
          roughness: 0.64,
          clearcoat: 0.12,
          opacity: 0.96,
          emissiveHex: '#3d2b0d',
          emissiveIntensity: 0.05,
          arrowTintHex: '#fde047',
        };
      }
      return {
        colorHex: '#38e0ff',
        roughness: 0.05,
        clearcoat: 1.0,
        opacity: 0.82,
        emissiveHex: '#0284c7',
        emissiveIntensity: 0.24,
        arrowTintHex: '#ffffff',
      };
    default:
      return {
        colorHex: '#3a3228',
        roughness: 0.65,
        clearcoat: 0.12,
        opacity: 0.95,
        emissiveHex: '#1f1a14',
        emissiveIntensity: 0.03,
        arrowTintHex: '#e0f2fe',
      };
  }
}

// ---------------------------------------------------------------------------
// Nhãn 1 dòng siêu gọn 100% tiếng Việt (không che khuất công trình 3D)
// ---------------------------------------------------------------------------
function createCompactLabelSprite(text, accentHex = '#38bdf8') {
  if (typeof document === 'undefined') return new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 240;
  cv.height = 56;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = 'rgba(7, 15, 29, 0.88)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 232, 48, 14);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(text, 120, 29);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.15, 0.5, 1);
  sp.renderOrder = 20;
  return sp;
}

// Sticker cảnh báo cực gắt gắn ngay trên đầu bể bị nổ/vỡ
function createAlertStickerSprite(text, bgHex = '#dc2626', borderHex = '#fef08a') {
  if (typeof document === 'undefined') return new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 360;
  cv.height = 84;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(5, 5, 350, 74, 18);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(text, 180, 44);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(3.45, 0.8, 1);
  sp.renderOrder = 30;
  return sp;
}

function createBuildingSign(text, bg = 'rgba(11, 24, 45, 0.88)', border = '#38bdf8', scaleW = 3.2) {
  if (typeof document === 'undefined') return new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 320;
  cv.height = 56;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(2, 2, 316, 52, 10);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#e0f2fe';
  ctx.font = 'bold 22px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 29);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scaleW, scaleW * (56 / 320), 1);
  return sp;
}

// ---------------------------------------------------------------------------
// Kích thước 3D thực tế theo footprint/volume thiết kế
// ---------------------------------------------------------------------------
function getUnitDimensions(stage) {
  const type = stage.moduleType;
  const p = stage.params || {};
  const fp = Math.max(8, Number(stage.footprintM2) || 20);
  const scaleFactor = clamp(Math.sqrt(fp / 32), 0.72, 1.75);

  switch (type) {
    case 'SCR':
      return { w: 2.3, h: 2.2, d: 2.8, shape: 'rect', isBlock: true };
    case 'OIL':
      return { w: clamp(2.6 * scaleFactor, 2.3, 3.8), h: 2.2, d: 2.8, shape: 'rect', isBlock: true };
    case 'EQ':
      return {
        w: clamp(3.2 * scaleFactor, 2.8, 5.0),
        h: 2.35,
        d: clamp(2.8 * scaleFactor, 2.8, 4.1),
        shape: 'rect',
        isBlock: true,
      };
    case 'PHYS':
      return { w: clamp(3.5 * scaleFactor, 3.1, 4.6), h: 2.25, d: 3.0, shape: 'rect', isBlock: true };
    case 'UASB': {
      const vol = Number(p.volumeM3) || 400;
      const r = clamp(1.35 + Math.cbrt(vol / 120) * 0.48, 1.5, 2.4);
      return { w: r * 2, h: 4.5, d: r * 2, radius: r, shape: 'cyl', isBlock: false };
    }
    case 'ANOX':
      return {
        w: clamp(2.9 * scaleFactor, 2.6, 4.3),
        h: 2.35,
        d: clamp(2.8 * scaleFactor, 2.8, 3.8),
        shape: 'rect',
        isBlock: true,
      };
    case 'AERO': {
      const vol = Number(p.volumeM3) || 180;
      const s = clamp(Math.cbrt(vol / 140), 0.78, 1.55);
      return {
        w: clamp(4.1 * s, 3.2, 5.8),
        h: 2.45,
        d: clamp(3.2 * s, 2.9, 4.2),
        shape: 'rect',
        isBlock: true,
      };
    }
    case 'CLAR': {
      const area = Number(p.surfaceAreaM2) || 24;
      const r = clamp(1.45 + Math.sqrt(area / 20) * 0.68, 1.65, 2.8);
      return { w: r * 2, h: 2.15, d: r * 2, radius: r, shape: 'cyl', isBlock: false };
    }
    case 'LAMELLA':
      return { w: clamp(2.6 * scaleFactor, 2.4, 3.8), h: 2.4, d: 2.9, shape: 'rect', isBlock: true };
    case 'FILTER':
      return { w: 3.1, h: 3.05, d: 2.4, shape: 'rect', isBlock: false };
    case 'DISINF':
      return { w: clamp(3.0 * scaleFactor, 2.6, 4.2), h: 2.2, d: 2.8, shape: 'rect', isBlock: true };
    case 'SLUDGE': {
      if (p.equipmentType === 'drying_bed') {
        const w = clamp(4.8 + Math.sqrt(fp) * 0.2, 5.0, 9.5);
        const d = clamp(4.4 + Math.sqrt(fp) * 0.16, 4.4, 8.0);
        return { w, h: 1.0, d, shape: 'rect', isBlock: false };
      }
      return { w: 4.5, h: 3.0, d: 3.6, shape: 'rect', isBlock: false };
    }
    default:
      return { w: 2.8, h: 2.2, d: 2.8, shape: 'rect', isBlock: true };
  }
}

function getMaterialVisualConfig(materialId = 'BTCT') {
  switch (materialId) {
    case 'BTCT_EPOXY':
      return { color: '#5b8297', roughness: 0.28, metalness: 0.08 };
    case 'CT3_SON':
      return { color: '#3b5775', roughness: 0.45, metalness: 0.55 };
    case 'SUS304':
      return { color: '#c4cdd6', roughness: 0.22, metalness: 0.85 };
    case 'SUS316':
      return { color: '#d7e2ec', roughness: 0.16, metalness: 0.9 };
    case 'BTCT':
    default:
      return { color: '#9aa4b0', roughness: 0.86, metalness: 0.04 };
  }
}

// ---------------------------------------------------------------------------
// Dựng cầu thang thép lên đỉnh cụm bể hợp khối
// ---------------------------------------------------------------------------
function buildSteelStaircase(height, shared) {
  const g = new THREE.Group();
  const steps = Math.max(6, Math.round(height / 0.24));
  const run = height * 0.95;
  const stairW = 0.72;
  const diag = Math.hypot(run, height);
  const angle = Math.atan2(height, run);

  // 2 dầm biên thang
  [-stairW / 2, stairW / 2].forEach((sz) => {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(diag, 0.12, 0.06), shared.darkMetalMat);
    stringer.position.set(run / 2, height / 2, sz);
    stringer.rotation.z = angle;
    stringer.castShadow = true;
    g.add(stringer);

    // Tay vịn lan can vàng chạy dọc thang
    const rail = new THREE.Mesh(new THREE.BoxGeometry(diag, 0.05, 0.05), shared.railMat);
    rail.position.set(run / 2, height / 2 + 0.68, sz);
    rail.rotation.z = angle;
    g.add(rail);

    [0.05, 0.5, 0.95].forEach((f) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), shared.railMat);
      post.position.set(run * f, height * f + 0.36, sz);
      g.add(post);
    });
  });

  // Các bậc thang thép nhám
  const treadGeo = new THREE.BoxGeometry(run / steps + 0.06, 0.04, stairW - 0.06);
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const tread = new THREE.Mesh(treadGeo, shared.walkwayMat);
    tread.position.set(run * f - 0.08, height * f, 0);
    g.add(tread);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Dựng từng công trình 3D (hỗ trợ ghép sát chung vách bê tông trong cụm hợp khối)
// ---------------------------------------------------------------------------
function buildPlantUnit3D(stage, dimsOverride, joinFlags, shared, levelId = 'L1_DOMESTIC') {
  const group = new THREE.Group();
  const dims = dimsOverride || getUnitDimensions(stage);
  const { w, h, d } = dims;
  const type = stage.moduleType;
  const p = stage.params || {};
  const matCfg = getMaterialVisualConfig(p.materialId);
  const { inBlock = false, joinLeft = false, joinRight = false } = joinFlags || {};

  const wallMat = new THREE.MeshStandardMaterial({
    color: matCfg.color,
    map: p.materialId === 'BTCT' || !p.materialId ? shared.concreteTex : null,
    roughness: matCfg.roughness,
    metalness: matCfg.metalness,
  });
  const baseWallColor = new THREE.Color(matCfg.color);
  const corrodedColor =
    stage.corrosionVisual === 'spalling_cracks'
      ? new THREE.Color('#5a5042')
      : stage.corrosionVisual === 'heavy_rust'
        ? new THREE.Color('#8f3d16')
        : stage.corrosionVisual === 'pitting_rust'
          ? new THREE.Color('#9c5a2a')
          : stage.corrosionVisual === 'light_rust'
            ? new THREE.Color('#a47148')
            : baseWallColor.clone();

  const initWaterProfile = getStageWaterVisualProfile(type, levelId, { stage });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initWaterProfile.colorHex),
    emissive: new THREE.Color(initWaterProfile.emissiveHex),
    emissiveIntensity: initWaterProfile.emissiveIntensity,
    transparent: true,
    opacity: initWaterProfile.opacity,
    roughness: initWaterProfile.roughness,
    metalness: 0.02,
    clearcoat: initWaterProfile.clearcoat,
    clearcoatRoughness: 0.08,
    normalMap: shared.waterNormalTex,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });

  const addMesh = (geo, mat, x, y, z, parent = group, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Đế móng riêng cho bể độc lập (bể hợp khối dùng chung bản móng của cả cụm)
  if (!inBlock) {
    addMesh(new THREE.BoxGeometry(w + 0.35, 0.14, d + 0.35), shared.padMat, 0, 0.07, 0, group, false);
  }

  let waterMesh = null;
  let waterBaseY = h * 0.8;
  let scraperGroup = null;
  let flareGroup = null;
  let foamGroup = null;
  let overflowGroup = null;
  const animBits = [];

  // Helper dựng bể bê tông hợp khối chung vách
  const buildOpenRectTank = (tw, th, td, wallT = 0.2) => {
    const baseY = 0.14;
    // Đáy bể
    addMesh(new THREE.BoxGeometry(tw, wallT, td), wallMat, 0, baseY + wallT / 2, 0, group, false);
    // Thành trước & sau
    addMesh(new THREE.BoxGeometry(tw, th, wallT), wallMat, 0, baseY + th / 2, -td / 2 + wallT / 2);
    addMesh(new THREE.BoxGeometry(tw, th, wallT), wallMat, 0, baseY + th / 2, td / 2 - wallT / 2);
    // Thành trái (nếu ghép sát bên trái -> vách ngăn chung có cửa tràn ngầm cho nước chảy thông qua sạch mắt)
    if (!joinLeft) {
      addMesh(new THREE.BoxGeometry(wallT, th, td - wallT * 2), wallMat, -tw / 2 + wallT / 2, baseY + th / 2, 0);
    } else {
      // Vách ngăn chung: hạ ngưỡng tràn dưới mực nước ở giữa + 2 trụ biên đỡ sàn thao tác (không có ống nổi vắt ngang)
      const innerD = td - wallT * 2;
      addMesh(new THREE.BoxGeometry(wallT, th * 0.77, innerD), wallMat, -tw / 2, baseY + th * 0.385, 0);
      addMesh(new THREE.BoxGeometry(wallT, th * 0.23, 0.42), wallMat, -tw / 2, baseY + th * 0.885, -innerD / 2 + 0.21);
      addMesh(new THREE.BoxGeometry(wallT, th * 0.23, 0.42), wallMat, -tw / 2, baseY + th * 0.885, innerD / 2 - 0.21);
    }
    // Thành phải (chỉ dựng ngoài nếu không ghép sát bên phải; khi ghép thì bể phải dựng vách chung)
    if (!joinRight) {
      addMesh(new THREE.BoxGeometry(wallT, th, td - wallT * 2), wallMat, tw / 2 - wallT / 2, baseY + th / 2, 0);
    }

    // Nếu là bể lẻ không thuộc cụm hợp khối -> dựng lan can vàng phía sau
    if (!inBlock) {
      addMesh(new THREE.BoxGeometry(tw, 0.055, 0.055), shared.railMat, 0, baseY + th + 0.48, -td / 2 + 0.09);
      [-tw * 0.44, 0, tw * 0.44].forEach((px) => {
        addMesh(new THREE.BoxGeometry(0.045, 0.5, 0.045), shared.railMat, px, baseY + th + 0.25, -td / 2 + 0.09);
      });
    }

    const wm = addMesh(
      new THREE.PlaneGeometry(tw - (joinLeft ? wallT * 0.6 : wallT) - (joinRight ? wallT * 0.6 : wallT) - 0.04, td - wallT * 2 - 0.04),
      waterMat,
      0,
      baseY + th * 0.82,
      0,
      group,
      false
    );
    wm.rotation.x = -Math.PI / 2;
    waterBaseY = baseY + th * 0.82;
    return wm;
  };

  if (type === 'SCR') {
    waterMesh = buildOpenRectTank(w, h, d, 0.18);
    // Mương song chắn rác nghiêng Inox
    const rack = new THREE.Group();
    rack.position.set(0, 0.14 + h * 0.68, 0);
    rack.rotation.z = -0.45;
    group.add(rack);
    addMesh(new THREE.BoxGeometry(0.12, h * 0.92, d * 0.56), shared.stainlessMat, 0, 0, 0, rack);
    for (let k = -2; k <= 2; k++) {
      addMesh(new THREE.BoxGeometry(0.04, h * 0.88, 0.04), shared.darkMetalMat, 0.06, 0, k * 0.22, rack);
    }
    if (p.operationMode === 'mechanical') {
      addMesh(new THREE.BoxGeometry(0.32, 0.9, 0.78), shared.steelBlueMat, 0.25, 0.14 + h + 0.42, 0);
      addMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.36, 10), shared.motorMat, 0.25, 0.14 + h + 0.98, 0);
    }
    // Thùng chứa rác xanh cạnh mương
    addMesh(new THREE.BoxGeometry(0.68, 0.62, 0.62), shared.binGreenMat, 0.4, 0.14 + 0.31, d / 2 + 0.42);
  } else if (type === 'OIL') {
    waterMesh = buildOpenRectTank(w, h, d, 0.18);
    for (let i = -2; i <= 2; i++) {
      const plate = addMesh(new THREE.BoxGeometry(0.05, h * 0.65, d - 0.55), shared.darkMetalMat, i * 0.36, 0.14 + h * 0.55, 0);
      plate.rotation.z = 0.45;
    }
    addMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.82, 12), shared.hazardYellowMat, w * 0.28, 0.14 + 0.41, d / 2 + 0.38);
    addMesh(new THREE.BoxGeometry(w * 0.55, 0.09, 0.16), shared.stainlessMat, 0, 0.14 + h + 0.05, 0);
  } else if (type === 'EQ') {
    waterMesh = buildOpenRectTank(w, h, d, 0.2);
    addMesh(new THREE.BoxGeometry(w - 0.1, 0.08, 0.52), shared.walkwayMat, 0, 0.14 + h + 0.04, 0, group, false);
    // Ống góp khí dọc thành bể
    addMesh(new THREE.CylinderGeometry(0.085, 0.085, w * 0.82, 10), shared.airPipeMat, 0, 0.14 + h + 0.18, -d / 2 + 0.28).rotation.z =
      Math.PI / 2;
    if (p.mixingType !== 'air') {
      [-w * 0.25, w * 0.25].forEach((mx) => {
        addMesh(new THREE.CylinderGeometry(0.045, 0.045, h * 0.85, 8), shared.stainlessMat, mx, 0.14 + h * 0.82, 0);
        addMesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), shared.motorMat, mx, 0.14 + h + 0.2, 0);
      });
    }
  } else if (type === 'PHYS') {
    waterMesh = buildOpenRectTank(w, h, d, 0.18);
    [-w / 6, w / 6].forEach((bx) => {
      addMesh(new THREE.BoxGeometry(0.12, h * 0.9, d - 0.36), wallMat, bx, 0.14 + h * 0.45, 0);
    });
    [-w / 3, 0, w / 3].forEach((mx) => {
      addMesh(new THREE.BoxGeometry(0.38, 0.07, d - 0.12), shared.walkwayMat, mx, 0.14 + h + 0.035, 0, group, false);
      addMesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 10), shared.motorMat, mx, 0.14 + h + 0.24, 0);
      const shaft = addMesh(new THREE.CylinderGeometry(0.038, 0.038, h * 0.65, 8), shared.stainlessMat, mx, 0.14 + h * 0.62, 0);
      animBits.push({ mesh: shaft, kind: 'spin', speed: 3.5 });
    });
  } else if (type === 'UASB') {
    const r = dims.radius || 1.9;
    addMesh(new THREE.CylinderGeometry(r, r * 1.03, h, 24), wallMat, 0, 0.14 + h / 2, 0);
    addMesh(new THREE.CylinderGeometry(r * 0.88, r * 0.98, 0.52, 24), shared.darkMetalMat, 0, 0.14 + h + 0.24, 0);
    waterMesh = addMesh(new THREE.RingGeometry(r * 0.72, r * 0.94, 24), waterMat, 0, 0.14 + h + 0.03, 0, group, false);
    waterMesh.rotation.x = -Math.PI / 2;
    waterBaseY = 0.14 + h + 0.03;

    const flareX = r + 0.55;
    addMesh(new THREE.CylinderGeometry(0.1, 0.15, h + 1.35, 10), shared.darkMetalMat, flareX, 0.14 + (h + 1.35) / 2, -0.35);
    addMesh(new THREE.CylinderGeometry(0.065, 0.065, flareX, 8), shared.hazardYellowMat, flareX / 2, 0.14 + h + 0.18, -0.18).rotation.z =
      Math.PI / 2;
    flareGroup = new THREE.Group();
    flareGroup.position.set(flareX, 0.14 + h + 1.36, -0.35);
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.92, 10),
      new THREE.MeshBasicMaterial({ color: '#ff7b1c', transparent: true, opacity: 0.92 })
    );
    outerFlame.position.y = 0.44;
    const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.52, 8), new THREE.MeshBasicMaterial({ color: '#fde047' }));
    innerFlame.position.y = 0.26;
    flareGroup.add(outerFlame, innerFlame);
    flareGroup.visible = p.hasFlare !== false;
    group.add(flareGroup);
  } else if (type === 'ANOX') {
    waterMesh = buildOpenRectTank(w, h, d, 0.18);
    addMesh(new THREE.BoxGeometry(w - 0.1, 0.075, 0.48), shared.walkwayMat, 0, 0.14 + h + 0.04, 0, group, false);
    [-w * 0.26, w * 0.26].forEach((mx) => {
      addMesh(new THREE.CylinderGeometry(0.045, 0.045, h * 0.85, 8), shared.stainlessMat, mx, 0.14 + h * 0.78, 0);
      addMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), shared.steelBlueMat, mx, 0.14 + h + 0.18, 0);
    });
  } else if (type === 'AERO') {
    waterMesh = buildOpenRectTank(w, h, d, 0.2);
    // Ống góp khí nén + ống nhánh xuống đĩa khí
    addMesh(new THREE.CylinderGeometry(0.11, 0.11, w * 0.92, 10), shared.airPipeMat, 0, 0.14 + h + 0.18, -d / 2 + 0.26).rotation.z =
      Math.PI / 2;
    for (let k = -2; k <= 2; k++) {
      addMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.65, 8), shared.airPipeMat, (k * w) / 6, 0.14 + h - 0.1, -d / 2 + 0.34);
    }
    addMesh(new THREE.BoxGeometry(w - 0.1, 0.08, 0.52), shared.walkwayMat, 0, 0.14 + h + 0.04, 0, group, false);

    // Bọt khí trắng sủi bề mặt mạnh & sống động đặc trưng của bể Hiếu khí (AERO)
    foamGroup = new THREE.Group();
    const rnd = mulberry32(42 + stage.index * 17);
    const bubbleGeo = new THREE.SphereGeometry(0.18, 7, 5);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e0f2fe',
      emissiveIntensity: 0.18,
      roughness: 0.85,
      transparent: true,
      opacity: 0.92,
    });
    foamGroup.userData.bubbleMat = bubbleMat;
    for (let i = 0; i < 32; i++) {
      const bm = new THREE.Mesh(bubbleGeo, bubbleMat);
      const bx = (rnd() - 0.5) * (w - 0.65);
      // Phân bố đều 2 bên cầu công tác giữa bể để nhìn sục khí cực rõ
      const side = i % 2 === 0 ? 1 : -1;
      const bz = side * (0.34 + rnd() * Math.max(0.28, d / 2 - 0.68));
      const bs = 0.52 + rnd() * 0.98;
      bm.position.set(bx, waterBaseY + 0.05, bz);
      bm.scale.set(bs, bs * 0.36, bs);
      bm.userData = { bx, bz, bs, phase: rnd() * Math.PI * 2, speed: 3.4 + rnd() * 2.8 };
      foamGroup.add(bm);
    }
    group.add(foamGroup);
  } else if (type === 'CLAR') {
    const r = dims.radius || 2.1;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, true), wallMat);
    wall.position.y = 0.14 + h / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.08, 0.11, 8, 28), wallMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.14 + h;
    group.add(rim);
    addMesh(new THREE.CylinderGeometry(r - 0.1, r - 0.1, 0.2, 24), wallMat, 0, 0.24, 0, group, false);
    waterMesh = addMesh(new THREE.CircleGeometry(r - 0.14, 28), waterMat, 0, 0.14 + h * 0.82, 0, group, false);
    waterMesh.rotation.x = -Math.PI / 2;
    waterBaseY = 0.14 + h * 0.82;
    addMesh(new THREE.CylinderGeometry(0.3, 0.3, h * 0.95, 14), shared.stainlessMat, 0, 0.14 + h * 0.52, 0);

    scraperGroup = new THREE.Group();
    scraperGroup.position.y = 0.14 + h + 0.12;
    addMesh(new THREE.BoxGeometry(r * 1.12, 0.11, 0.44), shared.walkwayMat, r * 0.45, 0, 0, scraperGroup);
    addMesh(new THREE.BoxGeometry(r * 1.12, 0.05, 0.05), shared.railMat, r * 0.45, 0.34, 0.21, scraperGroup);
    addMesh(new THREE.BoxGeometry(r * 1.12, 0.05, 0.05), shared.railMat, r * 0.45, 0.34, -0.21, scraperGroup);
    addMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 10), shared.motorMat, 0, 0.22, 0, scraperGroup);
    scraperGroup.userData.rotates = p.operationMode !== 'manual_hopper';
    group.add(scraperGroup);

    foamGroup = new THREE.Group();
    const raftMat = new THREE.MeshStandardMaterial({ color: '#6b4f31', roughness: 0.95, transparent: true, opacity: 0.92 });
    foamGroup.userData.bubbleMat = raftMat;
    const rnd = mulberry32(99 + stage.index * 11);
    for (let i = 0; i < 12; i++) {
      const ang = rnd() * Math.PI * 2;
      const rr = 0.45 + rnd() * (r - 0.72);
      const rm = new THREE.Mesh(new THREE.CylinderGeometry(0.26 + rnd() * 0.22, 0.28, 0.11, 8), raftMat);
      rm.position.set(Math.cos(ang) * rr, waterBaseY + 0.03, Math.sin(ang) * rr);
      rm.userData = { bx: rm.position.x, bz: rm.position.z, bs: 1, phase: rnd() * 6.28 };
      foamGroup.add(rm);
    }
    foamGroup.visible = false;
    group.add(foamGroup);
  } else if (type === 'LAMELLA') {
    waterMesh = buildOpenRectTank(w, h, d, 0.18);
    for (let i = -3; i <= 3; i++) {
      const plate = addMesh(new THREE.BoxGeometry(0.05, h * 0.72, d - 0.52), shared.steelBlueMat, i * (w / 9), 0.14 + h * 0.56, 0);
      plate.rotation.z = 0.62;
    }
    [-d * 0.22, d * 0.22].forEach((tz) => {
      addMesh(new THREE.BoxGeometry(w - 0.36, 0.11, 0.15), shared.stainlessMat, 0, 0.14 + h * 0.88, tz);
    });
  } else if (type === 'FILTER') {
    addMesh(new THREE.BoxGeometry(w, 0.2, d), shared.darkMetalMat, 0, 0.24, 0);
    [-0.9, 0, 0.9].forEach((vx) => {
      addMesh(new THREE.CylinderGeometry(0.4, 0.4, h * 0.7, 16), wallMat, vx, 0.34 + h * 0.35, -0.15);
      addMesh(new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), wallMat, vx, 0.34 + h * 0.7, -0.15);
      addMesh(new THREE.CylinderGeometry(0.048, 0.048, h * 0.6, 8), shared.airPipeMat, vx, 0.34 + h * 0.35, 0.44);
      addMesh(new THREE.TorusGeometry(0.085, 0.024, 6, 10), shared.valveRedMat, vx, 0.34 + h * 0.42, 0.53);
    });
    addMesh(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 8), shared.stainlessMat, 0, 0.34 + h * 0.84, 0.2).rotation.z = Math.PI / 2;
    waterMesh = addMesh(new THREE.PlaneGeometry(w - 0.4, 0.48), waterMat, 0, 0.36, d * 0.3, group, false);
    waterMesh.rotation.x = -Math.PI / 2;
    waterBaseY = 0.36;
  } else if (type === 'DISINF') {
    waterMesh = buildOpenRectTank(w, h, d, 0.18);
    for (let i = 0; i < 4; i++) {
      const bx = -w * 0.3 + i * (w * 0.2);
      const bz = i % 2 === 0 ? -d * 0.12 : d * 0.12;
      addMesh(new THREE.BoxGeometry(0.1, h * 0.9, d * 0.66), wallMat, bx, 0.14 + h * 0.45, bz);
    }
    // Tủ đo Clo dư nhỏ trên đỉnh thành
    addMesh(new THREE.BoxGeometry(0.42, 0.55, 0.35), shared.cabinetMat, 0, 0.14 + h + 0.28, -d / 2 + 0.24);
  } else if (type === 'SLUDGE') {
    if (p.equipmentType === 'drying_bed') {
      const bedsX = Math.max(2, Math.round(w / 2.5));
      const bedsZ = Math.max(2, Math.round(d / 2.3));
      addMesh(new THREE.BoxGeometry(w, 0.45, d), wallMat, 0, 0.14 + 0.225, 0);
      const sludgeMat = new THREE.MeshStandardMaterial({
        map: shared.crackedSludgeTex,
        color: '#80664d',
        roughness: 0.95,
      });
      addMesh(new THREE.BoxGeometry(w - 0.36, 0.12, d - 0.36), sludgeMat, 0, 0.14 + 0.46, 0, group, false);
      for (let ix = 1; ix < bedsX; ix++) {
        const px = -w / 2 + (ix * w) / bedsX;
        addMesh(new THREE.BoxGeometry(0.14, 0.56, d - 0.15), wallMat, px, 0.14 + 0.28, 0);
      }
      for (let iz = 1; iz < bedsZ; iz++) {
        const pz = -d / 2 + (iz * d) / bedsZ;
        addMesh(new THREE.BoxGeometry(w - 0.15, 0.56, 0.14), wallMat, 0, 0.14 + 0.28, pz);
      }
    } else {
      const roofH = h;
      [
        [-w / 2 + 0.2, -d / 2 + 0.2],
        [w / 2 - 0.2, -d / 2 + 0.2],
        [-w / 2 + 0.2, d / 2 - 0.2],
        [w / 2 - 0.2, d / 2 - 0.2],
      ].forEach(([cx, cz]) => {
        addMesh(new THREE.BoxGeometry(0.16, roofH, 0.16), shared.darkMetalMat, cx, 0.14 + roofH / 2, cz);
      });
      const roofL = addMesh(new THREE.BoxGeometry(w + 0.35, 0.1, d * 0.56), shared.roofMat, 0, 0.14 + roofH + 0.22, -d * 0.24);
      roofL.rotation.x = -0.22;
      const roofR = addMesh(new THREE.BoxGeometry(w + 0.35, 0.1, d * 0.56), shared.roofMat, 0, 0.14 + roofH + 0.22, d * 0.24);
      roofR.rotation.x = 0.22;
      addMesh(new THREE.BoxGeometry(w * 0.55, 1.2, d * 0.44), wallMat, -0.35, 0.14 + 0.62, 0);
      addMesh(new THREE.CylinderGeometry(0.3, 0.3, w * 0.46, 12), shared.stainlessMat, -0.35, 0.14 + 1.1, 0).rotation.z =
        Math.PI / 2;
      addMesh(new THREE.CylinderGeometry(0.38, 0.38, 1.25, 12), shared.chemGreenMat, w * 0.32, 0.14 + 0.63, -d * 0.22);
      addMesh(new THREE.BoxGeometry(1.05, 0.68, 0.85), shared.sludgeCakeMat, w * 0.3, 0.14 + 0.34, d * 0.24);
    }
  }

  // Hiệu ứng tràn bể khi Stress-Test
  overflowGroup = new THREE.Group();
  const spillMat = new THREE.MeshPhysicalMaterial({
    color: stage.shockWaterColorHex || '#5c7c99',
    transparent: true,
    opacity: 0.68,
    roughness: 0.08,
    depthWrite: false,
  });
  overflowGroup.userData.spillMat = spillMat;
  const spillFront = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, h * 0.92, 0.12), spillMat);
  spillFront.position.set(0, 0.14 + h * 0.46, d / 2 + 0.08);
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(Math.max(w, d) * 0.62, 20), spillMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0, 0.02, 0);
  overflowGroup.add(spillFront, puddle);
  overflowGroup.visible = false;
  group.add(overflowGroup);

  // Đèn trạng thái gọn trên cột thấp
  const statusMastY = 0.14 + h + (type === 'UASB' ? 1.0 : 0.72);
  addMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), shared.darkMetalMat, 0, statusMastY - 0.18, 0, group, false);
  const statusMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    emissive: '#334155',
    emissiveIntensity: 0.3,
    roughness: 0.25,
  });
  const statusOrb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), statusMat);
  statusOrb.position.set(0, statusMastY + 0.06, 0);
  group.add(statusOrb);

  const alarmRingMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const alarmRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.62, 18), alarmRingMat);
  alarmRing.rotation.x = -Math.PI / 2;
  alarmRing.position.set(0, statusMastY + 0.06, 0);
  alarmRing.visible = false;
  group.add(alarmRing);

  // Nhãn 1 dòng siêu gọn 100% tiếng Việt (Chắn rác, Điều hòa, Hiếu khí...)
  const labelSprite = createCompactLabelSprite(getModuleNameVi(type), '#38bdf8');
  labelSprite.position.set(0, statusMastY + 0.62, 0);
  group.add(labelSprite);

  // Quả cầu lửa / vụ nổ bọt + Sticker cảnh báo gắt khi bể nổ/vỡ/chết vi sinh
  const shVeInit = stage.shockVisualEffects || stage.visualEffects || {};
  const alertText =
    shVeInit.waterQualityState === 'septic_black_dead' || stage.visualEffects?.waterQualityState === 'septic_black_dead'
      ? '☠️ CHẾT VI SINH!'
      : shVeInit.isOverflowing || stage.visualEffects?.isOverflowing
        ? '🌊 VỠ TRÀN BỂ!'
        : '💥 NỔ QUÁ TẢI!';
  const alertSticker = createAlertStickerSprite(alertText);
  alertSticker.position.set(0, statusMastY + 1.55, 0);
  alertSticker.visible = false;
  group.add(alertSticker);

  const blastMat = new THREE.MeshBasicMaterial({
    color: '#ff6a00',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const blastSphere = new THREE.Mesh(new THREE.SphereGeometry(Math.max(w, d) * 0.42, 12, 10), blastMat);
  blastSphere.position.set(0, 0.14 + h * 0.72, 0);
  blastSphere.visible = false;
  group.add(blastSphere);

  return {
    group,
    stage,
    dims,
    wallMat,
    baseWallColor,
    corrodedColor,
    waterMat,
    waterMesh,
    waterBaseY,
    scraperGroup,
    flareGroup,
    foamGroup,
    overflowGroup,
    statusMat,
    statusOrb,
    alarmRing,
    alarmRingMat,
    labelSprite,
    alertSticker,
    blastSphere,
    blastMat,
    animBits,
  };
}

// ---------------------------------------------------------------------------
// Dựng sàn thao tác liên hoàn, lan can vàng & cầu thang thép cho cụm bể hợp khối
// ---------------------------------------------------------------------------
function buildMonolithicClusterTrim(clusterUnits, shared) {
  const g = new THREE.Group();
  if (clusterUnits.length === 0) return g;

  let minX = Infinity;
  let maxX = -Infinity;
  let maxD = 0;
  let maxH = 0;
  const zCenter = clusterUnits[0].z;

  clusterUnits.forEach((u) => {
    minX = Math.min(minX, u.x - u.dims.w / 2);
    maxX = Math.max(maxX, u.x + u.dims.w / 2);
    maxD = Math.max(maxD, u.dims.d);
    maxH = Math.max(maxH, u.dims.h);
  });

  const spanW = maxX - minX;
  const midX = (minX + maxX) / 2;
  const topY = 0.14 + maxH;

  // 1) Bản móng bê tông liền khối cho toàn bộ cụm bể
  const slab = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.7, 0.14, maxD + 0.7), shared.padMat);
  slab.position.set(midX, 0.07, zCenter);
  slab.receiveShadow = true;
  g.add(slab);

  // 2) Sàn thao tác thép chạy liên hoàn dọc 2 mép đỉnh cụm bể
  const walkBack = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.15, 0.07, 0.62), shared.walkwayMat);
  walkBack.position.set(midX, topY + 0.04, zCenter - maxD / 2 + 0.22);
  const walkFront = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.15, 0.07, 0.56), shared.walkwayMat);
  walkFront.position.set(midX, topY + 0.04, zCenter + maxD / 2 - 0.2);
  g.add(walkBack, walkFront);

  // 3) Lan can vàng công nghiệp chạy dọc đỉnh cụm hợp khối (thanh trên + thanh giữa + trụ đứng)
  const addRailRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.2) return;
    const ang = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    [0.72, 0.38].forEach((ry) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.045), shared.railMat);
      bar.position.set(mx, topY + ry, mz);
      bar.rotation.y = ang;
      g.add(bar);
    });
    const postCount = Math.max(2, Math.round(len / 1.8));
    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.76, 0.042), shared.railMat);
      post.position.set(x0 + (x1 - x0) * t, topY + 0.38, z0 + (z1 - z0) * t);
      g.add(post);
    }
  };

  const zBack = zCenter - maxD / 2 + 0.06;
  const zFront = zCenter + maxD / 2 - 0.06;
  addRailRun(minX, zBack, maxX, zBack);
  addRailRun(minX, zFront, maxX, zFront);
  addRailRun(minX, zBack, minX, zFront);
  // Chừa lối cầu thang ở đầu phải cụm bể
  addRailRun(maxX, zBack, maxX, zFront - 0.85);

  // 4) Cầu thang thép nối từ sân bê tông lên sàn thao tác đỉnh cụm bể
  const stair = buildSteelStaircase(topY, shared);
  stair.position.set(maxX + 0.05, 0, zFront - 0.42);
  stair.rotation.y = Math.PI; // hướng bậc thang đi lên vào đỉnh bể từ bên phải
  stair.position.x = maxX + topY * 0.95;
  g.add(stair);

  return g;
}

// ---------------------------------------------------------------------------
// Đường ống 3D công nghệ phụ (màu sơn công nghiệp đặc, gọn sát giá đỡ/thành bể)
// ---------------------------------------------------------------------------
function buildPipeRoute(points, radius, pipeMat, flangeMat, supportMat, addRackSupports = true) {
  const group = new THREE.Group();
  let totalLen = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.05) continue;

    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), pipeMat);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);

    if (len > 1.2) {
      [0.14, 0.86].forEach((f) => {
        const fp = new THREE.Vector3().lerpVectors(a, b, f);
        const fl = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.38, radius * 1.38, 0.055, 8), flangeMat);
        fl.position.copy(fp);
        fl.quaternion.copy(cyl.quaternion);
        group.add(fl);
      });
    }

    if (addRackSupports && Math.abs(dir.y) < 0.15 && mid.y > 0.25 && len > 1.5) {
      const supCount = Math.max(1, Math.floor(len / 4.4));
      for (let s = 1; s <= supCount; s++) {
        const sp = new THREE.Vector3().lerpVectors(a, b, s / (supCount + 1));
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, sp.y, 0.075), supportMat);
        post.position.set(sp.x, sp.y / 2, sp.z);
        post.castShadow = true;
        group.add(post);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.24), supportMat);
        cross.position.set(sp.x, sp.y - radius - 0.025, sp.z);
        group.add(cross);
      }
    }

    if (i > 0) {
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.12, 8, 6), pipeMat);
      elbow.position.copy(a);
      group.add(elbow);
    }

    totalLen += len;
  }

  return { group, totalLen };
}

// ---------------------------------------------------------------------------
// Đường ống NƯỚC THẢI CHÍNH 2 lớp:
//  - Vỏ kính công nghiệp bán trong suốt + khớp mặt bích tối màu
//  - Lõi nước chảy bên trong có texture sóng + mũi tên › › › cuộn theo uv.offset.x
// ---------------------------------------------------------------------------
function createFlowCoreCylinderGeo(radius, len, tileLength = 1.2) {
  const geo = new THREE.CylinderGeometry(radius, radius, len, 12, 1, true);
  const uv = geo.attributes.uv;
  const repeatU = Math.max(0.55, len / tileLength);
  for (let i = 0; i < uv.count; i++) {
    const aroundU = uv.getX(i); // chu vi 0..1
    const alongV = uv.getY(i); // dọc thân ống từ a (0) -> b (1)
    uv.setXY(i, alongV * repeatU, aroundU * 2.0);
  }
  uv.needsUpdate = true;
  return geo;
}

function buildMainWaterPipeRoute(points, outerRadius, shared) {
  const group = new THREE.Group();
  const innerRadius = outerRadius * 0.72;

  const colorMap = shared.pipeFlowColorTex ? shared.pipeFlowColorTex.clone() : null;
  const emissiveMap = shared.pipeFlowEmissiveTex ? shared.pipeFlowEmissiveTex.clone() : null;
  if (colorMap) colorMap.needsUpdate = true;
  if (emissiveMap) emissiveMap.needsUpdate = true;

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#141e2c'),
    map: colorMap,
    emissive: new THREE.Color('#e0f2fe'),
    emissiveMap,
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.25,
    roughness: 0.45,
    metalness: 0.04,
    clearcoat: 0.35,
  });

  const upVec = new THREE.Vector3(0, 1, 0);
  let totalLen = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.05) continue;

    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(upVec, dir.clone().normalize());

    // 1) Lõi nước chảy bên trong có mũi tên › › › cuộn mượt
    const coreMesh = new THREE.Mesh(createFlowCoreCylinderGeo(innerRadius, len, 1.15), coreMat);
    coreMesh.position.copy(mid);
    coreMesh.quaternion.copy(quat);
    coreMesh.renderOrder = 2;
    group.add(coreMesh);

    // 2) Vỏ ống kính công nghiệp bán trong suốt bên ngoài
    const shellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(outerRadius, outerRadius, len, 14, 1, true),
      shared.glassPipeShellMat
    );
    shellMesh.position.copy(mid);
    shellMesh.quaternion.copy(quat);
    shellMesh.renderOrder = 3;
    group.add(shellMesh);

    // 3) Khớp mặt bích công nghiệp tối màu ở 2 đầu đoạn & giữa đoạn dài
    const flangeFracs = len > 3.2 ? [0.06, 0.5, 0.94] : len > 0.7 ? [0.1, 0.9] : [0.5];
    flangeFracs.forEach((f) => {
      const fp = new THREE.Vector3().lerpVectors(a, b, f);
      const fl = new THREE.Mesh(
        new THREE.CylinderGeometry(outerRadius * 1.36, outerRadius * 1.36, 0.095, 14),
        shared.darkFlangeMat
      );
      fl.position.copy(fp);
      fl.quaternion.copy(quat);
      fl.castShadow = true;
      group.add(fl);
    });

    // 4) Giá đỡ thép chắc chắn cho đoạn ống ngang
    if (Math.abs(dir.y) < 0.15 && mid.y > 0.3 && len > 1.25) {
      const supCount = Math.max(1, Math.floor(len / 3.8));
      for (let s = 1; s <= supCount; s++) {
        const sp = new THREE.Vector3().lerpVectors(a, b, s / (supCount + 1));
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, sp.y, 0.11), shared.darkMetalMat);
        post.position.set(sp.x, sp.y / 2, sp.z);
        post.castShadow = true;
        group.add(post);
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), shared.darkFlangeMat);
        saddle.position.set(sp.x, sp.y - outerRadius - 0.03, sp.z);
        group.add(saddle);
      }
    }

    // 5) Khớp co 2 lớp (lõi nước + vỏ kính + vòng mặt bích tối màu)
    if (i > 0) {
      const coreElbow = new THREE.Mesh(new THREE.SphereGeometry(innerRadius * 1.05, 10, 8), coreMat);
      coreElbow.position.copy(a);
      coreElbow.renderOrder = 2;
      const shellElbow = new THREE.Mesh(new THREE.SphereGeometry(outerRadius * 1.08, 12, 8), shared.glassPipeShellMat);
      shellElbow.position.copy(a);
      shellElbow.renderOrder = 3;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(outerRadius * 1.08, 0.04, 8, 14), shared.darkFlangeMat);
      collar.position.copy(a);
      collar.rotation.x = Math.PI / 2;
      group.add(coreElbow, shellElbow, collar);
    }

    totalLen += len;
  }

  return { group, kind: 'main_pipe', coreMat, colorMap, emissiveMap, totalLen };
}

// ---------------------------------------------------------------------------
// Mũi tên chỉ hướng phẳng gọn ngay trên mặt nước qua vách ngăn cụm hợp khối
// (KHÔNG vẽ ống nổi vắt ngang trên mặt bể!)
// ---------------------------------------------------------------------------
function buildMonolithicWeirArrow(curr, next, shared) {
  const group = new THREE.Group();
  const dirX = next.worldPos.x >= curr.worldPos.x ? 1 : -1;
  const sharedWallX = curr.worldPos.x + dirX * (curr.dims.w / 2);
  const waterY = Math.min(curr.waterBaseY, next.waterBaseY);
  // Đặt gọn trên phần mặt nước thoáng phía trước (tránh cầu công tác giữa bể và lối đi mép trước)
  const arrowZ = curr.worldPos.z + Math.min(0.58, curr.dims.d * 0.2);

  const arrowMap = shared.surfaceArrowTex ? shared.surfaceArrowTex.clone() : null;
  if (arrowMap) arrowMap.needsUpdate = true;

  const arrowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffffff'),
    map: arrowMap,
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const holder = new THREE.Group();
  holder.position.set(sharedWallX, waterY + 0.045, arrowZ);
  holder.rotation.y = dirX > 0 ? 0 : Math.PI;

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.44), arrowMat);
  plane.rotation.x = -Math.PI / 2;
  plane.renderOrder = 8;
  holder.add(plane);
  group.add(holder);

  // Thanh gờ cửa tràn thép mảnh sát mặt nước trên vách chung
  const weirTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.72), shared.darkFlangeMat);
  weirTrim.position.set(sharedWallX, waterY - 0.05, arrowZ);
  group.add(weirTrim);

  return { group, kind: 'weir_arrow', arrowMat, arrowMap };
}

// ---------------------------------------------------------------------------
// InstancedMesh helper cho cây xanh (tối ưu điện thoại)
// ---------------------------------------------------------------------------
function addInstancedTrees(parent, positions, trunkMat, crownMat) {
  if (!positions.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.17, 1.25, 6);
  const crownGeo = new THREE.ConeGeometry(1.0, 2.35, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const dummy = new THREE.Object3D();
  positions.forEach((p, i) => {
    const sc = p.s || 1;
    dummy.position.set(p.x, 0.62 * sc, p.z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, 2.15 * sc, p.z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  parent.add(trunks, crowns);
}

// ---------------------------------------------------------------------------
// Bối cảnh xung quanh trạm theo từng Màn chơi (levelId) — dùng InstancedMesh
// ---------------------------------------------------------------------------
function buildLevelBackdrop(levelId, fenceBounds, riverInfo, shared, treeSpots) {
  const g = new THREE.Group();
  const { fenceX0, fenceX1, fenceZ0, fenceZ1 } = fenceBounds;
  const cx = (fenceX0 + fenceX1) / 2;
  const backZ = fenceZ0 - 7.8;

  const rnd = mulberry32(levelId.length * 131 + 17);
  const windowTransforms = []; // { x, y, z, sx, sy, sz, warm }

  if (levelId === 'L1_DOMESTIC') {
    // 2 block Chung cư cao tầng hiện đại (Riverside Residence) phía sau hàng rào + vỉa hè & cây xanh
    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(fenceX1 - fenceX0 + 18, 0.14, 3.4),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 })
    );
    sidewalk.position.set(cx, 0.05, fenceZ0 - 2.3);
    sidewalk.receiveShadow = true;
    g.add(sidewalk);

    const wallTowerMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 });
    const trimTowerMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
    const balconyMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.55 });

    const towerXs = [cx - 8.2, cx + 8.2];
    towerXs.forEach((tx, tIdx) => {
      const tw = 12.2;
      const td = 7.4;
      const floors = tIdx === 0 ? 9 : 11;
      const floorH = 1.95;
      const th = floors * floorH;
      const tz = backZ - 2.4;

      // Khối thân tòa chung cư
      const body = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), wallTowerMat);
      body.position.set(tx, th / 2, tz);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Mái + phòng kỹ thuật thang máy trên sân thượng
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.5, 0.45, td + 0.5), trimTowerMat);
      roofTrim.position.set(tx, th + 0.22, tz);
      g.add(roofTrim);
      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 3.4), trimTowerMat);
      penthouse.position.set(tx, th + 1.45, tz);
      g.add(penthouse);

      // Sảnh đón tầng trệt
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.8), shared.steelBlueMat);
      canopy.position.set(tx, 2.3, tz + td / 2 + 0.9);
      g.add(canopy);

      // Dải ban công nổi & ô cửa sổ sáng đèn (gom vào InstancedMesh)
      for (let fl = 1; fl < floors; fl++) {
        const fy = fl * floorH + 0.65;
        const bal = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.25, 0.16, 0.55), balconyMat);
        bal.position.set(tx, fl * floorH, tz + td / 2 + 0.22);
        g.add(bal);

        for (let col = -2; col <= 2; col++) {
          const wx = tx + col * 2.15;
          windowTransforms.push({
            x: wx,
            y: fy,
            z: tz + td / 2 + 0.06,
            sx: 1.35,
            sy: 1.0,
            sz: 0.08,
            warm: rnd() > 0.35,
          });
        }
      }
    });

    // Hàng cây xanh vỉa hè trước chung cư & dọc bờ sông
    for (let x = fenceX0 - 4; x <= fenceX1 + 4; x += 5.2) {
      treeSpots.push({ x, z: fenceZ0 - 2.4, s: 1.08 });
    }
    for (let z = fenceZ0 - 6; z <= fenceZ1 + 6; z += 5.8) {
      treeSpots.push({ x: riverInfo.riverX - riverInfo.riverW / 2 - 2.6, z, s: 1.15 });
    }
  } else if (levelId === 'L2_FOOD' || levelId === 'L3_SEAFOOD') {
    // Nhà xưởng mái tôn công nghiệp + xe tải lạnh + bồn chứa Inox
    const hallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 });
    const roofCol = levelId === 'L3_SEAFOOD' ? '#0f766e' : '#1d4ed8';
    const corrugatedMat = new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.48, metalness: 0.45 });

    const buildFactoryHall = (hx, hz, hw, hh, hd) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), hallMat);
      wall.position.set(hx, hh / 2, hz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
      const roofL = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.6, 0.18, hd * 0.56), corrugatedMat);
      roofL.position.set(hx, hh + 0.65, hz - hd * 0.24);
      roofL.rotation.x = -0.24;
      const roofR = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.6, 0.18, hd * 0.56), corrugatedMat);
      roofR.position.set(hx, hh + 0.65, hz + hd * 0.24);
      roofR.rotation.x = 0.24;
      g.add(roofL, roofR);

      // Cửa cuốn bốc hàng & cửa sổ trên cao
      [-hw * 0.26, hw * 0.26].forEach((dx) => {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.12), shared.darkMetalMat);
        bay.position.set(hx + dx, 1.35, hz + hd / 2 + 0.06);
        g.add(bay);
      });
      for (let wx = -hw * 0.38; wx <= hw * 0.38; wx += 2.6) {
        windowTransforms.push({ x: hx + wx, y: hh - 1.15, z: hz + hd / 2 + 0.06, sx: 1.5, sy: 0.75, sz: 0.08, warm: true });
      }
    };

    buildFactoryHall(cx - 7.2, backZ - 2.5, 14.5, 5.8, 8.8);
    buildFactoryHall(cx + 9.2, backZ - 2.0, 12.0, 5.2, 7.8);

    // 2 Xe tải đông lạnh (Reefer Truck) đậu sân bốc hàng
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35 });
    const cabMat = new THREE.MeshStandardMaterial({ color: levelId === 'L3_SEAFOOD' ? '#0284c7' : '#f59e0b', roughness: 0.4 });
    [cx - 3.6, cx + 4.4].forEach((tx) => {
      const truck = new THREE.Group();
      truck.position.set(tx, 0, fenceZ0 - 2.5);
      const trailer = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 2.05), whiteMat);
      trailer.position.set(-0.6, 1.5, 0);
      trailer.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 1.9), cabMat);
      cab.position.set(2.55, 1.35, 0);
      cab.castShadow = true;
      truck.add(trailer, cab);
      [-2.1, -0.8, 2.5].forEach((wx) => {
        [-0.95, 0.95].forEach((wz) => {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 10), shared.darkMetalMat);
          wh.rotation.x = Math.PI / 2;
          wh.position.set(wx, 0.42, wz);
          truck.add(wh);
        });
      });
      g.add(truck);
    });

    // Dãy 3 bồn chứa Inox nguyên liệu / nước muối lạnh bên cạnh xưởng
    for (let i = 0; i < 3; i++) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 5.2, 16), shared.stainlessMat);
      silo.position.set(fenceX1 + 4.2, 2.6, fenceZ0 + 1.5 + i * 3.0);
      silo.castShadow = true;
      g.add(silo);
    }
  } else if (levelId === 'L4_TEXTILE' || levelId === 'L5_BREWERY') {
    // Nhà máy lớn + ống khói công nghiệp (+ dãy bồn inox lên men bia cho L5)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({
      color: levelId === 'L4_TEXTILE' ? '#4c1d95' : '#b45309',
      roughness: 0.48,
      metalness: 0.4,
    });

    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(20, 6.8, 9.5), wallMat);
    mainHall.position.set(cx - 3.5, 3.4, backZ - 3.0);
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    g.add(mainHall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.5, 10.0), roofMat);
    roof.position.set(cx - 3.5, 7.0, backZ - 3.0);
    g.add(roof);

    for (let wx = -8; wx <= 8; wx += 2.6) {
      windowTransforms.push({ x: cx - 3.5 + wx, y: 4.9, z: backZ - 3.0 + 4.82, sx: 1.6, sy: 1.1, sz: 0.08, warm: true });
    }

    // Ống khói lò hơi cao sọc đỏ-trắng nổi bật
    const chimX = cx - 15.0;
    const chimZ = backZ - 2.0;
    const chimBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 12.5, 16), wallMat);
    chimBase.position.set(chimX, 6.25, chimZ);
    chimBase.castShadow = true;
    g.add(chimBase);
    const redBandMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
    [9.2, 11.4].forEach((by) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 1.1, 16), redBandMat);
      band.position.set(chimX, by, chimZ);
      g.add(band);
    });

    if (levelId === 'L5_BREWERY') {
      // Dãy 6 bồn Inox lên men bia trụ đứng đáy côn sáng bóng + sàn thao tác đỉnh!
      const startX = cx + 8.6;
      const startZ = backZ - 4.2;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const bx = startX + c * 2.55;
          const bz = startZ + r * 2.75;
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 5.6, 18), shared.stainlessMat);
          cyl.position.set(bx, 4.1, bz);
          cyl.castShadow = true;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(1.02, 1.35, 18), shared.stainlessMat);
          cone.rotation.x = Math.PI;
          cone.position.set(bx, 0.72, bz);
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(1.02, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            shared.stainlessMat
          );
          dome.position.set(bx, 6.9, bz);
          g.add(cyl, cone, dome);
        }
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 1.2), shared.walkwayMat);
      bridge.position.set(startX + 2.55, 7.15, startZ + 1.38);
      g.add(bridge);
    } else {
      // Kho thùng phẩm nhuộm & nhà nồi hơi phụ cho L4 Dệt nhuộm
      const dyeHall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.4, 7.6), wallMat);
      dyeHall.position.set(cx + 12.8, 2.7, backZ - 2.4);
      dyeHall.castShadow = true;
      g.add(dyeHall);
      const dyeRoof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.4, 8.0), roofMat);
      dyeRoof.position.set(cx + 12.8, 5.6, backZ - 2.4);
      g.add(dyeRoof);
    }
  } else {
    // L6_INDUSTRIAL: Khu Công nghiệp đa nhà xưởng + Tháp nước + Đại lộ cây xanh
    const wallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.74 });
    const roofs = ['#1e3a8a', '#0f766e', '#991b1b', '#334155'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.4 })
    );

    // 3 nhà xưởng phía Bắc + 1 nhà xưởng phía Đông
    [
      { x: cx - 14, z: backZ - 3.5, w: 12.5, h: 5.8, d: 8.5, r: 0 },
      { x: cx, z: backZ - 3.8, w: 13.0, h: 6.4, d: 9.0, r: 1 },
      { x: cx + 14.5, z: backZ - 3.2, w: 12.0, h: 5.5, d: 8.2, r: 2 },
      { x: fenceX1 + 8.5, z: (fenceZ0 + fenceZ1) / 2, w: 9.2, h: 5.6, d: 14.0, r: 3 },
    ].forEach((f) => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.d), wallMat);
      body.position.set(f.x, f.h / 2, f.z);
      body.castShadow = true;
      body.receiveShadow = true;
      const rf = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.5, 0.45, f.d + 0.5), roofs[f.r]);
      rf.position.set(f.x, f.h + 0.22, f.z);
      g.add(body, rf);
      for (let wx = -f.w * 0.35; wx <= f.w * 0.35; wx += 3.0) {
        windowTransforms.push({ x: f.x + wx, y: f.h - 1.3, z: f.z + f.d / 2 + 0.06, sx: 1.5, sy: 0.9, sz: 0.08, warm: true });
      }
    });

    // Tháp nước KCN cao nổi bật (góc Đông-Bắc)
    const wtX = fenceX1 + 7.5;
    const wtZ = fenceZ0 - 4.5;
    const wtLegs = [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ];
    wtLegs.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 11.5, 8), shared.darkMetalMat);
      leg.position.set(wtX + lx, 5.75, wtZ + lz);
      leg.castShadow = true;
      g.add(leg);
    });
    const wtTank = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 3.6, 20), shared.airPipeMat);
    wtTank.position.set(wtX, 13.0, wtZ);
    wtTank.castShadow = true;
    const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.35, 20), shared.steelBlueMat);
    wtRoof.position.set(wtX, 15.45, wtZ);
    g.add(wtTank, wtRoof);

    // Đại lộ KCN cây xanh phía Nam
    const blvdZ = fenceZ1 + 5.6;
    const blvdW = fenceX1 - fenceX0 + 36;
    const blvdRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(blvdW, 6.4),
      new THREE.MeshStandardMaterial({ color: '#273242', roughness: 0.88 })
    );
    blvdRoad.rotation.x = -Math.PI / 2;
    blvdRoad.position.set(cx, 0.01, blvdZ);
    blvdRoad.receiveShadow = true;
    g.add(blvdRoad);

    const median = new THREE.Mesh(
      new THREE.BoxGeometry(blvdW - 4, 0.12, 0.85),
      new THREE.MeshStandardMaterial({ color: '#244b3c', roughness: 0.95 })
    );
    median.position.set(cx, 0.06, blvdZ);
    g.add(median);

    for (let x = fenceX0 - 10; x <= fenceX1 + 14; x += 6.2) {
      treeSpots.push({ x, z: blvdZ, s: 1.1 });
      treeSpots.push({ x, z: blvdZ + 4.4, s: 1.2 });
    }
  }

  // Render toàn bộ cửa sổ bằng 1 InstancedMesh duy nhất (giữ 60 FPS trên điện thoại)
  if (windowTransforms.length > 0) {
    const winGeo = new THREE.BoxGeometry(1, 1, 1);
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fbbf24',
      emissiveIntensity: 0.55,
      roughness: 0.18,
    });
    const winInst = new THREE.InstancedMesh(winGeo, winMat, windowTransforms.length);
    const dummy = new THREE.Object3D();
    const warmCol = new THREE.Color('#fde68a');
    const coolCol = new THREE.Color('#bae6fd');
    windowTransforms.forEach((w, i) => {
      dummy.position.set(w.x, w.y, w.z);
      dummy.scale.set(w.sx, w.sy, w.sz);
      dummy.updateMatrix();
      winInst.setMatrixAt(i, dummy.matrix);
      winInst.setColorAt(i, w.warm ? warmCol : coolCol);
    });
    winInst.instanceMatrix.needsUpdate = true;
    if (winInst.instanceColor) winInst.instanceColor.needsUpdate = true;
    g.add(winInst);
  }

  return g;
}

// ---------------------------------------------------------------------------
// Khuôn viên nhà máy: Sân bê tông, đường, Nhà SCADA, Nhà Thổi khí, Nhà Hóa chất, Sông/Kênh
// ---------------------------------------------------------------------------
function buildCampusEnvironment(bounds, outfallZ, levelId, shared) {
  const env = new THREE.Group();
  const { minX, maxX, minZ, maxZ } = bounds;
  const padW = maxX - minX + 7.5;
  const padD = maxZ - minZ + 9.5;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  const fenceX0 = cx - padW / 2;
  const fenceX1 = cx + padW / 2;
  const fenceZ0 = cz - padD / 2;
  const fenceZ1 = cz + padD / 2;

  // 1) Mặt đất rộng
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.MeshStandardMaterial({ color: levelId === 'L1_DOMESTIC' ? '#1f3632' : '#1a293a', roughness: 0.96, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  env.add(ground);

  // 2) Sân bê tông trạm XLNT
  const slabTex = shared.concreteTex ? shared.concreteTex.clone() : null;
  if (slabTex) {
    slabTex.repeat.set(Math.max(2, Math.round(padW / 5)), Math.max(2, Math.round(padD / 5)));
    slabTex.needsUpdate = true;
  }
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(padW, 0.08, padD),
    new THREE.MeshStandardMaterial({ color: '#64748b', map: slabTex, roughness: 0.92, metalness: 0 })
  );
  slab.position.set(cx, -0.02, cz);
  slab.receiveShadow = true;
  env.add(slab);

  // 3) Đường nội bộ giữa 2 tuyến
  const roadMat = new THREE.MeshStandardMaterial({ color: '#2b3544', roughness: 0.88 });
  const centerRoad = new THREE.Mesh(new THREE.PlaneGeometry(padW - 3.2, 2.2), roadMat);
  centerRoad.rotation.x = -Math.PI / 2;
  centerRoad.position.set(cx, 0.025, 0);
  centerRoad.receiveShadow = true;
  env.add(centerRoad);

  // 4) Hàng rào bao quanh — cọc hàng rào dùng 1 InstancedMesh!
  const fencePosts = [];
  const meshMat = new THREE.MeshBasicMaterial({
    color: '#94a3b8',
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    wireframe: true,
  });

  const addFenceEdge = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.5) return;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.5, Math.max(4, Math.round(len / 2)), 2), meshMat);
    panel.position.set((x0 + x1) / 2, 0.78, (z0 + z1) / 2);
    panel.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    env.add(panel);
    const steps = Math.max(2, Math.round(len / 3.8));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      fencePosts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  };
  addFenceEdge(fenceX0, fenceZ0, fenceX1, fenceZ0);
  addFenceEdge(fenceX0, fenceZ1, fenceX1, fenceZ1);
  addFenceEdge(fenceX1, fenceZ0, fenceX1, fenceZ1);
  addFenceEdge(fenceX0, fenceZ0, fenceX0, outfallZ - 1.6);
  addFenceEdge(fenceX0, outfallZ + 1.6, fenceX0, fenceZ1);

  if (fencePosts.length > 0) {
    const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1.62, 6), shared.darkMetalMat, fencePosts.length);
    const dummy = new THREE.Object3D();
    fencePosts.forEach((p, i) => {
      dummy.position.set(p.x, 0.81, p.z);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    env.add(postInst);
  }

  // 5) Dãy nhà phụ trợ phía Bắc (Nhà Máy thổi khí + Nhà Hóa chất + Nhà SCADA)
  const utilZ = fenceZ0 + 2.7;

  // 5a) Nhà Máy thổi khí (Tây-Bắc)
  const blowerX = clamp(minX + 3.2, fenceX0 + 3.5, cx - 5.2);
  const blower = new THREE.Group();
  blower.position.set(blowerX, 0.02, utilZ);
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.5, 2.7), shared.steelBlueMat);
  bBody.position.y = 1.25;
  bBody.castShadow = true;
  bBody.receiveShadow = true;
  blower.add(bBody);
  const bRoof = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.2, 3.0), shared.roofMat);
  bRoof.position.y = 2.6;
  blower.add(bRoof);
  [-1.2, 0, 1.2].forEach((vx) => {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 10), shared.airPipeMat);
    vent.position.set(vx, 3.0, 0);
    blower.add(vent);
  });
  const blowerSign = createBuildingSign('MÁY THỔI KHÍ', 'rgba(12, 31, 53, 0.88)', '#38bdf8', 2.6);
  blowerSign.position.set(0, 3.85, 0);
  blower.add(blowerSign);
  env.add(blower);

  // 5b) Nhà Hóa chất (Chính giữa — có 3 bồn PAC vàng, Polymer xanh lá, Javen vàng-xanh rõ rệt!)
  const chemX = cx;
  const chemHouse = new THREE.Group();
  chemHouse.position.set(chemX, 0.02, utilZ);
  // Khay chống tràn bê tông + khung mái che mở để nhìn rõ 3 bồn hóa chất bên trong!
  const bund = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.22, 2.7), shared.padMat);
  bund.position.y = 0.11;
  chemHouse.add(bund);
  [
    [-2.35, -1.2],
    [2.35, -1.2],
    [-2.35, 1.2],
    [2.35, 1.2],
  ].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), shared.darkMetalMat);
    col.position.set(px, 1.3, pz);
    chemHouse.add(col);
  });
  const chemRoof = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.14, 3.0), shared.roofMat);
  chemRoof.position.y = 2.65;
  chemHouse.add(chemRoof);
  // 3 Bồn hóa chất đặc trưng (PAC vàng, Javen vàng chanh, Polymer xanh lá)
  const pacTank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.75, 14), shared.hazardYellowMat);
  pacTank.position.set(-1.45, 1.08, 0);
  pacTank.castShadow = true;
  const javenTank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.75, 14), shared.chemLimeMat);
  javenTank.position.set(0, 1.08, 0);
  javenTank.castShadow = true;
  const polyTank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.75, 14), shared.chemGreenMat);
  polyTank.position.set(1.45, 1.08, 0);
  polyTank.castShadow = true;
  chemHouse.add(pacTank, javenTank, polyTank);

  const chemSign = createBuildingSign('NHÀ HÓA CHẤT', 'rgba(26, 22, 6, 0.88)', '#eab308', 2.6);
  chemSign.position.set(0, 3.5, 0);
  chemHouse.add(chemSign);
  env.add(chemHouse);

  // 5c) Nhà Điều hành SCADA (Đông-Bắc)
  const scadaX = clamp(maxX - 3.4, cx + 5.6, fenceX1 - 3.8);
  const scada = new THREE.Group();
  scada.position.set(scadaX, 0.02, utilZ);
  const bldgWall = new THREE.MeshStandardMaterial({ color: '#dbe4ee', roughness: 0.72 });
  const scadaBody = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.4, 3.0), bldgWall);
  scadaBody.position.y = 1.7;
  scadaBody.castShadow = true;
  scadaBody.receiveShadow = true;
  scada.add(scadaBody);
  const scadaRoof = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.22, 3.3), shared.steelBlueMat);
  scadaRoof.position.y = 3.5;
  scada.add(scadaRoof);
  const winMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.75,
    roughness: 0.15,
  });
  [-1.5, 0, 1.5].forEach((wx) => {
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.08), winMat);
    w1.position.set(wx, 2.35, 1.52);
    scada.add(w1);
  });
  const scadaSign = createBuildingSign('ĐIỀU HÀNH', 'rgba(8, 22, 42, 0.88)', '#38bdf8', 2.4);
  scadaSign.position.set(0, 4.35, 0);
  scada.add(scadaSign);
  env.add(scada);

  // 6) Sông / Kênh tiếp nhận dọc bờ Tây (có bờ kè bê tông chắc chắn)
  const riverW = levelId === 'L1_DOMESTIC' ? 9.5 : 7.0;
  const riverX = fenceX0 - riverW / 2 - 2.0;
  const riverLen = padD + 30;
  const bankMat = new THREE.MeshStandardMaterial({ color: '#526071', roughness: 0.88 });
  const bankE = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, riverLen), bankMat);
  bankE.position.set(riverX + riverW / 2 + 0.65, -0.18, cz);
  const bankW = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, riverLen), bankMat);
  bankW.position.set(riverX - riverW / 2 - 0.65, -0.18, cz);
  env.add(bankE, bankW);

  const riverWaterTex = shared.waterNormalTex ? shared.waterNormalTex.clone() : null;
  if (riverWaterTex) {
    riverWaterTex.repeat.set(3, 14);
    riverWaterTex.needsUpdate = true;
  }
  const riverMat = new THREE.MeshPhysicalMaterial({
    color: levelId === 'L1_DOMESTIC' ? '#0891b2' : '#0e7490',
    roughness: 0.12,
    metalness: 0.06,
    clearcoat: 0.9,
    normalMap: riverWaterTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
  });
  const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(riverW, riverLen), riverMat);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(riverX, -0.26, cz);
  riverMesh.receiveShadow = true;
  env.add(riverMesh);

  // Cửa xả bê tông đổ ra sông
  const headwall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.4, 2.5), bankMat);
  headwall.position.set(riverX + riverW / 2 + 0.4, 0.16, outfallZ);
  env.add(headwall);

  // Vệt hòa trộn nước xả
  const plumeMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const plume = new THREE.Mesh(new THREE.CircleGeometry(1.85, 20), plumeMat);
  plume.rotation.x = -Math.PI / 2;
  plume.scale.set(1.15, 1.9, 1);
  plume.position.set(riverX + 1.5, -0.22, outfallZ + 0.8);
  env.add(plume);

  const riverSign = createBuildingSign(
    levelId === 'L1_DOMESTIC' ? 'SÔNG TIẾP NHẬN' : 'KÊNH TIẾP NHẬN',
    'rgba(7, 34, 51, 0.88)',
    '#22d3ee',
    2.7
  );
  riverSign.position.set(riverX, 1.85, outfallZ - 3.6);
  env.add(riverSign);

  // 7) Cây xanh khuôn viên + Bối cảnh thực tế theo Màn chơi (tất cả cây dùng chung 1 InstancedMesh!)
  const treeSpots = [];
  for (let x = fenceX0 + 2; x <= fenceX1 - 2; x += 6.5) {
    treeSpots.push({ x, z: fenceZ1 + 1.1, s: 0.95 });
  }
  const backdrop = buildLevelBackdrop(
    levelId,
    { fenceX0, fenceX1, fenceZ0, fenceZ1 },
    { riverX, riverW },
    shared,
    treeSpots
  );
  env.add(backdrop);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({ color: '#2b6e42', roughness: 0.85 });
  addInstancedTrees(env, treeSpots, trunkMat, crownMat);

  return {
    group: env,
    riverX,
    riverWaterTex,
    plume,
    plumeMat,
    outfallPoint: new THREE.Vector3(riverX + riverW / 2 - 0.1, 0.36, outfallZ),
    blowerPort: new THREE.Vector3(blowerX, 1.85, utilZ + 1.35),
    chemPacPort: new THREE.Vector3(chemX - 1.45, 1.85, utilZ + 1.35),
    chemJavenPort: new THREE.Vector3(chemX, 1.85, utilZ + 1.35),
    chemPolyPort: new THREE.Vector3(chemX + 1.45, 1.85, utilZ + 1.35),
    sludgeHoldPos: new THREE.Vector3(fenceX1 - 2.4, 0, utilZ + 3.2),
  };
}

// ---------------------------------------------------------------------------
// Component chính: FullPlantScene3D
// ---------------------------------------------------------------------------
export default function FullPlantScene3D({
  levelId = 'L1_DOMESTIC',
  stageResults = [],
  influentColorHex = '#7c6a53',
  effluentColorHex = '#38bdf8',
  shockEffluentColorHex = '#785233',
  qcvnPassed,
  shockQcvnPassed,
  progress = 0,
  phase = 'nominal',
  celebrate = false,
  className = '',
}) {
  const mountRef = useRef(null);
  const propsRef = useRef({});
  const ctrlRef = useRef({});
  const [cameraMode, setCameraMode] = useState('overview');
  const [glError, setGlError] = useState(null);

  propsRef.current = {
    levelId,
    stageResults,
    influentColorHex,
    effluentColorHex,
    shockEffluentColorHex,
    qcvnPassed,
    shockQcvnPassed,
    progress,
    phase,
    celebrate,
    cameraMode,
  };

  const layoutKey =
    `${levelId}|` +
    stageResults
      .map(
        (s) =>
          `${s.moduleType}:${Math.round(s.footprintM2 || 0)}:${s.params?.equipmentType || ''}:${s.params?.materialId || ''}:${s.params?.operationMode || ''}:${s.params?.hasFlare ?? ''}`
      )
      .join('|');

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
    } catch {
      setGlError('Trình duyệt không khởi tạo được WebGL.');
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#162233');
    scene.fog = new THREE.FogExp2('#162233', 0.0072);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.88;
    roomEnv.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, 1, 0.2, 420);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 6;
    controls.maxDistance = 125;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    controls.addEventListener('start', () => {
      if (propsRef.current.cameraMode === 'follow') {
        setCameraMode('overview');
      }
      ctrlRef.current.tween = null;
    });

    const sun = new THREE.DirectionalLight('#fff8ed', 2.5);
    sun.position.set(28, 44, 28);
    sun.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 145;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    scene.add(new THREE.HemisphereLight('#c7dff7', '#263445', 0.95));
    const rim = new THREE.DirectionalLight('#7dd3fc', 0.85);
    rim.position.set(-24, 18, -22);
    scene.add(rim);

    const { colorMap: pipeFlowColorTex, emissiveMap: pipeFlowEmissiveTex } = createPipeFlowTextures();
    const shared = {
      concreteTex: createConcreteTexture({ seed: 19 }),
      crackedSludgeTex: createCrackedSludgeTexture(87),
      waterNormalTex: createWaterNormalTexture(),
      pipeFlowColorTex,
      pipeFlowEmissiveTex,
      surfaceArrowTex: createSurfaceArrowTexture(),
      padMat: new THREE.MeshStandardMaterial({ color: '#4c596b', roughness: 0.92 }),
      railMat: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.36, metalness: 0.28 }),
      stainlessMat: new THREE.MeshStandardMaterial({ color: '#d0dae5', roughness: 0.2, metalness: 0.88 }),
      darkMetalMat: new THREE.MeshStandardMaterial({ color: '#263241', roughness: 0.55, metalness: 0.65 }),
      steelBlueMat: new THREE.MeshStandardMaterial({ color: '#2e5178', roughness: 0.45, metalness: 0.42 }),
      motorMat: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.38, metalness: 0.55 }),
      walkwayMat: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.58, metalness: 0.45 }),
      // Ống phụ dùng sơn công nghiệp đặc (thu gọn, không át tuyến nước chính)
      airPipeMat: new THREE.MeshStandardMaterial({ color: '#2b9fd9', roughness: 0.44, metalness: 0.32 }),
      hazardYellowMat: new THREE.MeshStandardMaterial({ color: '#ca9a12', roughness: 0.46, metalness: 0.18 }),
      chemLimeMat: new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.46, metalness: 0.18 }),
      chemGreenMat: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.48, metalness: 0.18 }),
      binGreenMat: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55, metalness: 0.2 }),
      valveRedMat: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.4 }),
      cabinetMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.15 }),
      roofMat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.52, metalness: 0.45 }),
      sludgeCakeMat: new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.92 }),
      sludgePipeMat: new THREE.MeshStandardMaterial({ color: '#5a341f', roughness: 0.56, metalness: 0.24 }),
      flangeMat: new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.7 }),
      // Vỏ kính công nghiệp bán trong suốt + khớp mặt bích tối màu cho tuyến ống nước thải chính
      glassPipeShellMat: new THREE.MeshPhysicalMaterial({
        color: '#d8e6f3',
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        depthWrite: false,
      }),
      darkFlangeMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.78 }),
    };

    const plantRoot = new THREE.Group();
    scene.add(plantRoot);

    // -----------------------------------------------------------------------
    // 1) Bố trí HỢP KHỐI BÊ TÔNG LIÊN HOÀN (Monolithic Block) theo 2 tuyến chữ U sát nhau
    // -----------------------------------------------------------------------
    const stages = propsRef.current.stageResults || [];
    const liquidStages = stages.filter((s) => s.moduleType !== 'SLUDGE');
    const sludgeStages = stages.filter((s) => s.moduleType === 'SLUDGE');

    const unitEntries = [];
    const liquidEntries = [];
    const sludgeEntries = [];

    const row1Count = liquidStages.length <= 2 ? liquidStages.length : Math.ceil(liquidStages.length / 2);
    const row1Stages = liquidStages.slice(0, row1Count);
    const row2Stages = liquidStages.slice(row1Count); // chạy phải → trái

    // Chuẩn hóa chiều sâu & chiều cao đồng bộ cho các bể trong cùng cụm hợp khối chữ nhật
    const layoutMonolithicRow = (list, zPos, reverseX = false) => {
      // Sắp theo thứ tự hiển thị X từ trái sang phải để nhận diện cụm liền kề dễ dàng
      const ordered = reverseX ? [...list].reverse() : [...list];
      const rawDims = ordered.map((s) => ({ ...getUnitDimensions(s) }));

      // Gom các bể chữ nhật liền nhau thành từng cụm hợp khối (cluster)
      const clusters = [];
      let curCluster = [];
      ordered.forEach((st, idx) => {
        if (RECT_BLOCK_TYPES.has(st.moduleType)) {
          curCluster.push(idx);
        } else {
          if (curCluster.length > 0) clusters.push(curCluster);
          curCluster = [];
        }
      });
      if (curCluster.length > 0) clusters.push(curCluster);

      // Đồng nhất chiều cao & chiều sâu trong từng cụm hợp khối để vách bê tông khớp khít đẹp mắt
      clusters.forEach((idxs) => {
        const unifiedD = Math.max(...idxs.map((i) => rawDims[i].d));
        const unifiedH = Math.max(...idxs.map((i) => rawDims[i].h));
        idxs.forEach((i) => {
          rawDims[i].d = unifiedD;
          rawDims[i].h = unifiedH;
          rawDims[i].inBlock = true;
        });
      });

      // Tính khoảng cách giữa 2 công trình kề nhau:
      // - Cùng thuộc cụm hợp khối chữ nhật -> gap = 0 (chung vách bê tông!)
      // - Kề bể tròn/FILTER -> gap = 1.15m (áp sát thực tế ngoài công trường)
      const gaps = [];
      for (let i = 0; i < ordered.length - 1; i++) {
        const bothRect = RECT_BLOCK_TYPES.has(ordered[i].moduleType) && RECT_BLOCK_TYPES.has(ordered[i + 1].moduleType);
        gaps.push(bothRect ? 0 : 1.15);
      }

      const totalW = rawDims.reduce((a, dm) => a + dm.w, 0) + gaps.reduce((a, g) => a + g, 0);
      let cursor = -totalW / 2;
      const placedByVisual = ordered.map((st, idx) => {
        const dm = rawDims[idx];
        const x = cursor + dm.w / 2;
        cursor += dm.w + (gaps[idx] ?? 0);
        const joinLeft = idx > 0 && gaps[idx - 1] === 0;
        const joinRight = idx < ordered.length - 1 && gaps[idx] === 0;
        return {
          stage: st,
          dims: dm,
          x,
          z: zPos,
          row: reverseX ? 2 : 1,
          joinFlags: { inBlock: !!dm.inBlock, joinLeft, joinRight },
        };
      });

      const placedClusters = clusters.map((idxs) => idxs.map((i) => placedByVisual[i]));
      // Trả lại theo đúng thứ tự công nghệ (reverse lại nếu hàng 2)
      const placedInFlowOrder = reverseX ? [...placedByVisual].reverse() : placedByVisual;
      return { placed: placedInFlowOrder, clusters: placedClusters, maxD: Math.max(2.8, ...rawDims.map((d) => d.d)) };
    };

    const estRow1D = Math.max(3.0, ...row1Stages.map((s) => getUnitDimensions(s).d));
    const estRow2D = Math.max(3.0, ...row2Stages.map((s) => getUnitDimensions(s).d));
    const row1Z = -(estRow1D / 2 + 1.85);
    const row2Z = estRow2D / 2 + 1.85;

    const r1 = layoutMonolithicRow(row1Stages, row1Z, false);
    const r2 = layoutMonolithicRow(row2Stages, row2Z, true);

    const allLiquidPlaced = [...r1.placed, ...r2.placed];
    let minX = -8;
    let maxX = 8;
    let minZ = row1Z - estRow1D / 2 - 1.5;
    let maxZ = row2Z + estRow2D / 2 + 1.5;

    allLiquidPlaced.forEach((p) => {
      minX = Math.min(minX, p.x - p.dims.w / 2 - 1.5);
      maxX = Math.max(maxX, p.x + p.dims.w / 2 + 1.5);
      minZ = Math.min(minZ, p.z - p.dims.d / 2 - 1.5);
      maxZ = Math.max(maxZ, p.z + p.dims.d / 2 + 1.5);
    });

    // Dựng sàn thao tác liên hoàn, lan can vàng & cầu thang thép cho từng cụm hợp khối
    [...r1.clusters, ...r2.clusters].forEach((cl) => {
      plantRoot.add(buildMonolithicClusterTrim(cl, shared));
    });

    // Dựng từng công trình tuyến nước
    allLiquidPlaced.forEach((pl, seqIdx) => {
      const unit = buildPlantUnit3D(pl.stage, pl.dims, pl.joinFlags, shared, levelId);
      unit.group.position.set(pl.x, 0, pl.z);
      unit.worldPos = new THREE.Vector3(pl.x, 0, pl.z);
      unit.row = pl.row;
      unit.liquidSeqIndex = seqIdx;
      unit.joinFlags = pl.joinFlags;
      const portY = Math.min(pl.dims.h * 0.72, 1.55);
      if (pl.row === 1) {
        unit.inPort = new THREE.Vector3(pl.x - pl.dims.w / 2, portY, pl.z);
        unit.outPort = new THREE.Vector3(pl.x + pl.dims.w / 2, portY, pl.z);
      } else {
        unit.inPort = new THREE.Vector3(pl.x + pl.dims.w / 2, portY, pl.z);
        unit.outPort = new THREE.Vector3(pl.x - pl.dims.w / 2, portY, pl.z);
      }
      unit.airPort = new THREE.Vector3(pl.x, 0.14 + pl.dims.h + 0.18, pl.z - pl.dims.d / 2 + 0.26);
      unit.chemPort = new THREE.Vector3(pl.x, 0.14 + pl.dims.h + 0.16, pl.z - pl.dims.d / 2 + 0.42);
      unit.sludgePort = new THREE.Vector3(pl.x, 0.45, pl.z + (pl.row === 1 ? pl.dims.d / 2 : -pl.dims.d / 2));
      plantRoot.add(unit.group);
      unitEntries.push(unit);
      liquidEntries.push(unit);
    });

    // Dựng phân khu SLUDGE đặt áp sát phía Đông cụm hợp khối
    let sludgeAnchorX = maxX + 1.8;
    sludgeStages.forEach((st, idx) => {
      const dm = getUnitDimensions(st);
      const sx = sludgeAnchorX + dm.w / 2;
      const sz = idx * (dm.d + 2.0);
      const unit = buildPlantUnit3D(st, dm, { inBlock: false }, shared, levelId);
      unit.group.position.set(sx, 0, sz);
      unit.worldPos = new THREE.Vector3(sx, 0, sz);
      unit.inPort = new THREE.Vector3(sx - dm.w / 2, 0.55, sz);
      unit.chemPort = new THREE.Vector3(sx, 1.4, sz - dm.d / 2);
      plantRoot.add(unit.group);
      unitEntries.push(unit);
      sludgeEntries.push(unit);
      maxX = Math.max(maxX, sx + dm.w / 2 + 1.6);
      minZ = Math.min(minZ, sz - dm.d / 2 - 1.5);
      maxZ = Math.max(maxZ, sz + dm.d / 2 + 1.5);
    });

    // Dành chỗ gọn cho dãy Nhà Thổi khí / Hóa chất / SCADA phía Bắc
    minZ -= 4.8;
    const outfallZ = liquidEntries.length > 0 ? liquidEntries[liquidEntries.length - 1].worldPos.z : row2Z;

    // -----------------------------------------------------------------------
    // 2) Khuôn viên + Nhà phụ trợ + Bối cảnh thực tế theo levelId
    // -----------------------------------------------------------------------
    const campus = buildCampusEnvironment({ minX, maxX, minZ, maxZ }, outfallZ, levelId, shared);
    plantRoot.add(campus.group);

    // -----------------------------------------------------------------------
    // 3) HỆ THỐNG ĐƯỜNG ỐNG CÔNG NGHỆ CHUẨN THỰC TẾ:
    //    - Tuyến nước chính 2 lớp (vỏ kính + lõi nước có vệt sóng & mũi tên › › ›)
    //    - Cụm hợp khối chung vách: KHÔNG vẽ ống vắt ngang, chỉ đặt 1 mũi tên phẳng trên mặt nước
    //    - Tuyến ống phụ (Khí, Hóa chất, Bùn): thu nhỏ ~55%, sơn đặc gọn sát giá đỡ/thành bể
    // -----------------------------------------------------------------------
    const waterFlowSegments = [];
    const MAIN_WATER_R = 0.21;
    const AUX_AIR_R = 0.095; // ~45% đường kính ống nước chính
    const AUX_SLUDGE_R = 0.1; // ~48% đường kính ống nước chính
    const AUX_CHEM_R = 0.072; // ~34% (ống định lượng hóa chất mảnh gọn)

    // 3A) Đường ống NƯỚC THẢI CHÍNH (2 lớp vỏ kính + lõi chảy mũi tên › › ›)
    if (liquidEntries.length > 0) {
      const first = liquidEntries[0];
      const intakePos = new THREE.Vector3(first.inPort.x - 2.2, 0.72, first.inPort.z);
      const intakeBox = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.25, 1.35), shared.darkMetalMat);
      intakeBox.position.set(intakePos.x - 0.65, 0.625, intakePos.z);
      intakeBox.castShadow = true;
      plantRoot.add(intakeBox);
      const inSign = createCompactLabelSprite('VÀO', '#f59e0b');
      inSign.scale.set(1.35, 0.42, 1);
      inSign.position.set(intakePos.x - 0.65, 1.75, intakePos.z);
      plantRoot.add(inSign);

      const inRoute = buildMainWaterPipeRoute(
        [new THREE.Vector3(intakePos.x, 0.85, intakePos.z), first.inPort],
        MAIN_WATER_R,
        shared
      );
      plantRoot.add(inRoute.group);
      waterFlowSegments.push({ flow: inRoute, seqStep: 0, sourceType: 'INFLUENT', stageIndex: -1 });

      for (let i = 0; i < liquidEntries.length - 1; i++) {
        const curr = liquidEntries[i];
        const next = liquidEntries[i + 1];
        const fusedSameBlock =
          curr.row === next.row &&
          RECT_BLOCK_TYPES.has(curr.stage.moduleType) &&
          RECT_BLOCK_TYPES.has(next.stage.moduleType);

        if (fusedSameBlock) {
          // Cụm hợp khối chung vách: nước chảy qua cửa tràn ngầm + 1 mũi tên chỉ hướng phẳng trên mặt nước
          const weirArrow = buildMonolithicWeirArrow(curr, next, shared);
          plantRoot.add(weirArrow.group);
          waterFlowSegments.push({
            flow: weirArrow,
            seqStep: i + 1,
            sourceType: curr.stage.moduleType,
            stageIndex: curr.stage.index,
          });
        } else {
          let pts;
          if (curr.row === next.row) {
            pts = [curr.outPort, next.inPort];
          } else {
            // Vòng chữ U gọn đầu Đông
            const turnX = Math.max(curr.outPort.x, next.inPort.x) + 1.45;
            const yPipe = Math.min(curr.outPort.y, next.inPort.y);
            pts = [
              curr.outPort,
              new THREE.Vector3(turnX, yPipe, curr.outPort.z),
              new THREE.Vector3(turnX, yPipe, next.inPort.z),
              next.inPort,
            ];
          }
          const pr = buildMainWaterPipeRoute(pts, MAIN_WATER_R, shared);
          plantRoot.add(pr.group);
          waterFlowSegments.push({
            flow: pr,
            seqStep: i + 1,
            sourceType: curr.stage.moduleType,
            stageIndex: curr.stage.index,
          });
        }
      }

      // Ống xả cuối -> Sông tiếp nhận (nổi bật rõ màu nước đầu ra đạt/rớt QCVN)
      const last = liquidEntries[liquidEntries.length - 1];
      const outPts = [
        last.outPort,
        new THREE.Vector3(campus.outfallPoint.x + 1.25, 0.72, last.outPort.z),
        new THREE.Vector3(campus.outfallPoint.x + 1.25, 0.38, campus.outfallPoint.z),
        campus.outfallPoint,
      ];
      const outRoute = buildMainWaterPipeRoute(outPts, MAIN_WATER_R + 0.01, shared);
      plantRoot.add(outRoute.group);
      waterFlowSegments.push({ flow: outRoute, seqStep: liquidEntries.length, sourceType: 'EFFLUENT', stageIndex: -2 });
    }

    // 3B) Đường ống KHÍ NÉN phụ (sơn đặc xanh dương, mảnh ~45%, chạy gọn sát giá đỡ phía sau)
    const airRackY = 2.75;
    const airTargets = liquidEntries.filter((u) => u.stage.moduleType === 'AERO' || u.stage.moduleType === 'EQ');
    airTargets.forEach((t) => {
      const pts = [
        campus.blowerPort,
        new THREE.Vector3(campus.blowerPort.x, airRackY, campus.blowerPort.z + 0.45),
        new THREE.Vector3(t.airPort.x, airRackY, campus.blowerPort.z + 0.45),
        new THREE.Vector3(t.airPort.x, airRackY, t.airPort.z),
        t.airPort,
      ];
      const ar = buildPipeRoute(pts, AUX_AIR_R, shared.airPipeMat, shared.darkFlangeMat, shared.darkMetalMat, true);
      plantRoot.add(ar.group);
    });

    // 3C) Đường ống HÓA CHẤT phụ (sơn đặc vàng/xanh lá, mảnh gọn, chạy sát giá đỡ sau thành bể)
    const chemRackY = 2.42;
    const physUnit = liquidEntries.find((u) => u.stage.moduleType === 'PHYS');
    if (physUnit) {
      const pts = [
        campus.chemPacPort,
        new THREE.Vector3(campus.chemPacPort.x, chemRackY, campus.chemPacPort.z + 0.75),
        new THREE.Vector3(physUnit.chemPort.x, chemRackY, campus.chemPacPort.z + 0.75),
        new THREE.Vector3(physUnit.chemPort.x, chemRackY, physUnit.chemPort.z),
        physUnit.chemPort,
      ];
      const cr = buildPipeRoute(pts, AUX_CHEM_R, shared.hazardYellowMat, shared.darkFlangeMat, shared.darkMetalMat, true);
      plantRoot.add(cr.group);
    }

    const disinfUnit = liquidEntries.find((u) => u.stage.moduleType === 'DISINF');
    if (disinfUnit) {
      const pts = [
        campus.chemJavenPort,
        new THREE.Vector3(campus.chemJavenPort.x, chemRackY - 0.16, 0.18),
        new THREE.Vector3(disinfUnit.chemPort.x, chemRackY - 0.16, 0.18),
        new THREE.Vector3(disinfUnit.chemPort.x, chemRackY - 0.16, disinfUnit.chemPort.z),
        disinfUnit.chemPort,
      ];
      const cr = buildPipeRoute(pts, AUX_CHEM_R, shared.chemLimeMat, shared.darkFlangeMat, shared.darkMetalMat, true);
      plantRoot.add(cr.group);
    }

    if (sludgeEntries.length > 0) {
      const sl = sludgeEntries[0];
      const pts = [
        campus.chemPolyPort,
        new THREE.Vector3(campus.chemPolyPort.x, chemRackY - 0.1, campus.chemPolyPort.z + 0.95),
        new THREE.Vector3(sl.chemPort.x, chemRackY - 0.1, campus.chemPolyPort.z + 0.95),
        new THREE.Vector3(sl.chemPort.x, chemRackY - 0.1, sl.chemPort.z),
        sl.chemPort,
      ];
      const cr = buildPipeRoute(pts, AUX_CHEM_R, shared.chemGreenMat, shared.darkFlangeMat, shared.darkMetalMat, true);
      plantRoot.add(cr.group);
    }

    // 3D) Đường ống TUẦN HOÀN BÙN RAS & XẢ BÙN WAS (sơn nâu đặc, mảnh ~48%, áp sát chân thành bể)
    const clarUnit = liquidEntries.find((u) => u.stage.moduleType === 'CLAR' || u.stage.moduleType === 'LAMELLA');
    const aeroUnit = liquidEntries.find((u) => u.stage.moduleType === 'AERO');
    if (clarUnit && aeroUnit) {
      const rasCorridorZ = -0.78;
      const rasY = 0.36;
      const aeroHeadX = aeroUnit.row === 1 ? aeroUnit.worldPos.x - aeroUnit.dims.w * 0.35 : aeroUnit.worldPos.x + aeroUnit.dims.w * 0.35;
      const rasPts = [
        clarUnit.sludgePort,
        new THREE.Vector3(clarUnit.sludgePort.x, rasY, rasCorridorZ),
        new THREE.Vector3(aeroHeadX, rasY, rasCorridorZ),
        new THREE.Vector3(aeroHeadX, rasY, aeroUnit.sludgePort.z),
        new THREE.Vector3(aeroHeadX, aeroUnit.dims.h + 0.08, aeroUnit.sludgePort.z),
      ];
      const rasRoute = buildPipeRoute(rasPts, AUX_SLUDGE_R, shared.sludgePipeMat, shared.darkFlangeMat, shared.darkMetalMat, true);
      plantRoot.add(rasRoute.group);
    }

    // Nhánh xả bùn dư WAS về SLUDGE (hoặc về bồn chứa bùn tạm ở Màn 1–3)
    const sludgeSources = liquidEntries.filter((u) => ['CLAR', 'LAMELLA', 'PHYS', 'UASB'].includes(u.stage.moduleType));
    if (sludgeSources.length > 0) {
      let targetInPort;
      if (sludgeEntries.length > 0) {
        targetInPort = sludgeEntries[0].inPort;
      } else {
        const holdTank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.85, 14), shared.padMat);
        holdTank.position.set(campus.sludgeHoldPos.x, 0.925, campus.sludgeHoldPos.z);
        holdTank.castShadow = true;
        plantRoot.add(holdTank);
        const holdLbl = createCompactLabelSprite('BÙN', '#a16207');
        holdLbl.scale.set(1.35, 0.42, 1);
        holdLbl.position.set(campus.sludgeHoldPos.x, 2.35, campus.sludgeHoldPos.z);
        plantRoot.add(holdLbl);
        targetInPort = new THREE.Vector3(campus.sludgeHoldPos.x - 0.95, 0.55, campus.sludgeHoldPos.z);
      }

      const collectorZ = 0.82;
      sludgeSources.forEach((src) => {
        const pts = [
          src.sludgePort,
          new THREE.Vector3(src.sludgePort.x, 0.34, collectorZ),
          new THREE.Vector3(targetInPort.x - 0.85, 0.34, collectorZ),
          new THREE.Vector3(targetInPort.x - 0.85, targetInPort.y, targetInPort.z),
          targetInPort,
        ];
        const sr = buildPipeRoute(pts, AUX_SLUDGE_R * 0.92, shared.sludgePipeMat, shared.darkFlangeMat, shared.darkMetalMat, true);
        plantRoot.add(sr.group);
      });
    }

    // -----------------------------------------------------------------------
    // 4B) Hệ thống NỔ BỂ / MẢNH VỠ VĂNG + KHÓI ĐEN + PHÁO HOA 3D (InstancedMesh)
    // -----------------------------------------------------------------------
    const DEBRIS_COUNT = isMobile ? 64 : 108;
    const debrisMesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0.15 }),
      DEBRIS_COUNT
    );
    debrisMesh.frustumCulled = false;
    debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    plantRoot.add(debrisMesh);
    const debrisState = Array.from({ length: DEBRIS_COUNT }, () => ({
      active: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1.4,
      scale: 0.8,
      color: new THREE.Color('#ff7b1c'),
    }));

    const SMOKE_COUNT = isMobile ? 44 : 72;
    const smokeMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.55, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#1e2024', roughness: 0.98, transparent: true, opacity: 0.72 }),
      SMOKE_COUNT
    );
    smokeMesh.frustumCulled = false;
    smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    plantRoot.add(smokeMesh);
    const smokeState = Array.from({ length: SMOKE_COUNT }, (_, i) => ({
      phase: i / SMOKE_COUNT,
      driftX: ((i * 37) % 100) / 100 - 0.5,
      driftZ: ((i * 71) % 100) / 100 - 0.5,
    }));

    const FW_COUNT = isMobile ? 130 : 210;
    const fwMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.22, 6, 5),
      new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      FW_COUNT
    );
    fwMesh.frustumCulled = false;
    fwMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    plantRoot.add(fwMesh);
    const fwState = Array.from({ length: FW_COUNT }, () => ({
      active: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1.5,
      color: new THREE.Color('#fde047'),
    }));
    const fwPalette = ['#fde047', '#22d3ee', '#f472b6', '#4ade80', '#fb923c', '#a78bfa'].map((c) => new THREE.Color(c));
    let fwCursor = 0;
    let fwTimer = 0;
    let debrisBurstTimer = 0;
    let shakeTimer = 0;
    let prevExplodingAny = false;
    const fxRnd = mulberry32(4901);

    const spawnDebrisBurst = (originX, originY, originZ) => {
      const palette = ['#ff6a00', '#fbbf24', '#5c4028', '#e2e8f0', '#475569'];
      let spawned = 0;
      for (let i = 0; i < DEBRIS_COUNT && spawned < 24; i++) {
        const d = debrisState[i];
        if (!d.active) {
          const ang = fxRnd() * Math.PI * 2;
          const spd = 2.4 + fxRnd() * 5.2;
          d.active = true;
          d.x = originX + (fxRnd() - 0.5) * 1.4;
          d.y = originY;
          d.z = originZ + (fxRnd() - 0.5) * 1.4;
          d.vx = Math.cos(ang) * spd;
          d.vy = 6.5 + fxRnd() * 6.5;
          d.vz = Math.sin(ang) * spd;
          d.life = 0;
          d.maxLife = 1.0 + fxRnd() * 0.85;
          d.scale = 0.65 + fxRnd() * 1.1;
          d.color.set(palette[Math.floor(fxRnd() * palette.length)]);
          spawned++;
        }
      }
    };

    const spawnFireworkShell = (centerX, centerZ) => {
      const bx = centerX + (fxRnd() - 0.5) * Math.max(14, span * 0.7);
      const by = 11.5 + fxRnd() * 6.5;
      const bz = centerZ + (fxRnd() - 0.5) * Math.max(12, span * 0.55);
      const colA = fwPalette[Math.floor(fxRnd() * fwPalette.length)];
      const colB = fwPalette[Math.floor(fxRnd() * fwPalette.length)];
      const count = isMobile ? 28 : 42;
      for (let k = 0; k < count; k++) {
        const p = fwState[fwCursor % FW_COUNT];
        fwCursor++;
        const theta = fxRnd() * Math.PI * 2;
        const phi = Math.acos(2 * fxRnd() - 1);
        const spd = 4.2 + fxRnd() * 5.8;
        p.active = true;
        p.x = bx;
        p.y = by;
        p.z = bz;
        p.vx = Math.sin(phi) * Math.cos(theta) * spd;
        p.vy = Math.cos(phi) * spd + 1.8;
        p.vz = Math.sin(phi) * Math.sin(theta) * spd;
        p.life = 0;
        p.maxLife = 1.15 + fxRnd() * 0.65;
        p.color.copy(k % 3 === 0 ? colB : colA);
      }
    };

    // -----------------------------------------------------------------------
    // 5) Camera framing
    // -----------------------------------------------------------------------
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, 18);
    const overviewTarget = new THREE.Vector3(cx - 1.0, 0.9, cz);
    const overviewPos = new THREE.Vector3(cx + span * 0.44, span * 0.54 + 6.5, cz + span * 0.78 + 3.5);

    camera.position.copy(overviewPos);
    controls.target.copy(overviewTarget);
    controls.update();

    ctrlRef.current = {
      tween: null,
      goOverview: () => {
        ctrlRef.current.tween = {
          t: 0,
          dur: 0.8,
          fromPos: camera.position.clone(),
          toPos: overviewPos.clone(),
          fromTarget: controls.target.clone(),
          toTarget: overviewTarget.clone(),
        };
      },
    };

    const resize = () => {
      const w = Math.max(10, mount.clientWidth);
      const h = Math.max(10, mount.clientHeight);
      const mob = typeof window !== 'undefined' && window.innerWidth < 768;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mob ? 1.5 : 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // -----------------------------------------------------------------------
    // 6) Animation Loop — Dòng chảy tuần tự từng chặng + chuyển màu Bẩn → Sạch
    // -----------------------------------------------------------------------
    const clock = new THREE.Clock();
    const tmpObj = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const tmpEmCol = new THREE.Color();
    const dimPipeCol = new THREE.Color('#141e2c');
    const restingTankCol = new THREE.Color('#1a2535');
    const greenCol = new THREE.Color('#22c55e');
    const amberCol = new THREE.Color('#f59e0b');
    const redCol = new THREE.Color('#ef4444');
    const idleCol = new THREE.Color('#475569');
    let elapsed = 0;
    let raf = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;

      const P = propsRef.current;
      const curPhase = P.phase || 'nominal';
      const isShockPhase = curPhase === 'shock';
      const curProgress = clamp(Number(P.progress) || 0, 0, 1);

      // Diễn hoạt tuần tự từng chặng trong pha chạy thử 0–5s (progress 0 → 0.333)
      const totalFlowSteps = liquidEntries.length + 1;
      const nominalFrac = clamp(curProgress / 0.325, 0, 1);
      const nominalWave = curPhase === 'nominal' ? nominalFrac * (totalFlowSteps + 0.65) : totalFlowSteps + 2;
      const year3Lerp = curPhase === 'year3' ? clamp((curProgress - 0.6667) / 0.3333, 0.15, 1) : 0;

      // Xác định đầu ra có rớt QCVN hay không để đổi màu ống xả & vệt hòa trộn ra sông
      const rawOutHex = isShockPhase ? P.shockEffluentColorHex : P.effluentColorHex;
      const isQcvnFailed = isShockPhase
        ? typeof P.shockQcvnPassed === 'boolean'
          ? !P.shockQcvnPassed
          : inferQcvnFailedFallback(rawOutHex, stages, true)
        : typeof P.qcvnPassed === 'boolean'
          ? !P.qcvnPassed
          : inferQcvnFailedFallback(rawOutHex, stages, false);

      const outfallProfile = getStageWaterVisualProfile('EFFLUENT', P.levelId, {
        isShock: isShockPhase,
        qcvnFailed: isQcvnFailed,
      });

      if (campus.riverWaterTex) {
        campus.riverWaterTex.offset.y = (campus.riverWaterTex.offset.y - dt * 0.22) % 1;
      }
      campus.plumeMat.color.lerp(tmpCol.set(outfallProfile.colorHex), 1 - Math.exp(-5 * dt));
      campus.plumeMat.opacity = isQcvnFailed ? 0.78 : 0.58;
      const outfallReached = curPhase !== 'nominal' || nominalWave >= liquidEntries.length + 0.55;
      campus.plume.visible = outfallReached;
      if (outfallReached) {
        const pulse = 1 + Math.sin(elapsed * 2.5) * 0.08;
        campus.plume.scale.set(1.15 * pulse, 1.9 * pulse, 1);
      }

      const explodingUnits = [];
      const lerpFactor = 1 - Math.exp(-6 * dt);

      unitEntries.forEach((u) => {
        const st = u.stage;
        const tankReveal =
          curPhase !== 'nominal'
            ? 1
            : st.moduleType === 'SLUDGE'
              ? clamp((curProgress - 0.16) / 0.12, 0, 1)
              : clamp((nominalWave - (u.liquidSeqIndex + 0.45)) / 0.48, 0, 1);
        const reached = tankReveal > 0.35;

        if (u.scraperGroup && u.scraperGroup.userData.rotates) {
          u.scraperGroup.rotation.y += dt * 0.55;
        }
        u.animBits.forEach((b) => {
          if (b.kind === 'spin') b.mesh.rotation.y += dt * b.speed;
        });

        const waterProfile = getStageWaterVisualProfile(st.moduleType, P.levelId, {
          isShock: isShockPhase,
          stage: st,
          qcvnFailed: isQcvnFailed,
        });
        // Khi nước chưa tới bể trong pha 0–5s -> mặt nước tối mờ chờ dòng vào; tới nơi sáng rõ màu thật
        tmpCol.copy(restingTankCol).lerp(tmpEmCol.set(waterProfile.colorHex), tankReveal);
        u.waterMat.color.lerp(tmpCol, lerpFactor);
        u.waterMat.emissive.lerp(tmpEmCol.set(waterProfile.emissiveHex), lerpFactor);
        u.waterMat.emissiveIntensity += (waterProfile.emissiveIntensity * tankReveal - u.waterMat.emissiveIntensity) * lerpFactor;
        u.waterMat.roughness += (waterProfile.roughness - u.waterMat.roughness) * lerpFactor;
        u.waterMat.clearcoat += (waterProfile.clearcoat * tankReveal - u.waterMat.clearcoat) * lerpFactor;
        u.waterMat.opacity += ((0.55 + (waterProfile.opacity - 0.55) * tankReveal) - u.waterMat.opacity) * lerpFactor;

        if (u.waterMat.normalMap) {
          u.waterMat.normalMap.offset.x = (u.waterMat.normalMap.offset.x + dt * (reached ? 0.045 : 0.01)) % 1;
        }

        const shVe = st.shockVisualEffects || st.visualEffects || {};
        const nomVe = st.visualEffects || {};
        const isShockHit =
          isShockPhase &&
          (st.hasShockIncident || shVe.isOverflowing || shVe.equipmentBroken || shVe.waterQualityState === 'septic_black_dead');
        const isSevereFault =
          isShockHit || (reached && (st.nominalStatus === 'blocked' || nomVe.waterQualityState === 'septic_black_dead'));
        const isOverflowNow = isShockPhase ? !!shVe.isOverflowing : reached && !!nomVe.isOverflowing;

        if (isSevereFault) {
          explodingUnits.push(u);
        }

        // Sticker cảnh báo cực gắt + Quả cầu lửa bùng nổ trên bể bị lỗi nặng
        if (u.alertSticker) {
          u.alertSticker.visible = isSevereFault;
          if (isSevereFault) {
            const pulseS = 1 + Math.sin(elapsed * 11 + st.index) * 0.1;
            u.alertSticker.scale.set(3.45 * pulseS, 0.8 * pulseS, 1);
          }
        }
        if (u.labelSprite) {
          u.labelSprite.visible = !isSevereFault;
        }
        if (u.blastSphere) {
          u.blastSphere.visible = isSevereFault;
          if (isSevereFault) {
            const cyc = frac(elapsed * 1.45 + st.index * 0.37);
            const sc = 0.55 + cyc * 1.35;
            u.blastSphere.scale.setScalar(sc);
            u.blastMat.opacity = (1 - cyc) * 0.85;
            u.blastMat.color.set(cyc < 0.35 ? '#fde047' : '#ff4500');
          }
        }

        if (u.waterMesh) {
          const targetY = isOverflowNow ? u.waterBaseY + u.dims.h * 0.18 : u.waterBaseY;
          u.waterMesh.position.y += (targetY - u.waterMesh.position.y) * lerpFactor;
        }
        if (u.overflowGroup) {
          u.overflowGroup.visible = isOverflowNow || isSevereFault;
          if (u.overflowGroup.visible) {
            u.overflowGroup.userData.spillMat.color.set(waterProfile.colorHex);
            u.overflowGroup.userData.spillMat.opacity = 0.56 + Math.sin(elapsed * 10) * 0.16;
          }
        }
        if (u.flareGroup) {
          const flareOn =
            st.params?.hasFlare !== false &&
            !(isShockPhase && (shVe.flareExtinguished || shVe.waterQualityState === 'septic_black_dead'));
          u.flareGroup.visible = flareOn && reached;
          if (u.flareGroup.visible) {
            u.flareGroup.scale.set(1, 0.88 + Math.sin(elapsed * 18 + st.index) * 0.16, 1);
          }
        }
        if (u.foamGroup) {
          const foamVal = isShockPhase ? shVe.foamIntensity || 0 : nomVe.foamIntensity || 0;
          const isRising = isShockPhase && shVe.waterQualityState === 'rising_sludge';
          const showFoam = st.moduleType === 'AERO' ? reached : isRising || (isShockHit && foamVal > 0.55);
          u.foamGroup.visible = showFoam;
          if (showFoam) {
            const swell = st.moduleType === 'AERO' ? (isShockHit ? 1.65 : 0.82 + foamVal * 0.72) : 1.15;
            const bMat = u.foamGroup.userData.bubbleMat;
            if (bMat && st.moduleType === 'AERO') {
              const isBulkingBrown = shVe.waterQualityState === 'bulking_brown_foam' && isShockPhase;
              bMat.color.set(isBulkingBrown ? '#b89b72' : '#ffffff');
              bMat.emissive?.set(isBulkingBrown ? '#5c462b' : '#e0f2fe');
            }
            u.foamGroup.children.forEach((bm) => {
              const md = bm.userData;
              const spd = md.speed || 4.0;
              const bob = Math.sin(elapsed * (isShockHit ? spd * 1.5 : spd) + md.phase) * (isShockHit ? 0.15 : 0.065);
              const pulse = 0.86 + 0.24 * Math.sin(elapsed * (spd * 1.2) + md.phase * 1.3);
              bm.position.y = (u.waterMesh ? u.waterMesh.position.y : u.waterBaseY) + (isShockHit ? 0.15 : 0.045) + bob;
              bm.scale.set(md.bs * swell * pulse, md.bs * swell * (isShockHit ? 0.65 : 0.36), md.bs * swell * pulse);
            });
          }
        }

        if (curPhase === 'year3' && st.corrosionVisual && st.corrosionVisual !== 'none') {
          u.wallMat.color.lerpColors(u.baseWallColor, u.corrodedColor, year3Lerp);
          u.wallMat.roughness = clamp(0.45 + year3Lerp * 0.48, 0.2, 0.96);
        } else {
          u.wallMat.color.lerp(u.baseWallColor, 1 - Math.exp(-5 * dt));
        }

        let orbTarget = idleCol;
        let emissiveInt = 0.25;
        let showAlarm = false;
        if (!reached) {
          orbTarget = idleCol;
        } else if (isShockHit || st.nominalStatus === 'blocked') {
          orbTarget = redCol;
          emissiveInt = Math.sin(elapsed * 12) > 0 ? 2.6 : 0.4;
          showAlarm = true;
        } else if (
          (curPhase === 'year3' && st.hasYear3Incident) ||
          st.nominalStatus === 'warning' ||
          (isShockPhase && st.shockStatus === 'warning')
        ) {
          orbTarget = amberCol;
          emissiveInt = curPhase === 'year3' && st.hasYear3Incident ? 1.4 + Math.sin(elapsed * 8) * 0.6 : 1.1;
          showAlarm = curPhase === 'year3' && st.hasYear3Incident;
        } else {
          orbTarget = greenCol;
          emissiveInt = 1.25;
        }
        u.statusMat.color.copy(orbTarget);
        u.statusMat.emissive.copy(orbTarget);
        u.statusMat.emissiveIntensity = emissiveInt;
        u.alarmRing.visible = showAlarm;
        if (showAlarm) {
          const s = 1 + frac(elapsed * 1.8) * 1.7;
          u.alarmRing.scale.setScalar(s);
          u.alarmRingMat.color.copy(orbTarget);
          u.alarmRingMat.opacity = (1 - frac(elapsed * 1.8)) * 0.85;
        }
      });

      // Cập nhật dòng chảy tuần tự trên lõi ống nước chính + mũi tên phẳng mặt nước hợp khối
      const pipeScrollSpeed = isShockPhase ? 1.55 : 0.95;
      const weirScrollSpeed = isShockPhase ? 1.35 : 0.82;
      waterFlowSegments.forEach((seg) => {
        const segReveal = curPhase !== 'nominal' ? 1 : clamp((nominalWave - seg.seqStep) / 0.55, 0, 1);
        const segActive = segReveal > 0.03;
        const st = seg.stageIndex >= 0 ? stages[seg.stageIndex] : null;
        const prof = getStageWaterVisualProfile(seg.sourceType, P.levelId, {
          isShock: isShockPhase,
          stage: st,
          qcvnFailed: isQcvnFailed,
        });

        if (seg.flow.kind === 'main_pipe') {
          const { coreMat, colorMap, emissiveMap } = seg.flow;
          if (!segActive) {
            coreMat.color.lerp(dimPipeCol, lerpFactor);
            coreMat.opacity += (0.24 - coreMat.opacity) * lerpFactor;
            coreMat.emissiveIntensity += (0 - coreMat.emissiveIntensity) * lerpFactor;
          } else {
            tmpCol.copy(dimPipeCol).lerp(tmpEmCol.set(prof.colorHex), segReveal);
            coreMat.color.lerp(tmpCol, lerpFactor);
            const targetOp = Math.min(0.96, prof.opacity + 0.04);
            coreMat.opacity += ((0.24 + (targetOp - 0.24) * segReveal) - coreMat.opacity) * lerpFactor;
            coreMat.roughness += (prof.roughness - coreMat.roughness) * lerpFactor;
            coreMat.clearcoat += (prof.clearcoat - coreMat.clearcoat) * lerpFactor;
            coreMat.emissive.lerp(tmpEmCol.set(prof.arrowTintHex || '#e0f2fe'), lerpFactor);
            const targetEm = (seg.sourceType === 'EFFLUENT' && !isQcvnFailed ? 0.95 : 0.72) * segReveal;
            coreMat.emissiveIntensity += (targetEm - coreMat.emissiveIntensity) * lerpFactor;

            // Cuộn texture mũi tên › › › liên tục theo uv.offset.x đúng chiều dòng chảy (a → b)
            if (colorMap) {
              colorMap.offset.x = ((colorMap.offset.x - dt * pipeScrollSpeed) % 1 + 1) % 1;
            }
            if (emissiveMap) {
              emissiveMap.offset.x = ((emissiveMap.offset.x - dt * pipeScrollSpeed) % 1 + 1) % 1;
            }
          }
        } else if (seg.flow.kind === 'weir_arrow') {
          const { arrowMat, arrowMap } = seg.flow;
          if (!segActive) {
            arrowMat.opacity += (0.04 - arrowMat.opacity) * lerpFactor;
          } else {
            arrowMat.color.lerp(tmpCol.set(prof.arrowTintHex || '#ffffff'), lerpFactor);
            arrowMat.opacity += ((0.06 + 0.88 * segReveal) - arrowMat.opacity) * lerpFactor;
            if (arrowMap) {
              arrowMap.offset.x = ((arrowMap.offset.x - dt * weirScrollSpeed) % 1 + 1) % 1;
            }
          }
        }
      });

      // -------------------------------------------------------------------
      // Cập nhật NỔ BỂ / MẢNH VỠ VĂNG + KHÓI ĐEN + CAMERA SHAKE 1.2s
      // -------------------------------------------------------------------
      const anyExploding = explodingUnits.length > 0;
      if (anyExploding && !prevExplodingAny) {
        shakeTimer = 1.2; // Rung lắc camera 1.2 giây đúng lúc bể nổ!
        explodingUnits.forEach((eu) => spawnDebrisBurst(eu.worldPos.x, 0.14 + eu.dims.h * 0.85, eu.worldPos.z));
        debrisBurstTimer = 0.75;
      }
      prevExplodingAny = anyExploding;

      if (anyExploding) {
        debrisBurstTimer -= dt;
        if (debrisBurstTimer <= 0) {
          const pick = explodingUnits[Math.floor(fxRnd() * explodingUnits.length)];
          spawnDebrisBurst(pick.worldPos.x, 0.14 + pick.dims.h * 0.85, pick.worldPos.z);
          debrisBurstTimer = 0.85;
        }
      }

      for (let i = 0; i < DEBRIS_COUNT; i++) {
        const d = debrisState[i];
        if (!d.active) {
          tmpObj.position.set(0, -100, 0);
          tmpObj.scale.setScalar(0.0001);
        } else {
          d.life += dt;
          if (d.life >= d.maxLife || d.y < 0.05) {
            d.active = false;
            tmpObj.position.set(0, -100, 0);
            tmpObj.scale.setScalar(0.0001);
          } else {
            d.vy -= 14.5 * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.z += d.vz * dt;
            const s = d.scale * (1 - d.life / d.maxLife * 0.55);
            tmpObj.position.set(d.x, Math.max(0.08, d.y), d.z);
            tmpObj.rotation.set(d.life * 6, d.life * 5, d.life * 4);
            tmpObj.scale.setScalar(Math.max(0.05, s));
            debrisMesh.setColorAt(i, d.color);
          }
        }
        tmpObj.updateMatrix();
        debrisMesh.setMatrixAt(i, tmpObj.matrix);
      }
      debrisMesh.instanceMatrix.needsUpdate = true;
      if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;

      // Cột khói đen bốc nghi ngút từ các bể bị nổ
      for (let i = 0; i < SMOKE_COUNT; i++) {
        if (!anyExploding) {
          tmpObj.position.set(0, -100, 0);
          tmpObj.scale.setScalar(0.0001);
        } else {
          const eu = explodingUnits[i % explodingUnits.length];
          const sm = smokeState[i];
          const tSm = frac(elapsed * 0.42 + sm.phase);
          const sy = 0.14 + eu.dims.h * 0.8 + tSm * 8.5;
          const spread = 0.55 + tSm * 2.4;
          tmpObj.position.set(eu.worldPos.x + sm.driftX * spread, sy, eu.worldPos.z + sm.driftZ * spread);
          tmpObj.rotation.set(0, 0, 0);
          const sc = (0.55 + tSm * 1.9) * (1 - tSm * 0.45);
          tmpObj.scale.setScalar(Math.max(0.05, sc));
        }
        tmpObj.updateMatrix();
        smokeMesh.setMatrixAt(i, tmpObj.matrix);
      }
      smokeMesh.instanceMatrix.needsUpdate = true;

      // -------------------------------------------------------------------
      // PHÁO HOA 3D CHIẾN THẮNG (khi đạt QCVN 1–3 Sao!)
      // -------------------------------------------------------------------
      if (P.celebrate) {
        fwTimer -= dt;
        if (fwTimer <= 0) {
          spawnFireworkShell(cx, cz);
          fwTimer = 0.52;
        }
      }
      for (let i = 0; i < FW_COUNT; i++) {
        const f = fwState[i];
        if (!f.active) {
          tmpObj.position.set(0, -100, 0);
          tmpObj.scale.setScalar(0.0001);
        } else {
          f.life += dt;
          if (f.life >= f.maxLife) {
            f.active = false;
            tmpObj.position.set(0, -100, 0);
            tmpObj.scale.setScalar(0.0001);
          } else {
            f.vy -= 5.8 * dt;
            f.vx *= 1 - 0.8 * dt;
            f.vz *= 1 - 0.8 * dt;
            f.x += f.vx * dt;
            f.y += f.vy * dt;
            f.z += f.vz * dt;
            const fade = Math.max(0.05, 1 - f.life / f.maxLife);
            tmpObj.position.set(f.x, f.y, f.z);
            tmpObj.rotation.set(0, 0, 0);
            tmpObj.scale.setScalar(fade * 1.25);
            fwMesh.setColorAt(i, f.color);
          }
        }
        tmpObj.updateMatrix();
        fwMesh.setMatrixAt(i, tmpObj.matrix);
      }
      fwMesh.instanceMatrix.needsUpdate = true;
      if (fwMesh.instanceColor) fwMesh.instanceColor.needsUpdate = true;

      if (P.cameraMode === 'follow' && liquidEntries.length > 0) {
        let focusUnit = liquidEntries[0];
        if (curPhase === 'nominal') {
          focusUnit = liquidEntries[clamp(Math.floor(nominalWave), 0, liquidEntries.length - 1)];
        } else if (curPhase === 'shock') {
          focusUnit = unitEntries.find((u) => u.stage.hasShockIncident) || liquidEntries[Math.min(2, liquidEntries.length - 1)];
        } else {
          focusUnit = unitEntries.find((u) => u.stage.hasYear3Incident) || liquidEntries[liquidEntries.length - 1];
        }
        const desiredTarget = new THREE.Vector3(focusUnit.worldPos.x, 1.4, focusUnit.worldPos.z);
        const desiredPos = new THREE.Vector3(focusUnit.worldPos.x + 8.5, 9.2, focusUnit.worldPos.z + 11.2);
        const kCam = 1 - Math.exp(-2.4 * dt);
        controls.target.lerp(desiredTarget, kCam);
        camera.position.lerp(desiredPos, kCam);
      } else if (ctrlRef.current.tween) {
        const tw = ctrlRef.current.tween;
        tw.t = Math.min(1, tw.t + dt / tw.dur);
        const e = tw.t < 0.5 ? 2 * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 2) / 2;
        camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
        controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
        if (tw.t >= 1) ctrlRef.current.tween = null;
      }

      if (controls.target.y < 0.2) controls.target.y = 0.2;
      controls.update();

      // Rung lắc Camera 3D 1.2 giây khi nổ bể (không làm lệch OrbitControls)
      if (shakeTimer > 0) {
        shakeTimer = Math.max(0, shakeTimer - dt);
        const mag = (shakeTimer / 1.2) * 0.55;
        const sx = (Math.sin(elapsed * 58) * 0.6 + (fxRnd() - 0.5)) * mag;
        const sy = (Math.cos(elapsed * 64) * 0.6 + (fxRnd() - 0.5)) * mag;
        const sz = (Math.sin(elapsed * 49) * 0.5) * mag;
        camera.position.x += sx;
        camera.position.y += sy;
        camera.position.z += sz;
        renderer.render(scene, camera);
        camera.position.x -= sx;
        camera.position.y -= sy;
        camera.position.z -= sz;
      } else {
        renderer.render(scene, camera);
      }
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      waterFlowSegments.forEach((seg) => {
        seg.flow.colorMap?.dispose?.();
        seg.flow.emissiveMap?.dispose?.();
        seg.flow.arrowMap?.dispose?.();
        seg.flow.coreMat?.dispose?.();
        seg.flow.arrowMat?.dispose?.();
      });
      disposeObject3D(plantRoot);
      Object.values(shared).forEach((v) => {
        if (v && typeof v.dispose === 'function') v.dispose();
      });
      sun.shadow.map?.dispose();
      envRT.dispose();
      scene.environment = null;
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [layoutKey]);

  return (
    <div className={`relative w-full h-full min-h-[260px] overflow-hidden rounded-xl bg-[#162233] touch-canvas ${className}`}>
      <div ref={mountRef} className="absolute inset-0 touch-canvas" />

      {glError && (
        <div className="absolute inset-0 flex items-center justify-center text-rose-300 text-sm bg-slate-950/85">
          {glError}
        </div>
      )}

      {/* Chú thích ống màu siêu gọn (góc trên trái) */}
      <div className="absolute left-2.5 top-2.5 z-10 pointer-events-none flex items-center gap-2 flex-wrap bg-slate-950/75 backdrop-blur border border-slate-700/70 rounded-lg px-2 py-1 font-tech text-[9px] text-slate-200">
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-4 rounded-full"
            style={{ background: 'linear-gradient(90deg, #3a3228 0%, #6e4726 42%, #2e9cca 72%, #38e0ff 100%)' }}
          />
          Nước (Bẩn → Sạch ››)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-400" /> Khí
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-yellow-400" /> Hóa chất
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-800" /> Bùn tuần hoàn
        </span>
      </div>

      {/* Nút điều khiển Camera góc dưới (lớn, dễ bấm trên điện thoại) */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-slate-950/85 backdrop-blur border border-sky-400/30 rounded-xl p-1 shadow-lg">
        <button
          type="button"
          onClick={() => {
            setCameraMode('overview');
            ctrlRef.current.goOverview?.();
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            cameraMode === 'overview'
              ? 'bg-sky-500/25 text-sky-100 border border-sky-400/65'
              : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Toàn cảnh</span>
        </button>
        <button
          type="button"
          onClick={() => setCameraMode('follow')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            cameraMode === 'follow'
              ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/65'
              : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Theo dòng</span>
        </button>
      </div>
    </div>
  );
}
