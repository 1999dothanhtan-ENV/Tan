/**
 * WWTP Design 3D — Chặng 4.95: Không gian Nhà xưởng Công nghiệp Thực tế & Kỹ sư Vận hành Động.
 *  - WebGL sắc nét: antialias (desktop), PCFSoftShadowMap (2048), ACESFilmic, Max Anisotropy, DPR ≤ 1.5 (mobile) / 2 (desktop)
 *  - Nhà xưởng khung thép tiền chế mở (Industrial Hall): sàn Epoxy + vạch an toàn vàng-đen + rãnh thoát nước song sắt,
 *    cột thép chữ I sơn xanh, dầm mái xà gồ, cầu trục dầm đôi màu vàng có móc cẩu, tường hậu + cửa sổ lấy sáng,
 *    tủ điện SCADA có màn hình & đèn báo nhấp nháy, giá đỡ ống, thùng dụng cụ, cọc tiêu an toàn.
 *  - Kỹ sư Môi trường 3D (CapsuleGeometry mượt, khớp vai/khuỷu/hông/gối tách biệt) với AI State Machine:
 *    patrol (đi tuần tra) -> inspect (soi bể & gõ tablet) -> operate_panel (thao tác tủ SCADA) -> panic_alert (cảnh báo sự cố ⚠️ SỰ CỐ!).
 *  - Hiệu ứng dùng chung: Tràn bể, Bọt / Váng dầu / Khí độc (theo visualEffects)
 */
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, Scissors, Search } from 'lucide-react';
import { createStage1Model, STAGE1_TYPES } from './models/stage1Models.js';
import { createStage2Model, STAGE2_TYPES } from './models/stage2Models.js';
import { createStage3Model, STAGE3_TYPES } from './models/stage3Models.js';
import {
  applyMaxAnisotropy,
  createDrainGrateTexture,
  createHazardStripeTexture,
  createIndustrialEpoxyFloorTexture,
  disposeObject3D,
  mulberry32,
  setMaxAnisotropy,
} from './materialFactory.js';

const STAGE1_SET = new Set(STAGE1_TYPES);
const STAGE2_SET = new Set(STAGE2_TYPES);
const STAGE3_SET = new Set(STAGE3_TYPES);

function createTankModel(moduleType) {
  if (STAGE1_SET.has(moduleType)) return createStage1Model(moduleType);
  if (STAGE2_SET.has(moduleType)) return createStage2Model(moduleType);
  if (STAGE3_SET.has(moduleType)) return createStage3Model(moduleType);
  throw new Error(`Không hỗ trợ mô hình 3D cho module ${moduleType}`);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const frac = (v) => v - Math.floor(v);
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const lerp = (a, b, t) => a + (b - a) * t;

function lerpAngle(current, target, t) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

// ---------------------------------------------------------------------------
// CanvasTexture cho màn hình tủ SCADA & bong bóng cảnh báo sự cố
// ---------------------------------------------------------------------------
function createScadaScreenTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 192;
  const c = cv.getContext('2d');
  c.fillStyle = '#06131f';
  c.fillRect(0, 0, 256, 192);
  // Header bar
  c.fillStyle = '#0c2840';
  c.fillRect(0, 0, 256, 30);
  c.fillStyle = '#38bdf8';
  c.font = 'bold 14px monospace';
  c.fillText('WWTP SCADA • PLC-01', 10, 20);
  c.fillStyle = '#22c55e';
  c.beginPath();
  c.arc(236, 15, 5, 0, Math.PI * 2);
  c.fill();
  // Mini process mimic boxes
  c.strokeStyle = '#38bdf8';
  c.lineWidth = 2;
  [18, 94, 170].forEach((bx, idx) => {
    c.fillStyle = idx === 1 ? '#0e3c4a' : '#0b2234';
    c.fillRect(bx, 44, 64, 34);
    c.strokeRect(bx, 44, 64, 34);
    c.fillStyle = '#bae6fd';
    c.font = 'bold 11px monospace';
    c.fillText(['PUMP', 'TANK', 'OUT'][idx], bx + 14, 65);
  });
  // Connecting flow pipes
  c.strokeStyle = '#22d3ee';
  c.beginPath();
  c.moveTo(82, 61);
  c.lineTo(94, 61);
  c.moveTo(158, 61);
  c.lineTo(170, 61);
  c.stroke();
  // Live telemetry graph
  c.fillStyle = '#081b2a';
  c.fillRect(14, 92, 228, 56);
  c.strokeStyle = '#1e3a5f';
  c.lineWidth = 1;
  c.strokeRect(14, 92, 228, 56);
  c.strokeStyle = '#34d399';
  c.lineWidth = 2.2;
  c.beginPath();
  for (let x = 0; x <= 220; x += 8) {
    const y = 122 + Math.sin(x * 0.08) * 14 + Math.cos(x * 0.19) * 5;
    if (x === 0) c.moveTo(18 + x, y);
    else c.lineTo(18 + x, y);
  }
  c.stroke();
  // Status footer
  c.fillStyle = '#fbbf24';
  c.font = 'bold 12px monospace';
  c.fillText('DO: 2.4 mg/L   pH: 7.2', 14, 172);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAlertBubbleTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 320;
  cv.height = 112;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, 320, 112);

  // Bong bóng thoại đỏ cảnh báo kèm đuôi nhọn phía dưới
  c.fillStyle = 'rgba(185, 28, 28, 0.95)';
  c.beginPath();
  c.roundRect(12, 8, 296, 76, 18);
  c.fill();
  c.beginPath();
  c.moveTo(146, 84);
  c.lineTo(160, 106);
  c.lineTo(174, 84);
  c.closePath();
  c.fill();

  c.strokeStyle = '#fde047';
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(14, 10, 292, 72, 16);
  c.stroke();

  c.fillStyle = '#fef08a';
  c.font = 'bold 34px system-ui, -apple-system, "Segoe UI", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('⚠️ SỰ CỐ!', 160, 48);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Nhà xưởng Công nghiệp Khung thép Mở + Cầu trục + Tủ SCADA + Đạo cụ
