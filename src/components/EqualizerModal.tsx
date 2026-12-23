import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, FolderOpen, Play, RotateCcw, SlidersHorizontal, Square, X } from "lucide-react";
import type { DspSettings } from "../types/ymusic";
import { buildFfmpegDspFilter, DspAudioEngine, type DspSourceMode } from "../lib/dspEngine";
import { DEFAULT_DSP } from "../lib/storage";

interface EqualizerModalProps {
  open: boolean;
  dsp: DspSettings;
  isVi: boolean;
  onChange: (next: DspSettings) => void;
  onClose: () => void;
}

const DSP_PRESETS: Array<{ nameVi: string; nameEn: string; values: DspSettings }> = [
  {
    nameVi: "Test Loa Sự Kiện (Mặc định)",
    nameEn: "Event Speaker Test (Default)",
    values: { enabled: true, clarity: 100, ambience: 0, surround: 10, stereo: 100, dynamic: 100, bass: 0 },
  },
  {
    nameVi: "Siêu Trầm Bass Boost",
    nameEn: "Super Bass Boost",
    values: { enabled: true, clarity: 65, ambience: 10, surround: 25, stereo: 35, dynamic: 90, bass: 100 },
  },
  {
    nameVi: "Bolero / Vocal Trong Trẻo",
    nameEn: "Bolero / Clear Vocal",
    values: { enabled: true, clarity: 85, ambience: 35, surround: 20, stereo: 15, dynamic: 75, bass: 25 },
  },
  {
    nameVi: "Sân Khấu Vòm 3D Rộng",
    nameEn: "Wide 3D Stage Surround",
    values: { enabled: true, clarity: 80, ambience: 55, surround: 100, stereo: 80, dynamic: 85, bass: 40 },
  },
  {
    nameVi: "Mặc định phẳng (Flat 0%)",
    nameEn: "Flat 0%",
    values: { enabled: true, clarity: 0, ambience: 0, surround: 0, stereo: 0, dynamic: 0, bass: 0 },
  },
];

const CHANNELS: Array<{ key: keyof Omit<DspSettings, "enabled">; labelVi: string; labelEn: string }> = [
  { key: "clarity", labelVi: "Clarity — Độ trong / Treble (6kHz)", labelEn: "Clarity — Treble (6kHz)" },
  { key: "ambience", labelVi: "Ambience — Độ vang không gian (Echo)", labelEn: "Ambience — Spatial Echo" },
  { key: "surround", labelVi: "Surround Sound — Âm thanh vòm 3D (Extrastereo)", labelEn: "Surround Sound — 3D Extrastereo" },
  { key: "stereo", labelVi: "Stereo Motion — Chạy trái-phải 3D (Pulsator)", labelEn: "Stereo Motion — 3D Pulsator" },
  { key: "dynamic", labelVi: "Dynamic Boost — Nén / Tăng độ động (Compressor)", labelEn: "Dynamic Boost — Compressor" },
  { key: "bass", labelVi: "Bass Boost — Tăng dải trầm Sub-Bass (80Hz)", labelEn: "Bass Boost — Sub-Bass (80Hz)" },
];

