import React from 'react';
import { HelpCircle, RotateCcw, Sliders, Sparkles, Target, Trophy, X } from 'lucide-react';

export const GUIDE_SEEN_KEY = 'wwtp_seen_guide';

const GUIDE_STEPS = [
  {
    num: 1,
    title: 'Mục tiêu',
    body: 'Biến nước thải bẩn thành nước sạch đạt chuẩn trước khi xả ra sông, đồng thời giữ chi phí trong ngân sách.',
    icon: Target,
    accent: 'from-sky-500/25 to-cyan-500/10 border-sky-400/45 text-sky-300',
    badge: 'bg-sky-500/25 text-sky-200 border-sky-400/50',
  },
  {
    num: 2,
    title: 'Cách chơi',
    body: (
      <>
        Chọn từng bể → Kéo thanh trượt &amp; chọn vật liệu sao cho đèn báo hết{' '}
        <span className="font-bold text-rose-300">Đỏ</span> → Bấm{' '}
        <span className="font-bold text-emerald-300">Nghiệm thu 15s</span>.
      </>
    ),
    icon: Sliders,
    accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-400/40 text-emerald-300',
    badge: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
  },
  {
    num: 3,
    title: 'Thử thách',
    body: (
      <>
        Trạm sẽ gặp cú sốc giờ cao điểm &amp; câu hỏi tình huống thực tế — vượt qua để ăn trọn{' '}
        <span className="font-bold text-amber-300">3 Sao</span>!
      </>
    ),
    icon: Trophy,
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-400/40 text-amber-300',
    badge: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
  },
];

export default function QuickGuideModal({ open, onClose, onReplayTutorial }) {
  if (!open) return null;

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(GUIDE_SEEN_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    onClose?.();
  };

  const handleReplay = () => {
    try {
      window.localStorage.setItem(GUIDE_SEEN_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    onReplayTutorial?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={handleDismiss}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guide-title"
    >
      <div
        className="cad-panel rounded-2xl w-full max-w-lg border border-sky-400/40 shadow-[0_24px_60px_-20px_rgba(14,165,233,0.45)] overflow-hidden"
        style={{ animation: 'slideUpSheet 0.22s ease-out' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-sky-950/80 via-[#0b162c] to-cyan-950/60 border-b border-sky-400/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-sky-500/20 border border-sky-400/45 flex items-center justify-center shrink-0">
              <HelpCircle className="h-5 w-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h2 id="quick-guide-title" className="text-base sm:text-lg font-bold text-white leading-tight">
                Hướng dẫn nhanh
              </h2>
              <p className="text-[11px] sm:text-xs text-sky-200/80 truncate">
                Làm chủ trạm xử lý nước thải 3D chỉ trong 3 bước
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer shrink-0"
            aria-label="Đóng hướng dẫn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 bước gọn gàng */}
        <div className="p-4 sm:p-5 space-y-2.5">
          {GUIDE_STEPS.map(({ num, title, body, icon: Icon, accent, badge }) => (
            <div
              key={num}
              className={`rounded-xl p-3 sm:p-3.5 bg-gradient-to-br border flex items-start gap-3 ${accent}`}
            >
              <div
                className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 font-tech text-xs font-extrabold ${badge}`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                  <span className="font-tech text-[11px] opacity-80">{num}.</span>
                  <span>{title}</span>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-200/95 leading-relaxed mt-0.5">{body}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Nút hành động */}
        <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1 space-y-2">
          <button
            type="button"
            onClick={handleDismiss}
            className="w-full py-3 px-4 rounded-xl text-sm sm:text-base font-extrabold bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400 hover:from-sky-300 hover:via-cyan-300 hover:to-emerald-300 text-slate-950 shadow-[0_10px_28px_-10px_rgba(56,189,248,0.85)] cursor-pointer transition-all flex items-center justify-center gap-2"
          >
            <span>🚀 Bắt đầu chơi ngay</span>
          </button>

          {onReplayTutorial && (
            <button
              type="button"
              onClick={handleReplay}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold bg-slate-900/85 hover:bg-slate-800/90 text-sky-200 border border-slate-700/90 hover:border-sky-400/50 cursor-pointer transition-colors flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
              <span>Chơi lại hướng dẫn Bể 1</span>
              <Sparkles className="h-3 w-3 text-amber-300" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
