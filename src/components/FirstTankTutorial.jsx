import React from 'react';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';

export const TUTORIAL_DONE_KEY = 'wwtp_tutorial_done';

export function hasDoneFirstTankTutorial() {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(TUTORIAL_DONE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setFirstTankTutorialDone(done = true) {
  if (typeof window === 'undefined') return;
  try {
    if (done) window.localStorage.setItem(TUTORIAL_DONE_KEY, 'true');
    else window.localStorage.removeItem(TUTORIAL_DONE_KEY);
  } catch {
    // ignore storage errors
  }
}

const STEP_MESSAGES = {
  1: (
    <>
      Bước đầu tiên: Kéo thanh <b className="text-amber-300">Bề rộng mương</b> để nước chảy vừa đẹp (hết báo Đỏ / tràn bể).
    </>
  ),
  2: (
    <>
      Tốt lắm! Giờ kéo <b className="text-amber-300">Khe hở thanh chắn</b> xuống <b className="text-sky-300">≤ 20 mm</b> để chặn sạch rác lớn.
    </>
  ),
  3: (
    <>
      Chuyển sang mục <b className="text-amber-300">Vật liệu &amp; Chi phí</b>, chọn loại có dấu{' '}
      <b className="text-amber-300">★</b> khuyên dùng để vừa bền vừa tiết kiệm.
    </>
  ),
  4: (
    <>
      Hoàn thành bể đầu tiên! 🎉 Giờ hãy bấm vào <b className="text-emerald-300">Bể 2 (Bể Điều hòa)</b> trên thanh dây chuyền để tự tay thiết kế phần còn lại nhé!
    </>
  ),
};

export default function FirstTankTutorial({ step = 1, onSkip, onStep3Confirm }) {
  if (!step || step < 1 || step > 4) return null;

  return (
    <div
      className="shrink-0 mx-1.5 mt-1.5 rounded-xl bg-gradient-to-r from-sky-950/95 via-[#0d1d38] to-cyan-950/90 border border-sky-400/60 shadow-[0_8px_24px_-10px_rgba(56,189,248,0.65)] px-3 py-2.5 space-y-1.5"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/25 border border-sky-400/50 font-tech text-[10px] font-bold text-sky-200">
            <Sparkles className="h-3 w-3 text-amber-300" />
            Bước {step}/4
          </span>
          <div className="flex items-center gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full transition-all ${
                  n < step
                    ? 'w-3 bg-emerald-400'
                    : n === step
                      ? 'w-5 bg-amber-400'
                      : 'w-2 bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="text-[11px] font-medium text-slate-400 hover:text-slate-100 px-2 py-0.5 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
        >
          Bỏ qua
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-100 leading-snug">{STEP_MESSAGES[step]}</p>

        {step === 3 && onStep3Confirm && (
          <button
            type="button"
            onClick={onStep3Confirm}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer shrink-0 transition-colors"
          >
            <span>Đã hiểu</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

export function TutorialCompleteToast({ visible }) {
  if (!visible) return null;
  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-emerald-950/95 border border-emerald-400/70 shadow-[0_14px_38px_-10px_rgba(16,185,129,0.75)] flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-100 max-w-[92vw]"
      style={{ animation: 'slideUpSheet 0.2s ease-out' }}
      role="status"
      aria-live="polite"
    >
      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
      <span>Bạn đã sẵn sàng! Từ đây hãy tự thiết kế các bể còn lại</span>
    </div>
  );
}
