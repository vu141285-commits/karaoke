import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { cached, innertubeJson, musicJson, parseCookieInput, type Locale } from "./server/yt/client.ts";
import {
  collectPage,
  parseBrowseParamsToken,
  parseMixToken,
  parseSearchChipToken,
  mixToken,
} from "./server/yt/parse.ts";
import { collectMusicPage, parseMusicChipToken, showPlaylistId } from "./server/yt/musicParse.ts";
import { commentPageOf, videoDetailsOf } from "./server/yt/watchParse.ts";
import { asString, get, isObj, textOf, walk } from "./server/yt/scan.ts";
import type { WireFeedPage } from "./server/yt/wire.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production" || fs.existsSync(path.join(__dirname, "dist", "index.html")) && process.argv[1]?.endsWith("server.js");

const MUSIC_CHANNEL_ID = "UC-9-kyTW8ZkZNDHQJ6FgpwQ";
const FEED_TTL_MS = 10 * 60 * 1000;
const SEARCH_TTL_MS = 2 * 60 * 1000;

function readLocale(req: express.Request): Locale {
  const rawHl = typeof req.query.hl === "string" ? req.query.hl.trim() : "vi";
  const rawGl = typeof req.query.gl === "string" ? req.query.gl.trim().toUpperCase() : "VN";
  const hl = /^[a-z]{2}(-[A-Z]{2})?$/.test(rawHl) ? rawHl : "vi";
  const gl = /^[A-Z]{2}$/.test(rawGl) ? rawGl : "VN";
  return { hl, gl };
}

function readUserCookie(req: express.Request): string | undefined {
  const raw = req.header("x-ym-cookie");
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sendError(res: express.Response, err: unknown, status = 502) {
  const message = err instanceof Error ? err.message : "Upstream request failed";
  console.error("[api error]", message);
  res.status(status).json({ error: message });
}

function parseQueryParams(rawUrl: string): Record<string, string> {
  const out: Record<string, string> = {};
  const q = rawUrl.indexOf("?");
  if (q < 0) return out;
  for (const pair of rawUrl.slice(q + 1).split("&")) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    out[decodeURIComponent(pair.slice(0, eq))] = decodeURIComponent(pair.slice(eq + 1));
  }
  return out;
}

const app = express();
app.use(express.json());

// Basic security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Verify pasted browser cookie / cURL snippet against YouTube account_menu
app.post("/api/yt/account", async (req, res) => {
  try {
    const rawCookie = typeof req.body?.cookie === "string" ? req.body.cookie : readUserCookie(req) ?? "";
    const parsed = parseCookieInput(rawCookie);
    if (!parsed.header || parsed.count === 0) {
      res.status(400).json({ error: "Không tìm thấy cặp cookie hợp lệ trong nội dung đã dán." });
      return;
    }
    const locale = readLocale(req);
    const root = await innertubeJson("account/account_menu", {}, locale, parsed.header);
    let name: string | undefined;
    let handle: string | undefined;
    let avatar: string | undefined;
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
      return undefined;
    });
    res.json({
      signedIn: Boolean(name || parsed.sapisid),
      name,
      handle,
      avatar,
      cookieCount: parsed.count,
      hasAuthToken: Boolean(parsed.sapisid),
      normalizedCookie: parsed.header,
    });
  } catch (err) {
    sendError(res, err);
  }
});

