import type { AppSettings, FeedItem, HistoryEntry, LocalPlaylist, SavedChannel } from "../types/ymusic";
import { DEFAULT_ACCENT } from "./theme";

const KEYS = {
  settings: "ymusic.settings.v2",
  playlists: "ymusic.playlists.v1",
  liked: "ymusic.liked.v1",
  channels: "ymusic.channels.v1",
  history: "ymusic.history.v1",
  refs: "ymusic.savedRefs.v1",
  authCookie: "ymusic.authCookie.v1",
  accountInfo: "ymusic.accountInfo.v1",
};

export interface StoredAccountInfo {
  signedIn: boolean;
  name?: string;
  handle?: string;
  avatar?: string;
  cookieCount: number;
  hasAuthToken: boolean;
}

export const DEFAULT_DSP = {
  enabled: true,
  clarity: 100,
  ambience: 0,
  surround: 10,
  stereo: 100,
  dynamic: 100,
  bass: 0,
};

export const DEFAULT_CAPTION_STYLE = {
  scale: 1,
  textColor: "#FFFFFF",
  backgroundColor: "#000000",
  backgroundOpacity: 0.55,
};

export const DEFAULT_QUICK_DOWNLOAD = {
  format: "mp3" as const,
  resolution: 1080,
  quality: "best" as const,
  captionLang: "vi",
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "amoled",
  accent: DEFAULT_ACCENT,
  language: "vi",
  region: "VN",
  audioOnlyDefault: false,
  playbackRate: 1,
  pitch: 1,
  sponsorBlockEnabled: true,
  sponsorBlockCategories: ["sponsor", "intro", "outro", "selfpromo", "music_offtopic"],
  adGuardFilterEnabled: true,
  volume: 85,
  searchSource: "karaoke",
  dsp: DEFAULT_DSP,
  captionStyle: DEFAULT_CAPTION_STYLE,
  quickDownload: DEFAULT_QUICK_DOWNLOAD,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function readObject(key: string): Record<string, unknown> {
  const val = readJson<unknown>(key, {});
  return val && typeof val === "object" && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

function readArray<T>(key: string): T[] {
  const val = readJson<unknown>(key, []);
  return Array.isArray(val) ? (val as T[]) : [];
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota full or private browsing
  }
}

export const storage = {
  loadSettings: (): AppSettings => {
    const saved = readObject(KEYS.settings) as Partial<AppSettings>;
    const dsp = saved.dsp && typeof saved.dsp === "object" ? saved.dsp : {};
    const captionStyle = saved.captionStyle && typeof saved.captionStyle === "object" ? saved.captionStyle : {};
    const quickDownload = saved.quickDownload && typeof saved.quickDownload === "object" ? saved.quickDownload : {};
    const categories = Array.isArray(saved.sponsorBlockCategories)
      ? saved.sponsorBlockCategories
      : DEFAULT_SETTINGS.sponsorBlockCategories;
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      sponsorBlockCategories: categories,
      dsp: { ...DEFAULT_DSP, ...dsp },
      captionStyle: { ...DEFAULT_CAPTION_STYLE, ...captionStyle },
      quickDownload: { ...DEFAULT_QUICK_DOWNLOAD, ...quickDownload },
    };
  },
  saveSettings: (s: AppSettings) => writeJson(KEYS.settings, s),

  loadPlaylists: (): LocalPlaylist[] => readArray<LocalPlaylist>(KEYS.playlists),
  savePlaylists: (p: LocalPlaylist[]) => writeJson(KEYS.playlists, p),

  loadLiked: (): FeedItem[] => readArray<FeedItem>(KEYS.liked),
  saveLiked: (items: FeedItem[]) => writeJson(KEYS.liked, items),

  loadChannels: (): SavedChannel[] => readArray<SavedChannel>(KEYS.channels),
  saveChannels: (ch: SavedChannel[]) => writeJson(KEYS.channels, ch),

  loadHistory: (): HistoryEntry[] => readArray<HistoryEntry>(KEYS.history),
  saveHistory: (h: HistoryEntry[]) => writeJson(KEYS.history, h.slice(0, 200)),

  loadRefs: (): FeedItem[] => readArray<FeedItem>(KEYS.refs),
  saveRefs: (items: FeedItem[]) => writeJson(KEYS.refs, items),

  loadAuthCookie: (): string => {
    try {
      return localStorage.getItem(KEYS.authCookie) ?? "";
    } catch {
      return "";
    }
  },
  saveAuthCookie: (cookie: string) => {
    try {
      if (cookie) localStorage.setItem(KEYS.authCookie, cookie);
      else localStorage.removeItem(KEYS.authCookie);
    } catch {
      // ignore
    }
  },

  loadAccountInfo: (): StoredAccountInfo | null => readJson<StoredAccountInfo | null>(KEYS.accountInfo, null),
  saveAccountInfo: (info: StoredAccountInfo | null) => {
    try {
      if (info) localStorage.setItem(KEYS.accountInfo, JSON.stringify(info));
      else localStorage.removeItem(KEYS.accountInfo);
    } catch {
      // ignore
    }
  },
};

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportPlaylistAsM3u(name: string, items: FeedItem[]): void {
  const lines = ["#EXTM3U", `#PLAYLIST:${name}`];
  for (const item of items) {
    const secs = item.durationMs ? Math.round(item.durationMs / 1000) : -1;
    lines.push(`#EXTINF:${secs},${item.channelTitle ? `${item.channelTitle} - ` : ""}${item.title}`);
    lines.push(`https://www.youtube.com/watch?v=${item.id}`);
  }
  const safeName = name.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_") || "playlist";
  downloadTextFile(`${safeName}.m3u8`, lines.join("\n"), "audio/x-mpegurl;charset=utf-8");
}

export function exportPlaylistAsJson(name: string, items: FeedItem[]): void {
  const payload = { name, exportedAt: new Date().toISOString(), items };
  const safeName = name.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_") || "playlist";
  downloadTextFile(`${safeName}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
}
