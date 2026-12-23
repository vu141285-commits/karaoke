import React, { useState } from "react";
import { Check, ExternalLink, Gauge, Keyboard, RotateCcw, ShieldCheck, SlidersHorizontal, Trash2 } from "lucide-react";
import type { Dict } from "../lib/i18n";
import {
  ACCENT_PRESETS,
  CONTENT_REGIONS,
  normalizeHex,
  SPONSORBLOCK_CATEGORIES,
} from "../lib/theme";
import type { AppSettings, LanguageCode, ThemeMode } from "../types/ymusic";

interface SettingsViewProps {
  settings: AppSettings;
  t: Dict;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onOpenEq: () => void;
  onOpenSpeedPitch: () => void;
  onOpenShortcuts: () => void;
  onClearHistory: () => void;
  onResetSettings: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];
const CAPTION_TEXT_COLORS = ["#FFFFFF", "#FFEB3B", "#76FF03", "#18FFFF", "#FF4081", "#000000"];
const CAPTION_BG_COLORS = ["#000000", "#FFFFFF", "#616161", "#0D47A1", "#FFEB3B"];

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-[var(--ym-ink-secondary)]">
        {title}
      </h2>
      <div className="divide-y divide-[var(--ym-divider)] overflow-hidden rounded-xl bg-[var(--ym-settings-card)]">
        {children}
      </div>
    </section>
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(0,0,0,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function SettingsView({
  settings,
  t,
  onUpdate,
  onOpenEq,
  onOpenSpeedPitch,
  onOpenShortcuts,
  onClearHistory,
  onResetSettings,
}: SettingsViewProps) {
  const [hexInput, setHexInput] = useState(settings.accent);
  const isVi = settings.language !== "en";

  const applyHex = () => {
    const normalized = normalizeHex(hexInput);
    setHexInput(normalized);
    onUpdate({ accent: normalized });
  };

  const toggleSbCat = (id: string) => {
    const exists = settings.sponsorBlockCategories.includes(id);
    const next = exists
      ? settings.sponsorBlockCategories.filter((c) => c !== id)
      : [...settings.sponsorBlockCategories, id];
    onUpdate({ sponsorBlockCategories: next });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      {/* Appearance */}
      <SectionCard title={t.settingsAppearance}>
        <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsTheme}</span>
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: "system", label: t.themeSystem },
              { id: "light", label: t.themeLight },
              { id: "dark", label: t.themeDark },
              { id: "amoled", label: t.themeAmoled },
            ] as Array<{ id: ThemeMode; label: string }>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ theme: opt.id })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  settings.theme === opt.id
                    ? "bg-[var(--ym-accent)] text-white"
                    : "bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 px-4 py-3.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsAccent}</span>
            <input
              type="text"
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              onBlur={applyHex}
              onKeyDown={(e) => e.key === "Enter" && applyHex()}
              className="w-24 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-2 py-1 text-center font-mono text-xs uppercase text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
            />
          </div>
          <div className="flex flex-wrap gap-2.5">
            {ACCENT_PRESETS.map((preset) => {
              const selected = settings.accent.toUpperCase() === preset.hex.toUpperCase();
              return (
                <button
                  key={preset.hex}
                  type="button"
                  title={preset.label}
                  onClick={() => {
                    setHexInput(preset.hex);
                    onUpdate({ accent: preset.hex });
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-full shadow-sm transition-transform hover:scale-110"
                  style={{ backgroundColor: preset.hex }}
                >
                  {selected && <Check className="h-4 w-4 text-white" />}
                </button>
              );
            })}
          </div>
        </div>
      </SectionCard>

      {/* Language & Region */}
      <SectionCard title={t.settingsLanguageRegion}>
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <span className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsLanguage}</span>
          <div className="flex gap-1.5">
            {([
              { id: "vi", label: "Tiếng Việt" },
              { id: "en", label: "English" },
            ] as Array<{ id: LanguageCode; label: string }>).map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => onUpdate({ language: lang.id })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  settings.language === lang.id
                    ? "bg-[var(--ym-accent)] text-white"
                    : "bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <span className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsRegion}</span>
          <select
            value={settings.region}
            onChange={(e) => onUpdate({ region: e.target.value })}
            className="rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
          >
            {CONTENT_REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name} ({r.code})
              </option>
            ))}
          </select>
        </div>
      </SectionCard>

      {/* Playback & DSP */}
      <SectionCard title={t.settingsPlayback}>
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div>
            <div className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsAudioOnlyDefault}</div>
            <div className="text-xs text-[var(--ym-ink-secondary)]">{t.settingsAudioOnlyHint}</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.audioOnlyDefault}
            onClick={() => onUpdate({ audioOnlyDefault: !settings.audioOnlyDefault })}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              settings.audioOnlyDefault ? "bg-[var(--ym-accent)]" : "bg-[var(--ym-outline)]"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                settings.audioOnlyDefault ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <span className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsDefaultSpeed}</span>
          <div className="flex gap-1">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onUpdate({ playbackRate: sp })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  settings.playbackRate === sp
                    ? "bg-[var(--ym-accent)] text-white"
                    : "bg-[var(--ym-surface)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 px-4 py-3.5">
          <button
            type="button"
            onClick={onOpenEq}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3 py-2 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
            {isVi ? "Mở DSP Equalizer 6 kênh" : "Open 6-Channel DSP Equalizer"}
          </button>
          <button
            type="button"
            onClick={onOpenSpeedPitch}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3 py-2 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
          >
            <Gauge className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
            {isVi ? "Âm lượng, tốc độ & cao độ" : "Volume, Speed & Pitch"}
          </button>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3 py-2 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
          >
            <Keyboard className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
            {isVi ? "Phím tắt (F1)" : "Shortcuts (F1)"}
          </button>
        </div>
      </SectionCard>

      {/* Caption Style (from caption_style.rs) */}
      <SectionCard title={isVi ? "Kiểu phụ đề (Caption Style)" : "Caption Style"}>
        <div className="space-y-4 px-4 py-4">
          <div className="flex min-h-[56px] items-center justify-center rounded-lg bg-[var(--ym-surface)] p-3">
            <span
              className="rounded px-2.5 py-1 font-medium leading-snug"
              style={{
                fontSize: `${Math.round(14 * settings.captionStyle.scale)}px`,
                color: settings.captionStyle.textColor,
                backgroundColor: hexToRgba(settings.captionStyle.backgroundColor, settings.captionStyle.backgroundOpacity),
              }}
            >
              {isVi ? "Xem trước phụ đề tiếng Việt" : "Caption preview text"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[var(--ym-ink-soft)]">
                <span>{isVi ? "Cỡ chữ" : "Text scale"}</span>
                <span className="font-mono">{Math.round(settings.captionStyle.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={settings.captionStyle.scale}
                onChange={(e) =>
                  onUpdate({ captionStyle: { ...settings.captionStyle, scale: Number(e.target.value) } })
                }
                className="ym-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[var(--ym-ink-soft)]">
                <span>{isVi ? "Độ mờ nền" : "Box opacity"}</span>
                <span className="font-mono">{Math.round(settings.captionStyle.backgroundOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.captionStyle.backgroundOpacity}
                onChange={(e) =>
                  onUpdate({
                    captionStyle: { ...settings.captionStyle, backgroundOpacity: Number(e.target.value) },
                  })
                }
                className="ym-slider w-full"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[var(--ym-ink-soft)]">{isVi ? "Màu chữ:" : "Text:"}</span>
              {CAPTION_TEXT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdate({ captionStyle: { ...settings.captionStyle, textColor: hex } })}
                  className={`h-6 w-6 rounded-full border ${
                    settings.captionStyle.textColor === hex ? "ring-2 ring-[var(--ym-accent)]" : "border-[var(--ym-divider)]"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[var(--ym-ink-soft)]">{isVi ? "Màu nền:" : "Box:"}</span>
              {CAPTION_BG_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdate({ captionStyle: { ...settings.captionStyle, backgroundColor: hex } })}
                  className={`h-6 w-6 rounded-full border ${
                    settings.captionStyle.backgroundColor === hex
                      ? "ring-2 ring-[var(--ym-accent)]"
                      : "border-[var(--ym-divider)]"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* SponsorBlock & AdGuard */}
      <SectionCard title={isVi ? "SponsorBlock & Bảo vệ quảng cáo" : "SponsorBlock & Ad Shield"}>
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div>
            <div className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.settingsSponsorBlockEnable}</div>
            <div className="text-xs text-[var(--ym-ink-secondary)]">{t.settingsSponsorBlockHint}</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.sponsorBlockEnabled}
            onClick={() => onUpdate({ sponsorBlockEnabled: !settings.sponsorBlockEnabled })}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              settings.sponsorBlockEnabled ? "bg-[var(--ym-accent)]" : "bg-[var(--ym-outline)]"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                settings.sponsorBlockEnabled ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        {settings.sponsorBlockEnabled && (
          <div className="flex flex-wrap gap-2 px-4 py-3.5">
            {SPONSORBLOCK_CATEGORIES.map((cat) => {
              const active = settings.sponsorBlockCategories.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleSbCat(cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-[var(--ym-accent)] bg-[var(--ym-surface)] text-[var(--ym-ink-strong)]"
                      : "border-[var(--ym-divider)] text-[var(--ym-ink-secondary)] opacity-60"
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                  {isVi ? cat.labelVi : cat.labelEn}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <div>
              <div className="text-sm font-medium text-[var(--ym-ink-strong)]">
                {isVi ? "Lọc tracker/quảng cáo (AdGuard rules)" : "AdGuard filter note"}
              </div>
              <div className="text-xs text-[var(--ym-ink-secondary)]">
                {isVi
                  ? "API server lọc sạch dữ liệu feed/search từ YouTube; với quảng cáo trong iframe trình duyệt, bạn nên bật tiện ích AdGuard/uBlock trên trình duyệt."
                  : "Server API filters feed/search responses; for in-iframe ads, use the AdGuard or uBlock browser extension."}
              </div>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Data & About */}
      <SectionCard title={isVi ? "Dữ liệu & Thông tin" : "Data & About"}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ym-ink)] hover:text-red-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t.settingsClearHistory}
          </button>

          <button
            type="button"
            onClick={onResetSettings}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t.settingsResetAll}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-[var(--ym-ink-secondary)]">
          <span>YouTube v9.9.9.9 Web</span>
          <a
            href="https://github.com/vu141285-commits/ymusic9.9.9.9"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[var(--ym-accent)] hover:underline"
          >
            GitHub Repo
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </SectionCard>
    </div>
  );
}