// 1. Discover -> Trending Music (youtube.com/music channel UC-9-kyTW8ZkZNDHQJ6FgpwQ)
app.get("/api/yt/trending", async (req, res) => {
  try {
    const locale = readLocale(req);
    const refresh = req.query.refresh === "1";
    const key = `yt:trending:${locale.hl}:${locale.gl}`;
    const page = await cached<WireFeedPage>(key, FEED_TTL_MS, refresh, async () => {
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

// 2. Discover -> Home (curated regional music/video home feed via search/browse)
app.get("/api/yt/home", async (req, res) => {
  try {
    const locale = readLocale(req);
    const cookie = readUserCookie(req);
    const refresh = req.query.refresh === "1" || Boolean(cookie);
    const key = `yt:home:${locale.hl}:${locale.gl}`;
    const loader = async () => {
      const [musicChannelRes, ytMusicHomeRes] = await Promise.allSettled([
        innertubeJson("browse", { browseId: MUSIC_CHANNEL_ID }, locale, cookie),
        musicJson("browse", { browseId: "FEmusic_home" }, locale, cookie),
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
    const page = cookie ? await loader() : await cached<WireFeedPage>(key, FEED_TTL_MS, refresh, loader);
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

const KARAOKE_QUERY_RE = /karaoke|beat\s*(chuẩn|chuan|gốc|goc|nhạc|nhac)|instrumental|nhạc\s*nền|nhac\s*nen|tone\s*(nam|nữ|nu)|song\s*ca/i;
const KARAOKE_ITEM_RE = /karaoke|beat|instrumental|nhạc\s*nền|nhac\s*nen|tone\s*(nam|nữ|nu)|song\s*ca|backing\s*track|off\s*vocal|lyric\s*video/i;

function normalizeKaraokeQuery(q: string): string {
  const trimmed = q.trim();
  if (!trimmed) return "karaoke";
  return KARAOKE_QUERY_RE.test(trimmed) ? trimmed : `${trimmed} karaoke`;
}

function filterKaraokePage(page: WireFeedPage): WireFeedPage {
  const sections = page.sections
    .map((sec) => {
      if (!Array.isArray(sec.items) || sec.items.length === 0) return sec;
      const matched = sec.items.filter((it) => {
        const haystack = `${it.title ?? ""} ${it.subtitleLine1 ?? ""} ${it.subtitleLine2 ?? ""} ${it.channelTitle ?? ""}`;
        return KARAOKE_ITEM_RE.test(haystack);
      });
      return { ...sec, items: matched };
    })
    .filter((sec) => Array.isArray(sec.items) && sec.items.length > 0);
  // Fall back to original results only if strict filtering removed everything
  return sections.length > 0 ? { ...page, sections } : page;
}

const KARAOKE_MOODS: Array<{ id: string; labelVi: string; labelEn: string; queryVi: string; queryEn: string }> = [
  { id: "all", labelVi: "Tất cả", labelEn: "All", queryVi: "", queryEn: "" },
  {
    id: "hot",
    labelVi: "Hot nhất",
    labelEn: "Trending Hot",
    queryVi: "karaoke nhạc trẻ hot nhất hiện nay beat chuẩn",
    queryEn: "most popular karaoke songs trending hits",
  },
  {
    id: "best",
    labelVi: "Hay nhất",
    labelEn: "All-Time Best",
    queryVi: "karaoke hay nhất mọi thời đại dễ hát",
    queryEn: "best karaoke songs of all time with lyrics",
  },
  {
    id: "bolero",
    labelVi: "Bolero",
    labelEn: "Bolero",
    queryVi: "karaoke bolero trữ tình hay nhất beat chuẩn",
    queryEn: "vietnamese bolero karaoke best",
  },
  {
    id: "remix",
    labelVi: "Remix",
    labelEn: "Remix",
    queryVi: "karaoke remix sôi động hay nhất",
    queryEn: "karaoke party remix upbeat hits",
  },
  {
    id: "duet",
    labelVi: "Song ca",
    labelEn: "Duet",
    queryVi: "karaoke song ca nam nữ hay nhất",
    queryEn: "best duet karaoke songs with lyrics",
  },
  {
    id: "female",
    labelVi: "Tone nữ",
    labelEn: "Female Key",
    queryVi: "karaoke tone nữ hay nhất dễ hát",
    queryEn: "karaoke female key popular songs",
  },
  {
    id: "male",
    labelVi: "Tone nam",
    labelEn: "Male Key",
    queryVi: "karaoke tone nam hay nhất dễ hát",
    queryEn: "karaoke male key popular songs",
  },
  {
    id: "acoustic",
    labelVi: "Acoustic",
    labelEn: "Acoustic",
    queryVi: "karaoke acoustic guitar hay nhất",
    queryEn: "acoustic guitar karaoke songs",
  },
];

const KARAOKE_ENDLESS_THEMES: Array<{ titleVi: string; titleEn: string; queryVi: string; queryEn: string }> = [
  { titleVi: "Karaoke Nhạc trẻ mới nhất", titleEn: "Latest Pop Karaoke", queryVi: "karaoke nhạc trẻ mới nhất beat chuẩn", queryEn: "new pop karaoke songs" },
  { titleVi: "Karaoke Ballad buồn cực thấm", titleEn: "Emotional Ballad Karaoke", queryVi: "karaoke ballad buồn hay nhất dễ hát", queryEn: "sad ballad karaoke songs" },
  { titleVi: "Karaoke Nhạc xưa bất hủ", titleEn: "Classic Oldies Karaoke", queryVi: "karaoke nhạc xưa bất hủ beat chuẩn", queryEn: "classic oldies karaoke hits" },
  { titleVi: "Karaoke Liên khúc nhạc sống", titleEn: "Live Medley Karaoke", queryVi: "karaoke liên khúc nhạc sống hay nhất", queryEn: "karaoke medley live band" },
  { titleVi: "Karaoke Tone nữ dễ hát", titleEn: "Easy Female Key Karaoke", queryVi: "karaoke tone nữ dễ hát mới nhất", queryEn: "easy female key karaoke" },
  { titleVi: "Karaoke Tone nam dễ hát", titleEn: "Easy Male Key Karaoke", queryVi: "karaoke tone nam dễ hát mới nhất", queryEn: "easy male key karaoke" },
  { titleVi: "Karaoke Acoustic Guitar mộc", titleEn: "Acoustic Guitar Karaoke", queryVi: "karaoke acoustic guitar mộc hay nhất", queryEn: "acoustic guitar karaoke backing track" },
  { titleVi: "Karaoke Nhạc Hoa lời Việt", titleEn: "C-Pop Vietnamese Lyrics Karaoke", queryVi: "karaoke nhạc hoa lời việt hay nhất", queryEn: "chinese ballad karaoke vietnamese" },
  { titleVi: "Karaoke 8x 9x huyền thoại", titleEn: "90s Throwback Karaoke", queryVi: "karaoke nhạc trẻ 8x 9x hay nhất", queryEn: "90s throwback karaoke hits" },
  { titleVi: "Karaoke Rumba & Cha Cha Cha", titleEn: "Rumba & Cha Cha Cha Karaoke", queryVi: "karaoke rumba cha cha cha nhạc sống", queryEn: "rumba cha cha karaoke" },
  { titleVi: "Karaoke V-Pop Remix cực sung", titleEn: "Upbeat V-Pop Remix Karaoke", queryVi: "karaoke vpop remix sôi động", queryEn: "dance remix karaoke upbeat" },
  { titleVi: "Karaoke Tân cổ & Cải lương", titleEn: "Traditional Folk Karaoke", queryVi: "karaoke tân cổ giao duyên hay nhất", queryEn: "vietnamese folk karaoke" },
  { titleVi: "Karaoke Quê hương & Dân ca", titleEn: "Homeland & Folk Karaoke", queryVi: "karaoke quê hương dân ca hay nhất", queryEn: "folk ballad karaoke" },
  { titleVi: "Karaoke Rap & Indie chất", titleEn: "Indie & Rap Karaoke", queryVi: "karaoke rap indie việt hay nhất", queryEn: "indie chill karaoke songs" },
  { titleVi: "Karaoke US-UK bất hủ", titleEn: "Timeless US-UK Karaoke", queryVi: "karaoke us uk bất hủ dễ hát", queryEn: "greatest english karaoke hits" },
  { titleVi: "Karaoke phòng hát chọn lọc", titleEn: "KTV Favorites Karaoke", queryVi: "karaoke chọn lọc phòng hát beat hay", queryEn: "ktv favorite karaoke songs" },
];

const KARAOKE_ROUND_SUFFIXES_VI = ["beat chuẩn", "mới nhất", "hay nhất", "dễ hát", "có bè", "full hd", "nhạc sống", "tuyển chọn"];
const KARAOKE_ROUND_SUFFIXES_EN = ["lyrics", "best", "hd", "instrumental", "easy", "classic", "new", "acoustic"];

// 2b. Curated Live Hot & Best Karaoke Feed (endless pagination + mood chips)
app.get("/api/yt/karaoke", async (req, res) => {
  try {
    const locale = readLocale(req);
    const isVi = locale.hl === "vi" || locale.gl === "VN";
    const refresh = req.query.refresh === "1";
    const rawMood = typeof req.query.mood === "string" ? req.query.mood.trim().toLowerCase() : "all";
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const selectedMood = KARAOKE_MOODS.some((m) => m.id === rawMood) ? rawMood : "all";
    const cacheKey = `yt:karaoke:${locale.hl}:${locale.gl}:${selectedMood}:${continuation || "init"}`;
    const KARAOKE_TTL_MS = 30 * 60 * 1000;

    const page = await cached<WireFeedPage>(cacheKey, KARAOKE_TTL_MS, refresh, async () => {
      const chips = KARAOKE_MOODS.map((m) => ({
        title: isVi ? m.labelVi : m.labelEn,
        token: `karaoke_mood:${m.id}`,
        selected: m.id === selectedMood,
      }));

      const fetchShelf = async (
        query: string,
        title: string,
        layout: "carousel" | "grid",
        searchContinuation?: string,
      ) => {
        let root: Record<string, unknown>;
        let usedContinuation = Boolean(searchContinuation);
        if (searchContinuation) {
          try {
            root = await innertubeJson("search", { continuation: searchContinuation }, locale);
          } catch {
            // Fall back to query-based HTML search if continuation endpoint returns 403/429
            usedContinuation = false;
            root = await innertubeJson("search", { query }, locale);
          }
        } else {
          root = await innertubeJson("search", { query }, locale);
        }
        const rawPage = collectPage(root);
        const filtered = filterKaraokePage(rawPage);
        const items = filtered.sections
          .flatMap((s) => s.items ?? [])
          .filter((it) => it.kind === "video" && Boolean(it.id));
        const seen = new Set<string>();
        const uniqueItems = items.filter((it) => {
          if (seen.has(it.id)) return false;
          seen.add(it.id);
          return true;
        });
        return {
          title,
          layout,
          items: uniqueItems,
          continuation: usedContinuation ? rawPage.continuation : undefined,
        };
      };

      // Endless rotating shelves for "all" mood pagination
      if (continuation.startsWith("karaoke_all:")) {
        const pageIdx = Math.max(0, Number(continuation.slice("karaoke_all:".length)) || 0);
        const start = pageIdx * 2;
        const suffixes = isVi ? KARAOKE_ROUND_SUFFIXES_VI : KARAOKE_ROUND_SUFFIXES_EN;
        const pair = [0, 1].map((offset) => {
          const themeIdx = (start + offset) % KARAOKE_ENDLESS_THEMES.length;
          const round = Math.floor((start + offset) / KARAOKE_ENDLESS_THEMES.length);
          const theme = KARAOKE_ENDLESS_THEMES[themeIdx];
          const baseQuery = isVi ? theme.queryVi : theme.queryEn;
          const suffix = round > 0 ? ` ${suffixes[round % suffixes.length]}` : "";
          const titleBase = isVi ? theme.titleVi : theme.titleEn;
          const title = round > 0 ? `${titleBase} (${round + 1})` : titleBase;
          return { query: `${baseQuery}${suffix}`, title };
        });

        const settled = await Promise.allSettled(
          pair.map((p) => fetchShelf(p.query, p.title, "carousel")),
        );
        const seenBatch = new Set<string>();
        const sections = [];
        for (const r of settled) {
          if (r.status !== "fulfilled") continue;
          const items = r.value.items.filter((it) => {
            if (seenBatch.has(it.id)) return false;
            seenBatch.add(it.id);
            return true;
          });
          if (items.length === 0) continue;
          sections.push({
            header: { title: r.value.title, count: `${items.length}`, ctaAction: "playAll" },
            layout: "carousel",
            items: items.slice(0, 14),
          });
        }

        return {
          chips,
          sections,
          continuation: `karaoke_all:${pageIdx + 1}`,
        };
      }

      // Specific mood endless pagination (real YouTube search continuation + theme fallback)
      if (selectedMood !== "all" || continuation.startsWith("karaoke_mood_more:")) {
        let moodId = selectedMood;
        let round = 0;
        let ytCont: string | undefined = undefined;

        if (continuation.startsWith("karaoke_mood_more:")) {
          const parts = continuation.split(":");
          moodId = KARAOKE_MOODS.some((m) => m.id === parts[1]) ? parts[1] : "hot";
          round = Math.max(1, Number(parts[2]) || 1);
        } else if (continuation) {
          ytCont = continuation;
        }

        const mood = KARAOKE_MOODS.find((m) => m.id === moodId) ?? KARAOKE_MOODS[1];
        const baseQuery = isVi ? mood.queryVi : mood.queryEn;
        const suffixes = isVi ? KARAOKE_ROUND_SUFFIXES_VI : KARAOKE_ROUND_SUFFIXES_EN;
        const query = round > 0 ? `${baseQuery} ${suffixes[round % suffixes.length]}` : baseQuery;
        const label = isVi ? mood.labelVi : mood.labelEn;
        const shelf = await fetchShelf(
          query,
          isVi ? `Karaoke ${label}` : `${label} Karaoke`,
          "grid",
          ytCont,
        );

        return {
          chips,
          sections: shelf.items.length
            ? [
                {
                  header: { title: shelf.title, count: `${shelf.items.length}`, ctaAction: "playAll" },
                  layout: "grid",
                  items: shelf.items,
                },
              ]
            : [],
          continuation: shelf.continuation ?? `karaoke_mood_more:${mood.id}:${round + 1}`,
        };
      }

      // Initial "all" page: 5 headline karaoke shelves + endless continuation token
      const defs: Array<{ id: string; titleVi: string; titleEn: string }> = [
        { id: "hot", titleVi: "Karaoke Hot nhất hiện nay", titleEn: "Trending Hot Karaoke" },
        { id: "best", titleVi: "Karaoke Hay nhất mọi thời đại", titleEn: "All-Time Best Karaoke" },
        { id: "bolero", titleVi: "Karaoke Bolero & Trữ tình", titleEn: "Bolero & Ballad Karaoke" },
        { id: "remix", titleVi: "Karaoke Remix sôi động", titleEn: "Party & Remix Karaoke" },
        { id: "duet", titleVi: "Karaoke Song ca nam nữ", titleEn: "Duet Karaoke Hits" },
      ];

      const settled = await Promise.allSettled(
        defs.map((d) => {
          const mood = KARAOKE_MOODS.find((m) => m.id === d.id)!;
          return fetchShelf(
            isVi ? mood.queryVi : mood.queryEn,
            isVi ? d.titleVi : d.titleEn,
            "carousel",
          );
        }),
      );

      const seenGlobal = new Set<string>();
      const sections = [];
      for (const res of settled) {
        if (res.status !== "fulfilled") continue;
        const items = res.value.items.filter((it) => {
          if (seenGlobal.has(it.id)) return false;
          seenGlobal.add(it.id);
          return true;
        });
        if (items.length === 0) continue;
        sections.push({
          header: { title: res.value.title, count: `${items.length}`, ctaAction: "playAll" },
          layout: "carousel",
          items: items.slice(0, 14),
        });
      }

      if (sections.length === 0) {
        throw new Error("Could not load hot karaoke feed from YouTube");
      }

      return { chips, sections, continuation: "karaoke_all:0" };
    });

    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 3. YouTube Search (with filter chips + continuation + optional karaoke=1 mode)
app.get("/api/yt/search", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const params = typeof req.query.params === "string" ? req.query.params.trim() : "";
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const karaoke = req.query.karaoke === "1";

    const fields: Record<string, unknown> = {};
    if (continuation) {
      const chip = parseSearchChipToken(continuation);
      if (chip) {
        fields.query = karaoke ? normalizeKaraokeQuery(chip.query) : chip.query;
        if (chip.params) fields.params = chip.params;
      } else {
        fields.continuation = continuation;
      }
    } else if (q) {
      fields.query = karaoke ? normalizeKaraokeQuery(q) : q;
      if (params) fields.params = params;
    } else {
      res.status(400).json({ error: "Missing query parameter 'q' or 'continuation'" });
      return;
    }

    const cacheKey = `yt:search:${locale.hl}:${locale.gl}:${karaoke ? "k" : "a"}:${JSON.stringify(fields)}`;
    const page = await cached<WireFeedPage>(cacheKey, SEARCH_TTL_MS, false, async () => {
      const root = await innertubeJson("search", fields, locale);
      const collected = collectPage(root);
      return karaoke ? filterKaraokePage(collected) : collected;
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 4. YouTube Autocomplete Suggestions
app.get("/api/yt/suggest", async (req, res) => {
  try {
    const locale = readLocale(req);
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const karaoke = req.query.karaoke === "1";
    const q = karaoke && rawQ ? normalizeKaraokeQuery(rawQ) : rawQ;
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const url =
      `https://suggestqueries-clients6.youtube.com/complete/search?ds=yt` +
      `&hl=${encodeURIComponent(locale.hl)}` +
      `&gl=${encodeURIComponent(locale.gl)}` +
      `&client=youtube&gs_ri=youtube&ie=utf-8&oe=utf-8` +
      `&q=${encodeURIComponent(q)}&cp=${q.length}`;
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
    const arr = JSON.parse(payload) as unknown[];
    const suggestions: string[] = [];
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

// 5. YouTube Playlist / Album / Mix detail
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
        const root = await innertubeJson(
          "next",
          { videoId: mix.videoId, playlistId: mix.playlistId, playlistIndex: mix.index },
          locale,
        );
        const windowPage = collectPage(root);
        const firstSection = windowPage.sections[0];
        const items = windowPage.pageHeader && firstSection ? firstSection.items : [];
        let at = -1;
        for (let i = 0; i < items.length; i++) {
          if (items[i]?.id === mix.videoId) at = i;
        }
        const fresh = items.slice(at + 1);
        const page: WireFeedPage = { sections: [{ layout: "list", items: fresh }] };
        const last = fresh[fresh.length - 1];
        if (last) {
          page.continuation = mixToken(mix.index + fresh.length, mix.playlistId, last.id);
        }
        res.json(page);
        return;
      }

      const filterParams = parseBrowseParamsToken(continuation);
      if (!filterParams) {
        const root = await innertubeJson("browse", { continuation }, locale);
        res.json(collectPage(root));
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

    // Handle Radio Mix playlists (RD...) via /next (works with or without a seed videoId)
    if (listId.startsWith("RD")) {
      const nextFields: Record<string, unknown> = { playlistId: listId, playlistIndex: 0 };
      if (seed) nextFields.videoId = seed;
      const root = await innertubeJson("next", nextFields, locale);
      res.json(collectPage(root));
      return;
    }

    const browseId = listId.startsWith("VL") ? listId : `VL${listId}`;
    const fields: Record<string, unknown> = { browseId };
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

// 6. YouTube Channel detail
app.get("/api/yt/channel", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const idParam = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const paramsParam = typeof req.query.params === "string" ? req.query.params.trim() : "";

    if (continuation) {
      const root = await innertubeJson("browse", { continuation }, locale);
      res.json(collectPage(root));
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

    const fields: Record<string, unknown> = { browseId };
    if (params) fields.params = params;
    const root = await innertubeJson("browse", fields, locale);
    res.json(collectPage(root));
  } catch (err) {
    sendError(res, err);
  }
});

// 7. Watch / Video Details + Up Next Queue (via /next)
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
      const fields: Record<string, unknown> = { videoId };
      if (playlistId) {
        fields.playlistId = playlistId;
      } else {
        fields.playlistId = `RD${videoId}`;
      }
      const root = await innertubeJson("next", fields, locale);
      const details = videoDetailsOf(root);
      const page = collectPage(root);
      // Flatten related / radio items cleanly
      const queueItems = [];
      const seen = new Set<string>([videoId]);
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

// 7b. Live Video Comments (via /next continuation)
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

// 8. YouTube Music Home (FEmusic_home + mood/genre chips)
app.get("/api/ytmusic/home", async (req, res) => {
  try {
    const locale = readLocale(req);
    const cookie = readUserCookie(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const refresh = req.query.refresh === "1";

    const fields: Record<string, unknown> = {};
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
    const page = cookie ? await loader() : await cached<WireFeedPage>(cacheKey, FEED_TTL_MS, refresh, loader);
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 9. YouTube Music Explore (FEmusic_explore)
app.get("/api/ytmusic/explore", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const refresh = req.query.refresh === "1";
    const fields: Record<string, unknown> = continuation ? { continuation } : { browseId: "FEmusic_explore" };
    const cacheKey = `ytm:explore:${locale.hl}:${locale.gl}:${JSON.stringify(fields)}`;
    const page = await cached<WireFeedPage>(cacheKey, FEED_TTL_MS, refresh, async () => {
      const root = await musicJson("browse", fields, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 10. YouTube Music Charts (FEmusic_charts)
app.get("/api/ytmusic/charts", async (req, res) => {
  try {
    const locale = readLocale(req);
    const refresh = req.query.refresh === "1";
    const cacheKey = `ytm:charts:${locale.hl}:${locale.gl}`;
    const page = await cached<WireFeedPage>(cacheKey, FEED_TTL_MS, refresh, async () => {
      const root = await musicJson("browse", { browseId: "FEmusic_charts" }, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 11. YouTube Music New Releases (FEmusic_new_releases)
app.get("/api/ytmusic/new-releases", async (req, res) => {
  try {
    const locale = readLocale(req);
    const refresh = req.query.refresh === "1";
    const cacheKey = `ytm:new:${locale.hl}:${locale.gl}`;
    const page = await cached<WireFeedPage>(cacheKey, FEED_TTL_MS, refresh, async () => {
      const root = await musicJson("browse", { browseId: "FEmusic_new_releases" }, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 12. YouTube Music Browse (albums, artists, playlists, moods/genres)
app.get("/api/ytmusic/browse", async (req, res) => {
  try {
    const locale = readLocale(req);
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const idParam = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const paramsParam = typeof req.query.params === "string" ? req.query.params.trim() : "";

    const fields: Record<string, unknown> = {};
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
    const page = await cached<WireFeedPage>(cacheKey, SEARCH_TTL_MS, false, async () => {
      const root = await musicJson("browse", fields, locale);
      return collectMusicPage(root);
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 13. YouTube Music Search (with filter chips & pagination)
app.get("/api/ytmusic/search", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const params = typeof req.query.params === "string" ? req.query.params.trim() : "";
    const continuation = typeof req.query.continuation === "string" ? req.query.continuation.trim() : "";

    const fields: Record<string, unknown> = {};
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
    const page = await cached<WireFeedPage>(cacheKey, SEARCH_TTL_MS, false, async () => {
      try {
        const root = await musicJson("search", fields, locale);
        return collectMusicPage(root);
      } catch (err) {
        if (typeof fields.query === "string" && fields.query.trim()) {
          const fallbackRoot = await innertubeJson("search", { query: fields.query }, locale);
          return collectPage(fallbackRoot);
        }
        throw err;
      }
    });
    res.json(page);
  } catch (err) {
    sendError(res, err);
  }
});

// 14. YouTube Music Autocomplete Suggestions
app.get("/api/ytmusic/suggest", async (req, res) => {
  try {
    const locale = readLocale(req);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const root = await musicJson("music/get_search_suggestions", { input: q }, locale);
    const suggestions: string[] = [];
    const seen = new Set<string>();
    walk(root, (key, value) => {
      if (key !== "searchSuggestionRenderer" || !isObj(value)) return;
      const text =
        textOf(get(value, "suggestion")) ??
        asString(get(value, "navigationEndpoint", "searchEndpoint", "query"));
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

// 15. SponsorBlock Skip Segments Proxy
app.get("/api/sponsorblock/:videoId", async (req, res) => {
  try {
    const videoId = req.params.videoId;
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      res.json({ segments: [] });
      return;
    }
    const rawCats = typeof req.query.categories === "string" ? req.query.categories : "sponsor,intro,outro,selfpromo,music_offtopic";
    const cats = rawCats
      .split(",")
      .map((c) => c.trim())
      .filter((c) => /^[a-z_]+$/.test(c));
    const url =
      `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}` +
      `&categories=${encodeURIComponent(JSON.stringify(cats))}`;
    const cacheKey = `sb:${videoId}:${cats.join(",")}`;
    const segments = await cached(cacheKey, 30 * 60 * 1000, false, async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const r = await fetch(url, { signal: controller.signal });
        if (!r.ok) return [];
        const list = (await r.json()) as Array<{
          segment?: [number, number];
          category?: string;
          videoDuration?: number;
        }>;
        return list
          .filter((item) => Array.isArray(item.segment) && item.segment.length === 2)
          .map((item) => ({
            startTime: item.segment![0],
            endTime: item.segment![1],
            category: item.category ?? "sponsor",
            videoDuration: item.videoDuration ?? 0,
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

// Mount Vite middleware in dev or static dist/ in production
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
      server: { middlewareMode: true, allowedHosts: true },
      appType: "spa",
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