// ---------------------------------------------------------------------------
function createIndustrialHall(isMobile = false) {
  const root = new THREE.Group();
  const hallStatic = new THREE.Group();
  root.add(hallStatic);

  // Chất liệu dùng chung trong nhà xưởng
  const epoxyTex = createIndustrialEpoxyFloorTexture(61);
  if (epoxyTex) epoxyTex.repeat.set(22, 22);
  const hazardTex = createHazardStripeTexture();
  const grateTex = createDrainGrateTexture();

  const floorMat = new THREE.MeshPhysicalMaterial({
    color: '#9aa8b8',
    map: epoxyTex || null,
    roughness: 0.44,
    metalness: 0.08,
    clearcoat: 0.34,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.95,
  });

  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: '#1b2636',
    roughness: 0.94,
    metalness: 0.02,
  });

  const steelBlueMat = new THREE.MeshStandardMaterial({
    color: '#1f538d',
    roughness: 0.38,
    metalness: 0.68,
    envMapIntensity: 1.35,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#2c3849',
    roughness: 0.42,
    metalness: 0.72,
    envMapIntensity: 1.3,
  });
  const craneYellowMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.34,
    metalness: 0.42,
    envMapIntensity: 1.35,
  });
  const wallPanelMat = new THREE.MeshStandardMaterial({
    color: '#344457',
    roughness: 0.72,
    metalness: 0.28,
    side: THREE.FrontSide,
  });
  const concreteDadoMat = new THREE.MeshStandardMaterial({
    color: '#5a6778',
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.FrontSide,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#bae6fd',
    emissiveIntensity: 1.25,
    roughness: 0.12,
    metalness: 0.05,
    side: THREE.FrontSide,
  });
  const highBayGlowMat = new THREE.MeshBasicMaterial({
    color: '#fff8e7',
    toneMapped: false,
  });
  const sunBeamMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  // Sàn ngoại vi rộng hòa vào sương mù
  const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), outerGroundMat);
  outerApron.rotation.x = -Math.PI / 2;
  outerApron.position.y = -0.02;
  outerApron.receiveShadow = true;
  root.add(outerApron);

  // Sàn nhà xưởng Epoxy chính (tự co giãn theo diện tích xưởng)
  const epoxySlab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 1), floorMat);
  epoxySlab.position.y = -0.02;
  epoxySlab.receiveShadow = true;
  root.add(epoxySlab);

  // --- Vùng vạch an toàn vàng-đen & rãnh thoát nước song sắt bao quanh bể (dynamic theo extent) ---
  const zoneGroup = new THREE.Group();
  root.add(zoneGroup);

  const mkStripeMat = (baseTex, cloneIt) => {
    const tex = baseTex ? (cloneIt ? baseTex.clone() : baseTex) : null;
    if (tex) {
      tex.needsUpdate = true;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    return new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: tex,
      roughness: 0.52,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  };
  const stripeMatH = mkStripeMat(hazardTex, false);
  const stripeMatV = mkStripeMat(hazardTex, true);
  const stripeGeo = new THREE.PlaneGeometry(1, 1);
  const stripeFront = new THREE.Mesh(stripeGeo, stripeMatH);
  const stripeBack = new THREE.Mesh(stripeGeo, stripeMatH);
  const stripeLeft = new THREE.Mesh(stripeGeo, stripeMatV);
  const stripeRight = new THREE.Mesh(stripeGeo, stripeMatV);
  [stripeFront, stripeBack].forEach((m) => {
    m.rotation.set(-Math.PI / 2, 0, 0);
    m.position.y = 0.004;
    m.receiveShadow = true;
    zoneGroup.add(m);
  });
  [stripeLeft, stripeRight].forEach((m) => {
    m.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    m.position.y = 0.004;
    m.receiveShadow = true;
    zoneGroup.add(m);
  });

  // Rãnh thoát nước sàn có nắp song sắt (phía trước + 2 bên)
  const mkGrateMat = (baseTex, cloneIt) => {
    const tex = baseTex ? (cloneIt ? baseTex.clone() : baseTex) : null;
    if (tex) {
      tex.needsUpdate = true;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    return new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      map: tex,
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 1.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  };
  const grateMatFront = mkGrateMat(grateTex, false);
  const grateMatSide = mkGrateMat(grateTex, true);
  const grateFront = new THREE.Mesh(stripeGeo, grateMatFront);
  const grateLeft = new THREE.Mesh(stripeGeo, grateMatSide);
  const grateRight = new THREE.Mesh(stripeGeo, grateMatSide);
  grateFront.rotation.set(-Math.PI / 2, 0, 0);
  grateFront.position.y = 0.005;
  grateFront.receiveShadow = true;
  zoneGroup.add(grateFront);
  [grateLeft, grateRight].forEach((m) => {
    m.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    m.position.y = 0.005;
    m.receiveShadow = true;
    zoneGroup.add(m);
  });

  // --- Tủ điện điều khiển SCADA công nghiệp (cố định gần góc vận hành trước-phải) ---
  const scada = new THREE.Group();
  root.add(scada);
  const cabBodyMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.45, envMapIntensity: 1.25 });
  const cabFrameMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.18, metalness: 0.92, envMapIntensity: 1.6 });

  const addCab = (geo, mat, x, y, z, parent = scada, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Chân đế + thân tủ NEMA
  addCab(new THREE.BoxGeometry(0.84, 0.12, 0.52), cabFrameMat, 0, 0.06, 0);
  addCab(new THREE.BoxGeometry(0.78, 1.56, 0.46), cabBodyMat, 0, 0.9, 0);
  // Mái dốc chống bụi phía trên tủ
  addCab(new THREE.BoxGeometry(0.82, 0.05, 0.5), cabFrameMat, 0, 1.705, 0.01);
  // Khung viền cửa tủ + tay nắm inox
  addCab(new THREE.BoxGeometry(0.7, 1.44, 0.02), cabBodyMat, 0, 0.9, 0.235);
  addCab(new THREE.BoxGeometry(0.03, 0.18, 0.035), chromeMat, 0.29, 0.95, 0.26);
  // Khe tản nhiệt phía dưới cửa
  for (let i = 0; i < 4; i++) {
    addCab(new THREE.BoxGeometry(0.42, 0.018, 0.012), cabFrameMat, 0, 0.34 + i * 0.045, 0.248, scada, false);
  }
  // Màn hình SCADA HMI phát sáng
  const scadaScreenTex = createScadaScreenTexture();
  const scadaScreenMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    map: scadaScreenTex || null,
    toneMapped: false,
  });
  addCab(new THREE.BoxGeometry(0.46, 0.34, 0.025), cabFrameMat, -0.04, 1.32, 0.246, scada, false);
  const scadaScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.29), scadaScreenMat);
  scadaScreen.position.set(-0.04, 1.32, 0.261);
  scada.add(scadaScreen);

  // 3 Đèn báo Xanh / Vàng / Đỏ trên mặt tủ
  const ledGreenMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.5, roughness: 0.25 });
  const ledAmberMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.35, roughness: 0.25 });
  const ledRedMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.15, roughness: 0.25 });
  const ledGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.024, 12);
  ledGeo.rotateX(Math.PI / 2);
  addCab(ledGeo, ledGreenMat, -0.22, 1.07, 0.252, scada, false);
  addCab(ledGeo, ledAmberMat, -0.14, 1.07, 0.252, scada, false);
  addCab(ledGeo, ledRedMat, -0.06, 1.07, 0.252, scada, false);

  // Nút nhấn điều khiển nhỏ
  const btnMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.4, roughness: 0.35 });
  for (let i = 0; i < 3; i++) {
    addCab(new THREE.BoxGeometry(0.045, 0.032, 0.02), btnMat, -0.21 + i * 0.075, 0.96, 0.252, scada, false);
  }

  // Nút dừng khẩn cấp màu đỏ (Emergency Stop) trên đế vàng
  addCab(new THREE.BoxGeometry(0.11, 0.11, 0.018), craneYellowMat, 0.17, 1.02, 0.25, scada, false);
  const estopStem = new THREE.CylinderGeometry(0.016, 0.016, 0.03, 10);
  estopStem.rotateX(Math.PI / 2);
  addCab(estopStem, darkSteelMat, 0.17, 1.02, 0.268, scada, false);
  const estopMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#991b1b', emissiveIntensity: 0.35, roughness: 0.28 });
  const estopCap = new THREE.CylinderGeometry(0.038, 0.032, 0.026, 14);
  estopCap.rotateX(Math.PI / 2);
  addCab(estopCap, estopMat, 0.17, 1.02, 0.285, scada, false);

  // Cột đèn tháp (Andon stack light) trên nóc tủ SCADA
  addCab(new THREE.CylinderGeometry(0.018, 0.024, 0.18, 10), chromeMat, -0.24, 1.81, 0, scada, false);
  const stackGreen = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.4, roughness: 0.2 });
  const stackAmber = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.2, roughness: 0.2 });
  const stackRed = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.1, roughness: 0.2 });
  addCab(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 14), stackGreen, -0.24, 1.93, 0, scada, false);
  addCab(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 14), stackAmber, -0.24, 2.0, 0, scada, false);
  addCab(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 14), stackRed, -0.24, 2.07, 0, scada, false);
  addCab(new THREE.CylinderGeometry(0.044, 0.044, 0.022, 14), darkSteelMat, -0.24, 2.115, 0, scada, false);

  // --- Đạo cụ công trường (Giá đỡ ống, Thùng dụng cụ, Cọc tiêu cam-trắng) ---
  const propsGroup = new THREE.Group();
  root.add(propsGroup);

  // 1) Giá đỡ ống công nghệ (Pipe Rack)
  const pipeRack = new THREE.Group();
  propsGroup.add(pipeRack);
  const rackBlueMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.38, metalness: 0.42 });
  const rackGreyMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.42, metalness: 0.55 });
  const rackYellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.38, metalness: 0.35 });
  [-1.1, 0, 1.1].forEach((rx) => {
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.45, 0.07), darkSteelMat);
    legL.position.set(rx, 0.725, -0.32);
    legL.castShadow = !isMobile;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.45, 0.07), darkSteelMat);
    legR.position.set(rx, 0.725, 0.32);
    legR.castShadow = !isMobile;
    pipeRack.add(legL, legR);
    [0.45, 0.92, 1.35].forEach((ry) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.76), darkSteelMat);
      bar.position.set(rx, ry, 0);
      pipeRack.add(bar);
    });
  });
  const addRackPipe = (y, z, r, mat) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3.1, 14), mat);
    p.rotation.z = Math.PI / 2;
    p.position.set(0, y + r + 0.03, z);
    p.castShadow = !isMobile;
    pipeRack.add(p);
    // mặt bích 2 đầu
    [-1.52, 1.52].forEach((fx) => {
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.42, r * 1.42, 0.04, 14), darkSteelMat);
      fl.rotation.z = Math.PI / 2;
      fl.position.set(fx, y + r + 0.03, z);
      pipeRack.add(fl);
    });
  };
  addRackPipe(0.45, -0.15, 0.085, rackBlueMat);
  addRackPipe(0.45, 0.14, 0.085, rackBlueMat);
  addRackPipe(0.92, -0.14, 0.068, rackGreyMat);
  addRackPipe(0.92, 0.12, 0.068, rackGreyMat);
  addRackPipe(1.35, 0, 0.055, rackYellowMat);

  // 2) Tủ / Thùng dụng cụ công nghiệp (Red Mechanics Tool Chest)
  const toolChest = new THREE.Group();
  propsGroup.add(toolChest);
  const redToolMat = new THREE.MeshStandardMaterial({ color: '#c81e1e', roughness: 0.36, metalness: 0.52, envMapIntensity: 1.3 });
  const chestBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.86, 0.5), redToolMat);
  chestBody.position.set(0, 0.52, 0);
  chestBody.castShadow = !isMobile;
  chestBody.receiveShadow = true;
  toolChest.add(chestBody);
  const topMat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.52), darkSteelMat);
  topMat.position.set(0, 0.965, 0);
  toolChest.add(topMat);
  // Ngăn kéo & tay nắm inox
  for (let i = 0; i < 4; i++) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.022, 0.025), chromeMat);
    handle.position.set(0, 0.26 + i * 0.18, 0.26);
    toolChest.add(handle);
  }
  // 4 bánh xe
  [[-0.34, -0.18], [0.34, -0.18], [-0.34, 0.18], [0.34, 0.18]].forEach(([wx, wz]) => {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), darkSteelMat);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.05, wz);
    toolChest.add(wh);
  });
  // Hộp đồ nghề nhỏ đặt trên nóc
  const smallBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.19, 0.22), craneYellowMat);
  smallBox.position.set(-0.14, 1.07, 0);
  smallBox.rotation.y = 0.22;
  smallBox.castShadow = !isMobile;
  toolChest.add(smallBox);

  // 3) 4 Cọc tiêu an toàn cam-trắng
  const coneOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.42, metalness: 0.08 });
  const coneWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#e2e8f0', emissiveIntensity: 0.15, roughness: 0.32 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: '#181c24', roughness: 0.85 });
  const mkSafetyCone = () => {
    const cg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.32), coneBaseMat);
    base.position.y = 0.0175;
    base.castShadow = !isMobile;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.125, 0.56, 12), coneOrangeMat);
    body.position.y = 0.31;
    body.castShadow = !isMobile;
    const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.082, 0.1, 12), coneWhiteMat);
    band1.position.y = 0.42;
    const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.108, 0.08, 12), coneWhiteMat);
    band2.position.y = 0.24;
    cg.add(base, body, band1, band2);
    return cg;
  };
  const cones = [mkSafetyCone(), mkSafetyCone(), mkSafetyCone(), mkSafetyCone()];
  cones.forEach((c) => propsGroup.add(c));

  // --- 2 Đèn trần nhà xưởng (PointLight nhẹ tạo điểm sáng phản chiếu lên Inox, nước & sàn Epoxy) ---
  const bayLight1 = new THREE.PointLight('#fff3db', 18, 34, 1.45);
  const bayLight2 = new THREE.PointLight('#d8f0ff', 16, 34, 1.45);
  root.add(bayLight1, bayLight2);

  // --- Biến trạng thái dựng khung thép (rebuild khi kích thước xưởng thay đổi đáng kể) ---
  const hallState = {
    dimsKey: '',
    cx: 0,
    cz: 0,
    halfX: 11,
    halfZ: 10,
    hallH: 8.6,
    craneBridge: null,
    craneTrolley: null,
    craneHook: null,
    scadaPos: new THREE.Vector3(2.8, 0, 2.2),
    scadaStandPos: new THREE.Vector3(2.5, 0, 3.0),
    scadaRotY: -0.34,
  };

  function buildSteelFrame(cx, cz, halfX, halfZ, hallH) {
    disposeObject3D(hallStatic, { materials: false });
    hallStatic.clear();

    const fullW = halfX * 2;
    const fullD = halfZ * 2;
    const bayCount = Math.max(3, Math.round(fullD / 6.2));
    const zPositions = [];
    for (let i = 0; i <= bayCount; i++) {
      zPositions.push(cz - halfZ + (i / bayCount) * fullD);
    }

    // Helper dựng cột thép chữ I (I-Beam) sơn xanh công nghiệp
    const buildIColumn = (x, z) => {
      const col = new THREE.Group();
      col.position.set(x, 0, z);
      // Bản mã chân cột
      const bp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.56), darkSteelMat);
      bp.position.y = 0.025;
      bp.receiveShadow = true;
      col.add(bp);
      // Bản bụng (web) + 2 bản cánh (flanges)
      const web = new THREE.Mesh(new THREE.BoxGeometry(0.06, hallH, 0.34), steelBlueMat);
      web.position.y = hallH / 2;
      web.castShadow = !isMobile;
      web.receiveShadow = true;
      const fl1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, hallH, 0.05), steelBlueMat);
      fl1.position.set(0, hallH / 2, -0.17);
      fl1.castShadow = !isMobile;
      const fl2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, hallH, 0.05), steelBlueMat);
      fl2.position.set(0, hallH / 2, 0.17);
      fl2.castShadow = !isMobile;
      // Vai cột đỡ ray cầu trục
      const bracketDir = x < cx ? 1 : -1;
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.24), steelBlueMat);
      bracket.position.set(bracketDir * 0.26, hallH - 1.75, 0);
      col.add(web, fl1, fl2, bracket);
      hallStatic.add(col);
    };

    // Hàng cột trái (-X) & phải (+X) + Kèo mái ngang
    for (const z of zPositions) {
      buildIColumn(cx - halfX, z);
      buildIColumn(cx + halfX, z);

      // Kèo mái thép chữ I (gồm 2 nhánh dốc nhẹ tạo dáng nhà xưởng tiền chế)
      const ridgeRise = 1.05;
      const halfSpan = halfX + 0.2;
      const rafterLen = Math.hypot(halfSpan, ridgeRise);
      const slope = Math.atan2(ridgeRise, halfSpan);
      [-1, 1].forEach((side) => {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(rafterLen, 0.26, 0.16), steelBlueMat);
        rafter.position.set(cx + side * (halfSpan / 2), hallH + ridgeRise / 2, z);
        rafter.rotation.z = -side * slope;
        hallStatic.add(rafter);
      });
      // Thanh giằng ngang kèo mái
      const tie = new THREE.Mesh(new THREE.BoxGeometry(fullW - 0.3, 0.08, 0.08), darkSteelMat);
      tie.position.set(cx, hallH - 0.05, z);
      hallStatic.add(tie);
    }

    // Dầm dọc đỉnh cột + Xà gồ mái (Purlins)
    [-halfX, halfX].forEach((ox) => {
      const eave = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, fullD + 0.4), steelBlueMat);
      eave.position.set(cx + ox, hallH - 0.12, cz);
      hallStatic.add(eave);

      // Dầm ray chạy cầu trục màu xám đậm
      const dirIn = ox < 0 ? 1 : -1;
      const runway = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, fullD + 0.2), darkSteelMat);
      runway.position.set(cx + ox + dirIn * 0.34, hallH - 1.4, cz);
      hallStatic.add(runway);
      // Thanh ray thép sáng trên đỉnh dầm
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, fullD + 0.2), chromeMat);
      rail.position.set(cx + ox + dirIn * 0.34, hallH - 1.18, cz);
      hallStatic.add(rail);
    });

    // 4 hàng xà gồ mái + Đèn LED High-Bay công nghiệp treo cao
    [-0.65, -0.25, 0.25, 0.65].forEach((fracX) => {
      const px = cx + fracX * halfX;
      const py = hallH + (1 - Math.abs(fracX)) * 1.02 + 0.14;
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, fullD + 0.4), darkSteelMat);
      purlin.position.set(px, py, cz);
      hallStatic.add(purlin);
    });
    // Đèn High-Bay treo đối xứng
    [
      [cx - halfX * 0.38, cz - halfZ * 0.22],
      [cx + halfX * 0.38, cz + halfZ * 0.22],
      [cx - halfX * 0.38, cz + halfZ * 0.28],
      [cx + halfX * 0.38, cz - halfZ * 0.28],
    ].forEach(([lx, lz]) => {
      const ly = hallH - 0.18;
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.18, 12), darkSteelMat);
      housing.position.set(lx, ly, lz);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12), highBayGlowMat);
      lens.position.set(lx, ly - 0.1, lz);
      hallStatic.add(housing, lens);
    });

    // --- Tường hậu phía sau (-Z) dùng FrontSide hướng vào trong (+Z) để xoay camera 360° không bị che ---
    const backZ = cz - halfZ - 0.15;
    // Chân tường bê tông (dado cao 1.7m)
    const dado = new THREE.Mesh(new THREE.PlaneGeometry(fullW + 0.4, 1.7), concreteDadoMat);
    dado.position.set(cx, 0.85, backZ);
    dado.receiveShadow = true;
    hallStatic.add(dado);

    // Phần tường tôn công nghiệp giữa (1.7m -> hallH - 2.35m)
    const midWallH = Math.max(1.2, hallH - 4.05);
    const midWall = new THREE.Mesh(new THREE.PlaneGeometry(fullW + 0.4, midWallH), wallPanelMat);
    midWall.position.set(cx, 1.7 + midWallH / 2, backZ);
    hallStatic.add(midWall);

    // Gân đứng chia tấm tường hậu
    const ribCount = Math.max(6, Math.round(fullW / 2.6));
    for (let i = 1; i < ribCount; i++) {
      const rx = cx - halfX + (i / ribCount) * fullW;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, hallH, 0.08), darkSteelMat);
      rib.position.set(rx, hallH / 2, backZ + 0.04);
      hallStatic.add(rib);
    }

    // Dải cửa sổ kính lấy sáng công nghiệp trên cao (Clerestory Windows)
    const winH = 1.65;
    const winY = 1.7 + midWallH + winH / 2;
    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(fullW - 0.8, winH), windowGlowMat);
    winPane.position.set(cx, winY, backZ + 0.02);
    hallStatic.add(winPane);

    // Khung đố thép cửa sổ
    const winTop = new THREE.Mesh(new THREE.BoxGeometry(fullW + 0.2, 0.12, 0.12), darkSteelMat);
    winTop.position.set(cx, winY + winH / 2, backZ + 0.06);
    const winBot = new THREE.Mesh(new THREE.BoxGeometry(fullW + 0.2, 0.12, 0.12), darkSteelMat);
    winBot.position.set(cx, winY - winH / 2, backZ + 0.06);
    const winMid = new THREE.Mesh(new THREE.BoxGeometry(fullW + 0.2, 0.06, 0.1), darkSteelMat);
    winMid.position.set(cx, winY, backZ + 0.06);
    hallStatic.add(winTop, winBot, winMid);

    // Phần tường trên cửa sổ
    const topWallH = Math.max(0.6, hallH - (winY + winH / 2));
    const topWall = new THREE.Mesh(new THREE.PlaneGeometry(fullW + 0.4, topWallH), wallPanelMat);
    topWall.position.set(cx, winY + winH / 2 + topWallH / 2, backZ);
    hallStatic.add(topWall);

    // Dải ánh nắng nghiêng nhẹ hắt từ dãy cửa sổ vào xưởng
    const sunBeam = new THREE.Mesh(new THREE.PlaneGeometry(fullW * 0.78, 5.2), sunBeamMat);
    sunBeam.position.set(cx, winY - 1.6, backZ + 2.1);
    sunBeam.rotation.x = -0.72;
    hallStatic.add(sunBeam);

    // --- Cầu trục dầm đôi màu vàng (Double-Girder Overhead Crane) ---
    const craneSpan = fullW - 0.72;
    const craneY = hallH - 0.92;
    const craneBridge = new THREE.Group();
    craneBridge.position.set(cx, craneY, cz - halfZ * 0.24);
    hallStatic.add(craneBridge);

    // 2 dầm chính hộp màu vàng công nghiệp
    [-0.42, 0.42].forEach((gz) => {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(craneSpan, 0.46, 0.26), craneYellowMat);
      girder.position.set(0, 0, gz);
      girder.castShadow = !isMobile;
      craneBridge.add(girder);
      // Gân tăng cứng
      const cap = new THREE.Mesh(new THREE.BoxGeometry(craneSpan, 0.05, 0.3), darkSteelMat);
      cap.position.set(0, 0.25, gz);
      craneBridge.add(cap);
    });

    // 2 dầm biên (End Trucks) có bánh xe chạy trên ray
    [-craneSpan / 2, craneSpan / 2].forEach((ex) => {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.85), craneYellowMat);
      truck.position.set(ex, -0.1, 0);
      craneBridge.add(truck);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 1.87), stripeMatH);
      stripe.position.set(ex, -0.1, 0);
      craneBridge.add(stripe);
    });

    // Xe con Palăng (Trolley + Electric Hoist) chạy dọc dầm cầu trục
    const craneTrolley = new THREE.Group();
    craneTrolley.position.set(0, 0.34, 0);
    craneBridge.add(craneTrolley);
    const trolleyFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 1.18), darkSteelMat);
    const hoistDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 16), steelBlueMat);
    hoistDrum.rotation.z = Math.PI / 2;
    hoistDrum.position.set(0, 0.24, 0);
    const hoistMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 12), craneYellowMat);
    hoistMotor.rotation.z = Math.PI / 2;
    hoistMotor.position.set(0.46, 0.24, 0);
    craneTrolley.add(trolleyFrame, hoistDrum, hoistMotor);

    // Cáp thép + Cụm Puly móc cẩu treo xuống
    const craneHook = new THREE.Group();
    craneHook.position.set(0, -0.1, 0);
    craneTrolley.add(craneHook);
    const cableLen = Math.min(2.2, Math.max(1.2, hallH * 0.22));
    [-0.12, 0.12].forEach((cxOff) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, cableLen, 6), chromeMat);
      cable.position.set(cxOff, -cableLen / 2, 0);
      craneHook.add(cable);
    });
    const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.18), craneYellowMat);
    hookBlock.position.set(0, -cableLen - 0.16, 0);
    const hookBand = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.19), stripeMatH);
    hookBand.position.set(0, -cableLen - 0.16, 0);
    const hookNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 8), darkSteelMat);
    hookNeck.position.set(0, -cableLen - 0.4, 0);
    const hookArc = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 16, Math.PI * 1.45), darkSteelMat);
    hookArc.position.set(0, -cableLen - 0.56, 0);
    hookArc.rotation.z = Math.PI * 0.72;
    craneHook.add(hookBlock, hookBand, hookNeck, hookArc);

    hallState.craneBridge = craneBridge;
    hallState.craneTrolley = craneTrolley;
    hallState.craneHook = craneHook;
  }

  function syncLayout(extent) {
    const cx = (extent.minX + extent.maxX) / 2;
    const cz = (extent.minZ + extent.maxZ) / 2;
    const tankW = Math.max(2.2, extent.maxX - extent.minX);
    const tankD = Math.max(2.0, extent.maxZ - extent.minZ);
    const tankH = Math.max(2.0, extent.maxY || 2.5);

    // Giữ khoảng trống rộng xung quanh bể để camera xoay 360° thoáng mắt
    const halfX = Math.max(10.5, Math.ceil((tankW * 0.5 + 7.2) * 2) / 2);
    const halfZ = Math.max(9.5, Math.ceil((tankD * 0.5 + 6.8) * 2) / 2);
    const hallH = Math.max(8.2, Math.ceil((tankH + 4.8) * 2) / 2);

    hallState.cx = cx;
    hallState.cz = cz;
    hallState.halfX = halfX;
    hallState.halfZ = halfZ;
    hallState.hallH = hallH;

    // Cập nhật sàn Epoxy
    epoxySlab.scale.set(halfX * 2 + 1.6, 1, halfZ * 2 + 1.6);
    epoxySlab.position.set(cx, -0.02, cz);
    if (epoxyTex) {
      epoxyTex.repeat.set(Math.max(8, (halfX * 2) / 1.4), Math.max(8, (halfZ * 2) / 1.4));
    }

    // Cập nhật vạch kẻ an toàn sọc vàng-đen bao quanh bể
    const padX = tankW / 2 + 1.85;
    const padZ = tankD / 2 + 1.85;
    const bw = 0.22;
    const lenX = padX * 2 + bw;
    const lenZ = padZ * 2 - bw;

    stripeFront.scale.set(lenX, bw, 1);
    stripeFront.position.set(cx, 0.004, cz + padZ);
    stripeBack.scale.set(lenX, bw, 1);
    stripeBack.position.set(cx, 0.004, cz - padZ);
    stripeLeft.scale.set(lenZ, bw, 1);
    stripeLeft.position.set(cx - padX, 0.004, cz);
    stripeRight.scale.set(lenZ, bw, 1);
    stripeRight.position.set(cx + padX, 0.004, cz);

    if (stripeMatH.map) stripeMatH.map.repeat.set(Math.max(2, lenX * 1.4), 1);
    if (stripeMatV.map) stripeMatV.map.repeat.set(Math.max(2, lenZ * 1.4), 1);

    // Rãnh thoát nước sàn có nắp song sắt bao phía trước & 2 bên vùng đặt bể
    const gW = 0.3;
    const gPadX = tankW / 2 + 0.72;
    const gPadZ = tankD / 2 + 0.72;
    const gLenZ = gPadZ * 2 - gW;
    grateFront.scale.set(gPadX * 2 + gW, gW, 1);
    grateFront.position.set(cx, 0.005, cz + gPadZ);
    grateLeft.scale.set(gLenZ, gW, 1);
    grateLeft.position.set(cx - gPadX, 0.005, cz);
    grateRight.scale.set(gLenZ, gW, 1);
    grateRight.position.set(cx + gPadX, 0.005, cz);
    if (grateMatFront.map) grateMatFront.map.repeat.set(Math.max(3, (gPadX * 2) * 2.2), 1);
    if (grateMatSide.map) grateMatSide.map.repeat.set(Math.max(3, gLenZ * 2.2), 1);

    // Vị trí tủ điện SCADA cố định cạnh góc trước-phải bể (tránh ống xả ở z = 0)
    const sx = extent.maxX + 1.52;
    const sz = Math.max(extent.maxZ + 0.35, 1.15);
    const sRot = -0.34;
    scada.position.set(sx, 0, sz);
    scada.rotation.y = sRot;
    hallState.scadaPos.set(sx, 0, sz);
    hallState.scadaRotY = sRot;
    hallState.scadaStandPos.set(sx + Math.sin(sRot) * 0.86, 0, sz + Math.cos(sRot) * 0.86);

    // Bố trí đạo cụ công trường gọn ở các góc nhà xưởng (không cản trở camera hay kỹ sư)
    pipeRack.position.set(cx - halfX + 2.4, 0, cz - halfZ + 2.3);
    pipeRack.rotation.y = 0.08;
    toolChest.position.set(cx + halfX - 2.2, 0, cz - halfZ + 2.1);
    toolChest.rotation.y = -0.45;
    cones[0].position.set(cx - padX - 0.45, 0, cz + padZ + 0.35);
    cones[1].position.set(cx + padX + 0.45, 0, cz + padZ + 0.35);
    cones[2].position.set(cx - halfX + 4.4, 0, cz - halfZ + 3.2);
    cones[3].position.set(cx + halfX - 3.6, 0, cz - halfZ + 3.1);

    // 2 Đèn điểm High-Bay phản chiếu lên Inox, mặt nước và sàn Epoxy
    bayLight1.position.set(cx - halfX * 0.32, hallH - 0.8, cz + halfZ * 0.18);
    bayLight2.position.set(cx + halfX * 0.34, hallH - 0.8, cz - halfZ * 0.18);

    // Chỉ dựng lại khung thép khi kích thước nhà xưởng đổi đáng kể
    const dimsKey = `${Math.round(cx)}|${Math.round(cz)}|${halfX}|${halfZ}|${hallH}`;
    if (dimsKey !== hallState.dimsKey) {
      hallState.dimsKey = dimsKey;
      buildSteelFrame(cx, cz, halfX, halfZ, hallH);
      applyMaxAnisotropy(root);
    }
  }

  function update(t, { isAlert = false, isOperating = false } = {}) {
    // Cầu trục trượt chậm & móc cẩu đung đưa nhẹ tạo sức sống cho nhà xưởng
    if (hallState.craneBridge && hallState.craneTrolley && hallState.craneHook) {
      const sweepZ = Math.sin(t * 0.08) * Math.min(2.6, hallState.halfZ * 0.25);
      hallState.craneBridge.position.z = hallState.cz - hallState.halfZ * 0.22 + sweepZ;
      hallState.craneTrolley.position.x = Math.sin(t * 0.13 + 0.8) * Math.min(3.5, hallState.halfX * 0.32);
      hallState.craneHook.rotation.z = Math.sin(t * 1.1) * 0.025;
      hallState.craneHook.rotation.x = Math.cos(t * 0.9) * 0.018;
    }

    // Phản hồi đèn báo trên tủ SCADA
    if (isAlert) {
      const flash = Math.sin(t * 12) > 0 ? 1 : 0.12;
      ledRedMat.emissiveIntensity = 2.4 * flash;
      stackRed.emissiveIntensity = 2.6 * flash;
      ledAmberMat.emissiveIntensity = 0.7 * (1 - flash);
      stackAmber.emissiveIntensity = 0.7 * (1 - flash);
      ledGreenMat.emissiveIntensity = 0.12;
      stackGreen.emissiveIntensity = 0.12;
    } else if (isOperating) {
      const blinkA = Math.sin(t * 10) > 0 ? 1.9 : 0.45;
      const blinkG = Math.cos(t * 8.5) > 0 ? 2.1 : 0.55;
      ledGreenMat.emissiveIntensity = blinkG;
      stackGreen.emissiveIntensity = 1.6;
      ledAmberMat.emissiveIntensity = blinkA;
      stackAmber.emissiveIntensity = blinkA * 0.85;
      ledRedMat.emissiveIntensity = 0.1;
      stackRed.emissiveIntensity = 0.08;
    } else {
      ledGreenMat.emissiveIntensity = 1.45 + 0.2 * Math.sin(t * 2.5);
      stackGreen.emissiveIntensity = 1.35;
      ledAmberMat.emissiveIntensity = 0.2;
      stackAmber.emissiveIntensity = 0.15;
      ledRedMat.emissiveIntensity = 0.08;
      stackRed.emissiveIntensity = 0.08;
    }
  }

  return {
    group: root,
    syncLayout,
    update,
    getScadaInfo: () => ({
      pos: hallState.scadaPos,
      standPos: hallState.scadaStandPos,
      rotY: hallState.scadaRotY,
    }),
    getBounds: () => ({
      minX: hallState.cx - hallState.halfX + 1.2,
      maxX: hallState.cx + hallState.halfX - 1.2,
      minZ: hallState.cz - hallState.halfZ + 1.2,
      maxZ: hallState.cz + hallState.halfZ - 1.2,
    }),
  };
}

