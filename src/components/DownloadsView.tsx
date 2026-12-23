import React, { useState } from "react";
import { Check, Copy, Download, Info, Play, Sliders, Trash2 } from "lucide-react";
import { buildFfmpegDspFilter } from "../lib/dspEngine";
import type { Dict } from "../lib/i18n";
import { exportPlaylistAsJson, exportPlaylistAsM3u } from "../lib/storage";
import type { DspSettings, FeedItem, QuickDownloadPreset } from "../types/ymusic";
import { ItemCard, type ItemActionHandlers } from "./ItemCard";

type FilterTab = "all" | "running" | "waiting" | "paused" | "completed" | "error";

interface DownloadsViewProps {
  refs: FeedItem[];
  currentVideoId?: string;
  preset: QuickDownloadPreset;
  dsp: DspSettings;
  isVi: boolean;
  t: Dict;
  handlers: ItemActionHandlers;
  onUpdatePreset: (patch: Partial<QuickDownloadPreset>) => void;
  onOpenEq: () => void;
  onRemoveRef: (id: string) => void;
  onClearRefs: () => void;
  onPlayAll: (items: FeedItem[]) => void;
  onCopyToast: (msg: string) => void;
}

function buildYtDlpCmd(item: FeedItem, preset: QuickDownloadPreset, dsp: DspSettings): string {
  const url = `https://www.youtube.com/watch?v=${item.id}`;
  const af = buildFfmpegDspFilter(dsp);
  const dspArgs = af ? ` --postprocessor-args "ffmpeg:-af ${af}"` : "";
  if (preset.format === "mp4") {
    return `yt-dlp -f "bestvideo[height<=${preset.resolution}]+bestaudio/best[height<=${preset.resolution}]" --merge-output-format mp4${dspArgs} "${url}"`;
  }
  const qMap = { best: "0", high: "2", medium: "5" };
  return `yt-dlp -x --audio-format ${preset.format} --audio-quality ${qMap[preset.quality]}${dspArgs} "${url}"`;
}

