/**
 * Bộ dụng cụ dựng mô hình 3D dùng chung (hình học tham số, vật liệu, hạt chuyển động).
 * Đơn vị: 1 đơn vị three = 1 mét. Mặt sàn y = 0. Dòng chảy chính hướng +X, mặt cắt nhìn từ +Z.
 */
import * as THREE from 'three';
import {
  createStructuralMaterial,
  createPlainMaterial,
  createGlassMaterial,
  createWaterMaterial,
  updateWaterMaterial,
  createCrackedSludgeTexture,
  createMediaLayerTexture,
  createFlowTexture,
  applyMaxAnisotropy,
  disposeObject3D,
  disposeMaterial,
  isCivilMaterial,
  mulberry32,
  mixHex,
} from '../materialFactory.js';

export { THREE, mulberry32, mixHex, updateWaterMaterial, isCivilMaterial, createCrackedSludgeTexture, createMediaLayerTexture, createFlowTexture };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const frac = (v) => v - Math.floor(v);

let _compactBuildActive = false;
export function isCompactBuild() {
  return _compactBuildActive;
}

// ---------------------------------------------------------------------------
// Hình học cơ bản (UV theo kích thước thật → vân bê tông không bị kéo giãn)
// ---------------------------------------------------------------------------
export function boxGeo(w, h, d, tile = 1.6) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, uv.getX(idx) * Math.max(0.2, dims[f][0] / tile), uv.getY(idx) * Math.max(0.2, dims[f][1] / tile));
    }
  }
  return g;
}

export function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (parent) parent.add(m);
  return m;
}

export const box = (parent, w, h, d, mat, x = 0, y = 0, z = 0, tile = 1.6) => addMesh(parent, boxGeo(w, h, d, tile), mat, x, y, z);
export const cyl = (parent, rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 24) =>
  addMesh(parent, new THREE.CylinderGeometry(rt, rb, h, _compactBuildActive ? Math.min(seg, 14) : seg), mat, x, y, z);

/** Ống thẳng giữa 2 điểm */
export function pipeBetween(parent, a, b, r, mat, seg = 14) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const s = _compactBuildActive ? Math.min(seg, 10) : seg;
  const m = addMesh(parent, new THREE.CylinderGeometry(r, r, Math.max(len, 0.001), s), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  return m;
}

