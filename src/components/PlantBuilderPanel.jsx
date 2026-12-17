import React from 'react';
import { Check, Layers, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { getModuleNameVi } from '../utils/viLabels.js';

const FREE_ORDER_CATEGORIES = [
  { id: 'pre', title: '1. Sơ bộ', modules: ['SCR', 'OIL', 'EQ'] },
  { id: 'phys_anaero', title: '2. Hóa lý / Kỵ khí', modules: ['PHYS', 'UASB'] },
  { id: 'bio', title: '3. Sinh học', modules: ['ANOX', 'AERO'] },
  { id: 'polish', title: '4. Lắng & Lọc', modules: ['CLAR', 'LAMELLA', 'FILTER'] },
  { id: 'disinf', title: '5. Khử trùng', modules: ['DISINF'] },
  { id: 'sludge', title: '6. Ép bùn', modules: ['SLUDGE'] },
];

/**
 * Kho Chọn Bể dạng Ngăn kéo trượt lên (Bottom Sheet trên Mobile / Modal gọn trên Desktop).
 * Mặc định ĐÓNG để không chiếm màn hình 3D; chỉ mở khi bấm "+ Chọn bể".
 */
export default function PlantBuilderPanel({
  open = false,
  onClose,
  level,
  placedModules = [],
  onAddModule,
  onSelectModuleType,
  onRemoveByType,
  onResetSkeleton,
  onClearAll,
}) {
  if (!open || !level || level.mode === 'fixed') return null;

  const isZoned = level.mode === 'zoned';
  const placedCounts = placedModules.reduce((acc, m) => {
    acc[m.moduleType] = (acc[m.moduleType] || 0) + 1;
    return acc;
  }, {});

  const zones =
    isZoned && Array.isArray(level.zones)
      ? level.zones.map((z) => ({ id: z.id, title: z.titleVi.replace(/Phân khu \d+:\s*/i, ''), modules: z.allowed }))
      : FREE_ORDER_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[82dvh] rounded-t-3xl sm:rounded-2xl bg-[#0a1326] border-t sm:border border-violet-400/50 shadow-[0_-16px_50px_-10px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden animate-[slideUpSheet_0.22s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Thanh kéo trang trí trên điện thoại */}
        <div className="flex justify-center pt-2 pb-1 sm:hidden">
          <span className="h-1.5 w-12 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="h-4 w-4 text-violet-400 shrink-0" />
            <h3 className="text-sm font-bold text-white truncate">
              {isZoned ? 'Chọn bể theo phân khu' : 'Chọn bể tự do (kéo đổi thứ tự)'}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onResetSkeleton}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl text-xs bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-200 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-400" /> Mẫu cơ bản
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl text-xs bg-slate-900 hover:bg-rose-950/60 border border-slate-700 text-slate-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Xóa
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Danh sách các nhóm bể */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {level.requiresSludgeBranch && (
            <div className="rounded-xl px-3 py-2 bg-amber-950/45 border border-amber-500/45 text-xs text-amber-200 font-medium">
              ⚠️ Màn này bắt buộc có bể Ép bùn
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {zones.map((z) => (
              <div key={z.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 space-y-2">
                <div className="text-[11px] font-bold text-sky-300 border-b border-slate-800 pb-1">{z.title}</div>
                <div className="space-y-1.5">
                  {z.modules.map((mType) => {
                    const isPlaced = (placedCounts[mType] || 0) > 0;
                    return (
                      <div
                        key={mType}
                        className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
                          isPlaced ? 'bg-emerald-950/35 border-emerald-500/45' : 'bg-slate-900/75 border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isPlaced) {
                              onSelectModuleType?.(mType);
                              onClose?.();
                            } else {
                              onAddModule?.(mType, z.id);
                            }
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span className="truncate">{getModuleNameVi(mType, true)}</span>
                            {isPlaced && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                          </div>
                        </button>

                        {isPlaced ? (
                          <button
                            type="button"
                            onClick={() => onRemoveByType?.(mType)}
                            className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 cursor-pointer shrink-0"
                            aria-label="Gỡ bể"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAddModule?.(mType, z.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-violet-500/25 hover:bg-violet-500/40 text-violet-100 border border-violet-400/50 text-xs font-semibold cursor-pointer shrink-0"
                          >
                            <Plus className="h-3.5 w-3.5" /> Thêm
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer đóng nhanh trên điện thoại */}
        <div className="px-4 py-2.5 border-t border-slate-800 bg-[#070f20] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Xong ({placedModules.length} bể đã lắp)
          </button>
        </div>
      </div>
    </div>
  );
}
