/**
 * Node.js InnerTube HTTP client for both YouTube (WEB) and YouTube Music (WEB_REMIX).
 * Adapted from YMusic's engine-js/src/logic/yt/{session,innertube,ytmusic}.ts.
 * Supports optional per-request user cookies + SAPISIDHASH authentication.
 */
import crypto from "crypto";

const YT_ORIGIN = "https://www.youtube.com";
const MUSIC_ORIGIN = "https://music.youtube.com";

const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const FALLBACK_WEB_VERSION = "2.20250101.00.00";
const FALLBACK_MUSIC_VERSION = "1.20250101.01.00";
const MUSIC_CLIENT_NAME = "67";
const WEB_CLIENT_NAME = "1";

const SESSION_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface Locale {
  hl: string;
  gl: string;
}

export interface ParsedCookieInfo {
  header: string;
  count: number;
  sapisid?: string;
}

interface YtSession {
  webVersion: string;
  musicVersion: string;
  visitorData: string;
  fetchedAt: number;
}

let cachedSession: YtSession | null = null;
let inFlightSession: Promise<YtSession> | null = null;

/**
 * Safely parse a raw Cookie header, Chrome/Firefox/Safari "Copy as cURL" snippet,
 * or Netscape cookies.txt text into a normalized Cookie header string.
 * Pure regex parsing — never executes shell commands.
 */
export function parseCookieInput(raw: string): ParsedCookieInfo {
  const input = (raw ?? "").trim();
  if (!input) return { header: "", count: 0 };

  let cookieStr = "";

  // 1. Copy as cURL: -H 'cookie: ...' / -H "Cookie: ..."
  const headerMatch = /-H\s+(?:'([^']*)'|"([^"]*)")/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headerMatch.exec(input)) !== null) {
    const line = hm[1] ?? hm[2] ?? "";
    const colon = line.indexOf(":");
    if (colon > 0 && line.slice(0, colon).trim().toLowerCase() === "cookie") {
      cookieStr = line.slice(colon + 1).trim();
      break;
    }
  }

  // 2. Copy as cURL: -b '...' / --cookie '...'
  if (!cookieStr) {
    const bMatch = /(?:-b|--cookie)\s+(?:\$'([^']*)'|'([^']*)'|"([^"]*)")/i.exec(input);
    if (bMatch) {
      cookieStr = (bMatch[1] ?? bMatch[2] ?? bMatch[3] ?? "").trim();
    }
  }

  // 3. Netscape cookies.txt format (tab-separated, >= 7 columns)
  if (!cookieStr && input.includes("\t")) {
    const pairs: string[] = [];
    for (const rawLine of input.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const parts = line.split("\t");
      if (parts.length >= 7) {
        const name = parts[5].trim();
        const val = parts[6].trim();
        if (name && val) pairs.push(`${name}=${val}`);
      }
    }
    if (pairs.length > 0) cookieStr = pairs.join("; ");
  }

  // 4. Plain Cookie header (optionally prefixed with "Cookie:")
  if (!cookieStr) {
    cookieStr = input.replace(/^cookie\s*:\s*/i, "").replace(/[\r\n]+/g, "; ").trim();
  }

  // Deduplicate and sanitize key=value pairs (strip control chars / quotes)
  const map = new Map<string, string>();
  for (const part of cookieStr.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key || !/^[A-Za-z0-9_.\-]+$/.test(key)) continue;
    if (/[\r\n\0]/.test(val)) continue;
    map.set(key, val);
  }

  const pairs = Array.from(map.entries()).map(([k, v]) => `${k}=${v}`);
  const sapisid =
    map.get("SAPISID") ??
    map.get("__Secure-3PAPISID") ??
    map.get("__Secure-1PAPISID") ??
    undefined;

  return {
    header: pairs.join("; "),
    count: pairs.length,
    sapisid,
  };
}

function buildSapisidAuth(sapisid: string, origin: string): string {
  const ts = Math.floor(Date.now() / 1000);
  const digest = crypto.createHash("sha1").update(`${ts} ${sapisid} ${origin}`).digest("hex");
  return `SAPISIDHASH ${ts}_${digest}`;
}

