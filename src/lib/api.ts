import type { CommentPage, FeedPage, SponsorSegment, WatchResponse } from "../types/ymusic";

let activeAuthCookie = "";

export function setAuthCookieHeader(cookie: string): void {
  activeAuthCookie = cookie.trim();
}

export interface AccountVerifyResponse {
  signedIn: boolean;
  name?: string;
  handle?: string;
  avatar?: string;
  cookieCount: number;
  hasAuthToken: boolean;
  normalizedCookie?: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (activeAuthCookie) {
    headers.set("X-YM-Cookie", activeAuthCookie);
  }
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) msg = err.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

function localeQs(hl: string, gl: string): string {
  return `hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}`;
}

export const api = {
  ytHome: (hl: string, gl: string, refresh = false) =>
    fetchJson<FeedPage>(`/api/yt/home?${localeQs(hl, gl)}${refresh ? "&refresh=1" : ""}`),

  ytTrending: (hl: string, gl: string, refresh = false) =>
    fetchJson<FeedPage>(`/api/yt/trending?${localeQs(hl, gl)}${refresh ? "&refresh=1" : ""}`),

  ytKaraoke: (hl: string, gl: string, mood = "all", refresh = false, continuation?: string) => {
    const p = new URLSearchParams({ hl, gl, mood });
    if (refresh) p.set("refresh", "1");
    if (continuation) p.set("continuation", continuation);
    return fetchJson<FeedPage>(`/api/yt/karaoke?${p.toString()}`);
  },

  ytSearch: (hl: string, gl: string, q: string, continuation?: string, params?: string, karaoke = false) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    else p.set("q", q);
    if (params) p.set("params", params);
    if (karaoke) p.set("karaoke", "1");
    return fetchJson<FeedPage>(`/api/yt/search?${p.toString()}`);
  },

  ytSuggest: (hl: string, gl: string, q: string, karaoke = false) =>
    fetchJson<{ suggestions: string[] }>(
      `/api/yt/suggest?${localeQs(hl, gl)}&q=${encodeURIComponent(q)}${karaoke ? "&karaoke=1" : ""}`,
    ),

  ytPlaylist: (hl: string, gl: string, url: string, continuation?: string) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    else p.set("url", url);
    return fetchJson<FeedPage>(`/api/yt/playlist?${p.toString()}`);
  },

  ytChannel: (hl: string, gl: string, url: string, continuation?: string) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    else p.set("url", url);
    return fetchJson<FeedPage>(`/api/yt/channel?${p.toString()}`);
  },

  ytWatch: (hl: string, gl: string, videoId: string, list?: string) => {
    const p = new URLSearchParams({ hl, gl, v: videoId });
    if (list) p.set("list", list);
    return fetchJson<WatchResponse>(`/api/yt/watch?${p.toString()}`);
  },

  ytComments: (hl: string, gl: string, continuation: string) =>
    fetchJson<CommentPage>(`/api/yt/comments?${localeQs(hl, gl)}&continuation=${encodeURIComponent(continuation)}`),

  ytmHome: (hl: string, gl: string, continuation?: string, refresh = false) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    if (refresh) p.set("refresh", "1");
    return fetchJson<FeedPage>(`/api/ytmusic/home?${p.toString()}`);
  },

  ytmExplore: (hl: string, gl: string, continuation?: string, refresh = false) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    if (refresh) p.set("refresh", "1");
    return fetchJson<FeedPage>(`/api/ytmusic/explore?${p.toString()}`);
  },

  ytmCharts: (hl: string, gl: string, refresh = false) =>
    fetchJson<FeedPage>(`/api/ytmusic/charts?${localeQs(hl, gl)}${refresh ? "&refresh=1" : ""}`),

  ytmNewReleases: (hl: string, gl: string, refresh = false) =>
    fetchJson<FeedPage>(`/api/ytmusic/new-releases?${localeQs(hl, gl)}${refresh ? "&refresh=1" : ""}`),

  ytmBrowse: (hl: string, gl: string, url: string, continuation?: string) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    else p.set("url", url);
    return fetchJson<FeedPage>(`/api/ytmusic/browse?${p.toString()}`);
  },

  ytmSearch: (hl: string, gl: string, q: string, continuation?: string, params?: string) => {
    const p = new URLSearchParams({ hl, gl });
    if (continuation) p.set("continuation", continuation);
    else p.set("q", q);
    if (params) p.set("params", params);
    return fetchJson<FeedPage>(`/api/ytmusic/search?${p.toString()}`);
  },

  ytmSuggest: (hl: string, gl: string, q: string) =>
    fetchJson<{ suggestions: string[] }>(`/api/ytmusic/suggest?${localeQs(hl, gl)}&q=${encodeURIComponent(q)}`),

  sponsorBlock: (videoId: string, categories: string[]) =>
    fetchJson<{ segments: SponsorSegment[] }>(
      `/api/sponsorblock/${encodeURIComponent(videoId)}?categories=${encodeURIComponent(categories.join(","))}`,
    ),

  verifyAccount: (cookie: string, hl: string, gl: string) =>
    fetchJson<AccountVerifyResponse>(`/api/yt/account?${localeQs(hl, gl)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cookie }),
    }),
};

