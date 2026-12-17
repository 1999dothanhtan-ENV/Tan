/**
 * WWTP Design 3D — Bản đồ nhỏ Toàn cảnh (Minimap HUD Canvas 2D — v10.0)
 * Hiển thị sắc nét toàn bộ mặt bằng trạm:
 *  - Mũi tên xanh lá chỉ vị trí & hướng nhìn thực tế của người chơi (60 FPS, không gây re-render React)
 *  - Ô vị trí mục tiêu (nhấp nháy vàng ở bể đang cần thiết kế/xây hoặc trạm lấy/lắp ống tiếp theo)
 *  - Chấm đỏ nhấp nháy ở bể đang có sự cố trong Pha Vận hành
 *  - Đánh dấu rõ icon 💨 Nhà Thổi khí, 🧪 Nhà Hóa chất, VÀO, RA SÔNG và 4 hệ ống đã nối
 */
import React, { useEffect, useRef } from 'react';
import {
  FIXED_PORTALS,
  FIXED_UTILITIES,
  footprintToWorld,
  getObstaclesForLevel,
  getPortalPortWorldPosition,
  getRotatedDimensions,
  getTankPortWorldPositions,
  getUtilityPortWorldPosition,
  GRID_WORLD_DEPTH,
  GRID_WORLD_WIDTH,
  SANDBOX_TANK_CATALOG,
} from '../../sandbox/gridConfig.js';

// Vùng tọa độ thế giới vẽ trên Minimap (bao trọn sân bể + Trạm Thổi khí/Hóa chất + Cổng chính + Sông)
const MAP_MIN_X = -15.8;
const MAP_MAX_X = 17.6;
const MAP_MIN_Z = -13.2;
const MAP_MAX_Z = 11.4;

const PIPE_COLORS = {
  water: '#38bdf8',
  air: '#7dd3fc',
  chemical: '#facc15',
  sludge: '#d97706',
};