// ---------------------------------------------------------------------------
// Kỹ sư Môi trường 3D mượt mà (CapsuleGeometry + khớp rời) & AI State Machine
// ---------------------------------------------------------------------------
function createEngineerRig() {
  const root = new THREE.Group();
  const std = (color, rough = 0.65, metal = 0.05, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

  const skinMat = std('#dfa984', 0.72, 0.02);
  const helmetMat = std('#facc15', 0.24, 0.14, { envMapIntensity: 1.35 });
  const vestMat = std('#84ff2e', 0.48, 0.04, { emissive: '#359c00', emissiveIntensity: 0.36 });
  const stripeMat = std('#eef5fc', 0.22, 0.75, { emissive: '#e2e8f0', emissiveIntensity: 0.22 });
  const shirtMat = std('#28364a', 0.82, 0.02);
  const pantsMat = std('#1a3365', 0.84, 0.02);
  const bootMat = std('#141923', 0.78, 0.12);
  const darkMat = std('#111827', 0.42, 0.35);
  const glassVisorMat = new THREE.MeshPhysicalMaterial({
    color: '#38bdf8',
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.68,
    clearcoat: 1,
  });

  const add = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Gốc xương hông (tọa độ chân đứng trực tiếp trên mặt sàn y = 0, tổng chiều cao ~1.72m)
  const hips = new THREE.Group();
  hips.position.set(0, 0.87, 0);
  root.add(hips);

  // Chậu hông bo tròn
  const pelvis = add(new THREE.CapsuleGeometry(0.115, 0.11, 6, 12), pantsMat, 0, 0.02, 0, hips);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(0.82, 1, 0.84);
  // Thắt lưng bảo hộ
  add(new THREE.CylinderGeometry(0.148, 0.152, 0.048, 16), darkMat, 0, 0.08, 0, hips);

  // Chân trái (+X) & phải (-X) với khớp Hông & Đầu gối riêng biệt
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.098, -0.02, 0);
    hips.add(hip);

    // Đùi bo tròn
    add(new THREE.CapsuleGeometry(0.072, 0.28, 6, 12), pantsMat, 0, -0.2, 0, hip);

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    // Khớp gối + Ống chân bo tròn
    add(new THREE.SphereGeometry(0.064, 10, 8), pantsMat, 0, 0, 0.008, knee);
    add(new THREE.CapsuleGeometry(0.056, 0.27, 6, 12), pantsMat, 0, -0.195, 0, knee);

    // Ủng bảo hộ bo tròn mũi
    const foot = new THREE.Group();
    foot.position.set(0, -0.39, 0.032);
    knee.add(foot);
    const bootUpper = add(new THREE.CapsuleGeometry(0.056, 0.12, 6, 10), bootMat, 0, -0.006, 0.02, foot);
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(0.95, 1, 0.82);
    add(new THREE.BoxGeometry(0.11, 0.032, 0.24), darkMat, 0, -0.042, 0.022, foot);
    return { hip, knee };
  };

  const lLeg = makeLeg(1);
  const rLeg = makeLeg(-1);

  // Thân trên (Torso) gắn vào Hips để có thể cúi / ngả tự nhiên
  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  hips.add(torso);

  // Áo bảo hộ + Gile phản quang bo tròn
  const chest = add(new THREE.CapsuleGeometry(0.155, 0.26, 8, 16), shirtMat, 0, 0.24, 0, torso);
  chest.scale.set(1.12, 1, 0.72);
  const vest = add(new THREE.CapsuleGeometry(0.165, 0.23, 8, 16), vestMat, 0, 0.24, 0, torso);
  vest.scale.set(1.15, 0.98, 0.77);

  // Dải phản quang ngang & dọc quanh áo gile
  [0.14, 0.3].forEach((sy) => {
    const band = add(new THREE.CylinderGeometry(0.193, 0.193, 0.034, 18), stripeMat, 0, sy, 0, torso);
    band.scale.set(1.0, 1, 0.67);
  });
  [-0.095, 0.095].forEach((sx) => {
    add(new THREE.BoxGeometry(0.032, 0.33, 0.264), stripeMat, sx, 0.25, 0, torso);
  });

  // Cổ & Đầu (khớp Head riêng để gật đầu / quay nhìn)
  add(new THREE.CapsuleGeometry(0.042, 0.045, 5, 10), skinMat, 0, 0.495, 0, torso);
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);

  // Khuôn mặt bo tròn + mũi + tai
  const skull = add(new THREE.SphereGeometry(0.104, 18, 14), skinMat, 0, 0.065, 0.005, head);
  skull.scale.set(0.94, 1.06, 0.98);
  [-0.096, 0.096].forEach((ex) => add(new THREE.SphereGeometry(0.022, 8, 6), skinMat, ex, 0.06, -0.005, head));
  add(new THREE.SphereGeometry(0.016, 8, 6), skinMat, 0, 0.056, 0.103, head);

  // Kính bảo hộ trong suốt + gọng đen
  const visor = add(new THREE.BoxGeometry(0.155, 0.042, 0.024), glassVisorMat, 0, 0.082, 0.094, head);
  visor.castShadow = false;
  add(new THREE.BoxGeometry(0.166, 0.012, 0.03), darkMat, 0, 0.103, 0.094, head);

  // Mũ bảo hộ vàng bo mượt + lưỡi trai + sống mũ
  const dome = add(new THREE.SphereGeometry(0.122, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), helmetMat, 0, 0.092, -0.002, head);
  dome.scale.set(0.98, 1.05, 1.04);
  const brim = add(new THREE.CylinderGeometry(0.132, 0.138, 0.014, 22), helmetMat, 0, 0.094, 0.018, head);
  brim.scale.set(0.96, 1, 1.14);
  add(new THREE.CapsuleGeometry(0.016, 0.14, 4, 8), helmetMat, 0, 0.215, 0, head).rotation.x = Math.PI / 2;

  // Tay trái (+X) & Tay phải (-X) với khớp Vai & Khuỷu tay riêng biệt
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225, 0.415, 0);
    torso.add(shoulder);

    // Bờ vai + Cánh tay trên bo tròn
    add(new THREE.SphereGeometry(0.056, 10, 8), shirtMat, 0, 0, 0, shoulder);
    add(new THREE.CapsuleGeometry(0.046, 0.2, 6, 10), shirtMat, 0, -0.14, 0, shoulder);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    add(new THREE.SphereGeometry(0.043, 8, 8), shirtMat, 0, 0, 0, elbow);
    add(new THREE.CapsuleGeometry(0.039, 0.18, 6, 10), shirtMat, 0, -0.125, 0, elbow);
    // Bàn tay
    const hand = add(new THREE.CapsuleGeometry(0.032, 0.04, 5, 8), skinMat, 0, -0.255, 0, elbow);
    return { shoulder, elbow, hand };
  };

  const lArm = makeArm(1);
  const rArm = makeArm(-1);

  // Máy tính bảng SCADA gắn tự nhiên trên tay trái
  const tablet = new THREE.Group();
  tablet.position.set(-0.04, -0.25, 0.075);
  tablet.rotation.set(-0.68, -0.28, 0.15);
  lArm.elbow.add(tablet);

  add(new THREE.BoxGeometry(0.27, 0.185, 0.018), darkMat, 0, 0, 0, tablet);
  let tabletScreenMat;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 160;
    const c = cv.getContext('2d');
    c.fillStyle = '#04141c';
    c.fillRect(0, 0, 256, 160);
    c.strokeStyle = '#22d3ee';
    c.lineWidth = 2.5;
    c.beginPath();
    for (let x = 0; x < 256; x += 8) {
      const y = 104 + Math.sin(x / 18) * 20 + Math.sin(x / 7) * 6;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = '#34d399';
    c.font = 'bold 20px monospace';
    c.fillText('SCADA LIVE', 12, 28);
    c.fillStyle = '#fbbf24';
    c.font = 'bold 14px monospace';
    c.fillText('pH 7.2   DO 2.3', 12, 54);
    c.fillStyle = '#38bdf8';
    c.fillText('FLOW OK • AUTO', 12, 74);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tabletScreenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  } else {
    tabletScreenMat = new THREE.MeshBasicMaterial({ color: '#0a3a48' });
  }
  const tScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.155), tabletScreenMat);
  tScreen.position.z = 0.0105;
  tablet.add(tScreen);

  // Bong bóng cảnh báo "⚠️ SỰ CỐ!" trên đầu kỹ sư (chỉ hiện khi panic_alert)
  let alertBubble = null;
  const bubbleTex = createAlertBubbleTexture();
  if (bubbleTex) {
    const bubbleMat = new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthWrite: false });
    alertBubble = new THREE.Sprite(bubbleMat);
    alertBubble.scale.set(1.08, 0.38, 1);
    alertBubble.position.set(0, 2.18, 0);
    alertBubble.visible = false;
    root.add(alertBubble);
  }

  return {
    root,
    joints: { hips, torso, head, lLeg, rLeg, lArm, rArm, tablet },
    alertBubble,
  };
}

