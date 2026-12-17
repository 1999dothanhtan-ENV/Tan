/**
 * WWTP Design 3D — Hệ thống Âm thanh Thủ tục Web Audio (100% không cần file mp3)
 *  - playPlace(): tiếng "bụp" chắc tay khi đặt bể
 *  - playPipe(): tiếng "cạch" kim loại cơ khí khi nối ống
 *  - playWater(): tiếng nước chảy dịu nhẹ khi xả nước
 *  - playWarning(): tiếng còi hụ cảnh báo ngắn khi sốc tải / sự cố
 *  - playBoom(): tiếng nổ trầm + rào bọt vui tai khi bể nổ quá tải
 *  - playWin(): hợp âm chiến thắng + tiếng pháo hoa khi đạt 1–3 Sao
 */

let audioCtx = null;
let soundEnabled = true;

function getCtx() {
  if (!soundEnabled || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled() {
  return soundEnabled;
}

export function setSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
}

/**
 * Tạo buffer nhiễu trắng tái sử dụng cho tiếng nước chảy, tiếng nổ & pháo hoa.
 */
function createNoiseBuffer(ctx, durationSec = 1.0) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Tiếng "bụp" chắc tay khi đặt bể xuống đất.
 */
export function playPlace() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, now);
  osc.frequency.exponentialRampToValueAtTime(52, now + 0.13);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.28, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);

  // Chút tiếng chạm nền nhẹ
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.06);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(420, now);
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.11, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);
}

/**
 * Tiếng "cạch" kim loại giòn tai khi nối ống thành công.
 */
export function playPipe() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  [820, 1260].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    const t0 = now + idx * 0.032;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t0 + 0.065);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.12, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.1);
  });
}

/**
 * Tiếng nước chảy dịu nhẹ khi mở van xả nước nghiệm thu.
 */
export function playWater() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 1.35);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.setValueAtTime(1.4, now);
  bp.frequency.setValueAtTime(340, now);
  bp.frequency.linearRampToValueAtTime(760, now + 0.55);
  bp.frequency.linearRampToValueAtTime(480, now + 1.3);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.14, now + 0.22);
  gain.gain.setValueAtTime(0.12, now + 0.85);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);

  noise.connect(bp);
  bp.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

/**
 * Tiếng còi hụ cảnh báo ngắn khi bước vào pha sốc tải hoặc lỗi kỹ thuật.
 */
export function playWarning() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  [0, 0.22].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const t0 = now + offset;
    osc.frequency.setValueAtTime(660, t0);
    osc.frequency.linearRampToValueAtTime(490, t0 + 0.16);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1500, t0);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.17);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.18);
  });
}

/**
 * Tiếng nổ trầm + rào bọt vui tai khi bể nổ quá tải / vỡ tràn / chết vi sinh.
 */
export function playBoom() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // 1) Trống trầm BÙM
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(125, now);
  sub.frequency.exponentialRampToValueAtTime(28, now + 0.42);
  subGain.gain.setValueAtTime(0.32, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
  sub.connect(subGain);
  subGain.connect(ctx.destination);
  sub.start(now);
  sub.stop(now + 0.48);

  // 2) Rào bọt & vỡ nước
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.52);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1200, now);
  lp.frequency.exponentialRampToValueAtTime(220, now + 0.5);
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.22, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
  noise.connect(lp);
  lp.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);

  // 3) Vài bọt bóng nổ lách tách vui tai
  [0.12, 0.21, 0.31].forEach((offset, i) => {
    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'sine';
    const t0 = now + offset;
    pop.frequency.setValueAtTime(320 + i * 110, t0);
    pop.frequency.exponentialRampToValueAtTime(680 + i * 140, t0 + 0.06);
    pGain.gain.setValueAtTime(0.08, t0);
    pGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
    pop.connect(pGain);
    pGain.connect(ctx.destination);
    pop.start(t0);
    pop.stop(t0 + 0.08);
  });
}

/**
 * Tiếng "ting!" sáng rực cực đã khi chạm cứu bể kịp lúc trong ca trực 15s.
 */
export function playRescue() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const notes = [880, 1318.5, 1760];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 2 ? 'sine' : 'triangle';
    const t0 = now + idx * 0.045;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t0 + 0.14);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.18 - idx * 0.03, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.3);
  });
}

/**
 * Hợp âm chiến thắng + tiếng pháo hoa khi đạt 1–3 Sao.
 */
export function playWin() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Hợp âm Đô trưởng sáng rực (C5 -> E5 -> G5 -> C6)
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const t0 = now + idx * 0.095;
    osc.frequency.setValueAtTime(freq, t0);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.58);
  });

  // 2 tiếng pháo hoa nổ lấp lánh
  [0.45, 0.82].forEach((offset) => {
    const t0 = now + offset;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.28);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1600, t0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.13, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t0);
  });
}

/**
 * Tiếng tính tiền "ka-ching / trừ tiền" sắc nét khi tốn chi phí sửa sự cố hoặc quyết định vận hành.
 */
export function playCashOut() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // 2 tiếng đồng xu kim loại cao + 1 nốt báo trừ tiền
  [1396.9, 1760, 1174.66].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 2 ? 'triangle' : 'sine';
    const t0 = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * (idx === 2 ? 0.92 : 1.03), t0 + 0.16);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(idx === 2 ? 0.14 : 0.18, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.26);
  });
}

/**
 * Tiếng cờ-lê vặn "cạch-cạch" ngắn khi đang đè giữ nút sửa sự cố (3–10 giây).
 */
export function playWrenchTick() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1100, now);
  bp.Q.setValueAtTime(2.0, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

  osc.connect(bp);
  bp.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}
