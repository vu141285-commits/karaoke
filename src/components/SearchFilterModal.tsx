import React from "react";
import { Filter, X } from "lucide-react";
import type { FilterGroup } from "../types/ymusic";

interface SearchFilterModalProps {
  open: boolean;
  groups: FilterGroup[];
  isVi: boolean;
  onSelect: (params: string) => void;
  onClose: () => void;
}

export function SearchFilterModal({ open, groups, isVi, onSelect, onClose }: SearchFilterModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--ym-divider)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[var(--ym-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--ym-ink-strong)]">
              {isVi ? "Bộ lọc tìm kiếm" : "Search filters"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-placeholder)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5">
          {groups.map((group, gi) => (
            <div key={`${group.title}-${gi}`} className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ym-ink-secondary)]">
                {group.title}
              </div>
              <div className="flex flex-wrap gap-2">
                {group.options.map((opt, oi) => (
                  <button
                    key={`${opt.label}-${oi}`}
                    type="button"
                    disabled={opt.disabled || (!opt.params && !opt.selected)}
                    onClick={() => {
                      if (opt.params) {
                        onSelect(opt.params);
                        onClose();
                      }
                    }}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                      opt.selected
                        ? "border-[var(--ym-accent)] bg-[var(--ym-accent)] text-white"
                        : "border-[var(--ym-divider)] bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-[var(--ym-divider)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--ym-divider)] px-4 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
          >
            {isVi ? "Đóng" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