function extractJsonStringField(html: string, field: string): string | undefined {
  const re = new RegExp(`"${field}"\\s*:\\s*"([^"]+)"`);
  const m = re.exec(html);
  return m?.[1];
}

async function scrapeSession(): Promise<YtSession> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(YT_ORIGIN + "/", {
      headers: {
        "User-Agent": DESKTOP_UA,
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      signal: controller.signal,
    });
    const html = await res.text();
    const webVersion = extractJsonStringField(html, "INNERTUBE_CLIENT_VERSION") ?? FALLBACK_WEB_VERSION;
    const visitorData = extractJsonStringField(html, "VISITOR_DATA") ?? "";
    const session: YtSession = {
      webVersion,
      musicVersion: FALLBACK_MUSIC_VERSION,
      visitorData,
      fetchedAt: Date.now(),
    };
    cachedSession = session;
    return session;
  } catch {
    if (cachedSession) return cachedSession;
    return {
      webVersion: FALLBACK_WEB_VERSION,
      musicVersion: FALLBACK_MUSIC_VERSION,
      visitorData: "",
      fetchedAt: Date.now(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getSession(forceRefresh = false): Promise<YtSession> {
  if (!forceRefresh && cachedSession && Date.now() - cachedSession.fetchedAt < SESSION_MAX_AGE_MS) {
    return cachedSession;
  }
  if (!inFlightSession) {
    inFlightSession = scrapeSession().finally(() => {
      inFlightSession = null;
    });
  }
  return inFlightSession;
}

async function postInnerTube(
  origin: string,
  clientName: string,
  clientNameHeader: string,
  clientVersion: string,
  endpoint: string,
  fields: Record<string, unknown>,
  locale: Locale,
  visitorData: string,
  rawCookie?: string,
): Promise<Response> {
  const url = `${origin}/youtubei/v1/${endpoint}?prettyPrint=false`;
  const client: Record<string, unknown> = {
    clientName,
    clientVersion,
    hl: locale.hl,
    gl: locale.gl,
    platform: "DESKTOP",
    originalUrl: origin + "/",
    userAgent: DESKTOP_UA + ",gzip(gfe)",
  };
  if (visitorData) client.visitorData = visitorData;

  const body = {
    context: {
      client,
      request: { useSsl: true },
    },
    ...fields,
  };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": DESKTOP_UA,
    "X-Youtube-Client-Name": clientNameHeader,
    "X-Youtube-Client-Version": clientVersion,
    Origin: origin,
    "X-Origin": origin,
    Referer: origin + "/",
    "Accept-Language": `${locale.hl}-${locale.gl},${locale.hl};q=0.9,en;q=0.7`,
  };
  if (visitorData && !rawCookie) {
    headers["X-Goog-Visitor-Id"] = visitorData;
  }
  if (rawCookie) {
    const parsed = parseCookieInput(rawCookie);
    if (parsed.header) {
      headers.Cookie = parsed.header;
      headers["X-Goog-AuthUser"] = "0";
      if (parsed.sapisid) {
        headers.Authorization = buildSapisidAuth(parsed.sapisid, origin);
      }
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

let searchPostBlockedUntil = 0;

function extractInitialData(html: string): Record<string, unknown> | null {
  const markers = ["var ytInitialData = ", "window[\"ytInitialData\"] = ", "ytInitialData = "];
  for (const marker of markers) {
    const start = html.indexOf(marker);
    if (start === -1) continue;
    const jsonStart = start + marker.length;
    const scriptEnd = html.indexOf(";</script>", jsonStart);
    if (scriptEnd !== -1) {
      try {
        return JSON.parse(html.slice(jsonStart, scriptEnd)) as Record<string, unknown>;
      } catch {
        // fall through to brace matching
      }
    }
    const objStart = html.indexOf("{", jsonStart);
    if (objStart === -1) continue;
    let depth = 0;
    let inStr = false;
    let escaped = false;
    for (let i = objStart; i < html.length; i++) {
      const ch = html[i];
      if (inStr) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === "\"") inStr = false;
      } else {
        if (ch === "\"") inStr = true;
        else if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) {
            try {
              return JSON.parse(html.slice(objStart, i + 1)) as Record<string, unknown>;
            } catch {
              break;
            }
          }
        }
      }
    }
  }
  return null;
}

export async function scrapeYouTubeSearchHtml(
  query: string,
  locale: Locale,
  params?: string,
): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams({
    search_query: query,
    hl: locale.hl,
    gl: locale.gl,
  });
  if (params) qs.set("sp", params);
  const url = `${YT_ORIGIN}/results?${qs.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": DESKTOP_UA,
        "Accept-Language": `${locale.hl}-${locale.gl},${locale.hl};q=0.9,en;q=0.7`,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`YouTube search HTML HTTP ${res.status}`);
    }
    const html = await res.text();
    const parsed = extractInitialData(html);
    if (!parsed) {
      throw new Error("Could not parse ytInitialData from YouTube search page");
    }
    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}

export async function innertubeJson(
  endpoint: string,
  fields: Record<string, unknown>,
  locale: Locale,
  cookie?: string,
): Promise<Record<string, unknown>> {
  const searchQuery = endpoint === "search" && typeof fields.query === "string" ? fields.query.trim() : "";
  const searchParams = typeof fields.params === "string" ? fields.params.trim() : undefined;

  // Fast path: if POST /youtubei/v1/search is currently rate-limited (403/429), use HTML /results directly
  if (searchQuery && !cookie && Date.now() < searchPostBlockedUntil) {
    return scrapeYouTubeSearchHtml(searchQuery, locale, searchParams);
  }

  let session = await getSession(false);
  let res = await postInnerTube(
    YT_ORIGIN,
    "WEB",
    WEB_CLIENT_NAME,
    session.webVersion,
    endpoint,
    fields,
    locale,
    session.visitorData,
    cookie,
  );
  if (res.status === 403 && !cookie && !searchQuery) {
    session = await getSession(true);
    res = await postInnerTube(
      YT_ORIGIN,
      "WEB",
      WEB_CLIENT_NAME,
      session.webVersion,
      endpoint,
      fields,
      locale,
      session.visitorData,
      cookie,
    );
  }
  if ((res.status === 403 || res.status === 429) && searchQuery) {
    searchPostBlockedUntil = Date.now() + 15 * 60 * 1000;
    return scrapeYouTubeSearchHtml(searchQuery, locale, searchParams);
  }
  if (!res.ok) {
    throw new Error(`YouTube ${endpoint} HTTP ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function musicJson(
  endpoint: string,
  fields: Record<string, unknown>,
  locale: Locale,
  cookie?: string,
): Promise<Record<string, unknown>> {
  let session = await getSession(false);
  let res = await postInnerTube(
    MUSIC_ORIGIN,
    "WEB_REMIX",
    MUSIC_CLIENT_NAME,
    session.musicVersion,
    endpoint,
    fields,
    locale,
    session.visitorData,
    cookie,
  );
  if (res.status === 403 && !cookie) {
    session = await getSession(true);
    res = await postInnerTube(
      MUSIC_ORIGIN,
      "WEB_REMIX",
      MUSIC_CLIENT_NAME,
      session.musicVersion,
      endpoint,
      fields,
      locale,
      session.visitorData,
      cookie,
    );
  }
  if (!res.ok) {
    throw new Error(`YouTube Music ${endpoint} HTTP ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

/** Simple in-memory TTL cache with stale-while-error fallback for anonymous feed endpoints. */
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const memCache = new Map<string, CacheEntry<unknown>>();

export async function cached<T>(key: string, ttlMs: number, force: boolean, loader: () => Promise<T>): Promise<T> {
  const hit = memCache.get(key);
  if (!force && hit && hit.expiresAt > Date.now()) {
    return hit.data as T;
  }
  try {
    const data = await loader();
    memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
    if (memCache.size > 200) {
      const firstKey = memCache.keys().next().value;
      if (firstKey !== undefined) memCache.delete(firstKey);
    }
    return data;
  } catch (err) {
    if (hit) {
      return hit.data as T;
    }
    throw err;
  }
}