export function EqualizerModal({ open, dsp, isVi, onChange, onClose }: EqualizerModalProps) {
  const engineRef = useRef<DspAudioEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rafRef = useRef<number | null>(null);

  const [audioMode, setAudioMode] = useState<DspSourceMode>("idle");
  const [loadedFileName, setLoadedFileName] = useState<string>("");
  const [audioError, setAudioError] = useState<string>("");
  const [levels, setLevels] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [copiedFilter, setCopiedFilter] = useState(false);

  // Sync DSP slider changes live to Web Audio nodes
  useEffect(() => {
    engineRef.current?.applyDsp(dsp);
  }, [dsp]);

  // Animate live spectrum bars when preview or local file is playing
  useEffect(() => {
    if (!open || audioMode === "idle") {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setLevels([0, 0, 0, 0, 0, 0]);
      return;
    }

    const tick = () => {
      if (engineRef.current) {
        setLevels(engineRef.current.getBandLevels());
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, audioMode]);

  // Stop audio when modal closes or unmounts
  useEffect(() => {
    if (!open && engineRef.current) {
      engineRef.current.stop();
      setAudioMode("idle");
      setAudioError("");
    }
  }, [open]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  if (!open) return null;

  const ensureEngine = () => {
    if (!engineRef.current) {
      engineRef.current = new DspAudioEngine();
    }
    return engineRef.current;
  };

  const togglePreview = async () => {
    setAudioError("");
    const engine = ensureEngine();
    if (audioMode === "preview") {
      engine.stop();
      setAudioMode("idle");
      return;
    }
    try {
      await engine.startPreview(dsp);
      setLoadedFileName("");
      setAudioMode("preview");
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : String(err));
      setAudioMode("idle");
    }
  };

  const handleStopAudio = () => {
    engineRef.current?.stop();
    setAudioMode("idle");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAudioError("");
    const engine = ensureEngine();
    try {
      await engine.playFile(file, dsp, () => setAudioMode("idle"));
      setLoadedFileName(file.name);
      setAudioMode("file");
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : isVi
          ? "Không thể phát tệp âm thanh này"
          : "Could not play this audio file",
      );
      setAudioMode("idle");
    }
  };

  const ffmpegFilter = buildFfmpegDspFilter(dsp);
  const copyFilter = async () => {
    const text = ffmpegFilter || "anull";
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFilter(true);
      window.setTimeout(() => setCopiedFilter(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const isPresetMatch = (p: DspSettings) =>
    p.clarity === dsp.clarity &&
    p.ambience === dsp.ambience &&
    p.surround === dsp.surround &&
    p.stereo === dsp.stereo &&
    p.dynamic === dsp.dynamic &&
    p.bass === dsp.bass;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--ym-divider)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-[var(--ym-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--ym-ink-strong)]">
              {isVi ? "Bộ chỉnh âm DSP 6 kênh (Equalizer)" : "6-Channel DSP Equalizer"}
            </h3>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ym-ink-soft)]">
              <input
                type="checkbox"
                checked={dsp.enabled}
                onChange={(e) => onChange({ ...dsp, enabled: e.target.checked })}
                className="accent-[var(--ym-accent)]"
              />
              {isVi ? "Bật DSP" : "Enable DSP"}
            </label>
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-placeholder)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-5">
          {/* Real-time Web Audio DSP Test & Local File Player */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-dim)] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void togglePreview()}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  audioMode === "preview"
                    ? "bg-[var(--ym-accent)] text-white"
                    : "border border-[var(--ym-divider)] bg-[var(--ym-surface)] text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
                }`}
              >
                {audioMode === "preview" ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {audioMode === "preview"
                  ? isVi ? "Dừng nghe thử" : "Stop Preview"
                  : isVi ? "Nghe thử DSP" : "Live DSP Test"}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  audioMode === "file"
                    ? "border-[var(--ym-accent)] bg-[var(--ym-accent)] text-white"
                    : "border-[var(--ym-divider)] bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {isVi ? "Mở file nhạc (MP3/WAV)" : "Open Local Audio"}
              </button>

              {audioMode === "file" && (
                <button
                  type="button"
                  onClick={handleStopAudio}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                >
                  <Square className="h-3 w-3" />
                  {isVi ? "Dừng" : "Stop"}
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => void handleFileChange(e)}
              />
            </div>

            {audioMode !== "idle" && (
              <span className="max-w-[200px] truncate text-[11px] font-medium text-[var(--ym-accent)]">
                {audioMode === "file" && loadedFileName
                  ? loadedFileName
                  : isVi ? "Đang chạy bộ lọc 6 kênh..." : "Live 6-ch DSP active..."}
              </span>
            )}
          </div>

          {audioError && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {audioError}
            </p>
          )}

          {/* Presets */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ym-ink-secondary)]">
              {isVi ? "Preset cấu hình sẵn" : "Presets"}
            </div>
            <div className="flex flex-wrap gap-2">
              {DSP_PRESETS.map((preset) => {
                const active = isPresetMatch(preset.values);
                return (
                  <button
                    key={preset.nameEn}
                    type="button"
                    onClick={() => onChange({ ...preset.values, enabled: dsp.enabled })}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-[var(--ym-accent)] bg-[var(--ym-accent)] text-white"
                        : "border-[var(--ym-divider)] bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                    }`}
                  >
                    {isVi ? preset.nameVi : preset.nameEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live 6-channel bars preview (reacts to audio energy when active) */}
          <div className="grid h-28 grid-cols-6 items-end gap-3 rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-dim)] p-4">
            {CHANNELS.map((ch, idx) => {
              const live = audioMode !== "idle";
              const val = live ? levels[idx] : dsp.enabled ? dsp[ch.key] : 0;
              return (
                <div key={ch.key} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="relative flex w-full max-w-[28px] flex-1 items-end overflow-hidden rounded bg-white/10">
                    <div
                      className={`w-full rounded bg-[var(--ym-accent)] ${live ? "transition-[height] duration-75" : "transition-all duration-150"}`}
                      style={{ height: `${Math.max(val, live ? 4 : 0)}%`, opacity: dsp.enabled ? 1 : 0.35 }}
                    />
                  </div>
                  <span className="text-[10px] font-medium uppercase text-[var(--ym-ink-secondary)]">
                    {ch.key}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 6 Sliders */}
          <div className="space-y-3.5">
            {CHANNELS.map((ch) => {
              const val = dsp[ch.key];
              return (
                <div key={ch.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--ym-ink)]">
                      {isVi ? ch.labelVi : ch.labelEn}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--ym-accent)]">
                      {val}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={val}
                    disabled={!dsp.enabled}
                    onChange={(e) => onChange({ ...dsp, [ch.key]: Number(e.target.value) })}
                    className="ym-slider w-full disabled:opacity-40"
                  />
                </div>
              );
            })}
          </div>

          {/* FFmpeg DSP Filter Export + Honest YouTube Iframe Note */}
          <div className="space-y-2 rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-dim)] p-3 text-[11px] leading-relaxed text-[var(--ym-ink-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--ym-ink)]">
                {isVi ? "Chuỗi lọc FFmpeg (-af) từ 6 kênh:" : "FFmpeg (-af) DSP filter string:"}
              </span>
              <button
                type="button"
                onClick={() => void copyFilter()}
                className="inline-flex items-center gap-1 rounded border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
              >
                {copiedFilter ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copiedFilter ? (isVi ? "Đã chép" : "Copied") : isVi ? "Chép" : "Copy"}
              </button>
            </div>
            <div className="overflow-x-auto rounded bg-black/30 px-2.5 py-1.5 font-mono text-[10px] text-[var(--ym-ink-soft)]">
              {ffmpegFilter || (isVi ? "(DSP đang tắt hoặc tất cả bằng 0%)" : "(DSP disabled or all flat)")}
            </div>
            <p>
              {isVi
                ? "Lưu ý: Trình duyệt chặn can thiệp Web Audio trực tiếp vào luồng iframe YouTube chéo nguồn (và YouTube cũng chặn trích xuất âm thanh không đăng nhập trên máy chủ đám mây), nên EQ chưa lọc trực tiếp video YouTube đang phát được. Bạn có thể bấm \"Nghe thử DSP\" hoặc \"Mở file nhạc (MP3/WAV)\" ở trên để nghe và chỉnh hiệu ứng 6 kênh thật theo thời gian thực, đồng thời cấu hình này được tự động gắn vào lệnh tải yt-dlp/FFmpeg."
                : "Note: Browsers block Web Audio filtering on cross-origin YouTube iframes (and YouTube blocks unauthenticated audio extraction on cloud servers), so EQ cannot filter the live YouTube iframe directly. Use \"Live DSP Test\" or \"Open Local Audio\" above to hear all 6 channels processed in real time, and this profile is automatically included in exported yt-dlp/FFmpeg commands."}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--ym-divider)] px-5 py-3">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_DSP)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isVi ? "Đặt lại mặc định" : "Reset"}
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
