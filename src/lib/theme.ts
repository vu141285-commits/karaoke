import type { ThemeMode } from "../types/ymusic";

/** Exact default accent and presets from YMusic desktopRust/src/accent.rs */
export const DEFAULT_ACCENT = "#E11D48";

export const ACCENT_PRESETS: Array<{ hex: string; label: string }> = [
  { hex: "#E11D48", label: "Crimson" },
  { hex: "#E8732A", label: "Orange" },
  { hex: "#C2185B", label: "Magenta" },
  { hex: "#7B1FA2", label: "Purple" },
  { hex: "#341C9A", label: "Indigo" },
  { hex: "#1565C0", label: "Blue" },
  { hex: "#00796B", label: "Teal" },
  { hex: "#2E7D32", label: "Green" },
];

export const CONTENT_REGIONS: Array<{ code: string; name: string }> = [
  { code: "VN", name: "Việt Nam" },
  { code: "US", name: "United States" },
  { code: "KR", name: "대한민국 (Korea)" },
  { code: "JP", name: "日本 (Japan)" },
  { code: "TW", name: "台灣 (Taiwan)" },
  { code: "SG", name: "Singapore" },
  { code: "TH", name: "ประเทศไทย (Thailand)" },
  { code: "GB", name: "United Kingdom" },
  { code: "FR", name: "France" },
  { code: "DE", name: "Germany" },
  { code: "AU", name: "Australia" },
  { code: "CA", name: "Canada" },
];

export const SPONSORBLOCK_CATEGORIES: Array<{ id: string; color: string; labelVi: string; labelEn: string }> = [
  { id: "sponsor", color: "#00d400", labelVi: "Nhà tài trợ", labelEn: "Sponsor" },
  { id: "intro", color: "#00ffff", labelVi: "Đoạn mở đầu", labelEn: "Intro" },
  { id: "outro", color: "#0202ed", labelVi: "Đoạn kết thúc", labelEn: "Outro" },
  { id: "selfpromo", color: "#ffff00", labelVi: "Tự quảng bá", labelEn: "Self-promo" },
  { id: "music_offtopic", color: "#ff9900", labelVi: "Phần không phải nhạc", labelEn: "Non-music section" },
];

export function normalizeHex(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  return DEFAULT_ACCENT;
}

export function applyThemeToDocument(theme: ThemeMode, accentHex: string): void {
  const root = document.documentElement;
  root.classList.remove("dark", "amoled");

  const systemDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  if (theme === "amoled") {
    root.classList.add("dark", "amoled");
  } else if (theme === "dark" || (theme === "system" && systemDark)) {
    root.classList.add("dark");
  }

  root.style.setProperty("--ym-accent", normalizeHex(accentHex));
}

export function pickBestThumb(thumbs?: Array<{ url: string; width?: number }>, preferredMinWidth = 320): string | undefined {
  if (!thumbs || thumbs.length === 0) return undefined;
  const sorted = [...thumbs].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const match = sorted.find((t) => (t.width ?? 0) >= preferredMinWidth);
  const url = (match ?? sorted[sorted.length - 1])?.url;
  if (!url) return undefined;
  return url.startsWith("//") ? `https:${url}` : url;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function parseAccentColor(accent?: string): string | undefined {
  if (!accent) return undefined;
  const clean = accent.replace(/^#/, "");
  if (clean.length === 8) return `#${clean.slice(2)}`;
  if (clean.length === 6) return `#${clean}`;
  return undefined;
}