export default function MinimapHUD({
  levelId = 'L1_DOMESTIC',
  placedTanks = [],
  pipes = [],
  blueprintSlots = [],
  targetBeacon = null, // { x, z, label, color }
  activeIncidentTankIds = [],
  playerPoseRef = null,
  tankBoundsRef = null,
  compact = false,
}) {
  const canvasRef = useRef(null);
  const dataRef = useRef({});
  dataRef.current = {
    levelId,
    placedTanks,
    pipes,
    blueprintSlots,
    targetBeacon,
    activeIncidentTankIds,
    playerPoseRef,
    tankBoundsRef,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;

    const draw = (nowMs) => {
      rafId = window.requestAnimationFrame(draw);
      const d = dataRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 184;
      const cssH = canvas.clientHeight || 144;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const t = nowMs * 0.001;
      const pad = 6;
      const drawW = cssW - pad * 2;
      const drawH = cssH - pad * 2;
      const spanX = MAP_MAX_X - MAP_MIN_X;
      const spanZ = MAP_MAX_Z - MAP_MIN_Z;

      const toX = (wx) => pad + ((wx - MAP_MIN_X) / spanX) * drawW;
      const toY = (wz) => pad + ((wz - MAP_MIN_Z) / spanZ) * drawH;
      const scaleX = drawW / spanX;
      const scaleY = drawH / spanZ;

      // 1) Nền khuôn viên xanh công viên tối + sông xanh ngọc bờ Đông
      ctx.fillStyle = '#0b1929';
      ctx.fillRect(0, 0, cssW, cssH);

      const riverX = toX(GRID_WORLD_WIDTH * 0.5 + 1.0);
      ctx.fillStyle = 'rgba(6, 182, 212, 0.34)';
      ctx.fillRect(riverX, 0, cssW - riverX, cssH);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(riverX, 0);
      ctx.lineTo(riverX, cssH);
      ctx.stroke();

      // 2) Sân bê tông xây dựng 12×8
      const padX0 = toX(-GRID_WORLD_WIDTH * 0.5);
      const padY0 = toY(-GRID_WORLD_DEPTH * 0.5);
      const padW = GRID_WORLD_WIDTH * scaleX;
      const padH = GRID_WORLD_DEPTH * scaleY;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
      ctx.fillRect(padX0, padY0, padW, padH);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX0, padY0, padW, padH);

      // Lưới chia nhẹ
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
      ctx.lineWidth = 0.6;
      for (let c = 1; c < 12; c += 1) {
        const lx = padX0 + (padW * c) / 12;
        ctx.beginPath();
        ctx.moveTo(lx, padY0);
        ctx.lineTo(lx, padY0 + padH);
        ctx.stroke();
      }
      for (let r = 1; r < 8; r += 1) {
        const ly = padY0 + (padH * r) / 8;
        ctx.beginPath();
        ctx.moveTo(padX0, ly);
        ctx.lineTo(padX0 + padW, ly);
        ctx.stroke();
      }

      // 3) Trạm Thổi khí (BLOWER) & Trạm Hóa chất (CHEM) ở phía Bắc
      const drawUtilBox = (u, emoji, shortTxt, fillHex, strokeHex) => {
        const ux = toX(u.worldX - u.width * 0.5);
        const uy = toY(u.worldZ - u.depth * 0.5);
        const uw = u.width * scaleX;
        const uh = u.depth * scaleY;
        ctx.fillStyle = fillHex;
        ctx.fillRect(ux, uy, uw, uh);
        ctx.strokeStyle = strokeHex;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(ux, uy, uw, uh);
        ctx.fillStyle = '#f8fafc';
        ctx.font = compact ? '700 7.5px Inter, sans-serif' : '700 8.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${emoji} ${shortTxt}`, ux + uw * 0.5, uy + uh * 0.5 + 0.5);
      };
      drawUtilBox(FIXED_UTILITIES.BLOWER, '💨', 'Thổi khí', 'rgba(2, 132, 199, 0.45)', '#38bdf8');
      drawUtilBox(FIXED_UTILITIES.CHEM, '🧪', 'Hóa chất', 'rgba(202, 138, 4, 0.45)', '#facc15');

      // 4) Cổng VÀO & Cửa RA SÔNG
      const drawPortal = (p, label, fillHex, strokeHex) => {
        const fp = footprintToWorld(p.col, p.row, p.gridW, p.gridD);
        const px = toX(fp.x - fp.width * 0.5);
        const py = toY(fp.z - fp.depth * 0.5);
        const pw = fp.width * scaleX;
        const ph = fp.depth * scaleY;
        ctx.fillStyle = fillHex;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = strokeHex;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px, py, pw, ph);
        ctx.fillStyle = '#ffffff';
        ctx.font = compact ? '800 7px Inter, sans-serif' : '800 8px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + pw * 0.5, py + ph * 0.5);
      };
      drawPortal(FIXED_PORTALS.IN, 'VÀO', 'rgba(3, 105, 161, 0.82)', '#7dd3fc');
      drawPortal(FIXED_PORTALS.OUT, 'RA', 'rgba(5, 150, 105, 0.82)', '#6ee7b7');

      // Cổng chính phía Nam
      const gateX = toX(-7.3);
      const gateY = toY(10.15);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.fillRect(gateX - 9, gateY - 2, 18, 4);

      // 5) Chướng ngại vật (Màn 6)
      const obsList = getObstaclesForLevel(d.levelId);
      obsList.forEach((obs) => {
        const fp = footprintToWorld(obs.col, obs.row, obs.gridW, obs.gridD);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.fillRect(
          toX(fp.x - fp.width * 0.5),
          toY(fp.z - fp.depth * 0.5),
          fp.width * scaleX,
          fp.depth * scaleY
        );
      });

      // 6) Ô vị trí dự kiến chưa xây (mờ đứt nét)
      const builtSlotKeys = new Set(d.placedTanks.map((tk) => `${tk.col},${tk.row}`));
      (d.blueprintSlots || []).forEach((slot) => {
        if (builtSlotKeys.has(`${slot.col},${slot.row}`)) return;
        const dims = getRotatedDimensions(slot.moduleType, slot.rotationDeg);
        const fp = footprintToWorld(slot.col, slot.row, dims.gridW, dims.gridD);
        const sx = toX(fp.x - fp.width * 0.45);
        const sy = toY(fp.z - fp.depth * 0.45);
        const sw = fp.width * 0.9 * scaleX;
        const sh = fp.depth * 0.9 * scaleY;
        ctx.save();
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.restore();
      });

      // 7) Đường ống đã nối (4 màu rõ nét)
      const tankMap = new Map(d.placedTanks.map((tk) => [tk.id, tk]));
      const getNodeCenter = (nid) => {
        if (nid === 'IN') {
          const p = getPortalPortWorldPosition('IN');
          return { x: p.x, z: p.z };
        }
        if (nid === 'OUT') {
          const p = getPortalPortWorldPosition('OUT');
          return { x: p.x, z: p.z };
        }
        if (nid === 'BLOWER' || nid === 'CHEM') {
          const u = getUtilityPortWorldPosition(nid);
          return { x: u.x, z: u.z };
        }
        const tk = tankMap.get(nid);
        if (!tk) return null;
        const dims = getRotatedDimensions(tk.moduleType, tk.rotationDeg);
        const fp = footprintToWorld(tk.col, tk.row, dims.gridW, dims.gridD);
        return { x: fp.x, z: fp.z };
      };

      (d.pipes || []).forEach((pipe) => {
        if (!pipe) return;
        const a = getNodeCenter(pipe.fromId);
        const b = getNodeCenter(pipe.toId);
        if (!a || !b) return;
        ctx.strokeStyle = PIPE_COLORS[pipe.kind] || '#38bdf8';
        ctx.lineWidth = pipe.kind === 'water' ? 2.1 : 1.5;
        ctx.beginPath();
        ctx.moveTo(toX(a.x), toY(a.z));
        ctx.lineTo(toX(b.x), toY(b.z));
        ctx.stroke();
      });

      // 8) Các bể đã đặt (dùng kích thước thực từ tankBoundsRef nếu có)
      const incidentSet = new Set(d.activeIncidentTankIds || []);
      const boundsMap = d.tankBoundsRef?.current || null;

      d.placedTanks.forEach((tk) => {
        const spec = SANDBOX_TANK_CATALOG[tk.moduleType];
        const liveBox = boundsMap?.get?.(tk.id);
        let cx;
        let cz;
        let hw;
        let hd;
        if (liveBox) {
          cx = liveBox.cx;
          cz = liveBox.cz;
          hw = liveBox.halfW;
          hd = liveBox.halfD;
        } else {
          const dims = getRotatedDimensions(tk.moduleType, tk.rotationDeg);
          const fp = footprintToWorld(tk.col, tk.row, dims.gridW, dims.gridD);
          cx = fp.x;
          cz = fp.z;
          hw = fp.width * 0.44;
          hd = fp.depth * 0.44;
        }

        const isIncident = incidentSet.has(tk.id);
        const bx = toX(cx - hw);
        const by = toY(cz - hd);
        const bw = Math.max(6, hw * 2 * scaleX);
        const bh = Math.max(6, hd * 2 * scaleY);

        ctx.fillStyle = isIncident ? 'rgba(239, 68, 68, 0.85)' : 'rgba(14, 165, 233, 0.48)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = isIncident ? '#fef08a' : spec?.accentHex || '#38bdf8';
        ctx.lineWidth = isIncident ? 1.8 : 1.1;
        ctx.strokeRect(bx, by, bw, bh);

        // Chấm đỏ nhấp nháy trên bể đang gặp sự cố
        if (isIncident) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 10);
          ctx.beginPath();
          ctx.arc(toX(cx), toY(cz), 4.5 + pulse * 5.5, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(248, 113, 113, ${0.95 - pulse * 0.5})`;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(toX(cx), toY(cz), 3.6, 0, Math.PI * 2);
          ctx.fillStyle = '#ef4444';
          ctx.fill();
        }
      });

      // 9) Ô mục tiêu nhấp nháy vàng (bể cần thiết kế tiếp theo hoặc điểm lấy/lắp ống)
      if (d.targetBeacon && Number.isFinite(d.targetBeacon.x) && Number.isFinite(d.targetBeacon.z)) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 6.5);
        const tx = toX(d.targetBeacon.x);
        const ty = toY(d.targetBeacon.z);
        const ringColor = d.targetBeacon.color || '#facc15';

        ctx.beginPath();
        ctx.arc(tx, ty, 5.5 + pulse * 6.5, 0, Math.PI * 2);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.9 - pulse * 0.45;
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.beginPath();
        ctx.arc(tx, ty, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = ringColor;
        ctx.fill();
      }

      // 10) Vị trí & hướng nhìn thực tế của người chơi (Mũi tên xanh lá + nón tầm nhìn)
      const pose = d.playerPoseRef?.current;
      if (pose && Number.isFinite(pose.x) && Number.isFinite(pose.z)) {
        const px = toX(pose.x);
        const py = toY(pose.z);
        // Hướng nhìn trong thế giới XZ: fwdX = -sin(yaw), fwdZ = -cos(yaw)
        const dirX = -Math.sin(pose.yaw || 0);
        const dirY = -Math.cos(pose.yaw || 0);
        const angle = Math.atan2(dirY, dirX);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);

        // Nón tầm nhìn mờ xanh lá
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 18, -0.44, 0.44);
        ctx.closePath();
        ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
        ctx.fill();

        // Mũi tên xanh lá sắc nét
        ctx.beginPath();
        ctx.moveTo(7.5, 0);
        ctx.lineTo(-4.8, -4.6);
        ctx.lineTo(-2.4, 0);
        ctx.lineTo(-4.8, 4.6);
        ctx.closePath();
        ctx.fillStyle = '#4ade80';
        ctx.fill();
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.restore();
      }

      void getTankPortWorldPositions;
      ctx.restore();
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [compact]);

  return (
    <div className="rounded-2xl bg-slate-950/90 border border-sky-400/55 shadow-2xl backdrop-blur-md p-1.5 select-none">
      <div className="flex items-center justify-between gap-1 px-1 pb-1">
        <span className="text-[10px] font-black text-sky-200 tracking-tight uppercase">
          🗺️ Bản đồ trạm
        </span>
        <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Bạn
        </span>
      </div>
      <div
        className={`relative rounded-xl overflow-hidden border border-slate-700/80 ${
          compact ? 'w-[132px] h-[104px]' : 'w-[144px] h-[112px] sm:w-[196px] sm:h-[152px]'
        }`}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
      <div className="flex items-center justify-between gap-1 px-1 pt-1 text-[9px] font-semibold text-slate-300">
        <span className="inline-flex items-center gap-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Mục tiêu
        </span>
        <span className="inline-flex items-center gap-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          Sự cố
        </span>
        <span className="text-cyan-300 font-bold">Sông ▸</span>
      </div>
    </div>
  );
}
