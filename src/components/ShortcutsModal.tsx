import React from "react";
import { Keyboard, X } from "lucide-react";

interface ShortcutsModalProps {
  open: boolean;
  isVi: boolean;
  onClose: () => void;
}

const ROWS: Array<{ keys: string[]; vi: string; en: string }> = [
  { keys: ["Space", "K"], vi: "Phát / Tạm dừng", en: "Play / Pause" },
  { keys: ["J", "←"], vi: "Tua lùi 10 giây", en: "Rewind 10s" },
  { keys: ["L", "→"], vi: "Tua tới 10 giây", en: "Forward 10s" },
  { keys: ["Ctrl + ←"], vi: "Bài trước", en: "Previous track" },
  { keys: ["Ctrl + →"], vi: "Bài tiếp theo", en: "Next track" },
  { keys: ["Ctrl + ↑"], vi: "Tăng âm lượng", en: "Volume up" },
  { keys: ["Ctrl + ↓"], vi: "Giảm âm lượng", en: "Volume down" },
  { keys: ["M"], vi: "Tắt / Bật tiếng", en: "Mute / Unmute" },
  { keys: ["/", "Ctrl + F"], vi: "Tìm kiếm", en: "Search" },
  { keys: ["Ctrl + N"], vi: "Mở / Đóng Đang phát", en: "Toggle Now Playing" },
  { keys: ["Ctrl + M"], vi: "Thu gọn / Mở rộng menu bên", en: "Toggle sidebar" },
  { keys: ["F5", "Ctrl + R"], vi: "Làm mới trang hiện tại", en: "Refresh current feed" },
  { keys: ["F1"], vi: "Hiện bảng phím tắt này", en: "Show keyboard shortcuts" },
  { keys: ["Esc"], vi: "Đóng hộp thoại / Đang phát", en: "Close dialog / Now Playing" },
];

export function ShortcutsModal({ open, isVi, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--ym-divider)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--ym-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--ym-ink-strong)]">
              {isVi ? "Phím tắt bàn phím (F1)" : "Keyboard shortcuts (F1)"}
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

        <div className="max-h-[70vh] divide-y divide-[var(--ym-divider)] overflow-y-auto px-5 py-2">
          {ROWS.map((row) => (
            <div key={row.en} className="flex items-center justify-between gap-4 py-2.5 text-xs">
              <span className="text-[var(--ym-ink)]">{isVi ? row.vi : row.en}</span>
              <div className="flex shrink-0 items-center gap-1.5">
                {row.keys.map((k) => (
                  <kbd
                    key={k}
                    className="rounded border border-[var(--ym-divider)] bg-[var(--ym-surface-dim)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ym-ink-strong)]"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-[var(--ym-divider)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[var(--ym-accent)] px-5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
