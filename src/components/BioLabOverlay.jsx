import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Microscope, RotateCcw } from 'lucide-react';

const MICRO_INFO = {
  healthy_vorticella_rotifer: {
    label: 'Bùn khỏe — Vi sinh cân bằng',
    shortTag: 'KHỎE TỐT',
    badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    supernatantLabel: 'Nước trong vắt',
    supernatantColor: 'rgba(56, 189, 248, 0.30)',
    sludgeColor: '#7c5532',
    sludgeTop: '#9a6e44',
    hasScum: false,
    hazeParticles: 0,
    caption: 'Bông bùn đặc gọn, vi sinh bơi khỏe.',
  },
  bulking_filamentous: {
    label: 'Bùn nở sợi (khó lắng)',
    shortTag: 'BÙN NỞ SỢI',
    badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-400/45',
    supernatantLabel: 'Đục + váng nổi',
    supernatantColor: 'rgba(180, 140, 82, 0.42)',
    sludgeColor: '#8a683e',
    sludgeTop: '#b08956',
    hasScum: true,
    hazeParticles: 8,
    caption: 'Vi khuẩn sợi mọc dày làm bùn nổi không lắng được.',
  },
  young_flagellates: {
    label: 'Bùn non (tải cao)',
    shortTag: 'BÙN NON',
    badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-400/45',
    supernatantLabel: 'Đục lờ bông mịn',
    supernatantColor: 'rgba(202, 168, 102, 0.44)',
    sludgeColor: '#8d6e46',
    sludgeTop: '#aa8a5e',
    hasScum: false,
    hazeParticles: 14,
    caption: 'Bông bùn nhỏ rời, nhiều trùng roi bơi nhanh.',
  },
  old_pinfloc: {
    label: 'Bùn già vỡ mịn',
    shortTag: 'BÙN VỠ MỊN',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    supernatantLabel: 'Hơi đục cặn mịn',
    supernatantColor: 'rgba(154, 166, 148, 0.40)',
    sludgeColor: '#5c4630',
    sludgeTop: '#735a40',
    hasScum: false,
    hazeParticles: 24,
    caption: 'Bông bùn già bị vỡ vụn làm nước hơi đục.',
  },
  shock_dead: {
    label: 'Sốc độc — Vi sinh chết',
    shortTag: 'CHẾT VI SINH',
    badgeCls: 'bg-rose-600/30 text-rose-200 border-rose-400/70',
    supernatantLabel: 'Xám đen chết bùn',
    supernatantColor: 'rgba(38, 44, 42, 0.78)',
    sludgeColor: '#252927',
    sludgeTop: '#363b38',
    hasScum: true,
    hazeParticles: 18,
    caption: 'Vi sinh chết hàng loạt do sốc Clo hoặc pH!',
  },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Thị kính Kính hiển vi động vẽ trên Canvas (400× Phase-Contrast)
 */
function MicroscopeCanvas({ state }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return undefined;
    const ctx = cv.getContext('2d');
    const S = cv.width;
    const R = S / 2;
    const rnd = mulberry(state.length * 97 + 17);

    // Khởi tạo quần xã vi sinh cố định theo state
    const flocs = Array.from({ length: state === 'old_pinfloc' ? 42 : state === 'young_flagellates' ? 18 : 9 }, () => ({
      x: R + (rnd() - 0.5) * S * 0.68,
      y: R + (rnd() - 0.5) * S * 0.68,
      r: state === 'old_pinfloc' ? 2.5 + rnd() * 4.5 : state === 'young_flagellates' ? 4 + rnd() * 7 : 13 + rnd() * 14,
      lobes: Array.from({ length: 6 }, () => ({ a: rnd() * Math.PI * 2, d: 0.35 + rnd() * 0.55, s: 0.45 + rnd() * 0.45 })),
      ph: rnd() * Math.PI * 2,
      vx: (rnd() - 0.5) * 3.5,
      vy: (rnd() - 0.5) * 3.5,
    }));

    const vorticellas = Array.from({ length: 6 }, (_, i) => {
      const host = flocs[i % flocs.length];
      return {
        host,
        ang: rnd() * Math.PI * 2,
        len: 18 + rnd() * 15,
        period: 2.6 + rnd() * 2.2,
        offset: rnd() * 5,
      };
    });

    const rotifers = Array.from({ length: 3 }, () => ({
      x: R + (rnd() - 0.5) * S * 0.5,
      y: R + (rnd() - 0.5) * S * 0.5,
      ang: rnd() * Math.PI * 2,
      sp: 18 + rnd() * 14,
      turnPh: rnd() * 6.28,
    }));

    const filaments = Array.from({ length: 36 }, () => ({
      x: R + (rnd() - 0.5) * S * 0.72,
      y: R + (rnd() - 0.5) * S * 0.72,
      ang: rnd() * Math.PI * 2,
      len: 28 + rnd() * 46,
      curve: (rnd() - 0.5) * 26,
      ph: rnd() * 6.28,
    }));

    const flagellates = Array.from({ length: 26 }, () => ({
      x: R + (rnd() - 0.5) * S * 0.7,
      y: R + (rnd() - 0.5) * S * 0.7,
      ang: rnd() * Math.PI * 2,
      sp: 42 + rnd() * 38,
      ph: rnd() * 6.28,
    }));

    let raf = 0;
    let t0 = performance.now();
    let prev = t0;

    const drawFloc = (f, t, fill, stroke) => {
      const fx = f.x + Math.sin(t * 0.5 + f.ph) * (state === 'shock_dead' ? 0 : 2.2);
      const fy = f.y + Math.cos(t * 0.45 + f.ph) * (state === 'shock_dead' ? 0 : 2.2);
      ctx.save();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      for (const lb of f.lobes) {
        ctx.beginPath();
        ctx.arc(fx + Math.cos(lb.a) * f.r * lb.d, fy + Math.sin(lb.a) * f.r * lb.d, f.r * lb.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(fx, fy, f.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return [fx, fy];
    };

    const render = (now) => {
      raf = requestAnimationFrame(render);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const t = (now - t0) / 1000;

      ctx.clearRect(0, 0, S, S);
      ctx.save();
      ctx.beginPath();
      ctx.arc(R, R, R - 2, 0, Math.PI * 2);
      ctx.clip();

      // Nền thị kính tương phản pha (phase-contrast)
      const bg = ctx.createRadialGradient(R, R, 8, R, R, R);
      if (state === 'shock_dead') {
        bg.addColorStop(0, '#2a2e2d');
        bg.addColorStop(0.75, '#191c1b');
        bg.addColorStop(1, '#0c0e0e');
      } else if (state === 'old_pinfloc') {
        bg.addColorStop(0, '#273634');
        bg.addColorStop(0.8, '#172322');
        bg.addColorStop(1, '#0b1213');
      } else if (state === 'bulking_filamentous') {
        bg.addColorStop(0, '#2d3326');
        bg.addColorStop(0.8, '#1b2017');
        bg.addColorStop(1, '#0d100b');
      } else {
        bg.addColorStop(0, '#173842');
        bg.addColorStop(0.78, '#0e242c');
        bg.addColorStop(1, '#061218');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, S, S);

      // Vòng chia độ mờ của kính hiển vi
      ctx.strokeStyle = 'rgba(148, 210, 230, 0.12)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(8, R); ctx.lineTo(S - 8, R);
      ctx.moveTo(R, 8); ctx.lineTo(R, S - 8);
      ctx.stroke();

      // 1) Bông bùn nền theo từng trạng thái
      const flocFill =
        state === 'shock_dead'
          ? 'rgba(72, 76, 74, 0.58)'
          : state === 'bulking_filamentous'
            ? 'rgba(142, 110, 68, 0.55)'
            : state === 'old_pinfloc'
              ? 'rgba(128, 102, 70, 0.72)'
              : 'rgba(148, 108, 62, 0.78)';
      const flocStroke = state === 'shock_dead' ? 'rgba(130,130,130,0.2)' : 'rgba(220,185,130,0.28)';

      if (state === 'bulking_filamentous') {
        // Vi khuẩn sợi mọc tua tủa chằng chịt xuyên qua & nối các bông bùn
        ctx.strokeStyle = 'rgba(218, 232, 160, 0.75)';
        ctx.lineWidth = 1.25;
        for (const fl of filaments) {
          const sway = Math.sin(t * 1.6 + fl.ph) * 5;
          const x2 = fl.x + Math.cos(fl.ang) * fl.len;
          const y2 = fl.y + Math.sin(fl.ang) * fl.len;
          const cx = (fl.x + x2) / 2 - Math.sin(fl.ang) * (fl.curve + sway);
          const cy = (fl.y + y2) / 2 + Math.cos(fl.ang) * (fl.curve + sway);
          ctx.beginPath();
          ctx.moveTo(fl.x, fl.y);
          ctx.quadraticCurveTo(cx, cy, x2, y2);
          ctx.stroke();
        }
      }

      const flocPositions = flocs.map((f) => drawFloc(f, t, flocFill, flocStroke));

      // 2) Quần xã vi sinh đặc trưng
      if (state === 'healthy_vorticella_rotifer') {
        // Trùng loa kèn (Vorticella) co giật lò xo và vươn ra lọc nước
        vorticellas.forEach((v, idx) => {
          const [hx, hy] = flocPositions[idx % flocPositions.length];
          const cycle = ((t + v.offset) % v.period) / v.period;
          // Co rút đột ngột lúc cycle ~ 0.85..0.92 rồi duỗi từ từ
          const ext = cycle > 0.84 && cycle < 0.94 ? 0.25 : 0.72 + 0.28 * Math.sin(cycle * Math.PI);
          const L = v.len * ext;
          const a = v.ang + Math.sin(t * 1.1 + idx) * 0.18;
          const bx = hx + Math.cos(a) * L;
          const by = hy + Math.sin(a) * L;
          // Cuống lò xo
          ctx.strokeStyle = 'rgba(165, 243, 252, 0.85)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          const steps = 8;
          for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            const coil = (1 - ext) * 4.5 * Math.sin(u * Math.PI * 5);
            ctx.lineTo(
              hx + Math.cos(a) * L * u - Math.sin(a) * coil,
              hy + Math.sin(a) * L * u + Math.cos(a) * coil
            );
          }
          ctx.stroke();
          // Chuông loa kèn
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(a);
          ctx.fillStyle = 'rgba(186, 246, 255, 0.82)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(7, -5.5, 10, -4.5);
          ctx.lineTo(10, 4.5);
          ctx.quadraticCurveTo(7, 5.5, 0, 0);
          ctx.fill();
          // Vành tiêm mao rung
          const ciliaW = Math.sin(t * 28 + idx) * 1.5;
          ctx.strokeStyle = 'rgba(240, 253, 255, 0.9)';
          ctx.beginPath();
          ctx.moveTo(10, -5); ctx.lineTo(12.5, -5 + ciliaW);
          ctx.moveTo(10, 5); ctx.lineTo(12.5, 5 - ciliaW);
          ctx.stroke();
          ctx.restore();
        });

        // Trùng bánh xe (Rotifer) bơi uyển chuyển
        rotifers.forEach((rot, idx) => {
          rot.ang += Math.sin(t * 1.3 + rot.turnPh) * dt * 1.4;
          rot.x += Math.cos(rot.ang) * rot.sp * dt;
          rot.y += Math.sin(rot.ang) * rot.sp * dt;
          const dist = Math.hypot(rot.x - R, rot.y - R);
          if (dist > R - 18) rot.ang = Math.atan2(R - rot.y, R - rot.x) + (idx - 1) * 0.4;

          ctx.save();
          ctx.translate(rot.x, rot.y);
          ctx.rotate(rot.ang);
          // Thân trong suốt thuôn dài + chân chẻ đôi
          ctx.fillStyle = 'rgba(134, 239, 172, 0.72)';
          ctx.strokeStyle = 'rgba(220, 252, 231, 0.9)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(0, 0, 10, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Đuôi 2 ngón
          ctx.beginPath();
          ctx.moveTo(-10, 0); ctx.lineTo(-15, -2.5);
          ctx.moveTo(-10, 0); ctx.lineTo(-15, 2.5);
          ctx.stroke();
          // 2 bánh xe tiêm mao quay ở đầu
          const spin = Math.sin(t * 32 + idx) * 1.2;
          ctx.fillStyle = 'rgba(240, 253, 244, 0.85)';
          ctx.beginPath();
          ctx.arc(10.5, -3 + spin * 0.4, 2.6, 0, Math.PI * 2);
          ctx.arc(10.5, 3 - spin * 0.4, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      } else if (state === 'young_flagellates') {
        // Trùng roi bơi nhanh hỗn loạn
        ctx.fillStyle = 'rgba(253, 224, 71, 0.9)';
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
        ctx.lineWidth = 1;
        flagellates.forEach((fl) => {
          fl.ang += Math.sin(t * 6.5 + fl.ph) * dt * 5.2;
          fl.x += Math.cos(fl.ang) * fl.sp * dt;
          fl.y += Math.sin(fl.ang) * fl.sp * dt;
          if (Math.hypot(fl.x - R, fl.y - R) > R - 10) fl.ang = Math.atan2(R - fl.y, R - fl.x);
          ctx.save();
          ctx.translate(fl.x, fl.y);
          ctx.rotate(fl.ang);
          ctx.beginPath();
          ctx.ellipse(0, 0, 3.4, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
          // Roi vẫy nhanh phía sau
          const wag = Math.sin(t * 36 + fl.ph) * 2.6;
          ctx.beginPath();
          ctx.moveTo(-3.4, 0);
          ctx.quadraticCurveTo(-7, wag, -11, -wag * 0.7);
          ctx.stroke();
          ctx.restore();
        });
      } else if (state === 'old_pinfloc') {
        // Bụi vi hạt vỡ vụn trôi nền đục mờ
        ctx.fillStyle = 'rgba(210, 200, 175, 0.45)';
        for (let i = 0; i < 40; i++) {
          const px = (R + Math.sin(i * 19.3 + t * 0.25) * (R - 14));
          const py = (R + Math.cos(i * 13.7 + t * 0.2) * (R - 14));
          ctx.fillRect(px, py, 1.8, 1.8);
        }
      } else if (state === 'shock_dead') {
        // Vi sinh chết bất động + chớp đỏ cảnh báo sốc độc
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 6; i++) {
          const [hx, hy] = flocPositions[i % flocPositions.length];
          ctx.beginPath();
          ctx.moveTo(hx - 4, hy - 4); ctx.lineTo(hx + 4, hy + 4);
          ctx.moveTo(hx + 4, hy - 4); ctx.lineTo(hx - 4, hy + 4);
          ctx.stroke();
        }
        const alpha = 0.08 + 0.08 * Math.sin(t * 6);
        ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
        ctx.fillRect(0, 0, S, S);
      }

      // Viền tối thị kính (eyepiece vignette)
      const vig = ctx.createRadialGradient(R, R, R * 0.72, R, R, R);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,6,14,0.82)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, S, S);

      ctx.restore();
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  return (
    <div className="relative flex flex-col items-center">
      <div className="relative rounded-full p-1 bg-slate-900 border-2 border-slate-700 shadow-[inset_0_0_16px_rgba(0,0,0,0.9)]">
        <canvas ref={canvasRef} width={144} height={144} className="block rounded-full" />
        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 font-tech text-[8px] px-1.5 py-0.2 rounded bg-slate-950/80 text-sky-300 border border-sky-400/30">
          KÍNH 400×
        </span>
      </div>
    </div>
  );
}

/**
 * Ống đong lắng SV30 (1000 mL) có hoạt ảnh lắng cột bùn xuống đúng mực sv30Ml
 */
function Sv30Cylinder({ sv30Ml, svi, info, replayKey }) {
  const [settledMl, setSettledMl] = useState(1000);

  useEffect(() => {
    setSettledMl(980);
    const id = requestAnimationFrame(() => {
      setTimeout(() => setSettledMl(clamp(Math.round(sv30Ml), 80, 990)), 40);
    });
    return () => cancelAnimationFrame(id);
  }, [sv30Ml, replayKey]);

  const H = 134;
  const Y_TOP = 12;
  const sludgeH = Math.max(8, (settledMl / 1000) * H);
  const sludgeY = Y_TOP + (H - sludgeH);
  const sviBad = svi > 200;
  const sviWarn = svi > 150 && svi <= 200;

  return (
    <div className="flex items-center gap-2.5">
      <svg width="72" height="162" viewBox="0 0 72 162" className="shrink-0">
        {/* Đế ống đong */}
        <rect x="10" y="148" width="52" height="7" rx="3" fill="#334155" stroke="#64748b" strokeWidth="1" />
        {/* Thân ống thủy tinh 1000 mL */}
        <rect x="18" y={Y_TOP} width="36" height={H} rx="2" fill="rgba(15, 23, 42, 0.72)" stroke="#94a3b8" strokeWidth="1.4" />
        {/* Lớp nước trong/đục phần trên (supernatant) */}
        <rect x="19.5" y={Y_TOP + 2} width="33" height={H - 2} fill={info.supernatantColor} />
        {/* Hạt lơ lửng trong nước trên nếu pin-floc / bùn non */}
        {info.hazeParticles > 0 &&
          Array.from({ length: Math.min(18, info.hazeParticles) }).map((_, i) => (
            <circle
              key={i}
              cx={23 + ((i * 11) % 26)}
              cy={Y_TOP + 6 + ((i * 19) % Math.max(12, Math.floor(sludgeY - Y_TOP - 8)))}
              r={1.1}
              fill="rgba(215, 195, 155, 0.65)"
            />
          ))}
        {/* Váng nổi bề mặt nếu bulking / sốc độc */}
        {info.hasScum && <rect x="19.5" y={Y_TOP + 2} width="33" height="6" fill="#9c7a4c" opacity="0.85" />}
        {/* Cột bùn lắng xuống đúng mực SV30 */}
        <rect
          x="19.5"
          y={sludgeY}
          width="33"
          height={sludgeH}
          fill={info.sludgeColor}
          style={{ transition: 'y 1.35s cubic-bezier(0.22, 1, 0.36, 1), height 1.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        {/* Mặt ranh giới bùn-nước */}
        <rect
          x="19.5"
          y={sludgeY}
          width="33"
          height="3"
          fill={info.sludgeTop}
          style={{ transition: 'y 1.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        {/* Vạch chia mL (200, 400, 600, 800, 1000) */}
        {[200, 400, 600, 800, 1000].map((ml) => {
          const y = Y_TOP + H - (ml / 1000) * H;
          return (
            <g key={ml}>
              <line x1="18" y1={y} x2="25" y2={y} stroke="#cbd5e1" strokeWidth="1" />
              <text x="15" y={y + 3} textAnchor="end" fontSize="7" fill="#94a3b8" fontFamily="monospace">
                {ml}
              </text>
            </g>
          );
        })}
        {/* Đường đánh dấu mực SV30 hiện tại */}
        <line
          x1="54"
          y1={sludgeY}
          x2="62"
          y2={sludgeY}
          stroke="#38bdf8"
          strokeWidth="1.6"
          style={{ transition: 'y 1.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        {/* Ánh phản chiếu thủy tinh dọc */}
        <rect x="22" y={Y_TOP + 3} width="3" height={H - 6} fill="rgba(255,255,255,0.12)" rx="1" />
      </svg>

      <div className="space-y-1.5 font-tech text-[10px] min-w-[92px]">
        <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2 py-1">
          <div className="text-[8px] text-slate-400 uppercase">SV₃₀ (1000 mL)</div>
          <div className="text-sm font-bold text-sky-300 tabular-nums">
            {Math.round(sv30Ml)} <span className="text-[9px] font-normal text-slate-400">mL/L</span>
          </div>
        </div>
        <div
          className={`rounded-lg border px-2 py-1 ${
            sviBad
              ? 'bg-rose-950/60 border-rose-500/50'
              : sviWarn
                ? 'bg-amber-950/50 border-amber-500/45'
                : 'bg-emerald-950/40 border-emerald-500/35'
          }`}
        >
          <div className="text-[8px] text-slate-400 uppercase">Chỉ số SVI</div>
          <div
            className={`text-sm font-bold tabular-nums ${
              sviBad ? 'text-rose-300' : sviWarn ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {Math.round(svi)} <span className="text-[9px] font-normal text-slate-400">mL/g</span>
          </div>
        </div>
        <div className="text-[9px] text-slate-300 leading-tight">
          Nước trên: <span className="text-sky-200">{info.supernatantLabel}</span>
        </div>
      </div>
    </div>
  );
}

export default function BioLabOverlay({ moduleType, sv30Ml = 320, svi = 105, microbiologyState = 'healthy_vorticella_rotifer' }) {
  const [expanded, setExpanded] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true));
  const [replayKey, setReplayKey] = useState(0);

  if (moduleType !== 'AERO' && moduleType !== 'CLAR') return null;

  const safeState = MICRO_INFO[microbiologyState] ? microbiologyState : 'healthy_vorticella_rotifer';
  const info = MICRO_INFO[safeState];

  return (
    <div className={`absolute top-2.5 right-2.5 z-10 ${expanded ? 'w-[320px] max-w-[calc(100%-20px)]' : 'w-auto'} rounded-xl bg-slate-950/88 backdrop-blur-md border border-sky-400/30 shadow-[0_12px_36px_-12px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100`}>
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-900/80 border-b border-slate-800/90">
        <div className="flex items-center gap-1.5 min-w-0">
          <Microscope className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span className="font-tech text-[10px] uppercase font-bold text-sky-200 truncate">
            Soi bùn
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {expanded && (
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-sky-300 cursor-pointer"
              aria-label="Lặp lại SV30"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-0.5 px-2 py-1 min-h-[30px] rounded text-[10px] font-tech bg-slate-800/85 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {expanded ? 'Ẩn' : 'SV₃₀'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-white truncate">{info.label}</span>
            <span className={`font-tech text-[9px] px-1.5 py-0.5 rounded border shrink-0 ${info.badgeCls}`}>
              {info.shortTag}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Sv30Cylinder sv30Ml={sv30Ml} svi={svi} info={info} replayKey={replayKey} />
            <MicroscopeCanvas state={safeState} />
          </div>
        </div>
      )}
    </div>
  );
}