// ---------------------------------------------------------------------------
// AI State Machine điều khiển Kỹ sư: patrol / inspect / operate_panel / panic_alert
// ---------------------------------------------------------------------------
function createEngineerAI(rig) {
  const ai = {
    state: 'patrol', // 'patrol' | 'inspect' | 'operate_panel' | 'panic_alert'
    timer: 0,
    duration: 5.0,
    walkPhase: 0,
    heading: 0.4,
    targetX: 0,
    targetZ: 2.6,
    waypointIdx: 0,
    nextActionAfterWalk: 'inspect',
    panicRetreatPos: null,
    wasAlert: false,
    initialized: false,
  };

  function getSafeWaypoints(extent, scadaInfo) {
    const cx = (extent.minX + extent.maxX) / 2;
    const frontZ = Math.max(extent.maxZ + 1.18, 1.65);
    const leftX = extent.minX - 1.15;
    const rightX = extent.maxX + 0.55;
    const sideZ = (extent.minZ + extent.maxZ) * 0.5 + 0.25;
    return [
      { x: cx - 0.35, z: frontZ, action: 'inspect' },
      { x: leftX, z: frontZ, action: 'patrol' },
      { x: leftX, z: sideZ, action: 'patrol' },
      { x: leftX, z: frontZ, action: 'patrol' },
      { x: cx + 0.45, z: frontZ, action: 'inspect' },
      { x: scadaInfo.standPos.x, z: scadaInfo.standPos.z, action: 'operate_panel' },
      { x: Math.min(rightX, scadaInfo.standPos.x - 0.55), z: frontZ + 0.2, action: 'patrol' },
    ];
  }

  function keepOutsideTank(pos, extent, hallBounds) {
    const pad = 0.78;
    const inX = pos.x > extent.minX - pad && pos.x < extent.maxX + pad;
    const inZ = pos.z > extent.minZ - pad && pos.z < extent.maxZ + pad;
    if (inX && inZ) {
      // Đẩy ra hành lang phía trước gần nhất
      const dFront = Math.abs(pos.z - (extent.maxZ + pad));
      const dLeft = Math.abs(pos.x - (extent.minX - pad));
      const dRight = Math.abs(pos.x - (extent.maxX + pad));
      if (dFront <= dLeft && dFront <= dRight) pos.z = extent.maxZ + pad + 0.25;
      else if (dLeft <= dRight) pos.x = extent.minX - pad - 0.25;
      else pos.x = extent.maxX + pad + 0.25;
    }
    if (hallBounds) {
      pos.x = clamp(pos.x, hallBounds.minX, hallBounds.maxX);
      pos.z = clamp(pos.z, hallBounds.minZ, hallBounds.maxZ);
    }
  }

  function resetForTank(extent, scadaInfo) {
    const startX = extent.minX - 1.1;
    const startZ = Math.max(extent.maxZ + 1.15, 1.65);
    rig.root.position.set(startX, 0, startZ);
    ai.heading = Math.atan2(0 - startX, extent.maxZ - startZ);
    rig.root.rotation.y = ai.heading;
    ai.state = 'patrol';
    ai.timer = 0;
    ai.waypointIdx = 0;
    const wps = getSafeWaypoints(extent, scadaInfo);
    ai.targetX = wps[0].x;
    ai.targetZ = wps[0].z;
    ai.nextActionAfterWalk = wps[0].action;
    ai.panicRetreatPos = null;
    ai.wasAlert = false;
    ai.initialized = true;
  }

  function update(dt, t, ve, extent, scadaInfo, hallBounds) {
    if (!ai.initialized) resetForTank(extent, scadaInfo);

    const pos = rig.root.position;
    const J = rig.joints;
    const tankCx = (extent.minX + extent.maxX) / 2;
    const tankCz = (extent.minZ + extent.maxZ) / 2;
    const isAlert = !!ve.isOverflowing || num(ve.clogRisk, 0) > 0.8 || !!ve.equipmentBroken;

    // Đảm bảo kỹ sư không bao giờ bị lọt vào thành bể khi người dùng kéo thanh trượt tăng kích thước bể
    keepOutsideTank(pos, extent, hallBounds);

    // 1) Ưu tiên cao nhất: Phản ứng sự cố (panic_alert)
    if (isAlert) {
      if (!ai.wasAlert) {
        ai.state = 'panic_alert';
        ai.timer = 0;
        // Lùi lại 1 bước (0.85m) khỏi tâm bể
        let dx = pos.x - tankCx;
        let dz = pos.z - tankCz;
        const d = Math.hypot(dx, dz) || 1;
        dx /= d;
        dz /= d;
        const rx = clamp(pos.x + dx * 0.85, hallBounds.minX, hallBounds.maxX);
        const rz = clamp(Math.max(pos.z + dz * 0.85, extent.maxZ + 1.45), hallBounds.minZ, hallBounds.maxZ);
        ai.panicRetreatPos = { x: rx, z: rz };
      }
      ai.wasAlert = true;
    } else if (ai.wasAlert) {
      // Hết sự cố -> quay lại tuần tra bình thường
      ai.wasAlert = false;
      ai.state = 'patrol';
      ai.timer = 0;
      ai.panicRetreatPos = null;
      const wps = getSafeWaypoints(extent, scadaInfo);
      const wp = wps[ai.waypointIdx % wps.length];
      ai.targetX = wp.x;
      ai.targetZ = wp.z;
      ai.nextActionAfterWalk = wp.action;
    }

    ai.timer += dt;
    let isOperatingPanel = false;
    let movingSpeed = 0;

    // 2) Cập nhật vị trí & hướng theo trạng thái AI
    if (ai.state === 'panic_alert') {
      // Quay mặt thẳng về phía bể
      const faceTank = Math.atan2(tankCx - pos.x, tankCz - pos.z);
      ai.heading = lerpAngle(ai.heading, faceTank, 1 - Math.exp(-10 * dt));
      // Lùi nhanh 1 bước
      if (ai.panicRetreatPos) {
        const dx = ai.panicRetreatPos.x - pos.x;
        const dz = ai.panicRetreatPos.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const step = Math.min(dist, 2.2 * dt);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          movingSpeed = 1.6;
        }
      }
    } else if (ai.state === 'patrol') {
      const dx = ai.targetX - pos.x;
      const dz = ai.targetZ - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.14) {
        const speed = 1.18;
        const step = Math.min(dist, speed * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        const moveAngle = Math.atan2(dx, dz);
        ai.heading = lerpAngle(ai.heading, moveAngle, 1 - Math.exp(-7 * dt));
        movingSpeed = speed;
      } else {
        // Đã tới điểm đến -> chuyển trạng thái tương ứng
        if (ai.nextActionAfterWalk === 'inspect') {
          ai.state = 'inspect';
          ai.timer = 0;
          ai.duration = 4.8;
        } else if (ai.nextActionAfterWalk === 'operate_panel') {
          ai.state = 'operate_panel';
          ai.timer = 0;
          ai.duration = 4.6;
        } else {
          // Chọn điểm tuần tra tiếp theo
          const wps = getSafeWaypoints(extent, scadaInfo);
          ai.waypointIdx = (ai.waypointIdx + 1) % wps.length;
          const wp = wps[ai.waypointIdx];
          ai.targetX = wp.x;
          ai.targetZ = wp.z;
          ai.nextActionAfterWalk = wp.action;
        }
      }
    } else if (ai.state === 'inspect') {
      // Đứng trước kính cắt, xoay người nhìn vào bể
      const faceGlass = Math.atan2(tankCx - pos.x, extent.maxZ - 0.5 - pos.z);
      ai.heading = lerpAngle(ai.heading, faceGlass, 1 - Math.exp(-6 * dt));
      if (ai.timer >= ai.duration) {
        const wps = getSafeWaypoints(extent, scadaInfo);
        ai.waypointIdx = (ai.waypointIdx + 1) % wps.length;
        const wp = wps[ai.waypointIdx];
        ai.targetX = wp.x;
        ai.targetZ = wp.z;
        ai.nextActionAfterWalk = wp.action;
        ai.state = 'patrol';
        ai.timer = 0;
      }
    } else if (ai.state === 'operate_panel') {
      isOperatingPanel = true;
      // Giữ vị trí bám sát tủ SCADA nếu bể thay đổi kích thước
      const sPos = scadaInfo.standPos;
      pos.x = lerp(pos.x, sPos.x, 1 - Math.exp(-4 * dt));
      pos.z = lerp(pos.z, sPos.z, 1 - Math.exp(-4 * dt));
      const facePanel = Math.atan2(scadaInfo.pos.x - pos.x, scadaInfo.pos.z - pos.z);
      ai.heading = lerpAngle(ai.heading, facePanel, 1 - Math.exp(-7 * dt));
      if (ai.timer >= ai.duration) {
        const wps = getSafeWaypoints(extent, scadaInfo);
        ai.waypointIdx = (ai.waypointIdx + 1) % wps.length;
        const wp = wps[ai.waypointIdx];
        ai.targetX = wp.x;
        ai.targetZ = wp.z;
        ai.nextActionAfterWalk = wp.action;
        ai.state = 'patrol';
        ai.timer = 0;
      }
    }

    rig.root.rotation.y = ai.heading;

    // 3) Diễn hoạt khớp cơ thể mượt mà (lerp góc khớp tránh giật khi đổi trạng thái)
    const smooth = 1 - Math.exp(-10 * dt);
    const pose = {
      hipsY: 0.87,
      torsoX: 0,
      torsoY: 0,
      headX: 0,
      headY: 0,
      lHipX: 0,
      rHipX: 0,
      lKneeX: 0,
      rKneeX: 0,
      lShX: -0.35,
      lShZ: 0.08,
      lElX: -0.85,
      rShX: 0,
      rShZ: -0.08,
      rElX: -0.18,
    };

    if (movingSpeed > 0.05) {
      ai.walkPhase += dt * (ai.state === 'panic_alert' ? 11.5 : 6.8);
      const s = Math.sin(ai.walkPhase);
      const c = Math.cos(ai.walkPhase);
      const stride = ai.state === 'panic_alert' ? 0.34 : 0.46;
      pose.hipsY = 0.87 + Math.abs(s) * 0.032;
      pose.lHipX = -s * stride;
      pose.rHipX = s * stride;
      // Đầu gối chỉ gập về sau (> 0) trong pha nhấc chân
      pose.lKneeX = Math.max(0, c * 0.62);
      pose.rKneeX = Math.max(0, -c * 0.62);
      pose.torsoY = s * 0.06;
      pose.torsoX = 0.05;
      if (ai.state === 'patrol') {
        // Tay trái cầm tablet sát hông, tay phải đánh tự nhiên theo nhịp bước
        pose.lShX = -0.32 + s * 0.12;
        pose.lShZ = 0.1;
        pose.lElX = -0.85;
        pose.rShX = -s * 0.42;
        pose.rShZ = -0.09;
        pose.rElX = -0.22 - Math.max(0, -s) * 0.25;
        pose.headY = Math.sin(t * 0.9) * 0.16;
      }
    }

    if (ai.state === 'inspect') {
      // Đứng quan sát mặt cắt bể, giơ tablet lên soi & gõ số liệu, gật đầu nhẹ
      pose.hipsY = 0.87 + Math.sin(t * 2.1) * 0.008;
      pose.torsoX = 0.08;
      pose.headX = 0.12 + Math.sin(t * 2.5) * 0.11;
      pose.headY = Math.sin(t * 1.15) * 0.22;
      // Tay trái nâng tablet trước ngực
      pose.lShX = -0.78;
      pose.lShZ = 0.04;
      pose.lElX = -1.18;
      // Tay phải đưa qua gõ/vuốt màn hình tablet
      const tap = Math.sin(t * 6.0) * 0.12;
      pose.rShX = -0.72 + tap * 0.5;
      pose.rShZ = 0.26;
      pose.rElX = -1.25 + tap;
    } else if (ai.state === 'operate_panel') {
      // Đứng trước tủ điện SCADA, tay phải vươn tới bấm nút điều khiển
      pose.hipsY = 0.87 + Math.sin(t * 2.4) * 0.006;
      pose.torsoX = 0.06;
      pose.torsoY = -0.1;
      pose.headX = -0.04 + Math.sin(t * 2.2) * 0.05;
      pose.headY = 0.05 * Math.sin(t * 1.8);
      // Tay trái giữ tablet hơi hạ thấp
      pose.lShX = -0.45;
      pose.lShZ = 0.14;
      pose.lElX = -0.95;
      // Tay phải giơ cao bấm nút trên tủ điện
      const press = Math.sin(t * 7.2);
      pose.rShX = -1.28 + press * 0.09;
      pose.rShZ = -0.06 + Math.sin(t * 1.9) * 0.12;
      pose.rElX = -0.35 - Math.max(0, press) * 0.22;
    } else if (ai.state === 'panic_alert') {
      // Giơ 2 tay cao vẫy cảnh báo khẩn cấp + ngả người nhẹ + nhìn nhanh về phía bể
      const wave = Math.sin(t * 10.5);
      pose.hipsY = 0.86 + Math.abs(wave) * 0.024;
      pose.torsoX = -0.09;
      pose.headX = -0.06;
      pose.headY = Math.sin(t * 6.5) * 0.28;
      // 2 tay giơ cao qua vai vẫy gọi khẩn cấp
      pose.lShX = -2.35 + wave * 0.18;
      pose.lShZ = 0.42 + wave * 0.28;
      pose.lElX = -0.48 - Math.abs(wave) * 0.25;
      pose.rShX = -2.35 - wave * 0.18;
      pose.rShZ = -0.42 + wave * 0.28;
      pose.rElX = -0.48 - Math.abs(wave) * 0.25;
    }

    J.hips.position.y = lerp(J.hips.position.y, pose.hipsY, smooth);
    J.torso.rotation.x = lerp(J.torso.rotation.x, pose.torsoX, smooth);
    J.torso.rotation.y = lerp(J.torso.rotation.y, pose.torsoY, smooth);
    J.head.rotation.x = lerp(J.head.rotation.x, pose.headX, smooth);
    J.head.rotation.y = lerp(J.head.rotation.y, pose.headY, smooth);

    J.lLeg.hip.rotation.x = lerp(J.lLeg.hip.rotation.x, pose.lHipX, smooth);
    J.rLeg.hip.rotation.x = lerp(J.rLeg.hip.rotation.x, pose.rHipX, smooth);
    J.lLeg.knee.rotation.x = lerp(J.lLeg.knee.rotation.x, pose.lKneeX, smooth);
    J.rLeg.knee.rotation.x = lerp(J.rLeg.knee.rotation.x, pose.rKneeX, smooth);

    J.lArm.shoulder.rotation.x = lerp(J.lArm.shoulder.rotation.x, pose.lShX, smooth);
    J.lArm.shoulder.rotation.z = lerp(J.lArm.shoulder.rotation.z, pose.lShZ, smooth);
    J.lArm.elbow.rotation.x = lerp(J.lArm.elbow.rotation.x, pose.lElX, smooth);

    J.rArm.shoulder.rotation.x = lerp(J.rArm.shoulder.rotation.x, pose.rShX, smooth);
    J.rArm.shoulder.rotation.z = lerp(J.rArm.shoulder.rotation.z, pose.rShZ, smooth);
    J.rArm.elbow.rotation.x = lerp(J.rArm.elbow.rotation.x, pose.rElX, smooth);

    // Hiển thị bong bóng "⚠️ SỰ CỐ!" trên đầu kỹ sư khi panic_alert
    if (rig.alertBubble) {
      const show = ai.state === 'panic_alert';
      rig.alertBubble.visible = show;
      if (show) {
        const pulse = 1 + 0.1 * Math.sin(t * 9.5);
        rig.alertBubble.scale.set(1.08 * pulse, 0.38 * pulse, 1);
        rig.alertBubble.position.y = 2.18 + Math.sin(t * 7.5) * 0.05;
      }
    }

    return { state: ai.state, isAlert, isOperatingPanel };
  }

  return { update, resetForTank };
}

