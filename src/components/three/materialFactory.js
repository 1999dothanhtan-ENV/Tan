/**
 * WWTP Design 3D — Chặng 3
 * Bộ tạo chất liệu PBR & Texture thủ tục (CanvasTexture, không cần ảnh ngoài).
 *  - BTCT / BTCT_EPOXY / CT3_SON / SUS304 / SUS316 (vân ăn mòn mượt, tự nhiên)
 *  - Mặt nước động đọc visualEffects.waterColorHex + turbidity từ designEvaluator
 *  - Vân đất/bùn nứt cho Sân phơi bùn & sỏi/cát/than cho Bồn lọc áp lực
 *  - disposeObject3D(): dọn sạch geometry / material / texture chống rò rỉ GPU
 */
import * as THREE from 'three';
import { MATERIALS } from '../../designEngine/materials.js';

// ---------------------------------------------------------------------------
// Helpers & Smooth Procedural Value Noise (không còn đốm tròn thô)
// ---------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, period, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmTile(u, v, baseFreq, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise2D(u * freq, v * freq, freq, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

let globalMaxAnisotropy = 8;

export function setMaxAnisotropy(val) {
  const n = Math.floor(Number(val) || 4);
  globalMaxAnisotropy = Math.max(1, Math.min(16, n));
  return globalMaxAnisotropy;
}

export function getMaxAnisotropy() {
  return globalMaxAnisotropy;
}

export function applyMaxAnisotropy(root, maxAniso = globalMaxAnisotropy) {
  if (!root) return;
  const aniso = Math.max(1, Math.min(16, Math.floor(Number(maxAniso) || globalMaxAnisotropy)));
  root.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat) continue;
      for (const key of TEXTURE_KEYS) {
        const tex = mat[key];
        if (tex && tex.isTexture && tex.anisotropy < aniso) {
          tex.anisotropy = aniso;
          tex.needsUpdate = true;
        }
      }
    }
  });
}

function makeCanvas(size) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

const STATIC_TEX_CACHE = new Map();
const CANVAS_CACHE = new Map();

function toTexture(canvas, { srgb = true, repeat = true, anisotropy = null, keepAlive = false } = {}) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy != null ? Math.min(globalMaxAnisotropy, anisotropy) : globalMaxAnisotropy;
  if (keepAlive) tex.userData.keepAlive = true;
  tex.needsUpdate = true;
  return tex;
}

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

export function mixHex(a, b, w) {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return ca.lerp(cb, clamp01(w));
}

export function isCivilMaterial(id) {
  return id === 'BTCT' || id === 'BTCT_EPOXY';
}

