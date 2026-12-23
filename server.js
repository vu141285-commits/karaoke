// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// server/yt/client.ts
import crypto from "crypto";
var YT_ORIGIN = "https://www.youtube.com";
var MUSIC_ORIGIN = "https://music.youtube.com";
var DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var FALLBACK_WEB_VERSION = "2.20250101.00.00";
var FALLBACK_MUSIC_VERSION = "1.20250101.01.00";
var MUSIC_CLIENT_NAME = "67";
var WEB_CLIENT_NAME = "1";
var SESSION_MAX_AGE_MS = 6 * 60 * 60 * 1e3;
var cachedSession = null;
var inFlightSession = null;
function parseCookieInput(raw) {
  const input = (raw ?? "").trim();
  if (!input) return { header: "", count: 0 };
  let cookieStr = "";
  const headerMatch = /-H\s+(?:'([^']*)'|"([^"]*)")/gi;
  let hm;
  while ((hm = headerMatch.exec(input)) !== null) {
    const line = hm[1] ?? hm[2] ?? "";
    const colon = line.indexOf(":");
    if (colon > 0 && line.slice(0, colon).trim().toLowerCase() === "cookie") {
      cookieStr = line.slice(colon + 1).trim();
      break;
    }
  }
  if (!cookieStr) {
    const bMatch = /(?:-b|--cookie)\s+(?:\$'([^']*)'|'([^']*)'|"([^"]*)")/i.exec(input);
    if (bMatch) {
      cookieStr = (bMatch[1] ?? bMatch[2] ?? bMatch[3] ?? "").trim();
    }
  }
  if (!cookieStr && input.includes("	")) {
    const pairs2 = [];
    for (const rawLine of input.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const parts = line.split("	");
      if (parts.length >= 7) {
        const name = parts[5].trim();
        const val = parts[6].trim();
        if (name && val) pairs2.push(`${name}=${val}`);
      }
    }
    if (pairs2.length > 0) cookieStr = pairs2.join("; ");
  }
  if (!cookieStr) {
    cookieStr = input.replace(/^cookie\s*:\s*/i, "").replace(/[\r\n]+/g, "; ").trim();
  }
  const map = /* @__PURE__ */ new Map();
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
  const sapisid = map.get("SAPISID") ?? map.get("__Secure-3PAPISID") ?? map.get("__Secure-1PAPISID") ?? void 0;
  return {
    header: pairs.join("; "),
    count: pairs.length,
    sapisid
  };
}
function buildSapisidAuth(sapisid, origin) {
  const ts = Math.floor(Date.now() / 1e3);
  const digest = crypto.createHash("sha1").update(`${ts} ${sapisid} ${origin}`).digest("hex");
  return `SAPISIDHASH ${ts}_${digest}`;
}
function extractJsonStringField(html, field) {
  const re = new RegExp(`"${field}"\\s*:\\s*"([^"]+)"`);
  const m = re.exec(html);
  return m?.[1];
}
async function scrapeSession() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8e3);
  try {
    const res = await fetch(YT_ORIGIN + "/", {
      headers: {
        "User-Agent": DESKTOP_UA,
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
      },
      signal: controller.signal
    });
    const html = await res.text();
    const webVersion = extractJsonStringField(html, "INNERTUBE_CLIENT_VERSION") ?? FALLBACK_WEB_VERSION;
    const visitorData = extractJsonStringField(html, "VISITOR_DATA") ?? "";
    const session = {
      webVersion,
      musicVersion: FALLBACK_MUSIC_VERSION,
      visitorData,
      fetchedAt: Date.now()
    };
    cachedSession = session;
    return session;
  } catch {
    if (cachedSession) return cachedSession;
    return {
      webVersion: FALLBACK_WEB_VERSION,
      musicVersion: FALLBACK_MUSIC_VERSION,
      visitorData: "",
      fetchedAt: Date.now()
    };
  } finally {
    clearTimeout(timeout);
  }
}
async function getSession(forceRefresh = false) {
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
async function postInnerTube(origin, clientName, clientNameHeader, clientVersion, endpoint, fields, locale, visitorData, rawCookie) {
  const url = `${origin}/youtubei/v1/${endpoint}?prettyPrint=false`;
  const client = {
    clientName,
    clientVersion,
    hl: locale.hl,
    gl: locale.gl,
    platform: "DESKTOP",
    originalUrl: origin + "/",
    userAgent: DESKTOP_UA + ",gzip(gfe)"
  };
  if (visitorData) client.visitorData = visitorData;
  const body = {
    context: {
      client,
      request: { useSsl: true }
    },
    ...fields
  };
  const headers = {
    "Content-Type": "application/json",
    "User-Agent": DESKTOP_UA,
    "X-Youtube-Client-Name": clientNameHeader,
    "X-Youtube-Client-Version": clientVersion,
    Origin: origin,
    "X-Origin": origin,
    Referer: origin + "/",
    "Accept-Language": `${locale.hl}-${locale.gl},${locale.hl};q=0.9,en;q=0.7`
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
  const timeout = setTimeout(() => controller.abort(), 15e3);
  try {
    return await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}
async function innertubeJson(endpoint, fields, locale, cookie) {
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
    cookie
  );
  if (res.status === 403 && !cookie) {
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
      cookie
    );
  }
  if (!res.ok) {
    throw new Error(`YouTube ${endpoint} HTTP ${res.status}`);
  }
  return await res.json();
}
async function musicJson(endpoint, fields, locale, cookie) {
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
    cookie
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
      cookie
    );
  }
  if (!res.ok) {
    throw new Error(`YouTube Music ${endpoint} HTTP ${res.status}`);
  }
  return await res.json();
}
var memCache = /* @__PURE__ */ new Map();
async function cached(key, ttlMs, force, loader) {
  const hit = memCache.get(key);
  if (!force && hit && hit.expiresAt > Date.now()) {
    return hit.data;
  }
  const data = await loader();
  memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
  if (memCache.size > 150) {
    const firstKey = memCache.keys().next().value;
    if (firstKey !== void 0) memCache.delete(firstKey);
  }
  return data;
}