// ---------------------------------------------------------------------------
// Hệ thống hiệu ứng tràn bể / bọt / váng dầu / khí độc (dùng chung)
// ---------------------------------------------------------------------------
function createFx() {
  const group = new THREE.Group();
  const rnd = mulberry32(1234);
  const S = { ov: 0, foamColor: new THREE.Color('#f4f7fa'), spillColor: new THREE.Color('#a8dcf2') };

  const sheetMat = new THREE.MeshPhysicalMaterial({ color: '#a8dcf2', transparent: true, opacity: 0.6, roughness: 0.08, clearcoat: 1, depthWrite: false });
  const N = 28;
  const streaks = Array.from({ length: N }, () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sheetMat);
    m.userData = { o: rnd(), w: 0.4 + rnd() * 0.5 };
    m.visible = false;
    group.add(m);
    return m;
  });
  const lip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 0.16), sheetMat);
  lip.visible = false;
  group.add(lip);
  const dropGeo = new THREE.SphereGeometry(0.025, 6, 5);
  const ND = 90;
  const drops = new THREE.InstancedMesh(dropGeo, sheetMat, ND);
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(drops);
  const dropMeta = Array.from({ length: ND }, () => ({ o: rnd(), x: rnd(), s: 0.6 + rnd() * 0.8, sp: 0.8 + rnd() * 0.6 }));
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhysicalMaterial({ color: '#8fd0ec', transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1, depthWrite: false }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = 0.014;
  puddle.visible = false;
  group.add(puddle);

  // đèn hiệu cảnh báo đỏ nhấp nháy
  const beacon = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#3b4656', metalness: 0.7, roughness: 0.5 }));
  post.position.y = 0.25;
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ff2020', emissive: '#ff1010', emissiveIntensity: 0, roughness: 0.3 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), lampMat);
  lamp.position.y = 0.58;
  const coneGeo = new THREE.ConeGeometry(0.6, 1.4, 20, 1, true);
  coneGeo.rotateZ(-Math.PI / 2);
  coneGeo.translate(0.7, 0, 0);
  const rayMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const ray = new THREE.Mesh(coneGeo, rayMat);
  ray.position.y = 0.58;
  const light = new THREE.PointLight('#ff2a2a', 0, 12, 2);
  light.position.y = 0.7;
  beacon.add(post, lamp, ray, light);
  beacon.visible = false;
  group.add(beacon);

  // bọt nổi
  const NF = 170;
  const foamMat = new THREE.MeshStandardMaterial({ color: '#f4f7fa', roughness: 0.95, transparent: true, opacity: 0.92 });
  const foam = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), foamMat, NF);
  foam.frustumCulled = false;
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(foam);
  const foamMeta = Array.from({ length: NF }, () => ({ x: rnd(), z: rnd(), s: 0.6 + rnd() * 1.4, o: rnd() * 6.28, sp: 0.01 + rnd() * 0.03 }));

  // váng dầu loang trôi
  const oilMat = new THREE.MeshPhysicalMaterial({ color: '#b07a1d', transparent: true, opacity: 0.82, roughness: 0.15, clearcoat: 1, iridescence: 1, depthWrite: false });
  const oils = Array.from({ length: 7 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28), oilMat);
    m.rotation.x = -Math.PI / 2;
    m.userData = { x: rnd(), z: rnd(), s: 0.3 + rnd() * 0.9, e: 0.5 + rnd() * 0.8, sp: 0.01 + rnd() * 0.02, o: i * 1.7 };
    m.visible = false;
    group.add(m);
    return m;
  });

  // khí độc bốc nhẹ
  const NG = 70;
  const gasPos = new Float32Array(NG * 3);
  const gasGeo = new THREE.BufferGeometry();
  gasGeo.setAttribute('position', new THREE.BufferAttribute(gasPos, 3));
  let gasTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
    gasTex = new THREE.CanvasTexture(cv);
  }
  const gasMat = new THREE.PointsMaterial({ color: '#9bd36a', size: 0.55, map: gasTex, transparent: true, opacity: 0.32, depthWrite: false, sizeAttenuation: true });
  const gas = new THREE.Points(gasGeo, gasMat);
  gas.frustumCulled = false;
  gas.visible = false;
  group.add(gas);
  const gasMeta = Array.from({ length: NG }, () => ({ x: rnd(), z: rnd(), o: rnd(), sp: 0.12 + rnd() * 0.15 }));

  const dm = new THREE.Object3D();

  function update(dt, t, ve, layout) {
    const ext = layout.extent, fr = layout.front, w = layout.water;
    const over = !!ve.isOverflowing;
    S.ov += ((over ? 1 : 0) - S.ov) * (1 - Math.exp(-(over ? 2.5 : 1.2) * dt));
    const ov = S.ov;
    const inten = clamp(num(ve.overflowIntensity, 0.6), 0.2, 1) * ov;

    // ---- tràn bể
    const showSpill = ov > 0.02;
    if (showSpill) {
      S.spillColor.set(ve.waterColorHex || '#38bdf8').lerp(new THREE.Color('#b8e6ff'), 0.25);
      sheetMat.color.lerp(S.spillColor, 1 - Math.exp(-5 * dt));
      puddle.material.color.copy(sheetMat.color);
    }
    const W = fr.x1 - fr.x0;
    streaks.forEach((m, i) => {
      m.visible = showSpill;
      if (!showSpill) return;
      const u = m.userData;
      const h = fr.topY * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7 + u.o * 6))) * (0.4 + 0.6 * inten) * ov;
      const sw = (W / N) * u.w;
      m.scale.set(Math.max(0.03, sw), Math.max(0.02, h), 0.035);
      m.position.set(fr.x0 + ((i + 0.5) / N) * W, fr.topY - h / 2, fr.z + 0.025);
    });
    lip.visible = showSpill;
    lip.scale.set(W, 1, 1);
    lip.position.set((fr.x0 + fr.x1) / 2, fr.topY + 0.01, fr.z - 0.06);
    sheetMat.opacity = 0.5 + 0.1 * Math.sin(t * 9);
    drops.visible = showSpill;
    if (showSpill) {
      for (let i = 0; i < ND; i++) {
        const d = dropMeta[i];
        const p = frac(t * d.sp + d.o);
        const vis = i < ND * (0.3 + 0.7 * inten);
        dm.position.set(fr.x0 + d.x * W, fr.topY - p * p * fr.topY, fr.z + 0.07 + p * 0.3);
        dm.scale.setScalar(vis ? d.s : 0.0001);
        dm.updateMatrix();
        drops.setMatrixAt(i, dm.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    puddle.visible = ov > 0.03;
    if (puddle.visible) {
      const sx = ((fr.x1 - fr.x0) / 2 + 0.4 + 0.9 * inten) * ov;
      const sz = (0.5 + 1.5 * inten) * ov;
      puddle.scale.set(Math.max(0.05, sx), Math.max(0.05, sz), 1);
      puddle.position.set((fr.x0 + fr.x1) / 2, 0.014, fr.z + sz * 0.5);
      puddle.material.opacity = 0.35 + 0.2 * ov;
    }
    beacon.visible = ov > 0.03;
    if (beacon.visible) {
      beacon.position.set((fr.x0 + fr.x1) / 2, fr.topY + 0.02, w.z0 - 0.12);
      const pulse = Math.sin(t * 8) > 0 ? 1 : 0.1;
      lampMat.emissiveIntensity = 2.2 * pulse * ov;
      light.intensity = 7 * pulse * ov;
      ray.rotation.y = t * 4;
      rayMat.opacity = 0.2 * pulse * ov;
    }

    // ---- bọt / váng dầu / khí độc
    const fi = num(ve.foamIntensity, 0);
    const state = ve.waterQualityState || 'normal';
    const showFoam = !layout.noFoam && fi > 0.2;
    foam.visible = showFoam;
    if (showFoam) {
      const nVis = Math.floor(NF * clamp((fi - 0.2) / 0.7 + 0.15, 0.1, 1));
      const col = state === 'bulking_brown_foam' ? '#b49b72' : state === 'septic_black_dead' ? '#8d8f86' : '#f4f7fa';
      S.foamColor.set(col);
      foamMat.color.lerp(S.foamColor, 1 - Math.exp(-4 * dt));
      const wx = w.x1 - w.x0 - 0.15, wz = w.z1 - w.z0 - 0.15;
      for (let i = 0; i < NF; i++) {
        const f = foamMeta[i];
        if (i >= nVis) {
          dm.position.set(0, -100, 0);
          dm.scale.setScalar(0.0001);
        } else {
          const x = w.x0 + 0.08 + frac(f.x + t * f.sp) * wx;
          const z = w.z0 + 0.08 + f.z * wz;
          dm.position.set(x, w.y + 0.015 + Math.sin(t * 1.6 + f.o) * 0.01, z);
          const sc = f.s * (0.7 + fi * 0.9);
          dm.scale.set(sc, sc * 0.55, sc);
        }
        dm.updateMatrix();
        foam.setMatrixAt(i, dm.matrix);
      }
      foam.instanceMatrix.needsUpdate = true;
    }
    const showOil = state === 'oily_slick';
    oils.forEach((m) => {
      m.visible = showOil;
      if (!showOil) return;
      const u = m.userData;
      const x = w.x0 + 0.3 + frac(u.x + t * u.sp) * Math.max(0.1, w.x1 - w.x0 - 0.6);
      const z = w.z0 + 0.3 + u.z * Math.max(0.1, w.z1 - w.z0 - 0.6);
      const k = Math.min(1, (w.x1 - w.x0) / 4);
      m.position.set(x, w.y + 0.012, z);
      m.scale.set(u.s * k * (1 + 0.15 * Math.sin(t + u.o)), u.s * k * u.e * (1 + 0.15 * Math.cos(t * 0.8 + u.o)), 1);
      m.rotation.z = u.o + t * 0.05;
    });
    const showGas = state === 'septic_black_dead';
    gas.visible = showGas;
    if (showGas) {
      for (let i = 0; i < NG; i++) {
        const g = gasMeta[i];
        const p = frac(t * g.sp + g.o);
        gasPos[i * 3] = w.x0 + g.x * (w.x1 - w.x0) + Math.sin(t * 0.6 + g.o * 9) * 0.25;
        gasPos[i * 3 + 1] = w.y + p * 2.0;
        gasPos[i * 3 + 2] = w.z0 + g.z * (w.z1 - w.z0) + Math.cos(t * 0.5 + g.o * 7) * 0.25;
      }
      gasGeo.attributes.position.needsUpdate = true;
      gasMat.opacity = 0.26 + 0.1 * Math.sin(t);
    }
    void ext;
  }
  return { group, update };
}

// ---------------------------------------------------------------------------
// Component chính
// ---------------------------------------------------------------------------
const VIEW_BUTTONS = [
  { id: '3q', label: 'Toàn cảnh 3/4', icon: Box },
  { id: 'detail', label: 'Soi chi tiết', icon: Search },
  { id: 'section', label: 'Mặt cắt', icon: Scissors },
];

export default function TankScene3D({ moduleType, params, visualEffects, metrics, className = '', children }) {
  const mountRef = useRef(null);
  const live = useRef({});
  const propsRef = useRef({});
  const [activeView, setActiveView] = useState('3q');
  const [showFlowPath, setShowFlowPath] = useState(true);
  const [glError, setGlError] = useState(null);
  propsRef.current = { moduleType, params, visualEffects, metrics, showFlowPath };

  // ---- khởi tạo nhà xưởng công nghiệp & studio WebGL một lần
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

    // Bật tối đa anisotropy phần cứng hỗ trợ cho mọi texture bê tông/kim loại/sàn epoxy
    const maxAniso = renderer.capabilities.getMaxAnisotropy?.() || 4;
    setMaxAnisotropy(maxAniso);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#131e2e');
    scene.fog = new THREE.FogExp2('#131e2e', 0.0085);

    // Môi trường phản chiếu PBR (PMREMGenerator + RoomEnvironment) giúp Inox, mặt nước & sàn Epoxy phản chiếu sắc nét
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.032);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.05;
    roomEnv.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    camera.position.set(8, 6, 10);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.025; // không chui xuống dưới sàn xưởng
    controls.minDistance = 1.2;
    controls.maxDistance = 95;
    controls.screenSpacePanning = false;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // Nhà xưởng công nghiệp khung thép mở + Tủ SCADA + Cầu trục + Đạo cụ
    const hall = createIndustrialHall(isMobile);
    scene.add(hall.group);

    // Ánh sáng kiến trúc công nghiệp tương phản cao: ánh sáng chính ấm từ cửa mái + trời xanh dịu + rim tách khối
    const sun = new THREE.DirectionalLight('#fff3df', 3.0);
    sun.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.radius = 2.6;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.025;
    scene.add(sun, sun.target);

    const hemi = new THREE.HemisphereLight('#bfe0ff', '#263445', 0.92);
    scene.add(hemi);

    const rim = new THREE.DirectionalLight('#84d6ff', 1.15);
    rim.position.set(-10, 8, -12);
    scene.add(rim);

    // Kỹ sư Môi trường 3D thế hệ mới + AI State Machine
    const engineerRig = createEngineerRig();
    scene.add(engineerRig.root);
    const engineerAI = createEngineerAI(engineerRig);

    const fx = createFx();
    scene.add(fx.group);

    const st = live.current;
    Object.assign(st, {
      renderer, scene, camera, controls, sun, rim, hall, engineerRig, engineerAI, fx,
      model: null, tween: null, elapsed: 0,
      fit: { cx: 0, cz: 0, sx: 4, sy: 3, sz: 3, radius: 4, focus: [0, 1, 0] }, frame: 0, errLogged: false,
    });
    controls.addEventListener('start', () => {
      st.tween = null;
    });

    const resize = () => {
      const w = Math.max(10, mount.clientWidth), h = Math.max(10, mount.clientHeight);
      const mob = typeof window !== 'undefined' && window.innerWidth < 768;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mob ? 1.5 : 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const clock = new THREE.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      st.elapsed += dt;
      const P = propsRef.current;
      const ve = P.visualEffects || {};
      if (st.model) {
        try {
          st.model.update(dt, st.elapsed, P.params || {}, ve, P.metrics || {}, { showFlowPath: P.showFlowPath !== false });
          const L = st.model.layout;
          fx.update(dt, st.elapsed, ve, L);

          // Cập nhật AI Kỹ sư (đi tuần tra / soi bể / bấm tủ SCADA / cảnh báo sự cố)
          const engStatus = engineerAI.update(dt, st.elapsed, ve, L.extent, hall.getScadaInfo(), hall.getBounds());
          // Cập nhật cầu trục & đèn tủ SCADA phản hồi theo kỹ sư và trạng thái sự cố
          hall.update(st.elapsed, {
            isAlert: engStatus.isAlert,
            isOperating: engStatus.isOperatingPanel,
          });

          st.frame++;
          if (st.frame % 30 === 0) syncFit(false);
        } catch (e) {
          if (!st.errLogged) {
            st.errLogged = true;
            // eslint-disable-next-line no-console
            console.error('[TankScene3D] lỗi cập nhật mô hình', e);
          }
        }
      }
      if (st.tween) {
        const tw = st.tween;
        tw.t = Math.min(1, tw.t + dt / tw.dur);
        const e = tw.t < 0.5 ? 2 * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 2) / 2;
        camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
        controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
        if (tw.t >= 1) st.tween = null;
      }
      if (controls.target.y < 0.05) controls.target.y = 0.05;
      controls.update();
      renderer.render(scene, camera);
    };

    // đo khung mô hình → camera + bóng đổ + kích thước nhà xưởng & vạch an toàn
    function syncFit(refit) {
      if (!st.model) return;
      const ex = st.model.layout.extent;
      const sx = ex.maxX - ex.minX + 2.6, sz = ex.maxZ - ex.minZ, sy = ex.maxY;
      const radius = Math.hypot(sx, sy, sz) / 2;
      const f = st.fit;
      const changed = Math.abs(radius - f.radius) > f.radius * 0.06;
      Object.assign(f, { cx: (ex.minX + ex.maxX) / 2, cz: (ex.minZ + ex.maxZ) / 2, sx, sy, sz, radius, focus: st.model.layout.focus || [0, 1, 0] });
      hall.syncLayout(ex);
      if (refit || changed) {
        const sc = sun.shadow.camera;
        const R = radius + 6.5;
        sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 0.5; sc.far = R * 6.5;
        sc.updateProjectionMatrix();
        sun.position.set(f.cx + R * 0.82, R * 1.45, f.cz + R * 0.92);
        sun.target.position.set(f.cx, 0, f.cz);
        rim.position.set(f.cx - R * 0.95, R * 0.85, f.cz - R * 0.95);
        sun.shadow.needsUpdate = true;
      }
    }
    st.syncFit = syncFit;

    st.goView = (id, immediate = false) => {
      const f = st.fit;
      const vf = (camera.fov * Math.PI) / 180;
      const tanV = Math.tan(vf / 2), tanH = tanV * camera.aspect;
      const distW = (f.sx / 2) * 1.12 / tanH + f.sz / 2;
      const distH = (f.sy / 2) * 1.25 / tanV + f.sz / 2;
      const base = Math.max(distW, distH, 3.2);
      let dir, dist, target;
      if (id === 'detail') {
        dir = new THREE.Vector3(0.55, 0.36, 1).normalize();
        dist = base * 0.64;
        target = new THREE.Vector3(f.focus[0], f.focus[1], f.focus[2]);
      } else if (id === 'section') {
        dir = new THREE.Vector3(0, 0.06, 1).normalize();
        dist = base * 1.04;
        target = new THREE.Vector3(f.cx, f.sy * 0.42, f.cz);
      } else {
        dir = new THREE.Vector3(0.7, 0.48, 1).normalize();
        dist = base * 1.24;
        target = new THREE.Vector3(f.cx, f.sy * 0.36, f.cz);
      }
      const toPos = target.clone().add(dir.multiplyScalar(dist));
      if (immediate) {
        camera.position.copy(toPos);
        controls.target.copy(target);
        st.tween = null;
      } else {
        st.tween = { t: 0, dur: 0.9, fromPos: camera.position.clone(), toPos, fromTarget: controls.target.clone(), toTarget: target };
      }
    };

    raf = requestAnimationFrame(loop);
    st.ready = true;
    // nếu module đã có thì mount ngay
    st.mountModel?.(propsRef.current.moduleType);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      if (st.model) {
        scene.remove(st.model.group);
        disposeObject3D(st.model.group);
        st.model = null;
      }
      disposeObject3D(hall.group);
      disposeObject3D(engineerRig.root);
      disposeObject3D(fx.group);
      sun.shadow.map?.dispose();
      envRT.dispose();
      scene.environment = null;
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      live.current = {};
    };
  }, []);

  // ---- đổi công trình: dọn sạch mô hình cũ (chống rò rỉ GPU) rồi dựng mô hình mới
  useEffect(() => {
    const st = live.current;
    st.mountModel = (type) => {
      if (!st.scene) return;
      if (st.model) {
        st.scene.remove(st.model.group);
        disposeObject3D(st.model.group);
        st.model = null;
      }
      try {
        const m = createTankModel(type);
        st.scene.add(m.group);
        st.model = m;
        st.errLogged = false;
        const P = propsRef.current;
        m.update(0.016, st.elapsed, P.params || {}, P.visualEffects || {}, P.metrics || {}, { showFlowPath: P.showFlowPath !== false });
        applyMaxAnisotropy(m.group);
        st.syncFit(true);
        st.engineerAI.resetForTank(m.layout.extent, st.hall.getScadaInfo());
        st.goView('3q', true);
        setActiveView('3q');
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('[TankScene3D] không dựng được mô hình', type, e);
      }
    };
    if (st.ready) st.mountModel(moduleType);
  }, [moduleType]);

  return (
    <div className={`relative w-full h-full min-h-[280px] overflow-hidden rounded-xl touch-canvas ${className}`}>
      <div ref={mountRef} className="absolute inset-0 touch-canvas" />
      {glError && (
        <div className="absolute inset-0 flex items-center justify-center text-rose-300 text-sm bg-slate-950/80">{glError}</div>
      )}
      <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => setShowFlowPath((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-[11px] font-semibold border backdrop-blur transition-all cursor-pointer ${
            showFlowPath
              ? 'bg-sky-500/25 text-sky-100 border-sky-400/65 shadow-[0_0_14px_-4px_rgba(56,189,248,0.8)]'
              : 'bg-slate-950/75 text-slate-400 border-slate-700/80 hover:text-slate-200'
          }`}
        >
          <span>{showFlowPath ? '💧 Hiện dòng chảy' : '💧 Ẩn dòng chảy'}</span>
        </button>
      </div>
      {children}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-950/82 backdrop-blur border border-sky-400/25 rounded-xl p-1">
        {VIEW_BUTTONS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActiveView(id);
              live.current.goView?.(id);
            }}
            className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeView === id ? 'bg-sky-500/25 text-sky-100 border border-sky-400/60' : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