/** Ống có khuỷu / ống mềm theo đường cong */
export function pipeCurve(parent, pts, r, mat, { tension = 0.05, seg = 64, radial = 10 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', tension);
  const s = _compactBuildActive ? Math.min(seg, 28) : seg;
  const radSeg = _compactBuildActive ? Math.min(radial, 7) : radial;
  const m = addMesh(parent, new THREE.TubeGeometry(curve, s, r, radSeg, false), mat);
  m.userData.curve = curve;
  return m;
}

/** Máng trượt cong hình chữ U (quét theo đường cong trong mặt phẳng XY) */
export function chuteGeometry(curve, width, sideH, samples = 28) {
  const pts = curve.getSpacedPoints(samples);
  const pos = [];
  const idx = [];
  const prof = [[-width / 2, sideH], [-width / 2, 0], [width / 2, 0], [width / 2, sideH]];
  const rows = pts.length;
  for (let i = 0; i < rows; i++) {
    const p = pts[i];
    const nxt = pts[Math.min(rows - 1, i + 1)];
    const prv = pts[Math.max(0, i - 1)];
    const tx = nxt.x - prv.x, ty = nxt.y - prv.y;
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl; // pháp tuyến hướng lên
    prof.forEach(([z, h]) => pos.push(p.x + nx * h, p.y + ny * h, z));
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < prof.length - 1; j++) {
      const a = i * prof.length + j, b = a + 1, c = a + prof.length, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Vật liệu của mô hình
// ---------------------------------------------------------------------------
export function matKeyOf(params, ve) {
  return `${params.materialId}|${ve.corrosionVisual}|${Math.round((ve.corrosionLevel || 0) * 20)}`;
}

/**
 * @param {boolean} structureFollowsMaterial true: thân bể làm bằng vật liệu người chơi chọn (kể cả thép/inox)
 */
export function makeMats(params, ve, structureFollowsMaterial = true) {
  const id = params.materialId || 'BTCT';
  const civil = isCivilMaterial(id);
  const cv = ve.corrosionVisual || 'none';
  const cl = ve.corrosionLevel || 0;
  const structFollow = structureFollowsMaterial || civil;
  const all = [];
  const track = (m) => {
    all.push(m);
    return m;
  };
  const mats = {
    structure: track(createStructuralMaterial(structFollow ? id : 'BTCT', structFollow ? cv : 'none', structFollow ? cl : 0)),
    equip: track(createStructuralMaterial(civil ? 'SUS304' : id, civil ? 'none' : cv, civil ? 0 : cl)),
    inox: track(createStructuralMaterial('SUS304', 'none', 0)),
    concrete: track(createStructuralMaterial('BTCT', 'none', 0)),
    frame: track(createPlainMaterial('#364354', { roughness: 0.42, metalness: 0.78, envMapIntensity: 1.45 })),
    safety: track(createPlainMaterial('#f2b705', { roughness: 0.38, metalness: 0.36, envMapIntensity: 1.35 })),
    blue: track(createPlainMaterial('#1d5ca8', { roughness: 0.36, metalness: 0.58, envMapIntensity: 1.4 })),
    blueDrum: track(createPlainMaterial('#194b96', { roughness: 0.32, metalness: 0.72, envMapIntensity: 1.5 })),
    white: track(createPlainMaterial('#e8edf2', { roughness: 0.44, metalness: 0.08, envMapIntensity: 1.15 })),
    black: track(createPlainMaterial('#13171f', { roughness: 0.55, metalness: 0.32, envMapIntensity: 1.25 })),
    rubber: track(createPlainMaterial('#1b1d21', { roughness: 0.92, metalness: 0.02, envMapIntensity: 0.6 })),
    gas: track(createPlainMaterial('#e6b400', { roughness: 0.32, metalness: 0.5, envMapIntensity: 1.4 })),
    pipePvc: track(createPlainMaterial('#96a4b3', { roughness: 0.46, metalness: 0.22, envMapIntensity: 1.25 })),
    pipeBlue: track(createPlainMaterial('#266ab4', { roughness: 0.38, metalness: 0.34, envMapIntensity: 1.35 })),
    hose: track(createPlainMaterial('#288c58', { roughness: 0.54, metalness: 0.08, envMapIntensity: 1.05 })),
    oil: track(
      new THREE.MeshPhysicalMaterial({
        color: '#a4701a', transparent: true, opacity: 0.88, roughness: 0.18, metalness: 0,
        clearcoat: 1, iridescence: 0.6, depthWrite: false,
      })
    ),
    sand: track(createPlainMaterial('#d8b45a', { roughness: 0.95 })),
    sludge: track(createPlainMaterial('#3a2c20', { roughness: 0.95 })),
    granule: track(createPlainMaterial('#2b1f17', { roughness: 0.9 })),
    debrisA: track(createPlainMaterial('#6b7280', { roughness: 0.9 })),
    debrisB: track(createPlainMaterial('#a16207', { roughness: 0.85 })),
    debrisC: track(createPlainMaterial('#e5e7eb', { roughness: 0.7 })),
    floc: track(
      new THREE.MeshStandardMaterial({ color: '#d9c9a6', roughness: 0.9, transparent: true, opacity: 0.88 })
    ),
    bubble: track(
      new THREE.MeshStandardMaterial({
        color: '#eaf6ff', roughness: 0.1, transparent: true, opacity: 0.55, emissive: '#bfe3ff', emissiveIntensity: 0.25, depthWrite: false,
      })
    ),
    biogasBubble: track(
      new THREE.MeshStandardMaterial({
        color: '#f6e58d', roughness: 0.15, transparent: true, opacity: 0.7, emissive: '#d9b730', emissiveIntensity: 0.35, depthWrite: false,
      })
    ),
    bedDense: track(
      new THREE.MeshStandardMaterial({ color: '#241912', transparent: true, opacity: 0.62, roughness: 1, depthWrite: false })
    ),
    bedLight: track(
      new THREE.MeshStandardMaterial({ color: '#4a3626', transparent: true, opacity: 0.24, roughness: 1, depthWrite: false })
    ),
    flocBrown: track(createPlainMaterial('#6b4f33', { roughness: 1 })),
    flameOuter: track(
      new THREE.MeshBasicMaterial({ color: '#ff5a00', transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
    ),
    flameMid: track(
      new THREE.MeshBasicMaterial({ color: '#ffb400', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
    ),
    flameCore: track(
      new THREE.MeshBasicMaterial({ color: '#fff4b8', transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false })
    ),
    stream: track(
      new THREE.MeshStandardMaterial({ color: '#b89a6a', transparent: true, opacity: 0.78, roughness: 0.2, emissive: '#6b4f2a', emissiveIntensity: 0.25, depthWrite: false })
    ),
    glass: track(createGlassMaterial()),
    water: track(createWaterMaterial(ve)),
    lamp: track(createPlainMaterial('#f59e0b', { roughness: 0.4, emissive: '#f59e0b', emissiveIntensity: 0 })),
    led: track(createPlainMaterial('#22c55e', { roughness: 0.3, emissive: '#22c55e', emissiveIntensity: 1.2 })),
    ledRed: track(createPlainMaterial('#ef4444', { roughness: 0.3, emissive: '#ef4444', emissiveIntensity: 0.2 })),
    redValve: track(createPlainMaterial('#dc2626', { roughness: 0.3, metalness: 0.58, envMapIntensity: 1.45 })),
    coping: track(createPlainMaterial('#9aa8b8', { roughness: 0.64, metalness: 0.12, envMapIntensity: 1.0 })),
    glassTrim: track(createPlainMaterial('#141b26', { roughness: 0.28, metalness: 0.86, envMapIntensity: 1.55 })),
    flocIvory: track(
      new THREE.MeshStandardMaterial({ color: '#ece2cb', roughness: 0.88, transparent: true, opacity: 0.72, depthWrite: false })
    ),
    flocTan: track(
      new THREE.MeshStandardMaterial({ color: '#cbb18a', roughness: 0.9, transparent: true, opacity: 0.65, depthWrite: false })
    ),
    stripe: track(createPlainMaterial('#ffffff', { roughness: 0.6 })),
    extra: [],
  };
  mats.all = all;
  mats.track = track;
  mats.addWater = (hex) => {
    const m = track(createWaterMaterial({ ...ve, waterColorHex: hex || ve.waterColorHex }));
    mats.extra.push(m);
    return m;
  };
  return mats;
}

export function disposeMats(mats) {
  if (!mats) return;
  mats.all.forEach((m) => disposeMaterial(m));
  mats.all.length = 0;
}

// ---------------------------------------------------------------------------
// Bể bê tông cắt lớp (thành sau + 2 bên đặc, gờ coping đỉnh tường,
// mặt trước là kính cắt có khung nẹp thép đen công nghiệp sắc nét)
// ---------------------------------------------------------------------------
export function buildBasin(parent, { W, D, H, t = 0.22, y0 = 0.22, mat, glass, endWalls = true, mats = null }) {
  const g = new THREE.Group();
  parent.add(g);
  const total = y0 + H;
  const copingMat = mats?.coping || mat;
  const trimMat = mats?.glassTrim || mats?.black || mat;

  box(g, W + 2 * t, y0, D + 2 * t, mat, 0, y0 / 2, 0); // đáy
  box(g, W, total, t, mat, 0, total / 2, -(D / 2 + t / 2)); // thành sau
  if (endWalls) {
    box(g, t, total, D + 2 * t, mat, -(W / 2 + t / 2), total / 2, 0); // thành trái
    box(g, t, total, D + 2 * t, mat, W / 2 + t / 2, total / 2, 0); // thành phải
  }

  // Gờ viền đỉnh tường bê tông (architectural concrete coping)
  const copH = 0.055;
  const copO = 0.032;
  const backW = endWalls ? W + 2 * t + copO * 2 : W;
  box(g, backW, copH, t + copO * 2, copingMat, 0, total + copH / 2, -(D / 2 + t / 2), 1.2);
  if (endWalls) {
    box(g, t + copO * 2, copH, D + 2 * t + copO * 2, copingMat, -(W / 2 + t / 2), total + copH / 2, 0, 1.2);
    box(g, t + copO * 2, copH, D + 2 * t + copO * 2, copingMat, W / 2 + t / 2, total + copH / 2, 0, 1.2);
  }

  const zf = D / 2 + t / 2;
  const pane = addMesh(g, new THREE.BoxGeometry(W, H, 0.03), glass, 0, y0 + H / 2, zf, { cast: false, receive: false });
  pane.renderOrder = 5;
  box(g, W, 0.14, t, mat, 0, total - 0.07, zf); // gờ trên mặt trước
  box(g, W, 0.1, t, mat, 0, y0 + 0.05, zf); // gờ chân mặt trước
  box(g, backW, copH * 0.85, t + copO * 1.4, copingMat, 0, total + copH * 0.42, zf, 1.2); // coping mép trước

  // Khung nẹp thép đen mỏng bao quanh tấm kính cắt mặt trước
  const trimT = 0.034;
  const trimD = 0.068;
  const winH = Math.max(0.1, H - 0.24);
  const winMidY = y0 + 0.1 + winH / 2;
  const zTrim = D / 2 + t - trimD * 0.35;
  box(g, W + 0.01, trimT, trimD, trimMat, 0, total - 0.14 - trimT / 2, zTrim, 1); // thanh ngang trên
  box(g, W + 0.01, trimT, trimD, trimMat, 0, y0 + 0.1 + trimT / 2, zTrim, 1); // thanh ngang dưới
  box(g, trimT, winH, trimD, trimMat, -(W / 2 - trimT / 2), winMidY, zTrim, 1); // thanh đứng trái
  box(g, trimT, winH, trimD, trimMat, W / 2 - trimT / 2, winMidY, zTrim, 1); // thanh đứng phải

  return {
    group: g,
    y0,
    top: total,
    inner: { x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2 },
    frontZ: D / 2 + t,
    outer: {
      minX: endWalls ? -W / 2 - t : -W / 2,
      maxX: endWalls ? W / 2 + t : W / 2,
      minZ: -D / 2 - t,
      maxZ: D / 2 + t,
    },
  };
}

/**
 * Dựng khối chất lỏng/bùn hình quạt trụ cắt góc (mặc định 270°) CÓ DoubleSide,
 * 2 mặt phẳng cắt đứng khép kín tại 2 mép cắt và mặt đĩa trên, đảm bảo nhìn từ góc cắt 1/4
 * luôn thấy khối nước/bùn đặc khít, tuyệt đối không tàng hình.
 * Chiều cao cục bộ đơn vị (0..1), điều chỉnh mực chất lỏng bằng `.scale.y = h`.
 */
export function addCutCylinderLiquid(
  parent,
  { rad, height = 1, y0 = 0, x = 0, z = 0, thStart = Math.PI * 0.5, thLen = Math.PI * 1.5, mat, seg = 42, renderOrder = 3 }
) {
  if (mat) mat.side = THREE.DoubleSide;
  const g = new THREE.Group();
  g.position.set(x, y0, z);
  g.scale.y = Math.max(0.002, height);
  parent.add(g);

  // 1) Vách cong hình trụ ngoài (đơn vị cao 1, chân tại y = 0)
  const wallGeo = new THREE.CylinderGeometry(rad, rad, 1, seg, 1, true, thStart, thLen);
  wallGeo.translate(0, 0.5, 0);
  const wall = new THREE.Mesh(wallGeo, mat);
  wall.renderOrder = renderOrder;
  g.add(wall);

  // 2) Mặt đĩa hình quạt phía trên (y = 1) khớp chính xác góc (sin(th), cos(th)) của CylinderGeometry
  const mkSectorDisk = (yPos, flip = false) => {
    const pos = [0, yPos, 0];
    const norm = [0, flip ? -1 : 1, 0];
    const uvs = [0.5, 0.5];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
      const th = thStart + (i / seg) * thLen;
      const sx = Math.sin(th);
      const sz = Math.cos(th);
      pos.push(sx * rad, yPos, sz * rad);
      norm.push(0, flip ? -1 : 1, 0);
      uvs.push(0.5 + sx * 0.5, 0.5 + sz * 0.5);
    }
    for (let i = 1; i <= seg; i++) {
      if (flip) idx.push(0, i + 1, i);
      else idx.push(0, i, i + 1);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    dg.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    dg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    dg.setIndex(idx);
    const m = new THREE.Mesh(dg, mat);
    m.renderOrder = renderOrder;
    return m;
  };
  g.add(mkSectorDisk(1, false));
  g.add(mkSectorDisk(0, true));

  // 3) Hai mặt phẳng cắt đứng khép kín tại 2 mép cắt (thStart & thStart + thLen)
  const addCutPlane = (theta) => {
    const sx = Math.sin(theta);
    const sz = Math.cos(theta);
    const pGeo = new THREE.PlaneGeometry(rad, 1);
    const pm = new THREE.Mesh(pGeo, mat);
    pm.position.set(sx * rad * 0.5, 0.5, sz * rad * 0.5);
    pm.rotation.y = Math.atan2(-sz, sx);
    pm.renderOrder = renderOrder;
    g.add(pm);
  };
  addCutPlane(thStart);
  addCutPlane(thStart + thLen);

  return g;
}

/**
 * Vẽ dòng nước cong parabol (TubeGeometry + createFlowTexture, transparent opacity 0.8)
 * đổ từ miệng ống IN vào bể hoặc chảy ra từ ống OUT, kèm vòng bọt nhỏ tại điểm rơi;
 * tự động cuộn uv.offset.y trong createModelShell.
 */
export function createFlowJet(
  parent,
  { from, to, radius = 0.048, colorHex = '#38bdf8', mats = null, layout = null, splash = true, speed = 1.65 }
) {
  if (_compactBuildActive || layout?.compactMode) return null;
  const root = new THREE.Group();
  parent.add(root);

  const v0 = new THREE.Vector3(from[0], from[1], from[2]);
  const v1 = new THREE.Vector3(to[0], to[1], to[2]);
  const pts = [];
  const samples = 14;
  const isFalling = v0.y > v1.y + 0.04;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const px = lerp(v0.x, v1.x, u);
    const pz = lerp(v0.z, v1.z, u);
    const py = isFalling
      ? lerp(v0.y, v1.y, Math.pow(u, 1.85))
      : lerp(v0.y, v1.y, u) + Math.sin(u * Math.PI) * 0.04;
    pts.push(new THREE.Vector3(px, py, pz));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const len = Math.max(0.15, curve.getLength());
  const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 10, false);

  // Hoán đổi UV để trục V chạy dọc theo chiều dòng chảy -> cuộn tex.offset.y mượt đúng hướng chảy
  const uv = tubeGeo.attributes.uv;
  const vRepeat = Math.max(1.2, len / Math.max(0.12, radius * 6.5));
  for (let i = 0; i < uv.count; i++) {
    const along = uv.getX(i);
    const around = uv.getY(i);
    uv.setXY(i, around, along * vRepeat);
  }
  uv.needsUpdate = true;

  const tex = createFlowTexture(Math.round(Math.abs(v0.x * 37 + v1.y * 53 + v0.z * 19) * 10) + 17);
  const jetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    map: tex || null,
    transparent: true,
    opacity: 0.8,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  if (mats?.track) mats.track(jetMat);

  const jetMesh = addMesh(root, tubeGeo, jetMat, 0, 0, 0, { cast: false, receive: false });
  jetMesh.renderOrder = 4;

  // Vòng bọt trắng nhỏ nhấp nhô tại điểm rơi
  let splashRing = null;
  if (splash) {
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#f0f9ff',
      emissive: '#bae6fd',
      emissiveIntensity: 0.2,
      roughness: 0.8,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    if (mats?.track) mats.track(ringMat);
    splashRing = new THREE.Group();
    splashRing.position.set(v1.x, v1.y + 0.018, v1.z);
    const rOuter = addMesh(splashRing, new THREE.TorusGeometry(radius * 2.15, radius * 0.34, 8, 20), ringMat, 0, 0, 0, { cast: false, receive: false });
    rOuter.rotation.x = Math.PI / 2;
    rOuter.renderOrder = 4;
    const rInner = addMesh(splashRing, new THREE.TorusGeometry(radius * 1.15, radius * 0.28, 6, 16), ringMat, 0, 0.008, 0, { cast: false, receive: false });
    rInner.rotation.x = Math.PI / 2;
    rInner.renderOrder = 4;
    root.add(splashRing);
  }

  const entry = {
    root,
    mesh: jetMesh,
    mat: jetMat,
    tex,
    splashRing,
    speed,
    phase: (v0.x + v1.z) * 1.7,
    setColor(hex) {
      if (hex) jetMat.color.set(hex);
    },
  };
  if (layout) {
    if (!layout.flowJets) layout.flowJets = [];
    layout.flowJets.push(entry);
  }
  return entry;
}

/**
 * Gắn mặt bích có bu-lông công nghiệp (và tùy chọn van khóa tay quay đỏ) tại mối nối ống chính.
 */
export function addPipeFlange(parent, pos, axis = 'x', r = 0.09, mat = null, { withValve = false, valveMat = null, stemDir = 'y' } = {}) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  parent.add(g);

  const flangeGroup = new THREE.Group();
  if (axis === 'x') flangeGroup.rotation.z = Math.PI / 2;
  else if (axis === 'z') flangeGroup.rotation.x = Math.PI / 2;
  g.add(flangeGroup);

  const fMat = mat || new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.72 });
  const rOut = r * 1.52;
  const thick = Math.max(0.022, r * 0.28);
  // 2 đĩa mặt bích áp sát
  const segF = _compactBuildActive ? 12 : 18;
  cyl(flangeGroup, rOut, rOut, thick, fMat, 0, -thick * 0.65, 0, segF);
  cyl(flangeGroup, rOut, rOut, thick, fMat, 0, thick * 0.65, 0, segF);
  // 6 bu-lông quanh vành mặt bích (lược trong compactMode để tiết kiệm draw call)
  if (!_compactBuildActive) {
    const boltR = r * 1.28;
    const bRad = Math.max(0.008, r * 0.11);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cyl(flangeGroup, bRad, bRad, thick * 2.5, fMat, Math.cos(a) * boltR, 0, Math.sin(a) * boltR, 6);
    }
  }

  // Tùy chọn gắn kèm van khóa tay quay đỏ (red handwheel gate/butterfly valve)
  if (withValve) {
    const vMat = valveMat || fMat;
    const stemLen = Math.max(0.15, r * 2.1);
    const wheelR = Math.max(0.09, r * 1.25);
    const vGroup = new THREE.Group();
    if (stemDir === 'z') vGroup.rotation.x = Math.PI / 2;
    else if (stemDir === '-z') vGroup.rotation.x = -Math.PI / 2;
    else if (stemDir === 'x') vGroup.rotation.z = -Math.PI / 2;
    g.add(vGroup);
    // Thân van + trục ty van + tay quay vô-lăng đỏ có nan
    cyl(vGroup, r * 1.15, r * 1.15, r * 1.35, vMat, 0, 0, 0, 14);
    cyl(vGroup, Math.max(0.014, r * 0.18), Math.max(0.014, r * 0.18), stemLen, fMat, 0, stemLen * 0.5, 0, 8);
    const wheel = addMesh(vGroup, new THREE.TorusGeometry(wheelR, Math.max(0.013, r * 0.16), 8, 18), vMat, 0, stemLen, 0);
    wheel.rotation.x = Math.PI / 2;
    box(vGroup, wheelR * 1.9, Math.max(0.014, r * 0.16), Math.max(0.014, r * 0.16), vMat, 0, stemLen, 0, 1);
    box(vGroup, Math.max(0.014, r * 0.16), Math.max(0.014, r * 0.16), wheelR * 1.9, vMat, 0, stemLen, 0, 1);
  }

  return g;
}

/** Nhận diện nước thải Dệt nhuộm (sắc tím đậm) từ visualEffects.waterColorHex */
export function isTextileDyeHex(hex) {
  if (!hex) return false;
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return (hsl.h >= 0.67 && hsl.h <= 0.89 && hsl.s >= 0.22) || (c.b > c.g + 0.12 && c.r > c.g + 0.04);
}

/** Hình giọt nước 3D thuôn dài hướng dọc +Y (đầu tròn phía +Y, đuôi vuốt nhọn phía -Y) */
function makeDropletGeo(radius) {
  const pts = [];
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // 0 = đuôi nhọn (-Y), 1 = mũi tròn (+Y)
    const y = (u - 0.5) * radius * 3.2;
    const r =
      u === 0 || u === 1
        ? 0.001
        : radius * Math.pow(Math.sin(u * Math.PI), 0.65) * (0.42 + 0.72 * u);
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, 12);
}

/**
 * Tạo chuỗi giọt nước 3D phát sáng nhẹ di chuyển liên tục theo đường dòng chảy thực tế
 * bên trong bể, kèm 1 đường ống dẫn mắt mảnh bán trong suốt mờ (opacity 0.22).
 * Toàn bộ nằm trong `layout.flowPathGroup` để có thể ẩn/hiện tức thì qua nút "💧 Luồng chảy".
 */
export function addWaterPathDrops(
  parent,
  points,
  { count = 14, radius = 0.068, speed = 0.22, colorHex = '#38bdf8', mats = null, layout = null } = {}
) {
  if (_compactBuildActive || layout?.compactMode) return null;
  if (!points || points.length < 2) return null;
  const host = layout?.flowPathGroup || parent;
  const vecs = points.map((p) => (p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.22);

  // 1) Đường ống dẫn mắt mảnh bán trong suốt mờ (opacity 0.22)
  const segs = Math.max(36, points.length * 10);
  const guideGeo = new THREE.TubeGeometry(curve, segs, Math.max(0.014, radius * 0.34), 8, false);
  const guideMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    depthTest: true,
  });
  if (mats?.track) mats.track(guideMat);
  const guideMesh = addMesh(host, guideGeo, guideMat, 0, 0, 0, { cast: false, receive: false });
  guideMesh.renderOrder = 6;

  // 2) Chuỗi giọt nước 3D phát sáng nhẹ định hướng theo tiếp tuyến đường cong
  const dropGeo = makeDropletGeo(radius);
  const dropMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: 0.78,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    depthTest: true,
  });
  if (mats?.track) mats.track(dropMat);

  const n = Math.max(2, count);
  const inst = new THREE.InstancedMesh(dropGeo, dropMat, n);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled = false;
  inst.castShadow = false;
  inst.receiveShadow = false;
  inst.renderOrder = 7;
  host.add(inst);

  const entry = {
    inst,
    guideMesh,
    dropMat,
    guideMat,
    curve,
    count: n,
    speed,
    up: new THREE.Vector3(0, 1, 0),
    pos: new THREE.Vector3(),
    tan: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    dummy: new THREE.Object3D(),
    setColor(hex) {
      if (!hex) return;
      dropMat.color.set(hex);
      dropMat.emissive.set(hex);
      guideMat.color.set(hex);
    },
  };
  if (layout) {
    if (!layout.waterPaths) layout.waterPaths = [];
    layout.waterPaths.push(entry);
  }
  return entry;
}

