import React from "react";
import { Gauge, Minus, Plus, RotateCcw, Volume2, X } from "lucide-react";

interface SpeedPitchModalProps {
  open: boolean;
  volume: number;
  speed: number;
  pitch: number;
  isVi: boolean;
  onVolumeChange: (v: number) => void;
  onSpeedChange: (s: number) => void;
  onPitchChange: (p: number) => void;
  onClose: () => void;
}

const RATE_CHIPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function SpeedPitchModal({
  open,
  volume,
  speed,
  pitch,
  isVi,
  onVolumeChange,
  onSpeedChange,
  onPitchChange,
  onClose,
}: SpeedPitchModalProps) {
  if (!open) return null;

  const clampSpeed = (v: number) => Math.max(0.25, Math.min(2, Math.round(v * 20) / 20));
  const clampPitch = (v: number) => Math.max(0.5, Math.min(2, Math.round(v * 20) / 20));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--ym-divider)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[var(--ym-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--ym-ink-strong)]">
              {isVi ? "Âm lượng, tốc độ & cao độ" : "Volume, Speed & Pitch"}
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

        <div className="space-y-5 p-5">
          {/* Volume */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--ym-ink)]">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
                {isVi ? "Âm lượng" : "Volume"}
              </span>
              <span className="font-mono text-[var(--ym-accent)]">{volume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="ym-slider w-full"
            />
          </div>

          {/* Speed */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--ym-ink)]">
              <span>{isVi ? "Tốc độ phát" : "Playback speed"}</span>
              <span className="font-mono text-[var(--ym-accent)]">{speed}x</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RATE_CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onSpeedChange(c)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    Math.abs(speed - c) < 0.01
                      ? "bg-[var(--ym-accent)] text-white"
                      : "bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                  }`}
                >
                  {c}x
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeedChange(clampSpeed(speed - 0.05))}
                className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ym-divider)] hover:bg-[var(--ym-placeholder)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={0.25}
                max={2}
                step={0.05}
                value={speed}
                onChange={(e) => onSpeedChange(Number(e.target.value))}
                className="ym-slider flex-1"
              />
              <button
                type="button"
                onClick={() => onSpeedChange(clampSpeed(speed + 0.05))}
                className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ym-divider)] hover:bg-[var(--ym-placeholder)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Pitch */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--ym-ink)]">
              <span>{isVi ? "Cao độ (Pitch — lưu preset)" : "Pitch (preset)"}</span>
              <span className="font-mono text-[var(--ym-accent)]">{pitch.toFixed(2)}x</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPitchChange(clampPitch(pitch - 0.05))}
                className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ym-divider)] hover:bg-[var(--ym-placeholder)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={pitch}
                onChange={(e) => onPitchChange(Number(e.target.value))}
                className="ym-slider flex-1"
              />
              <button
                type="button"
                onClick={() => onPitchChange(clampPitch(pitch + 0.05))}
                className="flex h-7 w-7 items-center justify-center rounded border border-[var(--ym-divider)] hover:bg-[var(--ym-placeholder)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--ym-divider)] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onSpeedChange(1);
              onPitchChange(1);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isVi ? "Đặt lại" : "Reset"}
          </button>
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
