import React, { useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { getModuleNameVi } from '../utils/viLabels.js';

/**
 * Thanh dây chuyền siêu gọn 1 hàng cuộn ngang mượt (1. Chắn rác → 2. Điều hòa → ...)
 * Tối ưu tối đa không gian để khung 3D luôn nằm ngay nửa trên màn hình điện thoại.
 */
export default function ProcessTrainBar({
  level,
  placedModules = [],
  moduleResults = [],
  activeIndex = 0,
  onSelectIndex,
  onMoveModule,
  onRemoveModule,
  highlightIndex = -1,
}) {
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  const isFreeOrder = level.mode === 'free_order';
  const isEditable = level.mode !== 'fixed';

  return (
    <div data-tour="train-bar" className="flex items-center gap-1 overflow-x-auto train-scroll snap-x py-1 px-0.5">
      {placedModules.length === 0 ? (
        <div className="text-xs text-slate-400 px-2 py-1">Bấm &ldquo;+ Chọn bể&rdquo; để lắp dây chuyền</div>
      ) : (
        placedModules.map((mod, idx) => {
          const res = moduleResults[idx];
          const ve = res?.visualEffects;
          const isActive = idx === activeIndex;
          const isRed =
            !!res &&
            (!res.canProceed || ve?.isOverflowing || ve?.equipmentBroken || ve?.waterQualityState === 'septic_black_dead');
          const isYellow = !!res && !isRed && ((res.warnings?.length || 0) > 0 || (ve && ve.corrosionVisual !== 'none'));
          const isDragTarget = isFreeOrder && dragOverIdx === idx && dragIdx !== idx;
          const isTutHighlight = highlightIndex === idx;

          return (
            <React.Fragment key={mod.uid || `${mod.moduleType}-${idx}`}>
              {idx > 0 && <ArrowRight className="h-3 w-3 text-slate-600 shrink-0" />}

              <div
                draggable={isFreeOrder}
                onDragStart={(e) => {
                  if (!isFreeOrder) return;
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!isFreeOrder) return;
                  e.preventDefault();
                  if (dragOverIdx !== idx) setDragOverIdx(idx);
                }}
                onDrop={(e) => {
                  if (!isFreeOrder) return;
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) onMoveModule?.(dragIdx, idx);
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                onClick={() => onSelectIndex?.(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectIndex?.(idx);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold shrink-0 snap-start cursor-pointer select-none transition-all ${
                  isTutHighlight
                    ? 'wwtp-tut-ring bg-sky-500/25 border-amber-400 text-white'
                    : isDragTarget
                      ? 'ring-2 ring-amber-400 border-amber-400 bg-amber-950/45'
                      : isActive
                        ? 'bg-sky-500/25 border-sky-400 text-white shadow-[0_0_14px_-5px_rgba(56,189,248,0.9)]'
                        : isRed
                          ? 'bg-rose-950/50 border-rose-500/60 text-rose-100'
                          : isYellow
                            ? 'bg-amber-950/35 border-amber-500/50 text-amber-100'
                            : 'bg-slate-900/85 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {/* Chấm màu trạng thái bể */}
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    isRed ? 'bg-rose-500 animate-pulse' : isYellow ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
                <span className="whitespace-nowrap">
                  {idx + 1}. {getModuleNameVi(mod.moduleType)}
                </span>

                {/* Nút đổi vị trí nhanh trên điện thoại cho Màn 6 tự do */}
                {isFreeOrder && isActive && placedModules.length > 1 && (
                  <span className="inline-flex items-center gap-0.5 ml-0.5 pl-1 border-l border-sky-400/35">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveModule?.(idx, idx - 1);
                      }}
                      className="p-0.5 rounded hover:bg-sky-500/30 disabled:opacity-25 cursor-pointer"
                      aria-label="Dịch trái"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === placedModules.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveModule?.(idx, idx + 1);
                      }}
                      className="p-0.5 rounded hover:bg-sky-500/30 disabled:opacity-25 cursor-pointer"
                      aria-label="Dịch phải"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}

                {isEditable && isActive && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveModule?.(idx);
                    }}
                    className="p-0.5 rounded text-slate-400 hover:text-rose-300 cursor-pointer"
                    aria-label="Gỡ bể"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </React.Fragment>
          );
        })
      )}
    </div>
  );
}