export function DownloadsView({
  refs,
  currentVideoId,
  preset,
  dsp,
  isVi,
  t,
  handlers,
  onUpdatePreset,
  onOpenEq,
  onRemoveRef,
  onClearRefs,
  onPlayAll,
  onCopyToast,
}: DownloadsViewProps) {
  const [filter, setFilter] = useState<FilterTab>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filterTabs: Array<{ id: FilterTab; labelVi: string; labelEn: string }> = [
    { id: "all", labelVi: "Tất cả", labelEn: "All" },
    { id: "running", labelVi: "Đang tải", labelEn: "Running" },
    { id: "waiting", labelVi: "Đang chờ", labelEn: "Waiting" },
    { id: "paused", labelVi: "Tạm dừng", labelEn: "Paused" },
    { id: "completed", labelVi: "Hoàn tất", labelEn: "Completed" },
    { id: "error", labelVi: "Lỗi", labelEn: "Error" },
  ];

  // Saved web references sit in "all" and "waiting"
  const visibleRefs = filter === "all" || filter === "waiting" ? refs : [];

  const copyCommand = async (item: FeedItem) => {
    const cmd = buildYtDlpCmd(item, preset, dsp);
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(item.id);
      onCopyToast(isVi ? "Đã sao chép lệnh yt-dlp" : "Copied yt-dlp command");
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      onCopyToast(cmd);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter tabs matching desktopRust/downloads_view.rs */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-[var(--ym-divider)] pb-2.5">
        {filterTabs.map((ft) => (
          <button
            key={ft.id}
            type="button"
            onClick={() => setFilter(ft.id)}
            className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === ft.id
                ? "bg-[var(--ym-accent)] text-white"
                : "bg-[var(--ym-settings-card)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
            }`}
          >
            {isVi ? ft.labelVi : ft.labelEn}
            {ft.id === "all" || ft.id === "waiting" ? ` (${refs.length})` : " (0)"}
          </button>
        ))}
      </div>

      {/* Quick Download Preset Card */}
      <div className="rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-settings-card)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--ym-ink-secondary)]">
            {isVi ? "Preset tải nhanh (Quick Download)" : "Quick Download Preset"}
          </div>
          <button
            type="button"
            onClick={onOpenEq}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
          >
            <Sliders className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
            {isVi ? `DSP 6 kênh (${dsp.enabled ? "Bật" : "Tắt"})` : `6-ch DSP (${dsp.enabled ? "On" : "Off"})`}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="text-[var(--ym-ink-secondary)]">{isVi ? "Định dạng" : "Format"}</span>
            <select
              value={preset.format}
              onChange={(e) => onUpdatePreset({ format: e.target.value as QuickDownloadPreset["format"] })}
              className="w-full rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
            >
              <option value="mp3">MP3 (Audio)</option>
              <option value="m4a">M4A (Audio)</option>
              <option value="opus">Opus (Audio)</option>
              <option value="mp4">MP4 (Video)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-[var(--ym-ink-secondary)]">
              {preset.format === "mp4" ? (isVi ? "Độ phân giải" : "Resolution") : (isVi ? "Chất lượng" : "Quality")}
            </span>
            {preset.format === "mp4" ? (
              <select
                value={preset.resolution}
                onChange={(e) => onUpdatePreset({ resolution: Number(e.target.value) })}
                className="w-full rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
              >
                {[2160, 1440, 1080, 720, 480, 360].map((r) => (
                  <option key={r} value={r}>
                    {r}p
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={preset.quality}
                onChange={(e) => onUpdatePreset({ quality: e.target.value as QuickDownloadPreset["quality"] })}
                className="w-full rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
              >
                <option value="best">{isVi ? "Tốt nhất (Best)" : "Best"}</option>
                <option value="high">{isVi ? "Cao (High)" : "High"}</option>
                <option value="medium">{isVi ? "Trung bình (Medium)" : "Medium"}</option>
              </select>
            )}
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-[var(--ym-ink-secondary)]">{isVi ? "Phụ đề" : "Subtitles"}</span>
            <select
              value={preset.captionLang}
              onChange={(e) => onUpdatePreset({ captionLang: e.target.value })}
              className="w-full rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
            >
              <option value="vi">Tiếng Việt (vi)</option>
              <option value="en">English (en)</option>
              <option value="off">{isVi ? "Tắt phụ đề" : "Off"}</option>
            </select>
          </label>
        </div>
      </div>

      {/* Honest Web limitation notice */}
      <div className="flex gap-3 rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-settings-card)] p-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ym-accent)]" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[var(--ym-ink-strong)]">{t.downloadsUnavailableTitle}</h3>
          <p className="text-xs leading-relaxed text-[var(--ym-ink-soft)]">{t.downloadsUnavailable}</p>
        </div>
      </div>

      {visibleRefs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onPlayAll(visibleRefs)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <Play className="h-3.5 w-3.5 fill-white" />
              {t.playAll}
            </button>
            <button
              type="button"
              onClick={() => exportPlaylistAsM3u("YMusic_Saved", visibleRefs)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
            >
              <Download className="h-3.5 w-3.5" />
              {t.libraryExportM3u}
            </button>
            <button
              type="button"
              onClick={() => exportPlaylistAsJson("YMusic_Saved", visibleRefs)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
            >
              <Download className="h-3.5 w-3.5" />
              {t.libraryExportJson}
            </button>
          </div>
          <button
            type="button"
            onClick={onClearRefs}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-1.5 text-xs font-medium text-[var(--ym-ink-soft)] hover:text-red-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t.clearAll}
          </button>
        </div>
      )}

      {visibleRefs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--ym-divider)] py-16 text-center text-sm text-[var(--ym-ink-secondary)]">
          {t.downloadsEmpty}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {visibleRefs.map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="flex items-center gap-2 rounded-lg pr-2 hover:bg-[var(--ym-surface-dim)]">
              <div className="min-w-0 flex-1">
                <ItemCard
                  item={item}
                  layout="list"
                  index={idx}
                  active={item.id === currentVideoId}
                  contextItems={visibleRefs}
                  t={t}
                  handlers={{
                    ...handlers,
                    onRemove: () => onRemoveRef(item.id),
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => void copyCommand(item)}
                title={isVi ? "Sao chép lệnh yt-dlp" : "Copy yt-dlp command"}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--ym-divider)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
              >
                {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">yt-dlp</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
