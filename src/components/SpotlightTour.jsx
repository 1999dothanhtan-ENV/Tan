import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

export const SPOTLIGHT_DONE_KEY = 'wwtp_spotlight_done';

export function hasDoneSpotlightTour() {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SPOTLIGHT_DONE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSpotlightTourDone(done = true) {
  if (typeof window === 'undefined') return;
  try {
    if (done) window.localStorage.setItem(SPOTLIGHT_DONE_KEY, 'true');
    else window.localStorage.removeItem(SPOTLIGHT_DONE_KEY);
  } catch {
    // ignore storage errors
  }
}

const PAD = 6;
const MARGIN = 12;

export default function SpotlightTour({
  open = false,
  steps = [],
  onComplete,
  onSkip,
  onStepChange,
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState(null);
  const [tooltipSize, setTooltipSize] = useState({ w: 320, h: 156 });
  const tooltipRef = useRef(null);
  const advanceTimerRef = useRef(null);

  const step = open && steps.length > 0 ? steps[Math.min(stepIdx, steps.length - 1)] : null;
  const isLast = stepIdx >= steps.length - 1;

  // Reset về bước 0 mỗi khi mở tour mới
  useEffect(() => {
    if (open) {
      setStepIdx(0);
    } else {
      setRect(null);
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    }
  }, [open, steps]);

  useEffect(() => {
    if (open && step) {
      onStepChange?.(stepIdx, step);
    }
  }, [open, stepIdx, step, onStepChange]);

  const measureTarget = useCallback(() => {
    if (!open || !step?.target) return;
    const el = document.querySelector(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 && r.height <= 0) {
      setRect(null);
      return;
    }
    setRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      right: r.right,
    });
  }, [open, step]);

  // Cuộn tới phần tử mục tiêu + theo dõi resize/scroll để vùng sáng luôn bám khít
  useEffect(() => {
    if (!open || !step?.target) return undefined;

    let rafId = 0;
    let settleTimers = [];

    const scrollAndMeasure = () => {
      const el = document.querySelector(step.target);
      if (el) {
        const r = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const outOfView = r.top < 16 || r.bottom > vh - 16;
        if (outOfView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
        measureTarget();
      } else {
        setRect(null);
      }
    };

    // Đo ngay và đo lại vài nhịp ngắn để bắt kịp chuyển tab / cuộn mượt
    rafId = window.requestAnimationFrame(scrollAndMeasure);
    settleTimers = [80, 220, 420].map((ms) => window.setTimeout(measureTarget, ms));

    const onViewportChange = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measureTarget);
    };

    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      settleTimers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, step, measureTarget]);

  // Đo kích thước thực của thẻ chú thích để căn vị trí không bao giờ tràn màn hình
  useLayoutEffect(() => {
    if (!open || !tooltipRef.current) return;
    const r = tooltipRef.current.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      setTooltipSize((prev) =>
        Math.abs(prev.w - r.width) > 2 || Math.abs(prev.h - r.height) > 2 ? { w: r.width, h: r.height } : prev
      );
    }
  }, [open, stepIdx, rect]);

  const handleNext = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (stepIdx < steps.length - 1) {
      setStepIdx((i) => i + 1);
    } else {
      onComplete?.();
    }
  }, [stepIdx, steps.length, onComplete]);

  // Cho phép người chơi chạm/kéo trực tiếp vào phần tử đang sáng để tương tác thật & tự chuyển bước
  useEffect(() => {
    if (!open || !step?.allowClickTarget || !step?.target) return undefined;
    const el = document.querySelector(step.target);
    if (!el) return undefined;

    const hasRangeInput = el.matches?.('input[type="range"]') || !!el.querySelector?.('input[type="range"]');

    if (hasRangeInput) {
      const onPointerDown = () => {
        if (advanceTimerRef.current) {
          window.clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
        }
      };
      const onRangeChange = () => {
        if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = window.setTimeout(() => {
          handleNext();
        }, 650);
      };
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('change', onRangeChange);
      return () => {
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('change', onRangeChange);
        if (advanceTimerRef.current) {
          window.clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
        }
      };
    }

    const onTargetClick = () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = window.setTimeout(() => {
        handleNext();
      }, 120);
    };
    el.addEventListener('click', onTargetClick);
    return () => {
      el.removeEventListener('click', onTargetClick);
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    };
  }, [open, step, handleNext, rect]);

  // Phím Esc để bỏ qua nhanh trên máy tính
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onSkip?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onSkip]);

  if (!open || !step) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;

  // Vùng khoét sáng (clamped trong khung nhìn)
  const hole = rect
    ? {
        top: Math.max(4, rect.top - PAD),
        left: Math.max(4, rect.left - PAD),
        right: Math.min(vw - 4, rect.right + PAD),
        bottom: Math.min(vh - 4, rect.bottom + PAD),
      }
    : null;
  const holeW = hole ? Math.max(24, hole.right - hole.left) : 0;
  const holeH = hole ? Math.max(24, hole.bottom - hole.top) : 0;

  // Tính tọa độ thẻ chú thích (luôn nằm gọn trong viewport, ưu tiên dưới hoặc trên vùng sáng)
  const cardW = Math.min(340, vw - MARGIN * 2);
  const cardH = tooltipSize.h || 156;
  let cardLeft = (vw - cardW) / 2;
  let cardTop = Math.max(MARGIN, (vh - cardH) / 2);

  if (hole) {
    const centerX = hole.left + holeW / 2;
    cardLeft = Math.max(MARGIN, Math.min(vw - cardW - MARGIN, centerX - cardW / 2));

    const spaceBelow = vh - hole.bottom - MARGIN;
    const spaceAbove = hole.top - MARGIN;

    if (spaceBelow >= cardH + 12) {
      cardTop = hole.bottom + 12;
    } else if (spaceAbove >= cardH + 12) {
      cardTop = hole.top - cardH - 12;
    } else {
      // Nếu vùng sáng lớn (ví dụ khung 3D trên màn nhỏ), ghim thẻ gọn ở mép dưới hoặc trên có nhiều khoảng trống hơn
      cardTop = spaceBelow >= spaceAbove ? vh - cardH - MARGIN : MARGIN;
    }
    cardTop = Math.max(MARGIN, Math.min(vh - cardH - MARGIN, cardTop));
  }

  const nextBtnLabel = step.nextLabel || (isLast ? 'Chơi ngay 🚀' : 'Tiếp →');

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" role="dialog" aria-modal="true" aria-label={step.title || 'Hướng dẫn'}>
      {/* Lớp chặn bấm ra ngoài (nhưng chừa lỗ xuyên thấu cho nút đang sáng nếu allowClickTarget = true) */}
      {hole && step.allowClickTarget ? (
        <>
          <div
            className="fixed left-0 right-0 top-0 pointer-events-auto"
            style={{ height: Math.max(0, hole.top) }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="fixed left-0 right-0 bottom-0 pointer-events-auto"
            style={{ top: hole.bottom }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="fixed left-0 pointer-events-auto"
            style={{ top: hole.top, height: holeH, width: Math.max(0, hole.left) }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="fixed right-0 pointer-events-auto"
            style={{ top: hole.top, height: holeH, left: hole.right }}
            onClick={(e) => e.stopPropagation()}
          />
        </>
      ) : (
        <div className="fixed inset-0 pointer-events-auto" onClick={(e) => e.stopPropagation()} />
      )}

      {/* Lớp phủ tối + khoét vùng sáng bằng box-shadow 9999px + viền phát sáng nhấp nháy */}
      {hole ? (
        <div
          className="fixed rounded-2xl pointer-events-none wwtp-spotlight-box transition-all duration-250 ease-out"
          style={{
            top: hole.top,
            left: hole.left,
            width: holeW,
            height: holeH,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.78)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-950/78 pointer-events-none" />
      )}

      {/* Thẻ chú thích nhỏ gọn tự động căn vị trí */}
      <div
        ref={tooltipRef}
        className="fixed z-[75] pointer-events-auto rounded-2xl bg-[#0b1529]/96 backdrop-blur-md border border-sky-400/65 shadow-[0_20px_50px_-14px_rgba(14,165,233,0.55)] p-3.5 sm:p-4 transition-all duration-200 ease-out"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardW,
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/50 font-tech text-[10px] font-bold text-sky-200 shrink-0">
              <Sparkles className="h-3 w-3 text-amber-300" />
              {stepIdx + 1}/{steps.length}
            </span>
            {step.title && <h3 className="text-xs sm:text-sm font-bold text-white truncate">{step.title}</h3>}
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 cursor-pointer shrink-0"
            aria-label="Đóng hướng dẫn"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">{step.text}</p>

        {step.allowClickTarget && (
          <div className="mt-1.5 text-[10px] font-medium text-amber-300/90">
            👆 Bạn có thể chạm/kéo trực tiếp vào vùng đang sáng
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-medium text-slate-400 hover:text-slate-200 px-2 py-1.5 rounded-lg hover:bg-slate-800/70 cursor-pointer transition-colors"
          >
            Bỏ qua
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-300 hover:to-cyan-300 text-slate-950 shadow-[0_6px_20px_-6px_rgba(56,189,248,0.85)] cursor-pointer transition-all"
          >
            <span>{nextBtnLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