// ---------------------------------------------------------------------------
// Texture: Bê tông BTCT (vân fbm mịn + mạch cốp pha + nứt/ăn mòn tự nhiên)
// ---------------------------------------------------------------------------
export function createConcreteTexture({ corrosionVisual = 'none', corrosionLevel = 0, seed = 11 } = {}) {
  const L = clamp01(corrosionLevel);
  const cacheKey = `concrete|${corrosionVisual}|${Math.round(L * 10)}|${seed}`;
  if (STATIC_TEX_CACHE.has(cacheKey)) return STATIC_TEX_CACHE.get(cacheKey);
  const S = 512;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed);
  const isSpall = corrosionVisual === 'spalling_cracks';

  // Nền bê tông fbm mịn theo pixel (không đốm tròn thô)
  const img = g.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const n1 = fbmTile(u, v, 4, 4, seed);
      const n2 = fbmTile(u, v, 16, 3, seed + 101);
      const fine = (hash2(x, y, seed + 7) - 0.5) * 19;
      let r = 136 + (n1 - 0.5) * 44 + (n2 - 0.5) * 24 + fine;
      let gr = 142 + (n1 - 0.5) * 44 + (n2 - 0.5) * 24 + fine;
      let b = 150 + (n1 - 0.5) * 40 + (n2 - 0.5) * 22 + fine;

      if (isSpall) {
        // Ố ẩm + rêu sunfat + phong hóa axit loang mềm hữu cơ
        const stain = fbmTile(u, v * 0.75, 4, 4, seed + 221);
        const streak = fbmTile(u * 2.5, v * 0.45, 6, 3, seed + 307);
        const dampMask = clamp01((stain * 0.65 + streak * 0.35 - (0.58 - L * 0.28)) * 3.2);
        const mossMask = clamp01((fbmTile(u, v, 6, 4, seed + 409) - (0.66 - L * 0.22)) * 4.0) * L;
        // ố ẩm sậm nâu rêu
        r = r * (1 - dampMask * 0.38) + 88 * (dampMask * 0.38);
        gr = gr * (1 - dampMask * 0.34) + 86 * (dampMask * 0.34);
        b = b * (1 - dampMask * 0.42) + 64 * (dampMask * 0.42);
        // mảng rêu ẩm/axit mịn
        r = r * (1 - mossMask * 0.48) + 74 * (mossMask * 0.48);
        gr = gr * (1 - mossMask * 0.38) + 96 * (mossMask * 0.38);
        b = b * (1 - mossMask * 0.52) + 52 * (mossMask * 0.52);
      }

      const idx = (y * S + x) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, gr));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // lỗ bọt khí siêu nhỏ tự nhiên của bê tông đổ tại chỗ
  for (let i = 0; i < 140; i++) {
    g.fillStyle = `rgba(38,42,48,${0.18 + rnd() * 0.25})`;
    g.beginPath();
    g.arc(rnd() * S, rnd() * S, 0.5 + rnd() * 1.1, 0, Math.PI * 2);
    g.fill();
  }

  // vết ghép cốp pha (2 tấm × 2 tấm) + lỗ ty sắc nét
  for (let k = 0; k <= 2; k++) {
    const p = k * (S / 2);
    g.fillStyle = 'rgba(22,26,32,0.56)';
    g.fillRect(p - 0.9, 0, 2.0, S);
    g.fillRect(0, p - 0.9, S, 2.0);
    g.fillStyle = 'rgba(232,238,246,0.22)';
    g.fillRect(p + 1.1, 0, 1.3, S);
    g.fillRect(0, p + 1.1, S, 1.3);
  }
  const ties = [];
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (const [ox, oy] of [[0.22, 0.25], [0.78, 0.25], [0.22, 0.75], [0.78, 0.75]]) {
        ties.push([(ix + ox) * (S / 2), (iy + oy) * (S / 2)]);
      }
    }
  }
  ties.forEach(([x, y]) => {
    g.fillStyle = 'rgba(34,38,44,0.72)';
    g.beginPath();
    g.arc(x, y, 3.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(210,215,222,0.22)';
    g.lineWidth = 0.9;
    g.stroke();
  });

  if (isSpall) {
    // vệt rỉ mảnh chảy từ lỗ ty & khe cốp pha
    ties.forEach(([x, y]) => {
      if (rnd() > 0.3 + L * 0.55) return;
      const len = 35 + rnd() * 125 * (0.4 + L);
      const grad = g.createLinearGradient(x, y, x + (rnd() - 0.5) * 6, y + len);
      grad.addColorStop(0, `rgba(116,58,24,${0.32 + L * 0.28})`);
      grad.addColorStop(0.5, `rgba(116,58,24,${0.14 + L * 0.14})`);
      grad.addColorStop(1, 'rgba(116,58,24,0)');
      g.fillStyle = grad;
      g.fillRect(x - 2, y, 4, len);
    });

    // vết nứt chân chim mảnh, phân nhánh có viền sáng nhẹ tạo chiều sâu
    const cracks = Math.round(4 + L * 18);
    const walk = (x, y, ang, steps, width, depth) => {
      const pts = [[x, y]];
      let cx = x, cy = y, a = ang;
      for (let s = 0; s < steps; s++) {
        a += (rnd() - 0.5) * 0.65;
        cx += Math.cos(a) * (3 + rnd() * 5);
        cy += Math.sin(a) * (3 + rnd() * 5);
        pts.push([cx, cy]);
        if (depth < 2 && rnd() < 0.08) {
          walk(cx, cy, a + (rnd() > 0.5 ? 1 : -1) * (0.4 + rnd() * 0.8), Math.floor(steps * 0.52), width * 0.62, depth + 1);
        }
      }
      // viền sáng cạnh mép nứt
      g.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px + 0.8, py + 0.8) : g.lineTo(px + 0.8, py + 0.8)));
      g.strokeStyle = 'rgba(220,224,230,0.22)';
      g.lineWidth = width + 0.8;
      g.stroke();
      // khe nứt chính tối mảnh
      g.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
      g.strokeStyle = `rgba(22,24,28,${0.62 + L * 0.28})`;
      g.lineWidth = width;
      g.stroke();
    };
    for (let i = 0; i < cracks; i++) {
      walk(rnd() * S, rnd() * S, rnd() * Math.PI * 2, 16 + Math.floor(rnd() * 24), 0.7 + rnd() * 1.1 * (0.5 + L), 0);
    }

    // mảng bong vữa tinh tế (mép gãy tự nhiên, hở lớp vữa tối & thép rỉ mờ)
    const spalls = L > 0.3 ? Math.round(L * 5) : 0;
    for (let i = 0; i < spalls; i++) {
      const cx = rnd() * S, cy = rnd() * S, rx = 14 + rnd() * 24 * (0.5 + L), ry = 8 + rnd() * 14 * (0.5 + L);
      g.save();
      g.beginPath();
      const pts = 16;
      for (let k = 0; k < pts; k++) {
        const a = (k / pts) * Math.PI * 2;
        const jit = 0.68 + rnd() * 0.52;
        const px = cx + Math.cos(a) * rx * jit;
        const py = cy + Math.sin(a) * ry * jit;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = 'rgba(66,61,56,0.88)';
      g.fill();
      g.clip();
      // cốt liệu bên trong vết bong
      for (let m = 0; m < 45; m++) {
        const v = 50 + Math.floor(rnd() * 55);
        g.fillStyle = `rgba(${v},${v - 4},${v - 8},0.65)`;
        g.fillRect(cx - rx + rnd() * rx * 2, cy - ry + rnd() * ry * 2, 1.5 + rnd() * 2.5, 1.5 + rnd() * 2.5);
      }
      // 1-2 thanh cốt thép lộ rỉ
      g.strokeStyle = 'rgba(138,62,24,0.85)';
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(cx - rx * 0.9, cy - ry * 0.2);
      g.lineTo(cx + rx * 0.9, cy - ry * 0.2);
      g.moveTo(cx - rx * 0.9, cy + ry * 0.35);
      g.lineTo(cx + rx * 0.9, cy + ry * 0.35);
      g.stroke();
      g.restore();

      // bóng đổ & mép sáng quanh vết bong
      g.strokeStyle = 'rgba(215,220,226,0.28)';
      g.lineWidth = 1.1;
      g.stroke();
    }
  }
  const tex = toTexture(cv, { keepAlive: true });
  if (tex) STATIC_TEX_CACHE.set(cacheKey, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Texture: Bê tông phủ Epoxy (nhẵn, bóng kỹ thuật, màu xanh xám sạch)
// ---------------------------------------------------------------------------
export function createEpoxyTexture({ seed = 23 } = {}) {
  const cacheKey = `epoxy|${seed}`;
  if (STATIC_TEX_CACHE.has(cacheKey)) return STATIC_TEX_CACHE.get(cacheKey);
  const S = 512;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed);
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#5a7d91');
  grad.addColorStop(0.5, '#688ea3');
  grad.addColorStop(1, '#547488');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 30; i++) {
    const x = rnd() * S, y = rnd() * S, r = 60 + rnd() * 120;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rnd() > 0.5 ? 'rgba(220,238,248,0.06)' : 'rgba(18,38,52,0.06)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${rnd() * 0.04})`;
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1);
  }
  g.fillStyle = 'rgba(28,48,62,0.22)';
  g.fillRect(S / 2 - 0.5, 0, 1, S);
  g.fillRect(0, S / 2 - 0.5, S, 1);
  const tex = toTexture(cv, { keepAlive: true });
  if (tex) STATIC_TEX_CACHE.set(cacheKey, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Texture: Kim loại (CT3_SON / SUS304 / SUS316) + rỉ sét hữu cơ fbm (KHÔNG đốm tròn thô)
// ---------------------------------------------------------------------------
export function createMetalTexture({ materialId = 'SUS304', corrosionVisual = 'none', corrosionLevel = 0, seed = 37 } = {}) {
  const L = clamp01(corrosionLevel);
  const cacheKey = `metal|${materialId}|${corrosionVisual}|${Math.round(L * 10)}|${seed}`;
  if (STATIC_TEX_CACHE.has(cacheKey)) return STATIC_TEX_CACHE.get(cacheKey);
  const S = 512;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed + materialId.length * 7);
  const preset = (MATERIALS[materialId] || MATERIALS.SUS304).pbrPreset;
  const baseCol = new THREE.Color(preset.baseColor);
  const br0 = baseCol.r * 255;
  const bg0 = baseCol.g * 255;
  const bb0 = baseCol.b * 255;

  const img = g.createImageData(S, S);
  const data = img.data;
  const isSteel = materialId === 'CT3_SON';

  for (let y = 0; y < S; y++) {
    const v = y / S;
    // xước hairline ngang sắc nét cho inox
    const hairline = isSteel ? 0 : (valueNoise2D(0.5, v * 160, 160, seed + 5) - 0.5) * 24;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let r = br0 + hairline;
      let gr = bg0 + hairline;
      let b = bb0 + hairline + (isSteel ? 0 : 3);

      if (isSteel) {
        const coat = (fbmTile(u, v, 8, 3, seed + 13) - 0.5) * 18;
        r += coat; gr += coat; b += coat;
      } else {
        const sheen = Math.sin(u * Math.PI) * 22 + (fbmTile(u * 0.5, v * 2, 6, 2, seed + 19) - 0.5) * 12;
        r += sheen; gr += sheen; b += sheen;
      }

      if (corrosionVisual === 'heavy_rust') {
        // Rỉ sét loang hữu cơ nhiều tầng (fbm + vệt chảy dọc mềm)
        const nBroad = fbmTile(u, v, 4, 4, seed + 71);
        const nDetail = fbmTile(u, v, 16, 3, seed + 131);
        const nStreak = fbmTile(u * 2.2, v * 0.4, 8, 3, seed + 197);
        const threshold = 0.62 - L * 0.34;
        const rustMask = clamp01((nBroad * 0.58 + nDetail * 0.24 + nStreak * 0.18 - threshold) * 3.8);
        if (rustMask > 0.01) {
          const oxideVar = fbmTile(u, v, 10, 3, seed + 251);
          // pha trộn giữa rỉ nâu đậm (#58220c), nâu cam (#9c3d15), và rỉ cam sáng (#c45d1f)
          const oxR = 92 + oxideVar * 102 + (nDetail - 0.5) * 28;
          const oxG = 34 + oxideVar * 54 + (nDetail - 0.5) * 16;
          const oxB = 12 + oxideVar * 18;
          const w = Math.pow(rustMask, 0.82);
          r = r * (1 - w) + oxR * w;
          gr = gr * (1 - w) + oxG * w;
          b = b * (1 - w) + oxB * w;
        }
      } else if (corrosionVisual === 'pitting_rust') {
        // Rỉ lỗ mảnh tự nhiên + quầng oxy hóa mịn quanh vết rỉ
        const nPit = fbmTile(u, v, 14, 4, seed + 313);
        const nHalo = fbmTile(u, v * 0.6, 8, 3, seed + 359);
        const haloW = clamp01((nPit * 0.7 + nHalo * 0.3 - (0.68 - L * 0.16)) * 4.5);
        const coreW = clamp01((nPit - (0.76 - L * 0.1)) * 9.5);
        if (haloW > 0.01) {
          r = r * (1 - haloW * 0.65) + 152 * (haloW * 0.65);
          gr = gr * (1 - haloW * 0.65) + 74 * (haloW * 0.65);
          b = b * (1 - haloW * 0.65) + 24 * (haloW * 0.65);
        }
        if (coreW > 0.01) {
          r = r * (1 - coreW * 0.85) + 64 * (coreW * 0.85);
          gr = gr * (1 - coreW * 0.85) + 26 * (coreW * 0.85);
          b = b * (1 - coreW * 0.85) + 10 * (coreW * 0.85);
        }
      } else if (corrosionVisual === 'light_rust') {
        const nLight = fbmTile(u, v, 8, 3, seed + 419);
        const w = clamp01((nLight - (0.72 - L * 0.15)) * 3.2) * 0.55;
        r = r * (1 - w) + 158 * w;
        gr = gr * (1 - w) + 78 * w;
        b = b * (1 - w) + 28 * w;
      }

      const idx = (y * S + x) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, gr));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // thêm vệt chảy rỉ rất mảnh (dọc theo trọng lực) cho heavy_rust / pitting_rust
  if (corrosionVisual === 'heavy_rust' || corrosionVisual === 'pitting_rust') {
    const streaks = corrosionVisual === 'heavy_rust' ? Math.round(14 + 24 * L) : Math.round(6 + 12 * L);
    for (let i = 0; i < streaks; i++) {
      const x = rnd() * S, y = rnd() * S, len = 28 + rnd() * 110;
      const grad = g.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, `rgba(124,48,14,${0.25 + L * 0.3})`);
      grad.addColorStop(1, 'rgba(124,48,14,0)');
      g.fillStyle = grad;
      g.fillRect(x, y, 1 + rnd() * 2.2, len);
    }
  }

  const tex = toTexture(cv, { keepAlive: true });
  if (tex) STATIC_TEX_CACHE.set(cacheKey, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Texture: Bùn nứt phơi khô (cho Sân phơi bùn drying_bed)
// ---------------------------------------------------------------------------
export function createCrackedSludgeTexture(seed = 91) {
  const cacheKey = `sludge|${seed}`;
  if (CANVAS_CACHE.has(cacheKey)) return toTexture(CANVAS_CACHE.get(cacheKey));
  const S = 512;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed);
  g.fillStyle = '#534131';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2400; i++) {
    const v = 55 + Math.floor(rnd() * 48);
    g.fillStyle = `rgba(${v + 18},${v + 6},${v - 8},${0.16 + rnd() * 0.2})`;
    g.fillRect(rnd() * S, rnd() * S, 1.5 + rnd() * 3, 1.5 + rnd() * 3);
  }
  // mạng lưới đường nứt chân chim Voronoi đơn giản
  const pts = Array.from({ length: 28 }, () => [rnd() * S, rnd() * S]);
  g.strokeStyle = 'rgba(20,14,10,0.88)';
  g.lineWidth = 3.2;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
      const dist = Math.hypot(dx, dy);
      if (dist < 130) {
        g.beginPath();
        g.moveTo(pts[i][0], pts[i][1]);
        g.lineTo((pts[i][0] + pts[j][0]) / 2 + (rnd() - 0.5) * 14, (pts[i][1] + pts[j][1]) / 2 + (rnd() - 0.5) * 14);
        g.lineTo(pts[j][0], pts[j][1]);
        g.stroke();
      }
    }
  }
  CANVAS_CACHE.set(cacheKey, cv);
  return toTexture(cv);
}