/** Khối nước đơn vị (cao 1), chân tại y0, đặt chiều cao bằng scale.y */
export function waterBox(parent, x0, x1, z0, z1, y0, mat) {
  const g = new THREE.BoxGeometry(x1 - x0, 1, z1 - z0);
  g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, mat);
  m.position.set((x0 + x1) / 2, y0, (z0 + z1) / 2);
  m.scale.y = 0.01;
  m.renderOrder = 3;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------
// Hạt & bọt chuyển động (không trạng thái → ổn định, không rò rỉ)
// ---------------------------------------------------------------------------
export function instanced(parent, geo, mat, count) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  parent.add(mesh);
  const d = new THREE.Object3D();
  return {
    mesh,
    count,
    set(i, x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rz = 0) {
      d.position.set(x, y, z);
      d.rotation.set(0, ry, rz);
      d.scale.set(sx, sy, sz);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    },
    hide(i) {
      d.position.set(0, 0, 0);
      d.rotation.set(0, 0, 0);
      d.scale.set(0, 0, 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    },
    commit() {
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Các cột bọt khí nổi lên từ đáy */
export function createBubbleColumns(parent, columns, perColumn, mat, radius = 0.035, seed = 5) {
  const effPer = _compactBuildActive ? Math.max(2, Math.round(perColumn * 0.45)) : perColumn;
  const effRad = _compactBuildActive ? radius * 1.32 : radius;
  const count = columns.length * effPer;
  const inst = instanced(parent, new THREE.SphereGeometry(effRad, _compactBuildActive ? 6 : 8, _compactBuildActive ? 5 : 6), mat, Math.max(1, count));
  inst.mesh.userData.ignoreAutoFit = true;
  const rnd = mulberry32(seed);
  const offs = Array.from({ length: count }, () => ({ o: rnd(), sp: 0.35 + rnd() * 0.5, ph: rnd() * 6.28, sz: 0.6 + rnd() * 0.9 }));
  return {
    inst,
    update(t, topY, intensity = 1, spread = 0.12) {
      const vis = Math.ceil(count * clamp(intensity, 0, 1));
      let i = 0;
      for (const c of columns) {
        for (let k = 0; k < effPer; k++, i++) {
          if (i >= vis) {
            inst.hide(i);
            continue;
          }
          const b = offs[i];
          const p = frac(t * b.sp + b.o);
          const y = c.y0 + p * Math.max(0.01, topY - c.y0);
          const sp = spread * (0.3 + p);
          inst.set(i, c.x + Math.sin(p * 14 + b.ph) * sp, y, c.z + Math.cos(p * 11 + b.ph) * sp, b.sz * (0.55 + p * 0.7));
        }
      }
      inst.commit();
    },
  };
}

/** Các hạt trôi lơ lửng trong một vùng hộp (bông cặn, bùn hạt, bông bùn…) */
export function createDrifters(parent, geo, mat, n, region, seed = 9) {
  const effN = _compactBuildActive ? Math.max(10, Math.round(n * 0.38)) : n;
  const inst = instanced(parent, geo, mat, Math.max(1, effN));
  inst.mesh.userData.ignoreAutoFit = true;
  const rnd = mulberry32(seed);
  const arr = Array.from({ length: effN }, () => ({
    x: lerp(region.x0, region.x1, rnd()),
    y: lerp(region.y0, region.y1, rnd()),
    z: lerp(region.z0, region.z1, rnd()),
    a: 0.04 + rnd() * 0.16,
    s: 0.2 + rnd() * 0.5,
    ph: rnd() * 6.28,
    sz: 0.6 + rnd() * 0.8,
    ry: rnd() * 6.28,
  }));
  return {
    inst,
    n: effN,
    arr,
    /** speed: nhịp trôi; amp: biên độ; lift: dâng cao (m); scale: nhân kích thước; visible: số hạt hiển thị (0..1) */
    update(t, { speed = 1, amp = 1, lift = 0, scale = 1, visible = 1, yMax = Infinity, flatten = 1 } = {}) {
      const vis = Math.ceil(effN * clamp(visible, 0, 1));
      for (let i = 0; i < effN; i++) {
        if (i >= vis) {
          inst.hide(i);
          continue;
        }
        const p = arr[i];
        const tt = t * p.s * speed + p.ph;
        const y = Math.min(yMax, p.y + lift * (0.4 + (i % 7) / 7) + Math.sin(tt * 1.3) * p.a * 0.5 * amp);
        inst.set(i, p.x + Math.sin(tt) * p.a * amp, y, p.z + Math.cos(tt * 0.9) * p.a * amp, p.sz * scale, p.sz * scale * flatten, p.sz * scale, p.ry + tt * 0.2);
      }
      inst.commit();
    },
  };
}

// ---------------------------------------------------------------------------
// Chi tiết cơ khí tái sử dụng
// ---------------------------------------------------------------------------
/** Chân vịt (propeller) 3 cánh quanh trục +X cục bộ. Trả về group xoay quanh trục X. */
export function makePropeller(parent, r, mat, blades = 3) {
  const g = new THREE.Group();
  parent.add(g);
  const hub = addMesh(g, new THREE.SphereGeometry(r * 0.18, 12, 10), mat);
  hub.scale.set(1.4, 1, 1);
  for (let i = 0; i < blades; i++) {
    const arm = new THREE.Group();
    arm.rotation.x = (i / blades) * Math.PI * 2;
    const blade = addMesh(arm, new THREE.BoxGeometry(r * 0.12, r * 0.9, r * 0.28), mat, 0, r * 0.55, 0);
    blade.rotation.y = 0.55; // cánh nghiêng
    g.add(arm);
  }
  return g;
}

/** Tay vịn / lan can đơn giản dọc trục X */
export function makeRailing(parent, length, h, mat, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const posts = Math.max(2, Math.round(length / 0.9) + 1);
  for (let i = 0; i < posts; i++) {
    cyl(g, 0.016, 0.016, h, mat, -length / 2 + (i * length) / (posts - 1), h / 2, 0, 8);
  }
  const top = cyl(g, 0.017, 0.017, length, mat, 0, h, 0, 8);
  top.rotation.z = Math.PI / 2;
  const mid = cyl(g, 0.014, 0.014, length, mat, 0, h * 0.5, 0, 8);
  mid.rotation.z = Math.PI / 2;
  return g;
}

/** Đặt mức nước (m, tính từ y0) */
export function setWaterLevel(waterMesh, y0, h) {
  waterMesh.position.y = y0;
  waterMesh.scale.y = Math.max(0.002, h);
}

/**
 * Nhãn chỉ dẫn dòng nước 3D (IN / OUT) gọn gàng gồm mũi tên 3D + bảng chữ nổi sắc nét.
 * Tự động nhấp nhô nhẹ dọc theo hướng chảy khi layout.flowArrows được tick trong createModelShell.
 */
export function addFlowArrow(parent, { pos, dir = [1, 0, 0], label = 'IN', color = '#38bdf8', scale = 1, mats, layout }) {
  if (_compactBuildActive || layout?.compactMode) return null;
  const root = new THREE.Group();
  root.position.set(pos[0], pos[1], pos[2]);
  parent.add(root);

  const arrowGroup = new THREE.Group();
  root.add(arrowGroup);

  const vDir = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const arrowMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.3,
  });
  if (mats?.track) mats.track(arrowMat);

  // Thân mũi tên + đầu nón gọn đẹp (định hướng theo +Y mặc định rồi xoay về vDir)
  const shaftLen = 0.34 * scale;
  const headLen = 0.22 * scale;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.032 * scale, shaftLen, 10), arrowMat);
  shaft.position.y = -headLen * 0.45;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.088 * scale, headLen, 14), arrowMat);
  head.position.y = shaftLen * 0.5;
  const body = new THREE.Group();
  body.add(shaft, head);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vDir);
  arrowGroup.add(body);

  // Bảng nhãn nhỏ IN / OUT phía trên mũi tên
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 160;
    cv.height = 64;
    const c = cv.getContext('2d');
    c.fillStyle = 'rgba(7,14,26,0.88)';
    c.beginPath();
    c.roundRect(4, 6, 152, 52, 12);
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = '#f8fafc';
    c.font = 'bold 28px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, 80, 33);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    if (mats?.track) mats.track(spMat);
    const sp = new THREE.Sprite(spMat);
    sp.scale.set(0.56 * scale, 0.225 * scale, 1);
    sp.position.set(0, 0.28 * scale, 0);
    root.add(sp);
  }

  if (layout) {
    if (!layout.flowArrows) layout.flowArrows = [];
    layout.flowArrows.push({ arrowGroup, vDir, amp: 0.055 * scale, phase: label === 'OUT' ? Math.PI : 0 });
  }
  return root;
}