// server/yt/scan.ts
function isObj(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function asString(v) {
  return typeof v === "string" ? v : void 0;
}
function get(v, ...path2) {
  let cur = v;
  for (const p of path2) {
    if (typeof p === "number") {
      if (!Array.isArray(cur)) return void 0;
      cur = cur[p];
    } else {
      if (!isObj(cur)) return void 0;
      cur = cur[p];
    }
  }
  return cur;
}
function textOf(node) {
  const simple = asString(get(node, "simpleText"));
  if (simple !== void 0) return simple;
  const content = asString(get(node, "content"));
  if (content !== void 0) return content;
  const runs = get(node, "runs");
  if (Array.isArray(runs)) {
    let s = "";
    for (const r of runs) {
      const t = asString(get(r, "text"));
      if (t !== void 0) s += t;
    }
    if (s !== "") return s;
  }
  return void 0;
}
function absImageUrl(url) {
  return url.indexOf("//") === 0 ? "https:" + url : url;
}
function thumbVariants(list) {
  if (!Array.isArray(list)) return void 0;
  const out = [];
  for (const v of list) {
    const url = asString(get(v, "url"));
    if (url === void 0) continue;
    const t = { "url": absImageUrl(url) };
    const w = get(v, "width");
    const h = get(v, "height");
    if (typeof w === "number") t["w"] = w;
    if (typeof h === "number") t["h"] = h;
    out.push(t);
  }
  return out.length > 0 ? out : void 0;
}
function thumbsOf(thumbnail) {
  return thumbVariants(get(thumbnail, "thumbnails"));
}
function walk(root, visit) {
  if (Array.isArray(root)) {
    for (const v of root) walk(v, visit);
  } else if (isObj(root)) {
    for (const k in root) {
      const v = root[k];
      if (visit(k, v) !== true) walk(v, visit);
    }
  }
}

// server/yt/parse.ts
var hostVersionCode = () => 10;
function setLines(item, candidates) {
  const present = candidates.filter((s) => s !== void 0 && s !== "");
  if (present[0] !== void 0) item["subtitleLine1"] = present[0];
  if (present[1] !== void 0) item["subtitleLine2"] = present[1];
}
function joinDot(parts) {
  return parts.filter((s) => s !== void 0 && s !== "").join(" \xB7 ");
}
function setDurationBadge(item, text) {
  if (text === void 0 || item["duration"] !== void 0) return;
  item["duration"] = text;
  if (!/^\d+(:\d{1,2}){1,2}$/.test(text)) return;
  let seconds = 0;
  for (const part of text.split(":")) seconds = seconds * 60 + Number(part);
  item["durationMs"] = seconds * 1e3;
}
function videoItem(r) {
  const id = asString(r["videoId"]);
  const title = textOf(r["title"]) ?? textOf(get(r, "headline"));
  if (id === void 0 || title === void 0) return null;
  const item = { "kind": "video", "id": id, "title": title };
  const byline = textOf(r["ownerText"]) ?? textOf(r["shortBylineText"]) ?? textOf(r["longBylineText"]);
  const channelId = asString(get(r["ownerText"], "runs", 0, "navigationEndpoint", "browseEndpoint", "browseId")) ?? asString(
    get(r["shortBylineText"], "runs", 0, "navigationEndpoint", "browseEndpoint", "browseId")
  );
  if (channelId !== void 0) {
    item["channelId"] = channelId;
    item["channelUrl"] = channelUrl(channelId);
  }
  if (byline !== void 0) item["channelTitle"] = byline;
  const thumbs = thumbsOf(r["thumbnail"]);
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  setDurationBadge(item, textOf(r["lengthText"]) ?? timeOverlayOf(r["thumbnailOverlays"]));
  const views = textOf(r["viewCountText"]) ?? textOf(r["shortViewCountText"]);
  const published = textOf(r["publishedTimeText"]);
  if (isLiveBadged(r["badges"]) || isLiveOverlay(r["thumbnailOverlays"])) item["live"] = true;
  if (hasMusicOverlay(r["thumbnailOverlays"])) item["musicVideo"] = true;
  setWatchedPercent(item, resumeOverlayOf(r["thumbnailOverlays"]));
  const ownerBadge = ownerBadgeOf(r["ownerBadges"]);
  if (ownerBadge !== void 0) item["ownerBadge"] = ownerBadge;
  setLines(item, [byline, joinDot([views, published])]);
  return item;
}
function hasMusicOverlay(overlays) {
  if (!Array.isArray(overlays)) return false;
  for (const o of overlays) {
    if (asString(get(o, "thumbnailOverlayTimeStatusRenderer", "icon", "iconType")) === "MUSIC")
      return true;
  }
  return false;
}
function setWatchedPercent(item, percent) {
  if (typeof percent !== "number") return;
  const rounded = Math.min(100, Math.round(percent));
  if (rounded > 0) item["watchedPercent"] = rounded;
}
function resumeOverlayOf(overlays) {
  if (!Array.isArray(overlays)) return void 0;
  for (const o of overlays) {
    const percent = get(o, "thumbnailOverlayResumePlaybackRenderer", "percentDurationWatched");
    if (percent !== void 0) return percent;
  }
  return void 0;
}
function playlistUrl(id, seed) {
  return "/playlist?list=" + id + (seed !== void 0 ? "&v=" + seed : "");
}
function channelUrl(id, params, slug) {
  return "/channel/" + id + (slug !== void 0 ? "/" + slug : "") + (params !== void 0 ? "?params=" + encodeURIComponent(params) : "");
}
var CONTENT_TAB_SLUGS = {
  "featured": true,
  "videos": true,
  "shorts": true,
  "streams": true,
  "playlists": true,
  "releases": true,
  "podcasts": true
};
function tabWebSlug(endpoint) {
  const url = asString(get(endpoint, "commandMetadata", "webCommandMetadata", "url"));
  if (url === void 0) return void 0;
  const q = url.indexOf("?");
  const path2 = q < 0 ? url : url.slice(0, q);
  const slug = path2.slice(path2.lastIndexOf("/") + 1);
  return slug === "" ? void 0 : slug;
}
function isAlbumPlaylist(id) {
  return id.indexOf("OLAK5uy_") === 0;
}
function isMixPlaylist(id) {
  return id.indexOf("RD") === 0 && id.indexOf("RDCLAK") !== 0;
}
var SEARCH_CHIP_PREFIX = "ysq1:";
function searchChipToken(params, query) {
  return SEARCH_CHIP_PREFIX + (params ?? "") + ":" + query;
}
function parseSearchChipToken(token) {
  if (token.indexOf(SEARCH_CHIP_PREFIX) !== 0) return null;
  const rest = token.slice(SEARCH_CHIP_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep < 0) return null;
  const out = { query: rest.slice(sep + 1) };
  const params = rest.slice(0, sep);
  if (params !== "") out.params = params;
  return out;
}
var BROWSE_PARAMS_PREFIX = "ychp1:";
function browseParamsToken(params) {
  return BROWSE_PARAMS_PREFIX + params;
}
function parseBrowseParamsToken(token) {
  if (token.indexOf(BROWSE_PARAMS_PREFIX) !== 0) return null;
  return token.slice(BROWSE_PARAMS_PREFIX.length);
}
var PLAYLIST_ORDER_PREFIX = "yplo1:";
function playlistOrderToken(playlistId, order, params) {
  return PLAYLIST_ORDER_PREFIX + playlistId + ":" + order + ":" + params;
}
function playlistOrderTokenIn(node) {
  let token;
  walk(node, (k, v) => {
    if (token !== void 0) return true;
    if (k !== "playlistEditEndpoint" || !isObj(v)) return;
    const order = get(v, "actions", 0, "playlistVideoOrder");
    const playlistId = asString(v["playlistId"]);
    if (get(v, "actions", 0, "action") === "ACTION_SET_PLAYLIST_VIDEO_ORDER" && typeof order === "number" && playlistId !== void 0) {
      token = playlistOrderToken(playlistId, order, asString(v["params"]) ?? "");
    }
    return true;
  });
  return token;
}
var MIX_TOKEN_PREFIX = "ymix1:";
function mixToken(index, playlistId, videoId) {
  return MIX_TOKEN_PREFIX + String(index) + ":" + playlistId + ":" + videoId;
}
function parseMixToken(token) {
  if (token.indexOf(MIX_TOKEN_PREFIX) !== 0) return null;
  const rest = token.slice(MIX_TOKEN_PREFIX.length);
  const a = rest.indexOf(":");
  const b = rest.indexOf(":", a + 1);
  if (a < 0 || b < 0) return null;
  const index = parseInt(rest.slice(0, a), 10);
  const playlistId = rest.slice(a + 1, b);
  const videoId = rest.slice(b + 1);
  if (!isFinite(index) || playlistId === "" || videoId === "") return null;
  return { index, playlistId, videoId };
}
function lockupOwnerBadge(rows) {
  if (!Array.isArray(rows)) return void 0;
  let verified = false;
  for (const row of rows) {
    const parts = get(row, "metadataParts");
    if (!Array.isArray(parts)) continue;
    for (const p of parts) {
      const runs = get(p, "text", "attachmentRuns");
      if (!Array.isArray(runs)) continue;
      for (const r of runs) {
        const name = asString(
          get(
            r,
            "element",
            "type",
            "imageType",
            "image",
            "sources",
            0,
            "clientResource",
            "imageName"
          )
        ) ?? "";
        if (name.indexOf("AUDIO_BADGE") >= 0) return "artist";
        if (name.indexOf("CHECK_CIRCLE") >= 0) verified = true;
      }
    }
  }
  return verified ? "verified" : void 0;
}
function ownerBadgeOf(badges) {
  if (!Array.isArray(badges)) return void 0;
  for (const b of badges) {
    const style = asString(get(b, "metadataBadgeRenderer", "style")) ?? "";
    if (style.indexOf("VERIFIED_ARTIST") >= 0) return "artist";
    if (style.indexOf("VERIFIED") >= 0) return "verified";
  }
  return void 0;
}
function isLiveBadged(badges) {
  if (!Array.isArray(badges)) return false;
  for (const b of badges) {
    if (asString(get(b, "metadataBadgeRenderer", "style")) === "BADGE_STYLE_TYPE_LIVE_NOW")
      return true;
  }
  return false;
}
function timeOverlayOf(overlays) {
  if (!Array.isArray(overlays)) return void 0;
  for (const o of overlays) {
    const r = get(o, "thumbnailOverlayTimeStatusRenderer");
    if (!isObj(r)) continue;
    if (asString(r["style"]) === "LIVE") continue;
    const text = textOf(r["text"]);
    if (text !== void 0) return text;
  }
  return void 0;
}
function isLiveOverlay(overlays) {
  if (!Array.isArray(overlays)) return false;
  for (const o of overlays) {
    if (asString(get(o, "thumbnailOverlayTimeStatusRenderer", "style")) === "LIVE") return true;
  }
  return false;
}
function playlistItem(r) {
  const id = asString(r["playlistId"]);
  const title = textOf(r["title"]);
  if (id === void 0 || title === void 0) return null;
  const item = { "kind": "playlist", "id": id, "title": title };
  if (isAlbumPlaylist(id)) item["album"] = true;
  item["url"] = playlistUrl(id, asString(get(r, "navigationEndpoint", "watchEndpoint", "videoId")));
  const byline = textOf(r["shortBylineText"]) ?? textOf(r["longBylineText"]);
  const thumbs = thumbsOf(get(r, "thumbnails", 0)) ?? thumbsOf(r["thumbnail"]) ?? thumbsOf(get(r, "thumbnailRenderer", "playlistVideoThumbnailRenderer", "thumbnail"));
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  const count = textOf(r["videoCountText"]) ?? asString(r["videoCount"]);
  if (count !== void 0) item["itemCount"] = count;
  setLines(item, [byline, count]);
  return item;
}
function channelItem(r) {
  const id = asString(r["channelId"]);
  const title = textOf(r["title"]);
  if (id === void 0 || title === void 0) return null;
  const item = { "kind": "channel", "id": id, "title": title, "channelId": id };
  item["url"] = channelUrl(id);
  const a = textOf(r["subscriberCountText"]);
  const b = textOf(r["videoCountText"]);
  const subscribers = [a, b].filter((s) => s !== void 0 && /subscriber/i.test(s))[0] ?? a ?? b;
  const thumbs = thumbsOf(r["thumbnail"]);
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  setLines(item, [subscribers]);
  return item;
}
function lockupItem(lv) {
  const id = asString(lv["contentId"]);
  const type = asString(lv["contentType"]) ?? "";
  const title = textOf(get(lv, "metadata", "lockupMetadataViewModel", "title"));
  if (id === void 0 || title === void 0) return null;
  const kind = type.indexOf("VIDEO") >= 0 ? "video" : type.indexOf("CHANNEL") >= 0 ? "channel" : type.indexOf("PLAYLIST") >= 0 || type.indexOf("ALBUM") >= 0 || type.indexOf("PODCAST") >= 0 || type.indexOf("MIX") >= 0 || type.indexOf("STATION") >= 0 ? "playlist" : null;
  if (kind === null) return null;
  const item = { "kind": kind, "id": id, "title": title };
  if (kind === "playlist" && isAlbumPlaylist(id)) item["album"] = true;
  if (kind === "playlist") {
    item["url"] = playlistUrl(
      id,
      asString(
        get(
          lv,
          "rendererContext",
          "commandContext",
          "onTap",
          "innertubeCommand",
          "watchEndpoint",
          "videoId"
        )
      )
    );
  } else if (kind === "channel") {
    item["url"] = channelUrl(id);
  }
  const thumbs = thumbVariants(get(lv, "contentImage", "thumbnailViewModel", "image", "sources")) ?? thumbVariants(
    get(
      lv,
      "contentImage",
      "collectionThumbnailViewModel",
      "primaryThumbnail",
      "thumbnailViewModel",
      "image",
      "sources"
    )
  );
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  const rows = get(
    lv,
    "metadata",
    "lockupMetadataViewModel",
    "metadata",
    "contentMetadataViewModel",
    "metadataRows"
  );
  let byline;
  let line2;
  let channelTitle;
  let channelId;
  if (Array.isArray(rows)) {
    const rowText = (row) => {
      const parts = get(row, "metadataParts");
      if (!Array.isArray(parts)) return void 0;
      const texts = [];
      for (const p of parts) {
        const t = textOf(get(p, "text"));
        const runs = get(p, "text", "commandRuns");
        if (Array.isArray(runs)) {
          const browseId = asString(
            get(runs, 0, "onTap", "innertubeCommand", "browseEndpoint", "browseId")
          );
          if (browseId === void 0 || browseId.indexOf("UC") !== 0) continue;
          if (channelTitle === void 0 && t !== void 0 && t !== "") {
            channelTitle = t;
            channelId = browseId;
          }
        }
        if (t !== void 0 && t !== "") texts.push(t);
      }
      return texts.length > 0 ? texts.join(" \xB7 ") : void 0;
    };
    byline = rowText(rows[0]);
    if (kind === "playlist") {
      const p0 = rowText(rows[1]);
      if (p0 !== void 0 && itemCountOf(p0) !== void 0) item["itemCount"] = p0;
      line2 = p0;
    } else {
      line2 = rowText(rows[1]);
    }
    if (kind === "video") {
      const badge = lockupOwnerBadge(rows);
      if (badge !== void 0) item["ownerBadge"] = badge;
      if (channelId !== void 0) {
        item["channelId"] = channelId;
        item["channelUrl"] = channelUrl(channelId);
      }
      const owner = channelTitle ?? (rows.length >= 2 && line2 !== void 0 ? byline : void 0);
      if (owner !== void 0) item["channelTitle"] = owner;
    }
  }
  walk(get(lv, "contentImage"), (key, value) => {
    if (key === "thumbnailOverlayProgressBarViewModel" && isObj(value)) {
      if (kind === "video") setWatchedPercent(item, value["startPercent"]);
      return true;
    }
    if (key !== "thumbnailBadgeViewModel" || !isObj(value)) return;
    const text = asString(value["text"]);
    if (text !== void 0 && /^\d+(:\d+)+$/.test(text)) {
      setDurationBadge(item, text);
    } else if (text !== void 0 && kind === "playlist" && item["itemCount"] === void 0) {
      item["itemCount"] = text;
    }
    if ((asString(value["badgeStyle"]) ?? "").indexOf("LIVE") >= 0) item["live"] = true;
    if (kind === "video" && asString(get(value, "icon", "sources", 0, "clientResource", "imageName")) === "MUSIC") {
      item["musicVideo"] = true;
    }
    return true;
  });
  setLines(item, [byline, line2]);
  return item;
}
function chipItem(c) {
  const title = textOf(c["text"]);
  if (title === void 0) return null;
  const chip = { "title": title };
  const token = asString(get(c, "navigationEndpoint", "continuationCommand", "token")) ?? asString(get(c, "navigationEndpoint", "browseEndpoint", "params"));
  if (token !== void 0) chip["token"] = token;
  if (c["isSelected"] === true) chip["selected"] = true;
  return chip;
}
function pageHeaderOf(header) {
  const out = {};
  const phr = get(header, "pageHeaderRenderer");
  if (isObj(phr)) {
    const vm = get(phr, "content", "pageHeaderViewModel");
    const title = textOf(get(vm, "title", "dynamicTextViewModel", "text")) ?? asString(phr["pageTitle"]);
    if (title !== void 0) out["title"] = title;
    const rows = get(vm, "metadata", "contentMetadataViewModel", "metadataRows");
    if (Array.isArray(rows)) {
      const lines = [];
      for (const row of rows) {
        const parts = get(row, "metadataParts");
        if (!Array.isArray(parts)) continue;
        const texts = [];
        for (const p of parts) {
          const t = textOf(get(p, "text"));
          if (t !== void 0 && t !== "") texts.push(t);
          const count = t === void 0 ? void 0 : itemCountOf(t);
          if (count !== void 0 && out["itemCount"] === void 0) out["itemCount"] = count;
        }
        if (texts.length > 0) lines.push(texts.join(" \xB7 "));
      }
      if (lines[0] !== void 0) out["subtitleLine1"] = lines[0];
      if (lines[1] !== void 0) out["subtitleLine2"] = lines[1];
    }
    const thumbs = thumbVariants(
      get(
        vm,
        "image",
        "decoratedAvatarViewModel",
        "avatar",
        "avatarViewModel",
        "image",
        "sources"
      )
    ) ?? thumbVariants(get(vm, "heroImage", "contentPreviewImageViewModel", "image", "sources"));
    if (thumbs !== void 0) out["thumbs"] = thumbs;
    const banner = thumbVariants(get(vm, "banner", "imageBannerViewModel", "image", "sources"));
    if (banner !== void 0) out["banner"] = banner;
    return out;
  }
  const legacy = get(header, "c4TabbedHeaderRenderer") ?? get(header, "playlistHeaderRenderer");
  if (isObj(legacy)) {
    const title = textOf(legacy["title"]);
    if (title !== void 0) out["title"] = title;
    const countText = textOf(legacy["videosCountText"]) ?? textOf(legacy["numVideosText"]);
    const count = countText === void 0 ? void 0 : itemCountOf(countText);
    if (count !== void 0) out["itemCount"] = count;
    const sub = countText ?? textOf(legacy["subscriberCountText"]);
    if (sub !== void 0) out["subtitleLine1"] = sub;
    const thumbs = thumbsOf(legacy["avatar"]);
    if (thumbs !== void 0) out["thumbs"] = thumbs;
    const banner = thumbsOf(legacy["banner"]);
    if (banner !== void 0) out["banner"] = banner;
    return out;
  }
  return null;
}
var MAX_PLAYLIST_ITEMS = 5e3;
function itemCountOf(text) {
  const m = /^(\d{1,3}(?:[.,\u00a0\u202f ]\d{3})*|\d+)\s+\S/.exec(text);
  if (m === null || m[1] === void 0) return void 0;
  const n = parseInt(m[1].replace(/\D/g, ""), 10);
  return n > 0 && n <= MAX_PLAYLIST_ITEMS ? n : void 0;
}
function spFromUrl(url) {
  if (url === void 0) return void 0;
  const m = /[?&]sp=([^&]+)/.exec(url);
  return m === null ? void 0 : m[1];
}
function filterGroup(g) {
  const title = textOf(g["title"]);
  const filters = g["filters"];
  if (title === void 0 || !Array.isArray(filters)) return null;
  const options = [];
  for (const f of filters) {
    const r = get(f, "searchFilterRenderer");
    if (!isObj(r)) continue;
    const label = textOf(r["label"]);
    if (label === void 0) continue;
    const option = { "label": label };
    const params = asString(get(r, "navigationEndpoint", "searchEndpoint", "params")) ?? spFromUrl(
      asString(get(r, "navigationEndpoint", "commandMetadata", "webCommandMetadata", "url"))
    );
    if (params !== void 0) option["params"] = params;
    const status = asString(r["status"]) ?? "";
    if (status.indexOf("SELECTED") >= 0) option["selected"] = true;
    if (status.indexOf("DISABLED") >= 0) option["disabled"] = true;
    options.push(option);
  }
  return options.length > 0 ? { "title": title, "options": options } : null;
}
function videoThumb(id) {
  return [{ "url": "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg", "w": 320, "h": 180 }];
}
function watchCardVideoItem(r) {
  if (!isObj(r)) return null;
  const id = asString(get(r, "navigationEndpoint", "watchEndpoint", "videoId"));
  const title = textOf(r["title"]);
  if (id === void 0 || title === void 0) return null;
  const item = { "kind": "video", "id": id, "title": title };
  item["thumbs"] = videoThumb(id);
  setDurationBadge(item, textOf(r["lengthText"]));
  const byline = textOf(r["byline"]);
  if (byline !== void 0) item["channelTitle"] = byline;
  setLines(item, [byline, textOf(r["subtitle"])]);
  return item;
}
function refinementCardItem(r) {
  if (!isObj(r)) return null;
  const id = asString(get(r, "searchEndpoint", "watchPlaylistEndpoint", "playlistId"));
  const title = textOf(r["query"]);
  if (id === void 0 || title === void 0) return null;
  const item = { "kind": "playlist", "id": id, "title": title };
  if (isAlbumPlaylist(id)) item["album"] = true;
  item["url"] = playlistUrl(id);
  const thumbs = thumbsOf(r["thumbnail"]);
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  return item;
}
function universalCardSections(card) {
  const sections = [];
  const header = get(card, "header", "watchCardRichHeaderRenderer");
  const artistTitle = textOf(get(header, "title"));
  const channelId = asString(get(header, "titleNavigationEndpoint", "browseEndpoint", "browseId"));
  const lead = [];
  if (artistTitle !== void 0 && channelId !== void 0 && channelId.indexOf("VL") === 0) {
    const playlistId = channelId.substring(2);
    const album = { "kind": "playlist", "id": playlistId, "title": artistTitle };
    if (isAlbumPlaylist(playlistId)) album["album"] = true;
    album["url"] = playlistUrl(playlistId);
    const thumbs = thumbsOf(
      get(
        card,
        "callToAction",
        "watchCardHeroVideoRenderer",
        "heroImage",
        "singleHeroImageRenderer",
        "thumbnail"
      )
    );
    if (thumbs !== void 0) album["thumbs"] = thumbs;
    setLines(album, [textOf(get(header, "subtitle"))]);
    lead.push(album);
  } else if (artistTitle !== void 0 && channelId !== void 0) {
    const artist = {
      "kind": "channel",
      "id": channelId,
      "title": artistTitle,
      "channelId": channelId,
      "url": channelUrl(channelId)
    };
    const thumbs = thumbsOf(get(header, "avatar"));
    if (thumbs !== void 0) artist["thumbs"] = thumbs;
    const subtitle = textOf(get(header, "subtitle"));
    if (subtitle !== void 0) artist["subtitleLine1"] = subtitle;
    const style = asString(get(header, "titleBadge", "metadataBadgeRenderer", "style")) ?? "";
    if (style.indexOf("VERIFIED_ARTIST") >= 0) artist["ownerBadge"] = "artist";
    else if (style.indexOf("VERIFIED") >= 0) artist["ownerBadge"] = "verified";
    lead.push(artist);
  }
  const hero = get(
    card,
    "callToAction",
    "watchCardHeroVideoRenderer",
    "navigationEndpoint",
    "watchEndpoint"
  );
  const mixId = asString(get(hero, "playlistId"));
  const seed = asString(get(hero, "videoId"));
  if (mixId !== void 0 && mixId.indexOf("RD") === 0 && artistTitle !== void 0) {
    const mix = { "kind": "playlist", "id": mixId, "title": "Mix - " + artistTitle };
    mix["url"] = playlistUrl(mixId, seed);
    if (seed !== void 0) mix["thumbs"] = videoThumb(seed);
    lead.push(mix);
  }
  if (lead.length > 0) sections.push({ "layout": "list", "items": lead });
  const cardSections = card["sections"];
  if (!Array.isArray(cardSections)) return sections;
  const songSections = [];
  const cardRowSections = [];
  for (const s of cardSections) {
    const seq = get(s, "watchCardSectionSequenceRenderer");
    if (!isObj(seq)) continue;
    const listTitle = textOf(get(seq, "listTitles", 0));
    const lists = seq["lists"];
    if (!Array.isArray(lists)) continue;
    for (const l of lists) {
      const vertical = get(l, "verticalWatchCardListRenderer", "items");
      if (Array.isArray(vertical)) {
        const items = [];
        for (const v of vertical) {
          const it = watchCardVideoItem(get(v, "watchCardCompactVideoRenderer"));
          if (it !== null) items.push(it);
        }
        if (items.length > 0) {
          const section = { "layout": "list", "items": items };
          if (listTitle !== void 0) section["header"] = { "title": listTitle };
          songSections.push(section);
        }
      }
      const horizontal = get(l, "horizontalCardListRenderer");
      if (isObj(horizontal)) {
        const title = listTitle ?? textOf(get(horizontal, "header", "titleAndButtonListHeaderRenderer", "title"));
        const cards = horizontal["cards"];
        const items = [];
        if (Array.isArray(cards)) {
          for (const c of cards) {
            const it = refinementCardItem(get(c, "searchRefinementCardRenderer"));
            if (it !== null) items.push(it);
          }
        }
        if (items.length > 0) {
          const section = {
            "layout": "grid",
            "items": items,
            "collapsible": true,
            "collapsedRows": [2, 1]
          };
          if (title !== void 0) section["header"] = { "title": title };
          cardRowSections.push(section);
        }
      }
    }
  }
  for (const s of cardRowSections) sections.push(s);
  for (const s of songSections) sections.push(s);
  return sections;
}
function shortsItem(lv) {
  const id = asString(get(lv, "onTap", "innertubeCommand", "reelWatchEndpoint", "videoId"));
  const title = asString(get(lv, "overlayMetadata", "primaryText", "content")) ?? asString(lv["accessibilityText"]);
  if (id === void 0 || title === void 0) return null;
  const item = { "kind": "video", "id": id, "title": title };
  const thumbs = thumbVariants(get(lv, "thumbnailViewModel", "thumbnailViewModel", "image", "sources")) ?? thumbVariants(get(lv, "thumbnail", "sources")) ?? thumbVariants(
    get(lv, "onTap", "innertubeCommand", "reelWatchEndpoint", "thumbnail", "thumbnails")
  );
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  const views = asString(get(lv, "overlayMetadata", "secondaryText", "content"));
  if (views !== void 0) item["subtitleLine1"] = views;
  return item;
}
function leafItem(key, value, shorts) {
  if (!isObj(value)) return null;
  if (shorts === true && key === "shortsLockupViewModel") return shortsItem(value);
  switch (key) {
    case "videoRenderer":
    case "compactVideoRenderer":
    case "gridVideoRenderer":
    case "playlistVideoRenderer":
    case "playlistPanelVideoRenderer":
    // The embedded player's end screen (verified live 2026-07-25): same inline fields as
    // videoRenderer — it reaches us through the WebView's watch-next payload, never a browse.
    case "endScreenVideoRenderer":
      return withRemoveToken(videoItem(value), value);
    case "playlistRenderer":
    case "gridPlaylistRenderer":
    case "compactPlaylistRenderer":
    case "radioRenderer":
    case "compactRadioRenderer":
    case "endScreenPlaylistRenderer":
      return playlistItem(value);
    case "channelRenderer":
    case "gridChannelRenderer":
      return channelItem(value);
    case "lockupViewModel":
      return withRemoveToken(lockupItem(value), value);
  }
  return null;
}
var REMOVE_TOKEN_PREFIX = "yplrm1:";
function withRemoveToken(item, node) {
  if (item === null || item["kind"] !== "video") return item;
  walk(node, (k, v) => {
    if (item["removeToken"] !== void 0) return true;
    if (k !== "playlistEditEndpoint" || !isObj(v)) return;
    const playlistId = asString(v["playlistId"]);
    const actions = v["actions"];
    if (playlistId === void 0 || !Array.isArray(actions)) return true;
    for (const a of actions) {
      const setVideoId = asString(get(a, "setVideoId"));
      if (get(a, "action") === "ACTION_REMOVE_VIDEO" && setVideoId !== void 0) {
        item["removeToken"] = REMOVE_TOKEN_PREFIX + playlistId + ":" + setVideoId;
      }
    }
    return true;
  });
  return item;
}
var SKIP_KEYS = {
  "adSlotRenderer": true,
  "promotedSparklesWebRenderer": true,
  "reelShelfRenderer": true,
  "reelItemRenderer": true,
  "shortsLockupViewModel": true,
  "engagementPanels": true,
  "videoPrimaryInfoRenderer": true,
  "compositeVideoPrimaryInfoRenderer": true,
  "videoSecondaryInfoRenderer": true
};
function collectItems(node, shorts) {
  const items = [];
  walk(node, (key, value) => {
    const it = leafItem(key, value, shorts);
    if (it !== null) {
      items.push(it);
      return true;
    }
    if (SKIP_KEYS[key] === true) return true;
    return;
  });
  return items;
}
function deeplinkFor(browseId, params) {
  if (browseId === void 0) return void 0;
  if (browseId.indexOf("VL") === 0) return playlistUrl(browseId.slice(2));
  if (browseId.indexOf("UC") === 0) return channelUrl(browseId, params);
  if (browseId === "FEhistory") return "/feed/history";
  if (browseId === "FEplaylist_aggregation") return "/feed/playlists";
  if (browseId === "FEsubscriptions")
    return hostVersionCode() >= 3 ? "/feed/subscriptions" : void 0;
  return void 0;
}
function shelfHeader(value) {
  const title = textOf(value["title"]) ?? textOf(get(value, "headerRenderer", "shelfHeaderRenderer"));
  if (title === void 0) return void 0;
  const header = { "title": title };
  const subtitle = textOf(value["subtitle"]);
  if (subtitle !== void 0) header["count"] = subtitle;
  const token = asString(get(value, "endpoint", "continuationCommand", "token")) ?? asString(get(value, "endpoint", "browseEndpoint", "params"));
  if (token !== void 0) header["ctaToken"] = token;
  const nav = isObj(get(value, "endpoint", "browseEndpoint")) ? get(value, "endpoint", "browseEndpoint") : get(value, "title", "runs", 0, "navigationEndpoint", "browseEndpoint");
  const deeplink = deeplinkFor(asString(get(nav, "browseId")), asString(get(nav, "params")));
  if (deeplink !== void 0) header["ctaDeeplink"] = deeplink;
  return header;
}
function continuationEndpointToken(endpoint) {
  const direct = asString(get(endpoint, "continuationCommand", "token"));
  if (direct !== void 0) return direct;
  const commands = get(endpoint, "commandExecutorCommand", "commands");
  if (!Array.isArray(commands)) return void 0;
  for (const command of commands) {
    const token = asString(get(command, "continuationCommand", "token"));
    if (token !== void 0) return token;
  }
  return void 0;
}
function collectPage(root, opts) {
  const shortsMode = opts !== void 0 && opts.shorts === true;
  const sections = [];
  const chips = [];
  const sort = [];
  const sheetSort = [];
  const filterGroups = [];
  const pageTabs = [];
  let panelHeader;
  let mixContinuation;
  let continuation;
  let emptyTitle;
  let emptyMessage;
  let loose = [];
  let looseLayout = "list";
  const flushLoose = () => {
    if (loose.length > 0) {
      sections.push({ "layout": looseLayout, "items": loose });
      loose = [];
    }
  };
  const scan = (node) => walk(node, (key, value) => {
    if (panelWrapper !== void 0 && value === panelWrapper) return true;
    if (cardWrapper !== void 0 && value === cardWrapper) return true;
    if (key === "conversationBar") return true;
    if (key === "richGridRenderer" || key === "gridRenderer") {
      looseLayout = "grid";
      return;
    }
    if (key === "shelfRenderer" || key === "richShelfRenderer") {
      if (isObj(value)) {
        const header = shelfHeader(value);
        if (header !== void 0) {
          const items = collectItems(value["content"] ?? value["contents"], shortsMode);
          if (items.length === 0) return true;
          flushLoose();
          const section = {
            "header": header,
            "layout": "grid",
            "items": items
          };
          sections.push(section);
          return true;
        }
      }
      return;
    }
    const it = leafItem(key, value, shortsMode);
    if (it !== null) {
      loose.push(it);
      return true;
    }
    if (key === "chipCloudChipRenderer") {
      if (isObj(value)) {
        const chip = chipItem(value);
        if (chip) chips.push(chip);
      }
      return true;
    }
    if (key === "sortFilterSubMenuRenderer") {
      if (isObj(value) && Array.isArray(value["subMenuItems"])) {
        for (const entry of value["subMenuItems"]) {
          const title = asString(get(entry, "title"));
          if (title === void 0) continue;
          const chip = { "title": title };
          if (get(entry, "selected") === true) chip["selected"] = true;
          const orderToken = playlistOrderTokenIn(entry);
          if (orderToken !== void 0) {
            chip["token"] = orderToken;
            sort.push(chip);
            continue;
          }
          const params = asString(get(entry, "navigationEndpoint", "browseEndpoint", "params"));
          if (params !== void 0) chip["token"] = browseParamsToken(params);
          chips.push(chip);
        }
      }
      return true;
    }
    if (key === "chipViewModel") {
      const sheet = get(value, "tapCommand", "innertubeCommand", "showSheetCommand");
      if (sheet !== void 0) {
        walk(sheet, (k, v) => {
          if (k !== "listItemViewModel" || !isObj(v)) return;
          const title = asString(get(v, "title", "content"));
          const token = playlistOrderTokenIn(v);
          if (title !== void 0 && token !== void 0) {
            const chip = { "title": title, "token": token };
            if (v["isSelected"] === true) chip["selected"] = true;
            sheetSort.push(chip);
          }
          return true;
        });
        return true;
      }
      if (isObj(value)) {
        const title = asString(value["text"]);
        if (title !== void 0) {
          const chip = { "title": title };
          const command = get(value, "tapCommand", "innertubeCommand");
          const browse = get(command, "browseEndpoint");
          const token = asString(get(command, "continuationCommand", "token")) ?? (isObj(browse) ? browseParamsToken(asString(browse["params"]) ?? "") : void 0);
          if (token !== void 0) chip["token"] = token;
          if (value["selected"] === true) chip["selected"] = true;
          chips.push(chip);
        }
      }
      return true;
    }
    if (key === "searchFilterGroupRenderer") {
      if (isObj(value)) {
        const grp = filterGroup(value);
        if (grp !== null) filterGroups.push(grp);
      }
      return true;
    }
    if (key === "feedNudgeRenderer") {
      if (isObj(value)) {
        emptyTitle = textOf(value["title"]);
        emptyMessage = textOf(value["subtitle"]);
      }
      return true;
    }
    if (key === "tabRenderer") {
      if (isObj(value)) {
        const title = asString(value["title"]);
        if (title !== void 0) {
          const nav = get(value, "endpoint", "browseEndpoint");
          const params = asString(get(nav, "params"));
          const slug = tabWebSlug(value["endpoint"]);
          if (slug !== void 0 && CONTENT_TAB_SLUGS[slug] !== true) return;
          const tab = { "title": title };
          if (params === void 0 || slug === "featured") tab["home"] = true;
          if (params !== void 0) tab["params"] = params;
          const browseId = asString(get(nav, "browseId"));
          const url = browseId !== void 0 && browseId.indexOf("UC") === 0 ? channelUrl(browseId, params, slug) : deeplinkFor(browseId, params);
          if (url !== void 0) tab["url"] = url;
          if (value["selected"] === true) tab["selected"] = true;
          pageTabs.push(tab);
        }
      }
      return;
    }
    if (key === "continuationItemRenderer") {
      if (continuation === void 0) {
        continuation = continuationEndpointToken(get(value, "continuationEndpoint"));
      }
      return true;
    }
    if (key === "continuationItemViewModel") {
      if (continuation === void 0) {
        continuation = asString(
          get(value, "continuationCommand", "innertubeCommand", "continuationCommand", "token")
        );
      }
      return true;
    }
    if (SKIP_KEYS[key] === true) return true;
    return;
  });
  const panelWrapper = get(root, "contents", "twoColumnWatchNextResults", "playlist");
  const panel = get(panelWrapper, "playlist");
  if (isObj(panel) && Array.isArray(panel["contents"])) {
    const header = {};
    const title = asString(panel["title"]) ?? textOf(panel["titleText"]);
    if (title !== void 0) header["title"] = title;
    const ownerName = textOf(panel["ownerName"]) ?? textOf(panel["shortBylineText"]);
    if (ownerName !== void 0) header["subtitleLine1"] = ownerName;
    const total = panel["totalVideos"];
    if (panel["isInfinite"] !== true && typeof total === "number" && total > 0)
      header["itemCount"] = total;
    panelHeader = header;
    const panelItems = collectItems(panel["contents"]);
    sections.push({ "layout": "list", "items": panelItems });
    const pid = asString(panel["playlistId"]);
    const lastPanelItem = panelItems[panelItems.length - 1];
    if (panel["isInfinite"] === true && lastPanelItem !== void 0 && pid !== void 0) {
      mixContinuation = mixToken(panelItems.length - 1, pid, lastPanelItem["id"]);
    }
  }
  const cardWrapper = get(root, "contents", "twoColumnSearchResultsRenderer", "secondaryContents");
  walk(cardWrapper, (key, value) => {
    if (key !== "universalWatchCardRenderer" || !isObj(value)) return;
    for (const s of universalCardSections(value)) sections.push(s);
    return true;
  });
  const scanRoots = [
    root["contents"],
    root["onResponseReceivedActions"],
    root["onResponseReceivedCommands"],
    root["onResponseReceivedEndpoints"]
  ];
  for (const r of scanRoots) scan(r);
  flushLoose();
  walk(root["header"], (key, value) => {
    if (key === "searchFilterGroupRenderer") {
      if (isObj(value)) {
        const grp = filterGroup(value);
        if (grp !== null) filterGroups.push(grp);
      }
      return true;
    }
    if (key === "chipCloudChipRenderer") {
      if (isObj(value)) {
        const chip = chipItem(value);
        if (chip !== null) {
          const se = get(value, "navigationEndpoint", "searchEndpoint");
          const q = asString(get(se, "query"));
          if (q !== void 0) {
            chip["token"] = searchChipToken(asString(get(se, "params")), q);
          }
          chips.push(chip);
        }
      }
      return true;
    }
    return;
  });
  const page = { "sections": sections };
  const effectiveContinuation = mixContinuation ?? continuation;
  if (effectiveContinuation !== void 0) page["continuation"] = effectiveContinuation;
  if (emptyTitle !== void 0) page["emptyTitle"] = emptyTitle;
  if (emptyMessage !== void 0) page["emptyMessage"] = emptyMessage;
  if (chips.length > 0) page["chips"] = chips;
  const sortMenu = sheetSort.length > 0 ? sheetSort : sort;
  if (sortMenu.length > 0) page["sort"] = sortMenu;
  if (filterGroups.length > 0) page["filterGroups"] = filterGroups;
  if (pageTabs.length > 0) page["pageTabs"] = pageTabs;
  const pageHeader = pageHeaderOf(root["header"]) ?? panelHeader;
  if (pageHeader != null) page["pageHeader"] = pageHeader;
  const channelId = asString(get(root["metadata"], "channelMetadataRenderer", "externalId"));
  if (channelId !== void 0) {
    const header = pageHeader ?? {};
    header["channelId"] = channelId;
    const subscribed = subscribedOf(root);
    if (subscribed !== void 0) header["subscribed"] = subscribed;
    page["pageHeader"] = header;
  }
  const save = saveToggleOf(root);
  if (save !== void 0 && pageHeader != null) {
    const id = playlistIdOf(save) ?? playlistIdOf(get(root["microformat"], "microformatDataRenderer"));
    if (id !== void 0) {
      pageHeader["savePlaylistId"] = id;
      let signedOut = false;
      walk(save, (k) => {
        if (k === "signInEndpoint") signedOut = true;
        return signedOut;
      });
      if (!signedOut) pageHeader["saved"] = save["isToggled"] === true;
    }
  }
  return page;
}
function saveToggleOf(root) {
  let found;
  walk(root["header"], (k, v) => {
    if (found !== void 0) return true;
    if (k !== "toggleButtonViewModel" || !isObj(v)) return;
    const icon = get(v, "defaultButtonViewModel", "buttonViewModel", "iconName");
    if (icon === "PLAYLIST_ADD") found = v;
    return true;
  });
  if (found !== void 0) return found;
  walk(root["sidebar"], (k, v) => {
    if (found !== void 0) return true;
    if (k !== "toggleButtonRenderer" || !isObj(v)) return;
    if (get(v, "defaultIcon", "iconType") === "PLAYLIST_ADD" && v["isDisabled"] !== true) found = v;
    return true;
  });
  return found;
}
function playlistIdOf(node) {
  let id;
  walk(node, (k, v) => {
    if (id !== void 0) return true;
    const s = asString(v);
    if (s === void 0) return;
    if (k === "playlistId") id = s;
    else if (k === "browseId" && s.indexOf("VL") === 0) id = s.slice(2);
    else {
      const m = /[?&]list=([\w-]+)/.exec(s);
      if (m !== null && m[1] !== void 0) id = m[1];
    }
    return;
  });
  return id;
}
function subscribedOf(root) {
  let subscribed;
  let key;
  walk(root["header"], (k, v) => {
    if (!isObj(v)) return;
    if (k === "subscribeButtonRenderer") {
      if (typeof v["subscribed"] === "boolean") subscribed = v["subscribed"];
      key = asString(v["subscribedEntityKey"]);
      return true;
    }
    if (k === "subscribeButtonViewModel") {
      const state = get(v, "subscribeButtonContent", "subscribeState", "subscribed");
      if (typeof state === "boolean") subscribed = state;
      key = asString(v["stateEntityStoreKey"]);
      return true;
    }
    return;
  });
  const mutations = get(root["frameworkUpdates"], "entityBatchUpdate", "mutations");
  if (!Array.isArray(mutations)) return subscribed;
  const entities = [];
  for (const m of mutations) {
    const entity = get(m, "payload", "subscriptionStateEntity");
    if (isObj(entity) && typeof entity["subscribed"] === "boolean") entities.push(entity);
  }
  const match = entities.filter((e) => key !== void 0 && e["key"] === key)[0] ?? (entities.length === 1 ? entities[0] : void 0);
  return match === void 0 ? subscribed : match["subscribed"] === true;
}

// server/yt/musicParse.ts
function isAlbumPlaylist2(id) {
  return id.indexOf("OLAK5uy_") === 0;
}
var MUSIC_SHELF_COLLAPSE = 8;
function musicBrowseUrl(browseId, params) {
  return "/ytmusic/browse?id=" + encodeURIComponent(browseId) + (params !== void 0 ? "&params=" + encodeURIComponent(params) : "");
}
function showPlaylistId(browseId) {
  return browseId !== void 0 && browseId.indexOf("MPSP") === 0 ? browseId.slice(4) : void 0;
}
function episodeVideoId(browseId) {
  return browseId !== void 0 && browseId.indexOf("MPED") === 0 ? browseId.slice(4) : void 0;
}
function browseTarget(browseId, pageType) {
  if (browseId === void 0 || browseId === "") return void 0;
  const t = pageType ?? "";
  if (t.indexOf("ARTIST") >= 0 || t.indexOf("USER_CHANNEL") >= 0 || browseId.indexOf("UC") === 0 || browseId.indexOf("MPLA") === 0) {
    return { kind: "channel", url: musicBrowseUrl(browseId) };
  }
  return { kind: "playlist", url: musicBrowseUrl(browseId) };
}
function isAlbumBrowse(browseId, pageType) {
  return (pageType ?? "").indexOf("ALBUM") >= 0 || browseId !== void 0 && browseId.indexOf("MPREb") === 0;
}
function pageTypeOf(endpoint) {
  return asString(
    get(
      endpoint,
      "browseEndpoint",
      "browseEndpointContextSupportedConfigs",
      "browseEndpointContextMusicConfig",
      "pageType"
    )
  );
}
function musicThumbs(node) {
  return withLargerArt(
    thumbVariants(get(node, "musicThumbnailRenderer", "thumbnail", "thumbnails"))
  );
}
var MUSIC_ART_SIZES = [480, 720];
function digitsEnd(s, from) {
  let i = from;
  while (i < s.length && s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) i++;
  return i;
}
function withLargerArt(thumbs) {
  const last = thumbs?.[thumbs.length - 1];
  if (thumbs === void 0 || last === void 0) return thumbs;
  const url = last["url"];
  const at = url.lastIndexOf("=w");
  if (at < 0 || url.indexOf("googleusercontent.com/") < 0) return thumbs;
  const wEnd = digitsEnd(url, at + 2);
  const hAt = url.indexOf("-h", wEnd);
  if (hAt < 0) return thumbs;
  const hEnd = digitsEnd(url, hAt + 2);
  const w = parseInt(url.substring(at + 2, wEnd), 10);
  const h = parseInt(url.substring(hAt + 2, hEnd), 10);
  if (!(w > 0) || !(h > 0)) return thumbs;
  const out = thumbs.slice();
  for (const size of MUSIC_ART_SIZES) {
    if (size <= w) continue;
    const height = Math.round(size * h / w);
    const sized = url.substring(0, at) + "=w" + size + url.substring(wEnd, hAt) + "-h" + height + url.substring(hEnd);
    out.push({ "url": sized, "w": size, "h": height });
  }
  return out;
}
function artistOf(text) {
  const runs = get(text, "runs");
  if (!Array.isArray(runs)) return void 0;
  let segment = "";
  let linked;
  for (const run of runs) {
    const t = asString(get(run, "text")) ?? "";
    if (t.trim() === "\u2022") {
      if (linked !== void 0) break;
      segment = "";
      continue;
    }
    segment += t;
    const browseId = asString(get(run, "navigationEndpoint", "browseEndpoint", "browseId"));
    if (linked === void 0 && browseId !== void 0 && browseId.indexOf("UC") === 0) {
      linked = browseId;
    }
  }
  return linked !== void 0 && segment !== "" ? { name: segment, browseId: linked } : void 0;
}
function setArtist(item, text) {
  const artist = artistOf(text);
  if (artist === void 0) return false;
  item["channelTitle"] = artist.name;
  item["channelId"] = artist.browseId;
  item["channelUrl"] = musicBrowseUrl(artist.browseId);
  return true;
}
function twoRowItem(r) {
  const title = textOf(r["title"]);
  if (title === void 0) return null;
  const nav = r["navigationEndpoint"];
  const thumbs = musicThumbs(r["thumbnailRenderer"]);
  const browseId = asString(get(nav, "browseEndpoint", "browseId"));
  const episodeId = episodeVideoId(browseId);
  const videoId = asString(get(nav, "watchEndpoint", "videoId")) ?? episodeId;
  if (videoId !== void 0) {
    const item2 = { "kind": "video", "id": videoId, "title": title };
    if (thumbs !== void 0) item2["thumbs"] = thumbs;
    const sub2 = textOf(r["subtitle"]);
    if (sub2 !== void 0) item2["subtitleLine1"] = sub2;
    setArtist(item2, r["subtitle"]);
    if (episodeId === void 0) item2["musicVideo"] = true;
    return item2;
  }
  const watchPlaylistId = asString(get(nav, "watchPlaylistEndpoint", "playlistId"));
  const playlistId = watchPlaylistId ?? (browseId !== void 0 && browseId.indexOf("VL") === 0 ? browseId.slice(2) : void 0);
  if (playlistId !== void 0 && (isMixPlaylist(playlistId) || isAlbumPlaylist2(playlistId) || playlistId.indexOf("PL") === 0 || playlistId.indexOf("RDCLAK") === 0 || playlistId.indexOf("OLAK5uy") === 0)) {
    const item2 = { "kind": "playlist", "id": playlistId, "title": title };
    if (isAlbumPlaylist2(playlistId)) item2["album"] = true;
    item2["url"] = playlistUrl(playlistId, asString(get(nav, "watchPlaylistEndpoint", "videoId")));
    if (thumbs !== void 0) item2["thumbs"] = thumbs;
    const sub2 = textOf(r["subtitle"]);
    if (sub2 !== void 0) item2["subtitleLine1"] = sub2;
    return item2;
  }
  const pageType = pageTypeOf(nav);
  const target = browseTarget(browseId, pageType);
  if (target === void 0) return null;
  const item = { "kind": target.kind, "id": browseId ?? title, "title": title };
  item["url"] = target.url;
  if (target.kind === "channel" && browseId !== void 0) item["channelId"] = browseId;
  if (target.kind === "playlist" && isAlbumBrowse(browseId, pageType)) item["album"] = true;
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  const sub = textOf(r["subtitle"]);
  if (sub !== void 0) item["subtitleLine1"] = sub;
  return item;
}
function flexTexts(r) {
  const cols = r["flexColumns"];
  const out = [];
  if (!Array.isArray(cols)) return out;
  for (const c of cols) {
    const t = textOf(get(c, "musicResponsiveListItemFlexColumnRenderer", "text"));
    if (t !== void 0 && t !== "") out.push(t);
  }
  return out;
}
function flexColumnBrowse(r, col) {
  return get(
    r,
    "flexColumns",
    col,
    "musicResponsiveListItemFlexColumnRenderer",
    "text",
    "runs",
    0,
    "navigationEndpoint"
  );
}
function responsiveItem(r) {
  const texts = flexTexts(r);
  const title = texts[0];
  if (title === void 0) return null;
  const thumbs = musicThumbs(r["thumbnail"]);
  const videoId = asString(get(r, "playlistItemData", "videoId")) ?? asString(
    get(
      r,
      "overlay",
      "musicItemThumbnailOverlayRenderer",
      "content",
      "musicPlayButtonRenderer",
      "playNavigationEndpoint",
      "watchEndpoint",
      "videoId"
    )
  ) ?? asString(get(flexColumnBrowse(r, 0), "watchEndpoint", "videoId"));
  if (videoId !== void 0) {
    const item2 = { "kind": "video", "id": videoId, "title": title };
    if (thumbs !== void 0) item2["thumbs"] = thumbs;
    if (texts[1] !== void 0) item2["subtitleLine1"] = texts[1];
    if (texts[2] !== void 0) item2["subtitleLine2"] = texts[2];
    const cols = r["flexColumns"];
    if (Array.isArray(cols)) {
      for (let col = 1; col < cols.length; col++) {
        if (setArtist(item2, get(cols[col], "musicResponsiveListItemFlexColumnRenderer", "text")))
          break;
      }
    }
    item2["musicVideo"] = true;
    return item2;
  }
  const nav = r["navigationEndpoint"] ?? flexColumnBrowse(r, 0);
  const browseId = asString(get(nav, "browseEndpoint", "browseId"));
  const pageType = pageTypeOf(nav);
  const target = browseTarget(browseId, pageType);
  if (target === void 0) return null;
  const item = { "kind": target.kind, "id": browseId ?? title, "title": title };
  item["url"] = target.url;
  if (target.kind === "channel" && browseId !== void 0) item["channelId"] = browseId;
  if (target.kind === "playlist" && isAlbumBrowse(browseId, pageType)) item["album"] = true;
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  if (texts[1] !== void 0) item["subtitleLine1"] = texts[1];
  if (texts[2] !== void 0) item["subtitleLine2"] = texts[2];
  return item;
}
function episodeItem(r) {
  const title = textOf(r["title"]);
  const videoId = asString(get(r, "onTap", "watchEndpoint", "videoId"));
  if (title === void 0 || videoId === void 0) return null;
  const item = { "kind": "video", "id": videoId, "title": title };
  const thumbs = musicThumbs(r["thumbnail"]);
  if (thumbs !== void 0) item["thumbs"] = thumbs;
  const sub = textOf(r["subtitle"]);
  if (sub !== void 0) item["subtitleLine1"] = sub;
  const progress = get(r, "playbackProgress", "musicPlaybackProgressRenderer");
  setDurationBadge(item, asString(get(progress, "durationText", "runs", 1, "text")));
  return item;
}
var TAB_BROWSE_IDS = {
  "FEmusic_home": true,
  "FEmusic_explore": true,
  "FEmusic_new_releases": true,
  "FEmusic_charts": true,
  "FEmusic_moods_and_genres": true
};
function navButtonItem(r) {
  const title = textOf(r["buttonText"]);
  const be = isObj(get(r, "clickCommand", "browseEndpoint")) ? get(r, "clickCommand", "browseEndpoint") : get(r, "navigationEndpoint", "browseEndpoint");
  const browseId = asString(get(be, "browseId"));
  if (title === void 0 || browseId === void 0) return null;
  if (TAB_BROWSE_IDS[browseId] === true) return null;
  const item = { "kind": "tag", "id": browseId, "title": title };
  item["url"] = musicBrowseUrl(browseId, asString(get(be, "params")));
  const color = get(r, "solid", "leftStripeColor");
  if (typeof color === "number") item["accent"] = (color >>> 0).toString(16).padStart(8, "0");
  return item;
}
function allTags(items) {
  if (items.length === 0) return false;
  for (const it of items) if (it["kind"] !== "tag") return false;
  return true;
}
function musicLeaf(key, value) {
  if (!isObj(value)) return null;
  if (key === "musicTwoRowItemRenderer") return twoRowItem(value);
  if (key === "musicResponsiveListItemRenderer") return responsiveItem(value);
  if (key === "musicMultiRowListItemRenderer") return episodeItem(value);
  if (key === "musicNavigationButtonRenderer") return navButtonItem(value);
  return null;
}
function collectMusicItems(node) {
  const items = [];
  walk(node, (key, value) => {
    const it = musicLeaf(key, value);
    if (it !== null) {
      items.push(it);
      return true;
    }
    return;
  });
  return items;
}
function shelfHeader2(titleNode, moreEndpoint, moreText) {
  const title = textOf(titleNode);
  if (title === void 0) return void 0;
  const header = { "title": title };
  const browseId = asString(get(moreEndpoint, "browseEndpoint", "browseId"));
  if (browseId !== void 0) {
    header["ctaDeeplink"] = musicBrowseUrl(browseId);
  } else if (get(moreEndpoint, "watchEndpoint") !== void 0 || get(moreEndpoint, "watchPlaylistEndpoint") !== void 0) {
    header["ctaAction"] = "playAll";
    const label = textOf(moreText);
    if (label !== void 0) header["ctaText"] = label;
  }
  return header;
}
function continuationOf(root) {
  let token;
  walk(root, (key, value) => {
    if (token !== void 0) return true;
    if (key === "continuationItemRenderer") {
      token = asString(get(value, "continuationEndpoint", "continuationCommand", "token"));
      return true;
    }
    if (key === "nextContinuationData") {
      token = asString(get(value, "continuation"));
      return true;
    }
    return;
  });
  return token;
}
var MUSIC_CHIP_PREFIX = "ymc1:";
function musicChipToken(params) {
  return MUSIC_CHIP_PREFIX + params;
}
function parseMusicChipToken(token) {
  return token.indexOf(MUSIC_CHIP_PREFIX) === 0 ? token.slice(MUSIC_CHIP_PREFIX.length) : null;
}
var MUSIC_LIBRARY_CHIP_PREFIX = "ymlc1:";
function musicLibraryChipToken(browseId) {
  return MUSIC_LIBRARY_CHIP_PREFIX + browseId;
}
function firstBrowseEndpoint(node) {
  let found;
  walk(node, (key, value) => {
    if (found !== void 0) return true;
    if (key === "browseEndpoint" && isObj(value)) {
      found = value;
      return true;
    }
    return;
  });
  return found;
}
function filterChip(c) {
  const title = textOf(c["text"]);
  if (title === void 0) return null;
  const chip = { "title": title };
  const query = asString(get(c, "navigationEndpoint", "searchEndpoint", "query"));
  if (query !== void 0) {
    chip["token"] = searchChipToken(
      asString(get(c, "navigationEndpoint", "searchEndpoint", "params")),
      query
    );
  } else {
    const be = firstBrowseEndpoint(c["navigationEndpoint"]);
    const params = asString(get(be, "params"));
    if (params !== void 0) {
      chip["token"] = musicChipToken(params);
    } else {
      const target = c["isSelected"] === true ? firstBrowseEndpoint(c["onDeselectedCommand"]) : be;
      const browseId = asString(get(target, "browseId"));
      if (browseId === void 0) return null;
      chip["token"] = musicLibraryChipToken(browseId);
    }
  }
  if (c["isSelected"] === true) chip["selected"] = true;
  return chip;
}
function sortOptions(s) {
  const current = textOf(s["title"]);
  const options = [];
  walk(s["menu"], (key, value) => {
    if (key !== "musicMultiSelectMenuItemRenderer" || !isObj(value)) return;
    const title = textOf(value["title"]);
    if (title === void 0) return true;
    let token;
    walk(value["selectedCommand"], (k, v) => {
      if (token !== void 0) return true;
      if (k === "reloadContinuationData") {
        token = asString(get(v, "continuation"));
        return true;
      }
      return;
    });
    if (token === void 0) return true;
    const option = { "title": title, "token": token };
    if (title === current) option["selected"] = true;
    options.push(option);
    return true;
  });
  return options;
}
function cardMixPlaylistId(buttons) {
  if (!Array.isArray(buttons)) return void 0;
  let fallback;
  for (const b of buttons) {
    const pid = asString(
      get(b, "buttonRenderer", "command", "watchPlaylistEndpoint", "playlistId")
    );
    if (pid === void 0) continue;
    if (pid.indexOf("RDEM") === 0) return pid;
    if (fallback === void 0 && pid.indexOf("RD") === 0) fallback = pid;
  }
  return fallback;
}
function collectMusicPage(root) {
  const sections = [];
  const chips = [];
  let sort = [];
  let loose = [];
  const flushLoose = (layout) => {
    if (loose.length > 0) {
      sections.push({ "layout": layout, "items": loose });
      loose = [];
    }
  };
  walk(root, (key, value) => {
    if (!isObj(value)) return;
    if (key === "chipCloudChipRenderer") {
      const chip = filterChip(value);
      if (chip !== null) chips.push(chip);
      return true;
    }
    if (key === "musicSortFilterButtonRenderer") {
      const options = sortOptions(value);
      if (options.length > 0) sort = options;
      return true;
    }
    if (key === "musicCarouselShelfRenderer" || key === "musicImmersiveCarouselShelfRenderer") {
      const headerRenderer = get(value, "header", "musicCarouselShelfBasicHeaderRenderer");
      const moreButton = get(headerRenderer, "moreContentButton", "buttonRenderer");
      const header = shelfHeader2(
        get(headerRenderer, "title"),
        get(moreButton, "navigationEndpoint"),
        get(moreButton, "text")
      );
      const items = collectMusicItems(value["contents"]);
      if (items.length > 0) {
        flushLoose("list");
        const tags = allTags(items);
        const section = { "layout": tags ? "tags" : "grid", "items": items };
        if (header !== void 0) section["header"] = header;
        if (items.length > MUSIC_SHELF_COLLAPSE) section["collapsible"] = true;
        sections.push(section);
      }
      return true;
    }
    if (key === "gridRenderer") {
      const items = collectMusicItems(value["items"]);
      if (items.length > 0 && allTags(items)) {
        flushLoose("list");
        const section = { "layout": "tags", "items": items };
        const header = shelfHeader2(get(value, "header", "gridHeaderRenderer", "title"), void 0);
        if (header !== void 0) section["header"] = header;
        sections.push(section);
        return true;
      }
      return;
    }
    if (key === "musicShelfRenderer") {
      const header = shelfHeader2(value["title"], get(value, "bottomEndpoint"));
      const items = collectMusicItems(value["contents"]);
      if (items.length > 0) {
        flushLoose("list");
        const section = { "layout": "list", "items": items };
        if (header !== void 0) section["header"] = header;
        const cont2 = asString(
          get(value, "continuations", 0, "nextContinuationData", "continuation")
        );
        if (cont2 !== void 0) section["continuation"] = cont2;
        sections.push(section);
      }
      return true;
    }
    if (key === "musicCardShelfRenderer") {
      const title = textOf(value["title"]);
      if (title !== void 0) {
        const tap = value["title"];
        const videoId = asString(get(tap, "runs", 0, "navigationEndpoint", "watchEndpoint", "videoId")) ?? asString(get(value, "onTap", "watchEndpoint", "videoId"));
        const thumbs = musicThumbs(value["thumbnail"]);
        const sub = textOf(value["subtitle"]);
        const items = [];
        if (videoId !== void 0) {
          const item = {
            "kind": "video",
            "id": videoId,
            "title": title,
            "musicVideo": true
          };
          if (thumbs !== void 0) item["thumbs"] = thumbs;
          if (sub !== void 0) item["subtitleLine1"] = sub;
          setArtist(item, value["subtitle"]);
          items.push(item);
        } else {
          const nav = get(tap, "runs", 0, "navigationEndpoint") ?? value["onTap"];
          const browseId = asString(get(nav, "browseEndpoint", "browseId"));
          const pageType = pageTypeOf(nav);
          const target = browseTarget(browseId, pageType);
          if (target !== void 0) {
            const item = {
              "kind": target.kind,
              "id": browseId ?? title,
              "title": title,
              "url": target.url
            };
            if (target.kind === "channel" && browseId !== void 0) item["channelId"] = browseId;
            if (target.kind === "playlist" && isAlbumBrowse(browseId, pageType))
              item["album"] = true;
            if (thumbs !== void 0) item["thumbs"] = thumbs;
            if (sub !== void 0) item["subtitleLine1"] = sub;
            items.push(item);
            const mixId = target.kind === "channel" ? cardMixPlaylistId(value["buttons"]) : void 0;
            if (mixId !== void 0) {
              const mix = {
                "kind": "playlist",
                "id": mixId,
                "title": "Mix - " + title
              };
              mix["url"] = playlistUrl(mixId);
              if (thumbs !== void 0) mix["thumbs"] = thumbs;
              items.push(mix);
            }
          }
        }
        if (items.length > 0) {
          flushLoose("list");
          sections.push({ "layout": "list", "items": items });
        }
      }
      return true;
    }
    const it = musicLeaf(key, value);
    if (it !== null) {
      loose.push(it);
      return true;
    }
    return;
  });
  flushLoose("list");
  const page = { "sections": sections };
  const cont = continuationOf(root);
  if (cont !== void 0) page["continuation"] = cont;
  if (chips.length > 0) page["chips"] = chips;
  if (sort.length > 0) page["sort"] = sort;
  return page;
}

// server/yt/watchParse.ts
function continuationToken(item) {
  return asString(get(item, "continuationEndpoint", "continuationCommand", "token")) ?? asString(get(item, "button", "buttonRenderer", "command", "continuationCommand", "token"));
}
function factoidOf(node, publishDate) {
  const upload = get(node, "uploadTimeFactoidRenderer", "factoid", "factoidRenderer");
  const f = upload ?? get(node, "factoidRenderer") ?? get(node, "viewCountFactoidRenderer", "factoid", "factoidRenderer");
  const value = textOf(get(f, "value"));
  const label = textOf(get(f, "label"));
  if (value === void 0 || label === void 0) return void 0;
  if (upload !== void 0 && publishDate !== void 0) {
    return {
      "value": publishDate,
      "label": asString(get(upload, "accessibilityText")) ?? value + " " + label
    };
  }
  return { "value": value, "label": label };
}
function setOwner(out, owner) {
  if (!isObj(owner)) return;
  const name = textOf(owner["title"]) ?? textOf(owner["attributedTitle"]);
  if (name !== void 0) out["channelTitle"] = name;
  const id = asString(get(owner, "navigationEndpoint", "browseEndpoint", "browseId"));
  if (id !== void 0) out["channelUrl"] = channelUrl(id);
  const thumbs = thumbsOf(owner["thumbnail"]);
  if (thumbs !== void 0) out["channelThumbs"] = thumbs;
  const subscribers = textOf(owner["subscriberCountText"]);
  if (subscribers !== void 0) out["subscribers"] = subscribers;
}
function setHeaderChannel(out, header) {
  if (out["channelTitle"] === void 0) {
    const name = textOf(header["channel"]);
    if (name !== void 0) out["channelTitle"] = name;
  }
  if (out["channelUrl"] === void 0) {
    const id = asString(get(header, "channelNavigationEndpoint", "browseEndpoint", "browseId"));
    if (id !== void 0) out["channelUrl"] = channelUrl(id);
  }
  if (out["channelThumbs"] === void 0) {
    const thumbs = thumbsOf(header["channelThumbnail"]);
    if (thumbs !== void 0) out["channelThumbs"] = thumbs;
  }
}
var RATE_PARAMS = {
  "LIKE": "likeParams",
  "DISLIKE": "dislikeParams",
  "INDIFFERENT": "removeLikeParams"
};
function collectRateTokens(toggle, tokens) {
  walk(toggle, (key, value) => {
    if (key === "modalEndpoint") return true;
    if (key !== "likeEndpoint") return;
    const status = asString(get(value, "status"));
    const field = status !== void 0 ? RATE_PARAMS[status] : void 0;
    const params = field !== void 0 ? asString(get(value, field)) : void 0;
    if (status !== void 0 && params !== void 0 && tokens[status] === void 0) {
      tokens[status] = params;
    }
    return true;
  });
}
function setRating(out, vm) {
  const like = get(vm, "likeButtonViewModel", "likeButtonViewModel");
  const status = asString(get(like, "likeStatusEntity", "likeStatus"));
  if (status !== void 0) out["likeStatus"] = status;
  const toggle = get(like, "toggleButtonViewModel", "toggleButtonViewModel");
  const count = asString(get(toggle, "defaultButtonViewModel", "buttonViewModel", "title"));
  if (count !== void 0 && count !== "") out["likeCount"] = count;
  const liked = asString(get(toggle, "toggledButtonViewModel", "buttonViewModel", "title"));
  if (liked !== void 0 && liked !== "") out["likeCountLiked"] = liked;
  const tokens = {};
  collectRateTokens(toggle, tokens);
  collectRateTokens(
    get(vm, "dislikeButtonViewModel", "dislikeButtonViewModel", "toggleButtonViewModel"),
    tokens
  );
  if (tokens["LIKE"] !== void 0) out["rateTokens"] = tokens;
}
function videoDetailsOf(root) {
  const out = {};
  walk(root, (key, value) => {
    if (!isObj(value)) return;
    if (key === "videoPrimaryInfoRenderer") {
      const title = textOf(value["title"]);
      if (title !== void 0) out["title"] = title;
      return;
    }
    if (key === "segmentedLikeDislikeButtonViewModel") {
      setRating(out, value);
      return true;
    }
    if (key === "videoDescriptionHeaderRenderer") {
      setHeaderChannel(out, value);
      const publishDate = textOf(value["publishDate"]);
      const facts = value["factoid"];
      if (Array.isArray(facts)) {
        const list = [];
        for (const f of facts) {
          const factoid = factoidOf(f, publishDate);
          if (factoid !== void 0) list.push(factoid);
        }
        if (list.length > 0) out["factoids"] = list;
      }
      if (out["factoids"] === void 0) {
        const lines = [];
        for (const line of [textOf(value["views"]), publishDate]) {
          if (line !== void 0) lines.push({ "value": line, "label": "" });
        }
        if (lines.length > 0) out["factoids"] = lines;
      }
      return true;
    }
    if (key === "expandableVideoDescriptionBodyRenderer") {
      const body = textOf(value["attributedDescriptionBodyText"]);
      if (body !== void 0) out["description"] = body;
      return true;
    }
    if (key === "videoSecondaryInfoRenderer") {
      setOwner(out, get(value, "owner", "videoOwnerRenderer"));
      if (out["description"] === void 0) {
        const body = textOf(value["attributedDescription"]);
        if (body !== void 0) out["description"] = body;
      }
      return true;
    }
    if (key === "itemSectionRenderer" && value["sectionIdentifier"] === "comment-item-section") {
      const contents = value["contents"];
      if (Array.isArray(contents)) {
        for (const c of contents) {
          const token = continuationToken(get(c, "continuationItemRenderer"));
          if (token !== void 0) out["commentsContinuation"] = token;
        }
      }
      return true;
    }
    if (key === "engagementPanelSectionListRenderer" && value["panelIdentifier"] === "engagement-panel-comments-section") {
      const count = textOf(
        get(value, "header", "engagementPanelTitleHeaderRenderer", "contextualInfo")
      );
      if (count !== void 0) out["commentsCount"] = count;
      return true;
    }
    return;
  });
  return out;
}
function entitiesOf(root) {
  const out = {};
  const mutations = get(root, "frameworkUpdates", "entityBatchUpdate", "mutations");
  if (!Array.isArray(mutations)) return out;
  for (const m of mutations) {
    const key = asString(get(m, "entityKey"));
    const payload = get(m, "payload");
    if (key !== void 0 && isObj(payload)) out[key] = payload;
  }
  return out;
}
function commentAction(command) {
  return asString(get(command, "innertubeCommand", "performCommentActionEndpoint", "action"));
}
function menuItem(menu, icon) {
  const items = get(menu, "innertubeCommand", "menuEndpoint", "menu", "menuRenderer", "items");
  if (!Array.isArray(items)) return void 0;
  for (const item of items) {
    const renderer = get(item, "menuServiceItemRenderer") ?? get(item, "menuNavigationItemRenderer");
    if (asString(get(renderer, "icon", "iconType")) === icon) return renderer;
  }
  return void 0;
}
function nested(node, key) {
  let found;
  walk(node, (k, v) => {
    if (found !== void 0) return true;
    if (k !== key) return;
    found = v;
    return true;
  });
  return found;
}
var EDIT_COMMENT = "c:";
var EDIT_REPLY = "r:";
function editToken(menu) {
  const item = menuItem(menu, "EDIT");
  const comment = asString(get(nested(item, "updateCommentEndpoint"), "updateCommentParams"));
  if (comment !== void 0) return EDIT_COMMENT + comment;
  const reply = asString(get(nested(item, "updateCommentReplyEndpoint"), "updateReplyParams"));
  return reply !== void 0 ? EDIT_REPLY + reply : void 0;
}
function commentOf(vm, entities) {
  const commentKey = asString(get(vm, "commentKey"));
  const entity = commentKey !== void 0 ? entities[commentKey] : void 0;
  const payload = get(entity, "commentEntityPayload");
  const id = asString(get(payload, "properties", "commentId")) ?? asString(get(vm, "commentId"));
  const text = asString(get(payload, "properties", "content", "content"));
  if (id === void 0 || text === void 0) return void 0;
  const comment = { "id": id, "text": text };
  const author = get(payload, "author");
  const name = asString(get(author, "displayName"));
  if (name !== void 0) comment["author"] = name;
  const avatar = asString(get(author, "avatarThumbnailUrl"));
  if (avatar !== void 0) comment["authorThumbs"] = [{ "url": absImageUrl(avatar) }];
  const authorId = asString(get(author, "channelId"));
  if (authorId !== void 0) comment["authorChannelUrl"] = channelUrl(authorId);
  if (get(author, "isCreator") === true) comment["byCreator"] = true;
  if (get(author, "isVerified") === true) comment["verified"] = true;
  const published = asString(get(payload, "properties", "publishedTime"));
  if (published !== void 0) comment["published"] = published;
  const likes = asString(get(payload, "toolbar", "likeCountNotliked"));
  if (likes !== void 0 && likes.trim() !== "" && likes !== "0") comment["likes"] = likes;
  const replies = asString(get(payload, "toolbar", "replyCount"));
  if (replies !== void 0 && replies !== "" && replies !== "0") comment["replyCount"] = replies;
  const pinned = textOf(get(vm, "pinnedText"));
  if (pinned !== void 0 && pinned !== "") comment["pinned"] = pinned;
  const likesLiked = asString(get(payload, "toolbar", "likeCountLiked"));
  if (likesLiked !== void 0 && likesLiked.trim() !== "" && likesLiked !== "0") {
    comment["likesLiked"] = likesLiked;
  }
  const stateKey = asString(get(vm, "toolbarStateKey"));
  const state = stateKey !== void 0 ? entities[stateKey] : void 0;
  const heart = asString(get(state, "engagementToolbarStateEntityPayload", "heartState"));
  if (heart === "TOOLBAR_HEART_STATE_HEARTED") comment["hearted"] = true;
  const likeState = asString(get(state, "engagementToolbarStateEntityPayload", "likeState"));
  if (likeState === "TOOLBAR_LIKE_STATE_LIKED") comment["liked"] = true;
  if (likeState === "TOOLBAR_LIKE_STATE_DISLIKED") comment["disliked"] = true;
  const surfaceKey = asString(get(vm, "toolbarSurfaceKey"));
  const surface = get(
    surfaceKey !== void 0 ? entities[surfaceKey] : void 0,
    "engagementToolbarSurfaceEntityPayload"
  );
  const like = commentAction(get(surface, "likeCommand"));
  const unlike = commentAction(get(surface, "unlikeCommand"));
  if (like !== void 0 && unlike !== void 0) {
    comment["likeToken"] = like;
    comment["unlikeToken"] = unlike;
  }
  const dislike = commentAction(get(surface, "dislikeCommand"));
  const undislike = commentAction(get(surface, "undislikeCommand"));
  if (dislike !== void 0 && undislike !== void 0) {
    comment["dislikeToken"] = dislike;
    comment["undislikeToken"] = undislike;
  }
  const menu = get(surface, "menuCommand");
  const remove = asString(
    get(nested(menuItem(menu, "DELETE"), "performCommentActionEndpoint"), "action")
  );
  if (remove !== void 0) comment["deleteToken"] = remove;
  const editing = editToken(menu);
  if (editing !== void 0) comment["editToken"] = editing;
  const reply = get(
    surface,
    "replyCommand",
    "innertubeCommand",
    "createCommentReplyDialogEndpoint",
    "dialog",
    "commentReplyDialogRenderer"
  );
  const replyToken = asString(
    get(
      reply,
      "replyButton",
      "buttonRenderer",
      "serviceEndpoint",
      "createCommentReplyEndpoint",
      "createReplyParams"
    )
  );
  if (replyToken !== void 0) {
    comment["replyToken"] = replyToken;
    const placeholder = textOf(get(reply, "placeholderText"));
    if (placeholder !== void 0) comment["replyPlaceholder"] = placeholder;
  }
  return comment;
}
function commentPageOf(root) {
  const entities = entitiesOf(root);
  const page = { "comments": [] };
  walk(root, (key, value) => {
    if (!isObj(value)) return;
    if (key === "frameworkUpdates") return true;
    if (key === "commentsHeaderRenderer") {
      const count = textOf(value["countText"]);
      if (count !== void 0) page["countText"] = count;
      const items = get(value, "sortMenu", "sortFilterSubMenuRenderer", "subMenuItems");
      if (Array.isArray(items)) {
        const sort = [];
        for (const it of items) {
          const title = asString(get(it, "title"));
          if (title === void 0) continue;
          const chip = { "title": title };
          const token = asString(get(it, "serviceEndpoint", "continuationCommand", "token"));
          if (token !== void 0) chip["token"] = token;
          if (get(it, "selected") === true) chip["selected"] = true;
          sort.push(chip);
        }
        if (sort.length > 0) page["sort"] = sort;
      }
      const box = get(value, "createRenderer", "commentSimpleboxRenderer");
      const placeholder = textOf(get(box, "placeholderText"));
      if (placeholder !== void 0) page["composerPlaceholder"] = placeholder;
      const create = asString(
        get(
          box,
          "submitButton",
          "buttonRenderer",
          "serviceEndpoint",
          "createCommentEndpoint",
          "createCommentParams"
        )
      );
      if (create !== void 0) page["createToken"] = create;
      return true;
    }
    if (key === "commentThreadRenderer") {
      const comment = commentOf(get(value, "commentViewModel", "commentViewModel"), entities);
      if (comment !== void 0) {
        const more = get(value, "replies", "commentRepliesRenderer", "contents");
        if (Array.isArray(more)) {
          for (const c of more) {
            const token = continuationToken(get(c, "continuationItemRenderer"));
            if (token !== void 0) comment["repliesContinuation"] = token;
          }
        }
        page["comments"].push(comment);
      }
      return true;
    }
    if (key === "commentViewModel") {
      const comment = commentOf(value, entities);
      if (comment !== void 0) page["comments"].push(comment);
      return true;
    }
    if (key === "continuationItemRenderer") {
      const token = continuationToken(value);
      if (token !== void 0) page["continuation"] = token;
      return true;
    }
    return;
  });
  return page;
}

// server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production" || fs.existsSync(path.join(__dirname, "dist", "index.html")) && process.argv[1]?.endsWith("server.js");
var MUSIC_CHANNEL_ID = "UC-9-kyTW8ZkZNDHQJ6FgpwQ";
var FEED_TTL_MS = 10 * 60 * 1e3;
var SEARCH_TTL_MS = 2 * 60 * 1e3;
function readLocale(req) {
  const rawHl = typeof req.query.hl === "string" ? req.query.hl.trim() : "vi";
  const rawGl = typeof req.query.gl === "string" ? req.query.gl.trim().toUpperCase() : "VN";
  const hl = /^[a-z]{2}(-[A-Z]{2})?$/.test(rawHl) ? rawHl : "vi";
  const gl = /^[A-Z]{2}$/.test(rawGl) ? rawGl : "VN";
  return { hl, gl };
}
function readUserCookie(req) {
  const raw = req.header("x-ym-cookie");
  if (!raw) return void 0;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function sendError(res, err, status = 502) {
  const message = err instanceof Error ? err.message : "Upstream request failed";
  console.error("[api error]", message);
  res.status(status).json({ error: message });
}
function parseQueryParams(rawUrl) {
  const out = {};
  const q = rawUrl.indexOf("?");
  if (q < 0) return out;
  for (const pair of rawUrl.slice(q + 1).split("&")) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    out[decodeURIComponent(pair.slice(0, eq))] = decodeURIComponent(pair.slice(eq + 1));
  }
  return out;
}
var app = express();
app.use(express.json());
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.post("/api/yt/account", async (req, res) => {
  try {
    const rawCookie = typeof req.body?.cookie === "string" ? req.body.cookie : readUserCookie(req) ?? "";
    const parsed = parseCookieInput(rawCookie);
    if (!parsed.header || parsed.count === 0) {
      res.status(400).json({ error: "Kh\xF4ng t\xECm th\u1EA5y c\u1EB7p cookie h\u1EE3p l\u1EC7 trong n\u1ED9i dung \u0111\xE3 d\xE1n." });
      return;
    }
    const locale = readLocale(req);
    const root = await innertubeJson("account/account_menu", {}, locale, parsed.header);
    let name;
    let handle;
    let avatar;
    walk(root, (key, value) => {
      if (key === "activeAccountHeaderRenderer" && isObj(value)) {
        name = textOf(get(value, "accountName"));
        handle = textOf(get(value, "channelHandle")) ?? textOf(get(value, "email"));
        const thumbs = get(value, "accountPhoto", "thumbnails");
        if (Array.isArray(thumbs) && thumbs.length > 0 && isObj(thumbs[thumbs.length - 1])) {
          avatar = asString(thumbs[thumbs.length - 1].url);
        }
        return true;
      }
      return void 0;
    });
    res.json({
      signedIn: Boolean(name || parsed.sapisid),
      name,
      handle,
      avatar,
      cookieCount: parsed.count,
      hasAuthToken: Boolean(parsed.sapisid),
      normalizedCookie: parsed.header
    });
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/trending", async (req, res) => {
  try {
    const locale = readLocale(req);
    const refresh = req.query.refresh === "1";
    const key = `yt:trending:${locale.hl}:${locale.gl}`;
    const page = await cached(key, FEED_TTL_MS, refresh, async () => {
      const root = await innertubeJson("browse", { browseId: MUSIC_CHANNEL_ID }, locale);
      const parsed = collectPage(root);
      const sections = parsed.sections.filter((s) => s.items.length > 0);
      return { ...parsed, sections };
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/home", async (req, res) => {
  try {
    const locale = readLocale(req);
    const cookie = readUserCookie(req);
    const refresh = req.query.refresh === "1" || Boolean(cookie);
    const key = `yt:home:${locale.hl}:${locale.gl}`;
    const loader = async () => {
      const [musicChannelRes, ytMusicHomeRes] = await Promise.allSettled([
        innertubeJson("browse", { browseId: MUSIC_CHANNEL_ID }, locale, cookie),
        musicJson("browse", { browseId: "FEmusic_home" }, locale, cookie)
      ]);
      const sections = [];
      if (ytMusicHomeRes.status === "fulfilled") {
        const mp = collectMusicPage(ytMusicHomeRes.value);
        sections.push(...mp.sections.filter((s) => s.items.length > 0));
      }
      if (musicChannelRes.status === "fulfilled") {
        const cp = collectPage(musicChannelRes.value);
        sections.push(...cp.sections.filter((s) => s.items.length > 0));
      }
      if (sections.length === 0) {
        throw new Error("Could not load home feed from YouTube");
      }
      return { sections };
    };
    const page = cookie ? await loader() : await cached(key, FEED_TTL_MS, refresh, loader);
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/search", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const params = typeof req.query.params === "string" ? req.query.params.trim() : "";
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const fields = {};
    if (continuation) {
      const chip = parseSearchChipToken(continuation);
      if (chip) {
        fields.query = chip.query;
        if (chip.params) fields.params = chip.params;
      } else {
        fields.continuation = continuation;
      }
    } else if (q) {
      fields.query = q;
      if (params) fields.params = params;
    } else {
      res.status(400).json({ error: "Missing query parameter 'q' or 'continuation'" });
      return;
    }
    const cacheKey = `yt:search:${locale.hl}:${locale.gl}:${JSON.stringify(fields)}`;
    const page = await cached(cacheKey, SEARCH_TTL_MS, false, async () => {
      const root = await innertubeJson("search", fields, locale);
      return collectPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/suggest", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const url = `https://suggestqueries-clients6.youtube.com/complete/search?ds=yt&hl=${encodeURIComponent(locale.hl)}&gl=${encodeURIComponent(locale.gl)}&client=youtube&gs_ri=youtube&ie=utf-8&oe=utf-8&q=${encodeURIComponent(q)}&cp=${q.length}`;
    const r = await fetch(url);
    if (!r.ok) {
      res.json({ suggestions: [] });
      return;
    }
    const text = await r.text();
    let payload = text;
    const open = text.indexOf("(");
    const bracket = text.indexOf("[");
    if (open !== -1 && (bracket === -1 || open < bracket)) {
      const close = text.lastIndexOf(")");
      if (close > open && text.slice(close + 1).trim() === "") {
        payload = text.slice(open + 1, close);
      }
    }
    const arr = JSON.parse(payload);
    const suggestions = [];
    const list = arr[1];
    if (Array.isArray(list)) {
      for (const e of list) {
        if (typeof e === "string") suggestions.push(e);
        else if (Array.isArray(e) && typeof e[0] === "string") suggestions.push(e[0]);
      }
    }
    res.json({ suggestions: suggestions.slice(0, 10) });
  } catch {
    res.json({ suggestions: [] });
  }
});
app.get("/api/yt/playlist", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const idParam = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const seedParam = typeof req.query.v === "string" ? req.query.v.trim() : "";
    if (continuation) {
      const mix = parseMixToken(continuation);
      if (mix) {
        const root2 = await innertubeJson(
          "next",
          { videoId: mix.videoId, playlistId: mix.playlistId, playlistIndex: mix.index },
          locale
        );
        const windowPage = collectPage(root2);
        const firstSection = windowPage.sections[0];
        const items = windowPage.pageHeader && firstSection ? firstSection.items : [];
        let at = -1;
        for (let i = 0; i < items.length; i++) {
          if (items[i]?.id === mix.videoId) at = i;
        }
        const fresh = items.slice(at + 1);
        const page = { sections: [{ layout: "list", items: fresh }] };
        const last = fresh[fresh.length - 1];
        if (last) {
          page.continuation = mixToken(mix.index + fresh.length, mix.playlistId, last.id);
        }
        res.json(page);
        return;
      }
      const filterParams = parseBrowseParamsToken(continuation);
      if (!filterParams) {
        const root2 = await innertubeJson("browse", { continuation }, locale);
        res.json(collectPage(root2));
        return;
      }
    }
    let listId = idParam;
    let seed = seedParam;
    if (rawUrl) {
      const q = parseQueryParams(rawUrl);
      if (q.list) listId = q.list;
      else if (q.id) listId = q.id.startsWith("VL") ? q.id.slice(2) : q.id;
      if (q.v) seed = q.v;
    }
    if (!listId) {
      res.status(400).json({ error: "Missing playlist id" });
      return;
    }
    if (listId.startsWith("RD")) {
      const nextFields = { playlistId: listId, playlistIndex: 0 };
      if (seed) nextFields.videoId = seed;
      const root2 = await innertubeJson("next", nextFields, locale);
      res.json(collectPage(root2));
      return;
    }
    const browseId = listId.startsWith("VL") ? listId : `VL${listId}`;
    const fields = { browseId };
    if (continuation) {
      const filterParams = parseBrowseParamsToken(continuation);
      if (filterParams) fields.params = filterParams;
    }
    const root = await innertubeJson("browse", fields, locale);
    res.json(collectPage(root));
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/channel", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const idParam = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const paramsParam = typeof req.query.params === "string" ? req.query.params.trim() : "";
    if (continuation) {
      const root2 = await innertubeJson("browse", { continuation }, locale);
      res.json(collectPage(root2));
      return;
    }
    let browseId = idParam;
    let params = paramsParam;
    if (rawUrl) {
      const [pathPart] = rawUrl.split("?");
      const match = /^\/channel\/([^/]+)/.exec(pathPart);
      if (match) browseId = decodeURIComponent(match[1]);
      const q = parseQueryParams(rawUrl);
      if (q.params) params = q.params;
    }
    if (!browseId) {
      res.status(400).json({ error: "Missing channel id" });
      return;
    }
    const fields = { browseId };
    if (params) fields.params = params;
    const root = await innertubeJson("browse", fields, locale);
    res.json(collectPage(root));
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/watch", async (req, res) => {
  try {
    const locale = readLocale(req);
    const videoId = typeof req.query.v === "string" ? req.query.v.trim() : "";
    const playlistId = typeof req.query.list === "string" ? req.query.list.trim() : "";
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      res.status(400).json({ error: "Invalid video id" });
      return;
    }
    const cacheKey = `yt:watch:${locale.hl}:${locale.gl}:${videoId}:${playlistId}`;
    const data = await cached(cacheKey, SEARCH_TTL_MS, false, async () => {
      const fields = { videoId };
      if (playlistId) {
        fields.playlistId = playlistId;
      } else {
        fields.playlistId = `RD${videoId}`;
      }
      const root = await innertubeJson("next", fields, locale);
      const details = videoDetailsOf(root);
      const page = collectPage(root);
      const queueItems = [];
      const seen = /* @__PURE__ */ new Set([videoId]);
      for (const sec of page.sections) {
        for (const item of sec.items) {
          if (item.kind === "video" && !seen.has(item.id)) {
            seen.add(item.id);
            queueItems.push(item);
          }
        }
      }
      return { details, queue: queueItems.slice(0, 30) };
    });
    res.json(data);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/yt/comments", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    if (!continuation) {
      res.status(400).json({ error: "Missing continuation token" });
      return;
    }
    const cacheKey = `yt:comments:${locale.hl}:${locale.gl}:${continuation.slice(0, 64)}`;
    const page = await cached(cacheKey, SEARCH_TTL_MS, false, async () => {
      const root = await innertubeJson("next", { continuation }, locale);
      return commentPageOf(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/home", async (req, res) => {
  try {
    const locale = readLocale(req);
    const cookie = readUserCookie(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const refresh = req.query.refresh === "1";
    const fields = {};
    if (continuation) {
      const chipParams = parseMusicChipToken(continuation);
      if (chipParams) {
        fields.browseId = "FEmusic_home";
        fields.params = chipParams;
      } else {
        fields.continuation = continuation;
      }
    } else {
      fields.browseId = "FEmusic_home";
    }
    const cacheKey = `ytm:home:${locale.hl}:${locale.gl}:${JSON.stringify(fields)}`;
    const loader = async () => {
      const root = await musicJson("browse", fields, locale, cookie);
      return collectMusicPage(root);
    };
    const page = cookie ? await loader() : await cached(cacheKey, FEED_TTL_MS, refresh, loader);
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/explore", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const refresh = req.query.refresh === "1";
    const fields = continuation ? { continuation } : { browseId: "FEmusic_explore" };
    const cacheKey = `ytm:explore:${locale.hl}:${locale.gl}:${JSON.stringify(fields)}`;
    const page = await cached(cacheKey, FEED_TTL_MS, refresh, async () => {
      const root = await musicJson("browse", fields, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/charts", async (req, res) => {
  try {
    const locale = readLocale(req);
    const refresh = req.query.refresh === "1";
    const cacheKey = `ytm:charts:${locale.hl}:${locale.gl}`;
    const page = await cached(cacheKey, FEED_TTL_MS, refresh, async () => {
      const root = await musicJson("browse", { browseId: "FEmusic_charts" }, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/new-releases", async (req, res) => {
  try {
    const locale = readLocale(req);
    const refresh = req.query.refresh === "1";
    const cacheKey = `ytm:new:${locale.hl}:${locale.gl}`;
    const page = await cached(cacheKey, FEED_TTL_MS, refresh, async () => {
      const root = await musicJson("browse", { browseId: "FEmusic_new_releases" }, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/browse", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const idParam = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const paramsParam = typeof req.query.params === "string" ? req.query.params.trim() : "";
    const fields = {};
    if (continuation) {
      fields.continuation = continuation;
    } else {
      let id = idParam;
      let params = paramsParam;
      if (rawUrl) {
        const q = parseQueryParams(rawUrl);
        if (q.id) id = q.id;
        if (q.params) params = q.params;
      }
      if (!id) {
        res.status(400).json({ error: "Missing browse id" });
        return;
      }
      const maybeShow = showPlaylistId(id);
      fields.browseId = maybeShow ? `VL${maybeShow}` : id;
      if (params) fields.params = params;
    }
    const cacheKey = `ytm:browse:${locale.hl}:${locale.gl}:${JSON.stringify(fields)}`;
    const page = await cached(cacheKey, SEARCH_TTL_MS, false, async () => {
      const root = await musicJson("browse", fields, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/search", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const params = typeof req.query.params === "string" ? req.query.params.trim() : "";
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const fields = {};
    if (continuation) {
      const chip = parseSearchChipToken(continuation);
      if (chip) {
        fields.query = chip.query;
        if (chip.params) fields.params = chip.params;
      } else {
        fields.continuation = continuation;
      }
    } else if (q) {
      fields.query = q;
      if (params) fields.params = params;
    } else {
      res.status(400).json({ error: "Missing query parameter 'q' or 'continuation'" });
      return;
    }
    const cacheKey = `ytm:search:${locale.hl}:${locale.gl}:${JSON.stringify(fields)}`;
    const page = await cached(cacheKey, SEARCH_TTL_MS, false, async () => {
      const root = await musicJson("search", fields, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});
app.get("/api/ytmusic/suggest", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const root = await musicJson("music/get_search_suggestions", { input: q }, locale);
    const suggestions = [];
    const seen = /* @__PURE__ */ new Set();
    walk(root, (key, value) => {
      if (key !== "searchSuggestionRenderer" || !isObj(value)) return;
      const text = textOf(get(value, "suggestion")) ?? asString(get(value, "navigationEndpoint", "searchEndpoint", "query"));
      if (text && !seen.has(text)) {
        seen.add(text);
        suggestions.push(text);
      }
      return true;
    });
    res.json({ suggestions: suggestions.slice(0, 10) });
  } catch {
    res.json({ suggestions: [] });
  }
});
app.get("/api/sponsorblock/:videoId", async (req, res) => {
  try {
    const videoId = req.params.videoId;
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      res.json({ segments: [] });
      return;
    }
    const rawCats = typeof req.query.categories === "string" ? req.query.categories : "sponsor,intro,outro,selfpromo,music_offtopic";
    const cats = rawCats.split(",").map((c) => c.trim()).filter((c) => /^[a-z_]+$/.test(c));
    const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(JSON.stringify(cats))}`;
    const cacheKey = `sb:${videoId}:${cats.join(",")}`;
    const segments = await cached(cacheKey, 30 * 60 * 1e3, false, async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5e3);
      try {
        const r = await fetch(url, { signal: controller.signal });
        if (!r.ok) return [];
        const list = await r.json();
        return list.filter((item) => Array.isArray(item.segment) && item.segment.length === 2).map((item) => ({
          startTime: item.segment[0],
          endTime: item.segment[1],
          category: item.category ?? "sponsor",
          videoDuration: item.videoDuration ?? 0
        }));
      } catch {
        return [];
      } finally {
        clearTimeout(timeout);
      }
    });
    res.json({ segments });
  } catch {
    res.json({ segments: [] });
  }
});
async function startServer() {
  if (IS_PROD) {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`YMusic Web running on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