// ---------------------------------------------------------------------------
// Texture: Vật liệu lọc phân lớp (sỏi / cát / than hoạt tính)
// ---------------------------------------------------------------------------
export function createMediaLayerTexture(kind = 'sand', seed = 43) {
  const cacheKey = `media|${kind}|${seed}`;
  if (CANVAS_CACHE.has(cacheKey)) return toTexture(CANVAS_CACHE.get(cacheKey));
  const S = 256;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed + kind.length * 13);
  if (kind === 'gravel') {
    g.fillStyle = '#7c766b';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) {
      const v = 90 + Math.floor(rnd() * 95);
      g.fillStyle = `rgb(${v + 8},${v + 4},${v - 4})`;
      g.beginPath();
      g.ellipse(rnd() * S, rnd() * S, 4 + rnd() * 7, 3 + rnd() * 5, rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(30,28,24,0.35)';
      g.lineWidth = 0.8;
      g.stroke();
    }
  } else if (kind === 'carbon') {
    g.fillStyle = '#1b1e23';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2400; i++) {
      const v = 16 + Math.floor(rnd() * 44);
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      g.fillRect(rnd() * S, rnd() * S, 1.5 + rnd() * 3.2, 1.5 + rnd() * 2.8);
    }
  } else {
    g.fillStyle = '#d4b572';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 3200; i++) {
      const v = 175 + Math.floor(rnd() * 65);
      g.fillStyle = `rgba(${v},${v - 22},${v - 75},0.65)`;
      g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2.2, 1 + rnd() * 2.2);
    }
  }
  CANVAS_CACHE.set(cacheKey, cv);
  return toTexture(cv);
}