// ---------------------------------------------------------------------------
// Khung mô hình: quản lý vật liệu / rebuild hình học khi đổi thông số
// ---------------------------------------------------------------------------
/**
 * @param {object} cfg
 *  - geoKeyOf(params, ve, metrics) → chuỗi, đổi khi cần dựng lại hình học
 *  - build(ctx) → R (các tham chiếu chuyển động); ctx = {dyn, mats, params, ve, metrics, layout}
 *  - tick(R, ctx, dt, t) mỗi frame
 *  - structureFollowsMaterial
 */
export function createModelShell({
  geoKeyOf,
  build,
  tick,
  structureFollowsMaterial = true,
  matKey = matKeyOf,
  manualWater = false,
  compactMode: defaultCompact = false,
}) {
  const group = new THREE.Group();
  const dyn = new THREE.Group();
  group.add(dyn);
  const layout = {
    extent: { minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 2 },
    front: { x0: -1, x1: 1, z: 1, topY: 1 },
    water: { x0: -1, x1: 1, z0: -1, z1: 1, y: 0.5 },
    focus: [0, 1, 0],
    noFoam: false,
    compactMode: Boolean(defaultCompact),
    flowArrows: [],
    flowJets: [],
    waterPaths: [],
    flowPathGroup: null,
  };
  const st = { mats: null, matKey: null, geoKey: null, R: null, geoVersion: 0 };
  const dryTint = new THREE.Color('#93c5fd');
  group.userData.layout = layout;
  group.userData.getMaterials = () => (st.mats ? st.mats.all.slice() : []);
  group.userData.getGeoVersion = () => st.geoVersion;

  function update(dt, elapsed, params = {}, ve = {}, metrics = {}, opts = {}) {
    const safeDt = Number.isFinite(dt) && dt >= 0 ? dt : 0.016;
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;
    const safeParams = sanitizeRecordFinite(params);
    const safeVe = sanitizeRecordFinite(ve);
    const safeMetrics = sanitizeRecordFinite(metrics);

    const compact = opts.compactMode !== undefined ? Boolean(opts.compactMode) : Boolean(defaultCompact);
    const showFlowPath = !compact && opts.showFlowPath !== false;
    const isDry = Boolean(opts.isDry);
    const hasAir = opts.hasAir !== undefined ? Boolean(opts.hasAir) : true;
    const hasChem = opts.hasChem !== undefined ? Boolean(opts.hasChem) : true;
    layout.compactMode = compact;

    const mk = matKey(safeParams, safeVe);
    if (mk !== st.matKey) {
      disposeObject3D(dyn, { materials: false });
      dyn.clear();
      disposeMats(st.mats);
      st.mats = makeMats(safeParams, safeVe, structureFollowsMaterial);
      st.matKey = mk;
      st.geoKey = null;
    }
    const gk = `${compact ? 'C' : 'F'}|${geoKeyOf(safeParams, safeVe, safeMetrics)}`;
    if (gk !== st.geoKey) {
      disposeObject3D(dyn, { materials: false });
      dyn.clear();
      layout.flowArrows = [];
      layout.flowJets = [];
      layout.waterPaths = [];
      const fpGroup = new THREE.Group();
      fpGroup.name = 'flowPathGroup';
      fpGroup.visible = showFlowPath;
      dyn.add(fpGroup);
      layout.flowPathGroup = fpGroup;
      const prevCompact = _compactBuildActive;
      _compactBuildActive = compact;
      try {
        st.R = build({ dyn, mats: st.mats, params: safeParams, ve: safeVe, metrics: safeMetrics, layout, compact });
      } finally {
        _compactBuildActive = prevCompact;
      }
      applyMaxAnisotropy(dyn);
      st.geoKey = gk;
      st.geoVersion += 1;
    }
    if (layout.flowPathGroup) {
      layout.flowPathGroup.visible = showFlowPath;
    }

    // Khi bể chưa nối ống nước (isDry): giữ lòng bể sáng rõ chất liệu bê tông/inox sạch sẽ,
    // hạ mực nước xuống thấp mờ để người chơi nhìn rõ cánh khuấy, đĩa khí, tấm lắng bên trong kính cắt!
    const effVe = isDry
      ? {
          ...safeVe,
          waterLevelRatio: 0.16,
          turbidity: 0.08,
          waterColorHex: '#93c5fd',
          waterQualityState: 'normal',
          isOverflowing: false,
          overflowIntensity: 0,
          foamIntensity: 0,
          sludgeCarryover: 0,
        }
      : safeVe;

    if (!manualWater) updateWaterMaterial(st.mats.water, effVe, safeDt);
    if (layout.flowArrows && layout.flowArrows.length > 0) {
      for (const fa of layout.flowArrows) {
        const off = Math.sin(safeElapsed * 3.4 + fa.phase) * fa.amp;
        fa.arrowGroup.position.copy(fa.vDir).multiplyScalar(off);
      }
    }
    if (layout.flowJets && layout.flowJets.length > 0) {
      for (const fj of layout.flowJets) {
        if (fj.tex) {
          fj.tex.offset.y = (fj.tex.offset.y - safeDt * fj.speed) % 1;
        }
        if (fj.splashRing) {
          const pulse = 1 + 0.14 * Math.sin(safeElapsed * 6.5 + fj.phase);
          fj.splashRing.scale.set(pulse, 1, pulse);
        }
      }
    }
    if (showFlowPath && layout.waterPaths && layout.waterPaths.length > 0) {
      for (const wp of layout.waterPaths) {
        const { inst, curve, count, speed, up, pos, tan, quat, dummy } = wp;
        for (let i = 0; i < count; i++) {
          const u = frac(safeElapsed * speed + i / count);
          curve.getPointAt(u, pos);
          curve.getTangentAt(u, tan).normalize();
          if (tan.lengthSq() > 0.0001) {
            quat.setFromUnitVectors(up, tan);
          }
          const edgeFade = u < 0.05 ? u / 0.05 : u > 0.95 ? (1 - u) / 0.05 : 1;
          const s = Math.max(0.01, edgeFade * (0.92 + 0.14 * Math.sin(safeElapsed * 5 + i * 1.3)));
          dummy.position.copy(pos);
          dummy.quaternion.copy(quat);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
      }
    }
    tick(
      st.R,
      { dyn, group, mats: st.mats, params: safeParams, ve: effVe, metrics: safeMetrics, layout, compact, isDry, hasAir, hasChem },
      safeDt,
      safeElapsed
    );

    // Chế độ chờ nối nước (isDry): giữ mặt nước mỏng mờ sáng sạch (TUYỆT ĐỐI không tô đen lòng bể!)
    if (isDry && st.mats) {
      const k = 1 - Math.exp(-6 * Math.max(0.016, safeDt));
      const softenWater = (wm) => {
        if (!wm) return;
        wm.color.lerp(dryTint, k);
        wm.opacity += (0.2 - wm.opacity) * k;
        wm.roughness += (0.14 - wm.roughness) * k;
      };
      softenWater(st.mats.water);
      if (st.mats.extra) st.mats.extra.forEach(softenWater);
      // Hạ mực nước xuống thấp sạch sẽ trên các khối nước phổ biến để lộ rõ thiết bị cơ khí bên trong
      if (st.R) {
        if (st.R.water && st.R.water.scale) st.R.water.scale.y = Math.min(st.R.water.scale.y, 0.28);
        if (st.R.up && st.R.up.scale) st.R.up.scale.y = Math.min(st.R.up.scale.y, 0.22);
        if (st.R.down && st.R.down.scale) st.R.down.scale.y = Math.min(st.R.down.scale.y, 0.16);
        if (st.R.waterEff && st.R.waterEff.scale) st.R.waterEff.scale.y = Math.min(st.R.waterEff.scale.y, 0.18);
        if (st.R.waterLower && st.R.waterLower.scale) st.R.waterLower.scale.y = Math.min(st.R.waterLower.scale.y, 0.24);
        if (st.R.waterUpper && st.R.waterUpper.scale) st.R.waterUpper.scale.y = Math.min(st.R.waterUpper.scale.y, 0.04);
        if (st.R.cells) {
          st.R.cells.forEach((c) => {
            if (c.water?.scale) c.water.scale.y = Math.min(c.water.scale.y, 0.28);
          });
        }
        if (st.R.weirCrest) st.R.weirCrest.visible = false;
        if (st.R.weirNappe) st.R.weirNappe.visible = false;
        if (st.R.oil) st.R.oil.visible = false;
        if (st.R.bedDense && st.mats.bedDense) st.mats.bedDense.opacity = 0.28;
        if (st.R.sludgeBlanket && st.R.sludgeBlanket.scale) st.R.sludgeBlanket.scale.y = Math.min(st.R.sludgeBlanket.scale.y, 0.18);
        if (st.R.thickSludge && st.R.thickSludge.scale) st.R.thickSludge.scale.y = Math.min(st.R.thickSludge.scale.y, 0.35);
      }
    } else if (st.R) {
      if (st.R.weirCrest) st.R.weirCrest.visible = true;
      if (st.R.weirNappe) st.R.weirNappe.visible = true;
      if (st.R.oil) st.R.oil.visible = true;
    }
  }
  return { group, update, layout };
}

export const round2 = (v) => Math.round(v * 100) / 100;
export const q = (v, step) => {
  const n = Number(v);
  if (!Number.isFinite(n) || !Number.isFinite(step) || step <= 0) return 0;
  return Math.round(n / step) * step;
};

/**
 * Lọc sạch mọi giá trị NaN / Infinity trong đối tượng thông số trước khi dựng 3D.
 */
export function sanitizeRecordFinite(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number') {
      if (Number.isFinite(v)) out[k] = v;
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Đọc số hữu hạn an toàn với giá trị mặc định.
 */
function finiteNum(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Ánh xạ mượt một thông số (từ min..max, với ngưỡng chuẩn defVal) sang hệ số nở sizeFactor trong [0.78, 1.18].
 * - Giá trị min  -> ~0.78 (bể gọn nhỏ rõ rệt)
 * - Giá trị def  -> ~0.98 (bể cân đối đẹp trong ô đất)
 * - Giá trị max  -> ~1.18 (bể nở to rõ rệt, sau đó khóa chặt <= 92% kích thước ô lưới)
 */
function mapRangeToSizeFactor(val, minV, defV, maxV, { power = 1, invert = false } = {}) {
  const safeVal = clamp(finiteNum(val, defV), minV, maxV);
  const p = (x) => (power === 1 ? x : Math.pow(Math.max(1e-4, x), power));
  const pv = p(safeVal);
  const pMin = p(minV);
  const pDef = p(defV);
  const pMax = p(maxV);
  let t;
  if (pv <= pDef) {
    const span = Math.max(1e-5, pDef - pMin);
    t = 0.5 * ((pv - pMin) / span); // 0..0.5
  } else {
    const span = Math.max(1e-5, pMax - pDef);
    t = 0.5 + 0.5 * ((pv - pDef) / span); // 0.5..1.0
  }
  if (invert) t = 1 - t;
  return clamp(lerp(0.78, 1.18, clamp(t, 0, 1)), 0.78, 1.18);
}

/**
 * Tính hệ số nở trực quan sizeFactor ∈ [0.78, 1.18] theo thông số kích thước của từng loại bể (cả 21 loại).
 */
export function getTankSizeFactor(moduleType, params = {}) {
  const p = params || {};
  switch (moduleType) {
    case 'SCR':
      return mapRangeToSizeFactor(p.channelWidthM, 0.15, 0.45, 1.5, { power: 0.65 });
    case 'OIL':
      return mapRangeToSizeFactor(p.hrtMin, 10, 30, 60);
    case 'AER_TOWER':
      return mapRangeToSizeFactor(p.towerHeightM, 2.5, 4.0, 6.0);
    case 'EQ':
      return mapRangeToSizeFactor(p.hrtHours, 2, 6, 12);
    case 'PHYS':
      return mapRangeToSizeFactor(p.hrtMin, 20, 35, 60);
    case 'FENTON':
      return mapRangeToSizeFactor(p.hrtMin, 30, 60, 120);
    case 'UASB':
      return mapRangeToSizeFactor(p.volumeM3, 80, 450, 2000, { power: 1 / 3 });
    case 'ANOX':
      return mapRangeToSizeFactor(p.hrtHours, 1.5, 4, 8);
    case 'AERO':
      return mapRangeToSizeFactor(p.volumeM3, 25, 180, 2500, { power: 1 / 3 });
    case 'OX_DITCH':
      return mapRangeToSizeFactor(p.volumeM3, 60, 260, 3200, { power: 1 / 3 });
    case 'SBR':
      return mapRangeToSizeFactor(p.volumeM3, 40, 200, 2500, { power: 1 / 3 });
    case 'MBBR':
      return mapRangeToSizeFactor(p.volumeM3, 20, 110, 1500, { power: 1 / 3 });
    case 'MBR':
      return mapRangeToSizeFactor(p.volumeM3, 20, 120, 1600, { power: 1 / 3 });
    case 'CLAR':
      return mapRangeToSizeFactor(p.surfaceAreaM2, 6, 30, 220, { power: 0.5 });
    case 'LAMELLA':
      return mapRangeToSizeFactor(p.surfaceAreaM2, 4, 24, 120, { power: 0.5 });
    case 'FILTER':
      return mapRangeToSizeFactor(p.filtrationRateMh, 4, 8, 15, { invert: true });
    case 'UF':
      return mapRangeToSizeFactor(p.fluxLmh, 30, 55, 80, { invert: true });
    case 'NF':
      return mapRangeToSizeFactor(p.pressureBar, 5, 8, 12);
    case 'RO':
      return mapRangeToSizeFactor(p.pressureBar, 10, 16, 25);
    case 'DISINF':
      return mapRangeToSizeFactor(p.contactTimeMin, 15, 30, 60);
    case 'SLUDGE':
      return mapRangeToSizeFactor(p.capacityKgDay, 50, 550, 2500, { power: 1 / 3 });
    default:
      return 0.98;
  }
}

/**
 * Chuẩn hóa phép biến đổi (scale & position) cho innerModelGroup bên trong outerAnchorGroup:
 * - Nếu rawSize <= 0.001 hoặc !Number.isFinite -> giữ scale an toàn = 1 (tuyệt đối không chia 0 / NaN).
 * - Nở/thu rõ rệt theo sizeFactor ∈ [0.78, 1.18] NHƯNG KHÓA CHẶT trong <= 92% kích thước ô đất (cellW, cellD).
 * - Căn tâm XZ về đúng (0, 0) và đáy chạm đúng y = groundY:
 *   pos = (-center.x * scale, groundY - minY * scale, -center.z * scale).
 */
export function computeSafeTankFitTransform(
  rawSize,
  rawCenter,
  rawMinY,
  { cellW = 2.2, cellD = 2.2, sizeFactor = 1, groundY = 0.02, maxHeight = 4.5, fallbackH = 1.5 } = {}
) {
  const safeCellW = Number.isFinite(cellW) && cellW > 0.2 ? cellW : 2.2;
  const safeCellD = Number.isFinite(cellD) && cellD > 0.2 ? cellD : 2.2;
  const safeFactor = clamp(finiteNum(sizeFactor, 1), 0.78, 1.18);

  const rx = rawSize?.x;
  const ry = rawSize?.y;
  const rz = rawSize?.z;
  const cx = rawCenter?.x;
  const cz = rawCenter?.z;

  const validBox =
    Number.isFinite(rx) &&
    Number.isFinite(ry) &&
    Number.isFinite(rz) &&
    Number.isFinite(cx) &&
    Number.isFinite(cz) &&
    Number.isFinite(rawMinY) &&
    rx > 0.001 &&
    ry > 0.001 &&
    rz > 0.001;

  if (!validBox) {
    return {
      valid: false,
      scale: 1,
      posX: 0,
      posY: groundY,
      posZ: 0,
      realW: safeCellW * 0.78,
      realH: fallbackH,
      realD: safeCellD * 0.78,
      centerX: 0,
      centerZ: 0,
      minY: 0,
    };
  }

  const maxAllowedW = safeCellW * 0.92;
  const maxAllowedD = safeCellD * 0.92;
  const baseFitScale = Math.min((safeCellW * 0.78) / rx, (safeCellD * 0.78) / rz);
  const desiredScale = baseFitScale * safeFactor;
  const maxScaleX = maxAllowedW / rx;
  const maxScaleZ = maxAllowedD / rz;
  const maxScaleY = maxHeight / ry;
  const scale = clamp(Math.min(desiredScale, maxScaleX, maxScaleZ, maxScaleY), 0.1, 2.5);

  return {
    valid: true,
    scale,
    posX: -cx * scale,
    posY: groundY - rawMinY * scale,
    posZ: -cz * scale,
    realW: rx * scale,
    realH: ry * scale,
    realD: rz * scale,
    centerX: cx,
    centerZ: cz,
    minY: rawMinY,
  };
}

// ---------------------------------------------------------------------------
// Tỷ lệ mét thực tế nhất quán cho Sandbox (giữ tương thích xuất khẩu cũ)
// ---------------------------------------------------------------------------
export const METRIC_BASE_SCALE_BY_TYPE = {
  SCR: 0.84,
  OIL: 0.62,
  AER_TOWER: 0.68,
  EQ: 0.58,
  PHYS: 0.62,
  FENTON: 0.62,
  UASB: 0.54,
  ANOX: 0.58,
  AERO: 0.52,
  OX_DITCH: 0.58,
  SBR: 0.60,
  MBBR: 0.62,
  MBR: 0.60,
  CLAR: 0.50,
  LAMELLA: 0.56,
  FILTER: 0.64,
  UF: 0.68,
  NF: 0.64,
  RO: 0.64,
  DISINF: 0.56,
  SLUDGE: 0.58,
};

/**
 * Tính hệ số tỷ lệ mét thực tế (sx, sy, sz) cho từng bể:
 * - Các bể đã tự dựng lại hình học theo mét trong stage1/2/3Models (SCR, OIL, EQ, PHYS, FENTON, UASB,
 *   ANOX, AERO, CLAR, LAMELLA, FILTER, DISINF, SLUDGE, AER_TOWER) giữ cố định hệ số mét gốc
 *   (KHÔNG co cứng lại theo Box3!), chỉ bổ sung nở chiều cao nhẹ khi tăng thể tích/thời gian lưu.
 * - Các bể có hình học cố định trong stage3Models (OX_DITCH, SBR, MBBR, MBR, UF, NF, RO)
 *   nở tỷ lệ 3D thực theo căn bậc 3 của thể tích / công suất.
 */
export function getRealWorldTankScale(moduleType, params = {}) {
  const base = METRIC_BASE_SCALE_BY_TYPE[moduleType] ?? 0.58;
  const p = params || {};

  switch (moduleType) {
    case 'SCR': {
      // stage1Models đã dựng đúng Wc = channelWidthM (0.15..1.5m), giữ cố định tỷ lệ mét!
      return { sx: base, sy: base, sz: base };
    }
    case 'EQ': {
      // stage1Models đã nở L, D theo hrtHours; nở thêm chiều cao nhẹ theo hrtHours
      const hrt = clamp(Number(p.hrtHours) || 6, 1, 14);
      const hy = clamp(0.86 + (hrt / 6) * 0.14, 0.82, 1.24);
      return { sx: base, sy: base * hy, sz: base };
    }
    case 'AERO': {
      // stage2Models đã nở L (4..12m), D (2.5..6.2m) theo volumeM3; giữ tỷ lệ mét thật + nở nhẹ H
      const vol = clamp(Number(p.volumeM3) || 180, 25, 2500);
      const hy = clamp(0.86 + Math.pow(vol / 180, 0.14) * 0.14, 0.84, 1.22);
      return { sx: base, sy: base * hy, sz: base };
    }
    case 'CLAR':
    case 'LAMELLA': {
      // stage2Models đã nở bán kính rad (2.1..5.6m) hoặc W,D theo surfaceAreaM2!
      const area = clamp(Number(p.surfaceAreaM2) || 28, 6, 220);
      const hy = clamp(0.9 + Math.pow(area / 30, 0.12) * 0.1, 0.86, 1.18);
      return { sx: base, sy: base * hy, sz: base };
    }
    case 'UASB': {
      const vol = clamp(Number(p.volumeM3) || 450, 50, 2500);
      const hy = clamp(0.88 + Math.pow(vol / 450, 0.16) * 0.12, 0.84, 1.22);
      return { sx: base, sy: base * hy, sz: base };
    }
    case 'AER_TOWER': {
      // stage3Models đã dựng đúng H = towerHeightM (2.5..5.5m)
      return { sx: base, sy: base, sz: base };
    }
    case 'OX_DITCH': {
      const vol = clamp(Number(p.volumeM3) || 260, 60, 3200);
      const f = clamp(Math.pow(vol / 260, 1 / 3), 0.72, 1.55);
      return { sx: base * f, sy: base * (0.88 + (f - 1) * 0.45), sz: base * f };
    }
    case 'SBR': {
      const vol = clamp(Number(p.volumeM3) || 200, 40, 2500);
      const f = clamp(Math.pow(vol / 200, 1 / 3), 0.72, 1.55);
      return { sx: base * f, sy: base * (0.88 + (f - 1) * 0.45), sz: base * f };
    }
    case 'MBBR':
    case 'MBR': {
      const vol = clamp(Number(p.volumeM3) || 140, 30, 1800);
      const f = clamp(Math.pow(vol / 140, 1 / 3), 0.74, 1.52);
      return { sx: base * f, sy: base * (0.9 + (f - 1) * 0.4), sz: base * f };
    }
    case 'UF': {
      const flux = clamp(Number(p.fluxLmh) || 55, 25, 110);
      // Thông lượng thấp cần nhiều mô-đun màng hơn -> cụm khung lớn hơn
      const f = clamp(Math.sqrt(55 / flux), 0.82, 1.32);
      return { sx: base * f, sy: base, sz: base * f };
    }
    case 'NF':
    case 'RO': {
      const bar = clamp(Number(p.pressureBar) || 14, 6, 30);
      const f = clamp(0.86 + (bar / 16) * 0.16, 0.84, 1.24);
      return { sx: base * f, sy: base * (0.94 + (f - 1) * 0.35), sz: base * f };
    }
    default:
      return { sx: base, sy: base, sz: base };
  }
}