// ---------------------------------------------------------------------------
// Texture: normal map gợn sóng nước (thủ tục)
// ---------------------------------------------------------------------------
export function createWaterNormalTexture() {
  if (CANVAS_CACHE.has('waterNormal')) return toTexture(CANVAS_CACHE.get('waterNormal'), { srgb: false });
  const S = 256;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const img = g.createImageData(S, S);
  const h = new Float32Array(S * S);
  const TWO = Math.PI * 2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      h[y * S + x] =
        Math.sin(TWO * (u * 3 + v * 2)) * 0.5 +
        Math.sin(TWO * (u * 5 - v * 4) + 1.3) * 0.3 +
        Math.sin(TWO * (u * 9 + v * 7) + 2.1) * 0.18 +
        Math.sin(TWO * (u * 13 - v * 11) + 0.4) * 0.1;
    }
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const l = h[y * S + ((x - 1 + S) % S)], r = h[y * S + ((x + 1) % S)];
      const u = h[((y - 1 + S) % S) * S + x], d = h[((y + 1) % S) * S + x];
      const nx = (l - r) * 0.9, ny = (u - d) * 0.9, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * S + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  CANVAS_CACHE.set('waterNormal', cv);
  return toTexture(cv, { srgb: false });
}

// ---------------------------------------------------------------------------
// Texture: Vệt dòng chảy & bọt trắng dọc trục V (cuộn liên tục theo uv.offset.y)
// ---------------------------------------------------------------------------
export function createFlowTexture(seed = 73) {
  const S = 256;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed);

  // Nền trắng trong nhẹ để nhân màu trực tiếp theo material.color
  g.fillStyle = 'rgba(218, 232, 244, 0.72)';
  g.fillRect(0, 0, S, S);

  // Vệt dòng chảy mượt dọc trục V (trục Y của canvas), lặp liền mạch theo chiều dọc
  for (let i = 0; i < 42; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const w = 3 + rnd() * 11;
    const h = 42 + rnd() * 110;
    const alpha = 0.18 + rnd() * 0.42;
    const drawStreak = (oy) => {
      const grad = g.createLinearGradient(x, oy, x, oy + h);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.28, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(0.72, `rgba(240,250,255,${alpha * 0.85})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(x - w / 2, oy, w, h);
    };
    drawStreak(y);
    if (y + h > S) drawStreak(y - S);
  }

  // Bọt trắng li ti kéo dài dọc trục V tạo cảm giác tia nước đổ sinh động
  for (let i = 0; i < 110; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const rx = 1.2 + rnd() * 2.8;
    const ry = 3.5 + rnd() * 10;
    const a = 0.25 + rnd() * 0.55;
    g.fillStyle = `rgba(255,255,255,${a})`;
    const drawDot = (oy) => {
      g.beginPath();
      g.ellipse(x, oy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    drawDot(y);
    if (y + ry > S) drawDot(y - S);
    if (y - ry < 0) drawDot(y + S);
  }

  return toTexture(cv, { srgb: true, repeat: true });
}

// ---------------------------------------------------------------------------
// Texture: Sàn nhà xưởng Epoxy công nghiệp (xám satin + mạch co giãn + hạt chống trượt)
// ---------------------------------------------------------------------------
export function createIndustrialEpoxyFloorTexture(seed = 61) {
  const S = 512;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed);

  const img = g.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const n1 = fbmTile(u, v, 4, 3, seed);
      const n2 = fbmTile(u, v, 14, 2, seed + 47);
      const speck = (hash2(x, y, seed + 9) - 0.5) * 10;
      const base = 104 + (n1 - 0.5) * 16 + (n2 - 0.5) * 8 + speck;
      const idx = (y * S + x) * 4;
      d[idx] = Math.max(0, Math.min(255, base - 4));
      d[idx + 1] = Math.max(0, Math.min(255, base + 2));
      d[idx + 2] = Math.max(0, Math.min(255, base + 10));
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Hạt quartz chống trượt siêu mịn trên nền epoxy
  for (let i = 0; i < 1200; i++) {
    const bright = rnd() > 0.45;
    g.fillStyle = bright ? `rgba(225,236,248,${0.05 + rnd() * 0.08})` : `rgba(22,30,42,${0.05 + rnd() * 0.08})`;
    g.fillRect(rnd() * S, rnd() * S, 1.2 + rnd() * 1.6, 1.2 + rnd() * 1.6);
  }

  // Mạch cắt co giãn sàn công nghiệp (2x2 ô)
  for (let k = 0; k <= 2; k++) {
    const p = k * (S / 2);
    g.fillStyle = 'rgba(18, 26, 36, 0.48)';
    g.fillRect(p - 1, 0, 2.2, S);
    g.fillRect(0, p - 1, S, 2.2);
    g.fillStyle = 'rgba(200, 218, 236, 0.12)';
    g.fillRect(p + 1.2, 0, 1.2, S);
    g.fillRect(0, p + 1.2, S, 1.2);
  }

  return toTexture(cv, { srgb: true, repeat: true });
}

// ---------------------------------------------------------------------------
// Texture: Vạch kẻ an toàn công nghiệp sọc vàng-đen 45 độ
// ---------------------------------------------------------------------------
export function createHazardStripeTexture() {
  const S = 256;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  g.fillStyle = '#eab308';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#141820';
  const step = 64;
  for (let i = -S; i < S * 2; i += step) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + step * 0.48, 0);
    g.lineTo(i + step * 0.48 - S, S);
    g.lineTo(i - S, S);
    g.closePath();
    g.fill();
  }
  // đường viền vàng mảnh 2 mép
  g.fillStyle = '#facc15';
  g.fillRect(0, 0, S, 12);
  g.fillRect(0, S - 12, S, 12);
  return toTexture(cv, { srgb: true, repeat: true });
}

// ---------------------------------------------------------------------------
// Texture: Nắp song sắt rãnh thoát nước sàn công nghiệp (steel floor grating)
// ---------------------------------------------------------------------------
export function createDrainGrateTexture() {
  const S = 256;
  const cv = makeCanvas(S);
  if (!cv) return null;
  const g = cv.getContext('2d');
  // lòng rãnh tối sâu bên dưới
  g.fillStyle = '#0c121b';
  g.fillRect(0, 0, S, S);
  // khung thép viền ngoài
  g.fillStyle = '#5a6878';
  g.fillRect(0, 0, S, 16);
  g.fillRect(0, S - 16, S, 16);
  // thanh nan chịu lực song song
  for (let x = 0; x < S; x += 24) {
    g.fillStyle = '#7c8b9c';
    g.fillRect(x, 12, 8, S - 24);
    g.fillStyle = '#a3b3c4';
    g.fillRect(x + 1, 12, 2, S - 24);
  }
  // thanh ngang liên kết
  for (let y = 32; y < S - 20; y += 64) {
    g.fillStyle = '#64748b';
    g.fillRect(0, y, S, 7);
  }
  return toTexture(cv, { srgb: true, repeat: true });
}

// ---------------------------------------------------------------------------
// Vật liệu kết cấu / thiết bị theo materialId
// ---------------------------------------------------------------------------
export function createStructuralMaterial(materialId = 'BTCT', corrosionVisual = 'none', corrosionLevel = 0) {
  const preset = (MATERIALS[materialId] || MATERIALS.BTCT).pbrPreset;
  const L = clamp01(corrosionLevel);

  if (materialId === 'BTCT') {
    const map = createConcreteTexture({ corrosionVisual, corrosionLevel: L });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: map || null,
      bumpMap: map || null,
      bumpScale: corrosionVisual === 'spalling_cracks' ? 0.058 : 0.03,
      roughness: Math.min(0.92, preset.roughness),
      metalness: preset.metalness,
      envMapIntensity: 0.88,
    });
    if (!map) mat.color.set(preset.baseColor);
    mat.userData.materialId = materialId;
    return mat;
  }
  if (materialId === 'BTCT_EPOXY') {
    const map = createEpoxyTexture();
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: map || null,
      roughness: Math.max(0.16, preset.roughness - 0.12),
      metalness: 0.1,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.28,
    });
    if (!map) mat.color.set('#5f7a8a');
    mat.userData.materialId = materialId;
    return mat;
  }
  // kim loại (CT3_SON / SUS304 / SUS316)
  const rusty = corrosionVisual === 'heavy_rust' || corrosionVisual === 'pitting_rust' || corrosionVisual === 'light_rust';
  const cover = corrosionVisual === 'heavy_rust' ? 0.38 + 0.58 * L : corrosionVisual === 'pitting_rust' ? 0.14 + 0.45 * L : 0.08 * L;
  const map = createMetalTexture({ materialId, corrosionVisual, corrosionLevel: L });
  const baseRough = materialId === 'CT3_SON' ? Math.max(0.32, preset.roughness - 0.06) : Math.max(0.14, preset.roughness - 0.08);
  const baseMetal = materialId === 'CT3_SON' ? Math.min(0.75, preset.metalness + 0.06) : Math.min(0.96, preset.metalness + 0.04);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: map || null,
    bumpMap: map || null,
    bumpScale: rusty ? 0.028 : 0.008,
    roughness: Math.min(0.95, baseRough + (rusty ? cover * 0.46 : 0)),
    metalness: Math.max(0.08, baseMetal * (1 - (rusty ? cover * 0.74 : 0))),
    envMapIntensity: materialId === 'CT3_SON' ? 1.35 : 1.75,
  });
  if (!map) mat.color.set(rusty ? '#8a4a24' : preset.baseColor);
  mat.userData.materialId = materialId;
  return mat;
}

// Vật liệu phụ trợ (không phụ thuộc thiết kế)
export function createPlainMaterial(hex, { roughness = 0.52, metalness = 0.15, emissive = null, emissiveIntensity = 0, envMapIntensity = 1.15 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness, envMapIntensity });
  if (emissive) {
    m.emissive = new THREE.Color(emissive);
    m.emissiveIntensity = emissiveIntensity;
  }
  return m;
}

export function createGlassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xd8effa,
    transparent: true,
    opacity: 0.12,
    roughness: 0.03,
    metalness: 0,
    clearcoat: 1,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------------------
// Mặt nước động
// ---------------------------------------------------------------------------
export function createWaterMaterial(visualEffects = {}) {
  const normalMap = createWaterNormalTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visualEffects.waterColorHex || '#38bdf8'),
    transparent: true,
    opacity: 0.5,
    roughness: 0.06,
    metalness: 0.02,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    ior: 1.33,
    envMapIntensity: 1.38,
    normalMap: normalMap || null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    depthWrite: false,
  });
  if (normalMap) normalMap.repeat.set(3, 3);
  mat.userData.currentColor = mat.color.clone();
  updateWaterMaterial(mat, visualEffects, 0, 10);
  mat.color.copy(mat.userData.targetColor);
  mat.opacity = mat.userData.targetOpacity;
  return mat;
}

export function updateWaterMaterial(mat, ve = {}, dt = 0.016, rate = 4, colorOverrideHex = null) {
  const tur = clamp01(ve.turbidity ?? 0.1);
  const state = ve.waterQualityState || 'normal';
  const target = new THREE.Color(colorOverrideHex || ve.waterColorHex || '#38bdf8');
  let opacity = 0.34 + Math.pow(tur, 0.8) * 0.62;
  let roughness = 0.04 + tur * 0.36;
  let clearcoat = 1 - tur * 0.58;

  if (state === 'septic_black_dead') {
    target.lerp(new THREE.Color('#070b08'), 0.84);
    opacity = 0.97;
    roughness = 0.48;
    clearcoat = 0.28;
  } else if (state === 'oily_slick') {
    target.lerp(new THREE.Color('#b9801f'), 0.5);
    opacity = Math.max(opacity, 0.82);
    roughness = 0.2;
  } else if (state === 'bulking_brown_foam') {
    target.lerp(new THREE.Color('#7a5a35'), 0.42);
    opacity = Math.max(opacity, 0.78);
  }

  mat.userData.targetColor = target;
  mat.userData.targetOpacity = opacity;
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  mat.color.lerp(target, k);
  mat.opacity += (opacity - mat.opacity) * k;
  mat.roughness += (roughness - mat.roughness) * k;
  mat.clearcoat += (clearcoat - mat.clearcoat) * k;
  if (mat.normalMap) {
    mat.normalMap.offset.x = (mat.normalMap.offset.x + dt * 0.012) % 1;
    mat.normalMap.offset.y = (mat.normalMap.offset.y + dt * 0.007) % 1;
  }
}

// ---------------------------------------------------------------------------
// Dọn bộ nhớ GPU
// ---------------------------------------------------------------------------
const TEXTURE_KEYS = [
  'map', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
  'alphaMap', 'aoMap', 'envMap', 'lightMap', 'displacementMap', 'clearcoatMap',
];

export function disposeMaterial(mat, { textures = true } = {}) {
  if (!mat) return;
  if (Array.isArray(mat)) {
    mat.forEach((m) => disposeMaterial(m, { textures }));
    return;
  }
  if (textures) {
    for (const key of TEXTURE_KEYS) {
      const t = mat[key];
      if (t && t.isTexture && !t.userData?.keepAlive) t.dispose();
    }
  }
  mat.dispose();
}

export function disposeObject3D(root, { materials = true } = {}) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
    if (obj.isInstancedMesh && obj.dispose) obj.dispose();
    if (materials && obj.material) disposeMaterial(obj.material);
  });
  if (materials && root.userData && typeof root.userData.getMaterials === 'function') {
    root.userData.getMaterials().forEach((m) => disposeMaterial(m));
  }
}
