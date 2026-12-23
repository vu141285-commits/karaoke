import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Cookie,
  Filter,
  History,
  Keyboard,
  Library,
  Link2,
  ListMusic,
  Menu,
  MessageSquare,
  MonitorPlay,
  Moon,
  PlayCircle,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { DetailView } from "./components/DetailView";
import { EqualizerModal } from "./components/EqualizerModal";
import { FeedView } from "./components/FeedView";
import { HistoryView } from "./components/HistoryView";
import type { ItemActionHandlers } from "./components/ItemCard";
import { LibraryView } from "./components/LibraryView";
import { NowPlayingView } from "./components/NowPlayingView";
import { PlayerBar } from "./components/PlayerBar";
import { PlaylistModal } from "./components/PlaylistModal";
import { SearchFilterModal } from "./components/SearchFilterModal";
import { SettingsView } from "./components/SettingsView";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { SignInView } from "./components/SignInView";
import { SpeedPitchModal } from "./components/SpeedPitchModal";
import { YMusicLogo } from "./components/YMusicLogo";
import { useYouTubePlayer } from "./hooks/useYouTubePlayer";
import { api, setAuthCookieHeader } from "./lib/api";
import { getStrings } from "./lib/i18n";
import { DEFAULT_SETTINGS, storage, type StoredAccountInfo } from "./lib/storage";
import { applyThemeToDocument } from "./lib/theme";
import type {
  AppSettings,
  CommentItem,
  DetailRoute,
  DiscoverTab,
  DspSettings,
  FeedChip,
  FeedItem,
  FeedPage,
  FeedSection,
  HistoryEntry,
  LocalPlaylist,
  LoopMode,
  MainSection,
  PageTab,
  SavedChannel,
  SearchSource,
  SponsorSegment,
  VideoDetails,
  YtMusicTab,
} from "./types/ymusic";

const PLAYER_ELEMENT_ID = "ymusic-yt-player-frame";

function extractListId(url?: string): string | undefined {
  if (!url) return undefined;
  const m = /[?&]list=([a-zA-Z0-9_-]+)/.exec(url);
  return m?.[1];
}

function mergePages(prev: FeedPage, next: FeedPage): FeedPage {
  const seen = new Set<string>();
  for (const s of prev.sections) {
    for (const it of s.items ?? []) {
      if (it.id) seen.add(it.id);
    }
  }
  const freshSections = (next.sections ?? [])
    .map((sec) => ({
      ...sec,
      items: (sec.items ?? []).filter((it) => {
        if (!it.id) return true;
        if (seen.has(it.id)) return false;
        seen.add(it.id);
        return true;
      }),
    }))
    .filter((sec) => (sec.items?.length ?? 0) > 0);
  return {
    ...prev,
    continuation: next.continuation,
    sections: [...prev.sections, ...freshSections],
  };
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function App() {
  // Persisted settings & local library
  const [settings, setSettings] = useState<AppSettings>(() => storage.loadSettings());
  const [playlists, setPlaylists] = useState<LocalPlaylist[]>(() => storage.loadPlaylists());
  const [liked, setLiked] = useState<FeedItem[]>(() => storage.loadLiked());
  const [savedChannels, setSavedChannels] = useState<SavedChannel[]>(() => storage.loadChannels());
  const [history, setHistory] = useState<HistoryEntry[]>(() => storage.loadHistory());
  const [savedRefs, setSavedRefs] = useState<FeedItem[]>(() => storage.loadRefs());

  const t = useMemo(() => getStrings(settings.language), [settings.language]);
  const isVi = settings.language !== "en";
  const hl = settings.language === "en" ? "en" : "vi";
  const gl = settings.region || "VN";

  // Sync theme + accent CSS variables
  useEffect(() => {
    applyThemeToDocument(settings.theme, settings.accent);
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onSysChange = () => {
      if (settings.theme === "system") applyThemeToDocument("system", settings.accent);
    };
    mq?.addEventListener?.("change", onSysChange);
    return () => mq?.removeEventListener?.("change", onSysChange);
  }, [settings.theme, settings.accent]);

  // Persist local collections
  useEffect(() => storage.saveSettings(settings), [settings]);
  useEffect(() => storage.savePlaylists(playlists), [playlists]);
  useEffect(() => storage.saveLiked(liked), [liked]);
  useEffect(() => storage.saveChannels(savedChannels), [savedChannels]);
  useEffect(() => storage.saveHistory(history), [history]);
  useEffect(() => storage.saveRefs(savedRefs), [savedRefs]);

  // Navigation & UI state (default matches desktop screenshot: Khám phá)
  const [section, setSection] = useState<MainSection>("discover");
  const [discoverTab, setDiscoverTab] = useState<DiscoverTab>("home");
  const [activeKaraokeMood, setActiveKaraokeMood] = useState<string>("all");
  const [ytMusicTab, setYtMusicTab] = useState<YtMusicTab>("home");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Detail route stack
  const [detailRoute, setDetailRoute] = useState<DetailRoute | null>(null);
  const [detailPage, setDetailPage] = useState<FeedPage | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailLoadingMore, setDetailLoadingMore] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Cookie Sign-In session state
  const [authCookie, setAuthCookie] = useState<string>(() => {
    const c = storage.loadAuthCookie();
    setAuthCookieHeader(c);
    return c;
  });
  const [accountInfo, setAccountInfo] = useState<StoredAccountInfo | null>(() => storage.loadAccountInfo());
  const [signInOpen, setSignInOpen] = useState(false);

  // Main feed / search state
  const [feedPage, setFeedPage] = useState<FeedPage | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedLoadingMore, setFeedLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Search bar state
  const [searchInput, setSearchInput] = useState("");
  const [activeSearchQuery, setActiveSearchQuery] = useState("");
  const [activeSearchParams, setActiveSearchParams] = useState<string | undefined>(undefined);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Modals state
  const [playlistModalTrack, setPlaylistModalTrack] = useState<FeedItem | null>(null);
  const [eqOpen, setEqOpen] = useState(false);
  const [speedPitchOpen, setSpeedPitchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Player / Queue / Now Playing state
  const [queue, setQueue] = useState<FeedItem[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [shuffle, setShuffle] = useState(false);
  const [loopMode, setLoopMode] = useState<LoopMode>("off");
  const [audioOnly, setAudioOnly] = useState(settings.audioOnlyDefault);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [videoFullscreen, setVideoFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const videoFullscreenRef = useRef(false);
  videoFullscreenRef.current = videoFullscreen;
  const enteredNativeFsRef = useRef(false);
  const pushedFsHistoryRef = useRef(false);
  const [nowPlayingTab, setNowPlayingTab] = useState<"queue" | "related" | "details" | "comments">("queue");
  const [videoDetails, setVideoDetails] = useState<VideoDetails | null>(null);
  const [relatedTracks, setRelatedTracks] = useState<FeedItem[]>([]);
  const [sponsorSegments, setSponsorSegments] = useState<SponsorSegment[]>([]);
  const skippedSegmentsRef = useRef<Set<string>>(new Set());

  // Live Comments state
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsContinuation, setCommentsContinuation] = useState<string | undefined>(undefined);
  const [commentsLoading, setCommentsLoading] = useState(false);

  // Endless Queue / Related scroll state
  const [queueLoadingMore, setQueueLoadingMore] = useState(false);
  const queueMoreBusyRef = useRef(false);
  const queueMoreRoundRef = useRef(0);
  const queueSeedIdsRef = useRef<Set<string>>(new Set());

  // Sleep timer
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Toast notifications
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;
  const videoStageRef = useRef<HTMLDivElement | null>(null);
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);

  // Update helper
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Track ended / next / prev refs to avoid stale closures in YT Player callbacks
  const playQueueIndexRef = useRef<(idx: number) => void>(() => {});
  const nextTrackRef = useRef<() => void>(() => {});
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sponsorSegmentsRef = useRef(sponsorSegments);
  sponsorSegmentsRef.current = sponsorSegments;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const tRef = useRef(t);
  tRef.current = t;

  const player = useYouTubePlayer(PLAYER_ELEMENT_ID, settings.volume, settings.playbackRate, {
    onEnded: () => {
      if (loopMode === "one" && queueIndex >= 0) {
        player.seekTo(0);
        player.play();
      } else {
        nextTrackRef.current();
      }
    },
    onError: () => {
      showToastRef.current(tRef.current.errorLoading);
    },
    onTimeTick: (cur) => {
      if (!settingsRef.current.sponsorBlockEnabled) return;
      const segs = sponsorSegmentsRef.current;
      if (!segs.length) return;
      for (const seg of segs) {
        const key = `${seg.category}:${seg.startTime.toFixed(1)}`;
        if (cur >= seg.startTime && cur < seg.endTime - 0.5 && !skippedSegmentsRef.current.has(key)) {
          skippedSegmentsRef.current.add(key);
          player.seekTo(seg.endTime);
          showToastRef.current(`${tRef.current.sponsorSkipped}: ${seg.category}`);
          break;
        }
      }
    },
  });

  // Sync single-instance YouTube iframe host over videoStageRef when visible
  useEffect(() => {
    const syncPos = () => {
      const wrap = playerWrapperRef.current;
      if (!wrap) return;
      const stage = videoStageRef.current;
      const visible = nowPlayingOpen && !audioOnly && Boolean(currentTrack) && Boolean(stage);
      if (visible && stage) {
        const rect = stage.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          wrap.style.position = "fixed";
          wrap.style.top = `${rect.top}px`;
          wrap.style.left = `${rect.left}px`;
          wrap.style.width = `${rect.width}px`;
          wrap.style.height = `${rect.height}px`;
          wrap.style.opacity = "1";
          wrap.style.pointerEvents = "auto";
          wrap.style.zIndex = videoFullscreen ? "55" : "25";
          wrap.style.borderRadius = videoFullscreen ? "0px" : "12px";
          return;
        }
      }
      wrap.style.position = "fixed";
      wrap.style.top = "-100px";
      wrap.style.left = "-100px";
      wrap.style.width = "1px";
      wrap.style.height = "1px";
      wrap.style.opacity = "0";
      wrap.style.pointerEvents = "none";
      wrap.style.zIndex = "-1";
    };

    syncPos();
    const raf = requestAnimationFrame(syncPos);
    const t50 = window.setTimeout(syncPos, 50);
    const t160 = window.setTimeout(syncPos, 160);
    const id = window.setInterval(syncPos, 150);
    window.addEventListener("resize", syncPos);
    window.addEventListener("scroll", syncPos, true);
    window.addEventListener("orientationchange", syncPos);
    document.addEventListener("fullscreenchange", syncPos);
    document.addEventListener("webkitfullscreenchange", syncPos);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", syncPos);
    vv?.addEventListener("scroll", syncPos);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t50);
      window.clearTimeout(t160);
      window.clearInterval(id);
      window.removeEventListener("resize", syncPos);
      window.removeEventListener("scroll", syncPos, true);
      window.removeEventListener("orientationchange", syncPos);
      document.removeEventListener("fullscreenchange", syncPos);
      document.removeEventListener("webkitfullscreenchange", syncPos);
      vv?.removeEventListener("resize", syncPos);
      vv?.removeEventListener("scroll", syncPos);
    };
  }, [nowPlayingOpen, audioOnly, currentTrack, sidebarOpen, videoFullscreen]);

  // Native Fullscreen helpers (works on PC & Android; gracefully falls back to 100dvh overlay if blocked)
  const getNativeFullscreenElement = () => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  };

  const tryEnterNativeFullscreen = useCallback(() => {
    try {
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
      if (getNativeFullscreenElement()) {
        setIsNativeFullscreen(true);
        return;
      }
      if (typeof el.requestFullscreen === "function") {
        const res = el.requestFullscreen();
        if (res && typeof res.then === "function") {
          res
            .then(() => {
              enteredNativeFsRef.current = true;
              setIsNativeFullscreen(true);
            })
            .catch(() => {
              // Restricted iframe or browser declined native fullscreen; 100dvh CSS fullscreen remains active
            });
        }
      } else if (typeof el.webkitRequestFullscreen === "function") {
        el.webkitRequestFullscreen();
        enteredNativeFsRef.current = true;
        setIsNativeFullscreen(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const exitNativeFullscreen = useCallback(() => {
    try {
      enteredNativeFsRef.current = false;
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> | void };
      if (getNativeFullscreenElement()) {
        if (typeof doc.exitFullscreen === "function") {
          doc.exitFullscreen().catch(() => {});
        } else if (typeof doc.webkitExitFullscreen === "function") {
          doc.webkitExitFullscreen();
        }
      }
      setIsNativeFullscreen(false);
    } catch {
      // ignore
    }
  }, []);

  const openVideoFullscreen = useCallback(() => {
    setAudioOnly(false);
    setNowPlayingOpen(true);
    setVideoFullscreen(true);
    if (!pushedFsHistoryRef.current) {
      try {
        window.history.pushState({ ymVideoFs: true }, "");
        pushedFsHistoryRef.current = true;
      } catch {
        // ignore history error
      }
    }
    tryEnterNativeFullscreen();
  }, [tryEnterNativeFullscreen]);

  const minimizeVideoFullscreen = useCallback(() => {
    exitNativeFullscreen();
    setVideoFullscreen(false);
    if (pushedFsHistoryRef.current) {
      pushedFsHistoryRef.current = false;
      try {
        if (window.history.state?.ymVideoFs) window.history.back();
      } catch {
        // ignore
      }
    }
  }, [exitNativeFullscreen]);

  const closeVideoFullscreen = useCallback(() => {
    exitNativeFullscreen();
    setVideoFullscreen(false);
    setNowPlayingOpen(false);
    if (pushedFsHistoryRef.current) {
      pushedFsHistoryRef.current = false;
      try {
        if (window.history.state?.ymVideoFs) window.history.back();
      } catch {
        // ignore
      }
    }
  }, [exitNativeFullscreen]);

  const toggleNativeFullscreen = useCallback(() => {
    if (getNativeFullscreenElement()) exitNativeFullscreen();
    else tryEnterNativeFullscreen();
  }, [exitNativeFullscreen, tryEnterNativeFullscreen]);

  // Keep state synced when user exits browser fullscreen (PC Esc / Android gesture)
  useEffect(() => {
    const onFsChange = () => {
      const fsEl = getNativeFullscreenElement();
      setIsNativeFullscreen(Boolean(fsEl));
      if (!fsEl && enteredNativeFsRef.current) {
        enteredNativeFsRef.current = false;
        if (videoFullscreenRef.current) {
          setVideoFullscreen(false);
          setNowPlayingOpen(false);
          if (pushedFsHistoryRef.current) {
            pushedFsHistoryRef.current = false;
            try {
              if (window.history.state?.ymVideoFs) window.history.back();
            } catch {
              // ignore
            }
          }
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  // Android hardware/gesture Back button closes fullscreen video instead of leaving the app
  useEffect(() => {
    const onPopState = () => {
      if (videoFullscreenRef.current && pushedFsHistoryRef.current) {
        pushedFsHistoryRef.current = false;
        exitNativeFullscreen();
        setVideoFullscreen(false);
        setNowPlayingOpen(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [exitNativeFullscreen]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepRemainingSec(null);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000));
      setSleepRemainingSec(rem);
      if (rem <= 0) {
        setSleepEndAt(null);
        player.pause();
        showToast(t.toastSleepEnded);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, player, showToast, t.toastSleepEnded]);

  const setSleepMinutes = useCallback(
    (min: number | null) => {
      if (min === null) {
        setSleepEndAt(null);
        showToast(t.toastSleepCleared);
      } else {
        setSleepEndAt(Date.now() + min * 60_000);
        showToast(`${t.toastSleepSet} ${min} ${t.sleepTimerMinutes}`);
      }
    },
    [showToast, t.sleepTimerMinutes, t.toastSleepCleared, t.toastSleepSet],
  );

  // Record history entry
  const pushHistory = useCallback((item: FeedItem) => {
    setHistory((prev) => {
      const existing = prev.find((h) => h.item.id === item.id);
      const rest = prev.filter((h) => h.item.id !== item.id);
      const entry: HistoryEntry = {
        item,
        playedAt: Date.now(),
        playCount: (existing?.playCount ?? 0) + 1,
      };
      return [entry, ...rest].slice(0, 200);
    });
  }, []);

  // Load watch details & sponsorblock when currentTrack changes
  useEffect(() => {
    const vid = currentTrack?.id;
    if (!vid) return;
    let active = true;

    setVideoDetails(null);
    setRelatedTracks([]);
    setSponsorSegments([]);
    setComments([]);
    setCommentsContinuation(undefined);
    skippedSegmentsRef.current = new Set();

    api
      .ytWatch(hl, gl, vid)
      .then((res) => {
        if (!active) return;
        setVideoDetails(res.details ?? null);
        setCommentsContinuation(res.details?.commentsContinuation);
        const rel = res.queue ?? [];
        setRelatedTracks(rel);
      })
      .catch(() => {
        // optional details
      });

    if (settings.sponsorBlockEnabled && settings.sponsorBlockCategories.length > 0) {
      api
        .sponsorBlock(vid, settings.sponsorBlockCategories)
        .then((res) => {
          if (!active) return;
          setSponsorSegments(res.segments ?? []);
        })
        .catch(() => {
          // sponsorblock is best-effort
        });
    }

    return () => {
      active = false;
    };
  }, [currentTrack?.id, hl, gl, settings.sponsorBlockEnabled, settings.sponsorBlockCategories]);

  // Lazy-load live YouTube comments when user opens comments tab
  const loadComments = useCallback(
    async (continuation?: string, append = false) => {
      const token = continuation ?? commentsContinuation;
      if (!token) return;
      setCommentsLoading(true);
      try {
        const res = await api.ytComments(hl, gl, token);
        setComments((prev) => (append ? [...prev, ...(res.comments ?? [])] : res.comments ?? []));
        setCommentsContinuation(res.continuation);
      } catch {
        // ignore comment load error
      } finally {
        setCommentsLoading(false);
      }
    },
    [commentsContinuation, hl, gl],
  );

  useEffect(() => {
    if (nowPlayingOpen && nowPlayingTab === "comments" && comments.length === 0 && commentsContinuation && !commentsLoading) {
      void loadComments(commentsContinuation, false);
    }
  }, [nowPlayingOpen, nowPlayingTab, comments.length, commentsContinuation, commentsLoading, loadComments]);

  const loadMoreQueueTracks = useCallback(
    async (target: "queue" | "related" = "queue") => {
      if (queueMoreBusyRef.current) return;
      const baseList = target === "related" ? relatedTracks : queue;
      const anchor = currentTrack ?? baseList[baseList.length - 1];
      if (!anchor) return;

      queueMoreBusyRef.current = true;
      setQueueLoadingMore(true);
      try {
        const seen = new Set(baseList.map((i) => i.id));
        const isKaraokeCtx =
          settings.searchSource === "karaoke" ||
          /karaoke|beat|instrumental|nhạc\s*nền|tone\s*(nam|nữ|nu)/i.test(anchor.title ?? "");

        let candidates: FeedItem[] = [];

        // 1. Try Watch-Next from the newest un-seeded video in the list
        const seedCandidate = [...baseList, anchor].reverse().find((it) => it.id && !queueSeedIdsRef.current.has(it.id));
        if (seedCandidate) {
          queueSeedIdsRef.current.add(seedCandidate.id);
          const watchRes = await api.ytWatch(hl, gl, seedCandidate.id);
          const watchItems = (watchRes.queue ?? []).filter((it) => it.kind === "video" && it.id && !seen.has(it.id));
          candidates = watchItems;
        }

        // 2. If Watch-Next yielded few/no new tracks (or karaoke mode needs more karaoke), pull endless karaoke/search pages
        if (candidates.length < 4) {
          const round = queueMoreRoundRef.current++;
          if (isKaraokeCtx) {
            const pageRes = await api.ytKaraoke(hl, gl, "all", false, `karaoke_all:${round}`);
            const more = pageRes.sections
              .flatMap((s) => s.items ?? [])
              .filter((it) => it.kind === "video" && it.id && !seen.has(it.id));
            candidates = [...candidates, ...more];
          } else {
            const query = `${anchor.channelTitle || anchor.title} mix`.trim();
            const searchRes = await api.ytSearch(hl, gl, query);
            const more = searchRes.sections
              .flatMap((s) => s.items ?? [])
              .filter((it) => it.kind === "video" && it.id && !seen.has(it.id));
            candidates = [...candidates, ...more];
          }
        }

        // Deduplicate candidates internally
        const uniqueNew: FeedItem[] = [];
        for (const it of candidates) {
          if (!it.id || seen.has(it.id)) continue;
          seen.add(it.id);
          uniqueNew.push(it);
        }

        if (uniqueNew.length > 0) {
          const batch = uniqueNew.slice(0, 20);
          if (target === "related") {
            setRelatedTracks((prev) => [...prev, ...batch]);
          } else {
            setQueue((prev) => [...prev, ...batch]);
          }
        }
      } catch {
        // ignore transient endless-load errors
      } finally {
        queueMoreBusyRef.current = false;
        setQueueLoadingMore(false);
      }
    },
    [queue, relatedTracks, currentTrack, settings.searchSource, hl, gl],
  );

  // Playback helpers
  const playQueueIndex = useCallback(
    (idx: number) => {
      setQueueIndex(idx);
      const item = queue[idx];
      if (!item) return;
      player.loadVideo(item.id);
      pushHistory(item);
    },
    [queue, player, pushHistory],
  );
  playQueueIndexRef.current = playQueueIndex;

  const playItem = useCallback(
    (item: FeedItem, contextItems?: FeedItem[], openFullscreen = true) => {
      if (item.kind !== "video") return;
      const list = contextItems && contextItems.length > 0 ? contextItems.filter((i) => i.kind === "video") : [item];
      const idx = Math.max(0, list.findIndex((i) => i.id === item.id));
      setQueue(list);
      setQueueIndex(idx);
      player.loadVideo(item.id);
      pushHistory(item);
      if (openFullscreen) {
        openVideoFullscreen();
      }
    },
    [player, pushHistory, openVideoFullscreen],
  );

  const playAll = useCallback(
    (items: FeedItem[], doShuffle = false) => {
      const videos = items.filter((i) => i.kind === "video");
      if (videos.length === 0) return;
      const list = doShuffle ? shuffleArray(videos) : videos;
      setQueue(list);
      setQueueIndex(0);
      player.loadVideo(list[0].id);
      pushHistory(list[0]);
      openVideoFullscreen();
    },
    [player, pushHistory, openVideoFullscreen],
  );

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      let nextIdx = queueIndex;
      while (nextIdx === queueIndex) nextIdx = Math.floor(Math.random() * queue.length);
      playQueueIndex(nextIdx);
      return;
    }
    if (queueIndex + 1 < queue.length) {
      playQueueIndex(queueIndex + 1);
    } else if (loopMode === "all") {
      playQueueIndex(0);
    } else {
      // Endless autoplay: seamlessly append the next unplayed related track
      const playedIds = new Set(queue.map((q) => q.id));
      const candidate = relatedTracks.find((r) => r.kind === "video" && r.id && !playedIds.has(r.id));
      if (candidate) {
        const nextIdx = queue.length;
        setQueue((prev) => [...prev, candidate]);
        setQueueIndex(nextIdx);
        player.loadVideo(candidate.id);
        pushHistory(candidate);
      }
    }
  }, [queue, queueIndex, shuffle, loopMode, relatedTracks, playQueueIndex, player, pushHistory]);
  nextTrackRef.current = nextTrack;

  const prevTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (player.currentTime > 4) {
      player.seekTo(0);
      return;
    }
    if (queueIndex > 0) {
      playQueueIndex(queueIndex - 1);
    } else if (loopMode === "all") {
      playQueueIndex(queue.length - 1);
    }
  }, [queue.length, queueIndex, loopMode, player, playQueueIndex]);

  const cycleLoop = useCallback(() => {
    setLoopMode((m) => (m === "off" ? "all" : m === "all" ? "one" : "off"));
  }, []);

  const handleVolumeChange = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(vol)));
      player.setVolume(clamped);
      updateSettings({ volume: clamped });
    },
    [player, updateSettings],
  );

  const handleRateChange = useCallback(
    (rate: number) => {
      player.setPlaybackRate(rate);
      updateSettings({ playbackRate: rate });
    },
    [player, updateSettings],
  );

  // Feed loaders
  const loadFeed = useCallback(
    async (refresh = false) => {
      if (section === "library" || section === "play_again" || section === "downloads" || section === "settings") {
        return;
      }
      setFeedLoading(true);
      setFeedError(null);
      try {
        if (activeSearchQuery) {
          const isKaraoke = settings.searchSource === "karaoke";
          const res =
            settings.searchSource === "ytmusic"
              ? await api.ytmSearch(hl, gl, activeSearchQuery, undefined, activeSearchParams)
              : await api.ytSearch(hl, gl, activeSearchQuery, undefined, activeSearchParams, isKaraoke);
          setFeedPage(res);
          return;
        }

        if (section === "discover") {
          if (discoverTab === "home" || discoverTab === "karaoke") {
            setFeedPage(await api.ytKaraoke(hl, gl, activeKaraokeMood, refresh));
          } else if (discoverTab === "trending") {
            setFeedPage(await api.ytTrending(hl, gl, refresh));
          } else if (discoverTab === "recommended") {
            const seed = history[0]?.item;
            if (!seed) {
              setFeedPage({
                sections: [],
                emptyTitle: t.discoverNoRecs,
              });
            } else {
              const res = await api.ytWatch(hl, gl, seed.id);
              setFeedPage({
                sections: [
                  {
                    header: { title: `${t.discoverRecsFrom} ${seed.title}` },
                    layout: "grid",
                    items: res.queue ?? [],
                  },
                ],
              });
            }
          } else {
            const top = [...history].sort((a, b) => b.playCount - a.playCount).map((h) => h.item);
            setFeedPage(
              top.length > 0
                ? {
                    sections: [
                      {
                        header: { title: t.tabTopTracks, count: `${top.length}` },
                        layout: "list",
                        items: top,
                      },
                    ],
                  }
                : { sections: [], emptyTitle: t.discoverNoTop },
            );
          }
          return;
        }

        if (section === "ytmusic") {
          if (ytMusicTab === "home") setFeedPage(await api.ytmHome(hl, gl, undefined, refresh));
          else if (ytMusicTab === "explore") setFeedPage(await api.ytmExplore(hl, gl, undefined, refresh));
          else if (ytMusicTab === "charts") setFeedPage(await api.ytmCharts(hl, gl, refresh));
          else setFeedPage(await api.ytmNewReleases(hl, gl, refresh));
        }
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : String(err));
      } finally {
        setFeedLoading(false);
      }
    },
    [section, discoverTab, activeKaraokeMood, ytMusicTab, activeSearchQuery, activeSearchParams, settings.searchSource, hl, gl, history, t],
  );

  useEffect(() => {
    if (!detailRoute) void loadFeed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, discoverTab, ytMusicTab, activeSearchQuery, activeSearchParams, settings.searchSource, hl, gl]);

  const handleLoadMoreFeed = useCallback(async () => {
    const token = feedPage?.continuation;
    if (!token || feedLoadingMore) return;
    setFeedLoadingMore(true);
    try {
      let next: FeedPage;
      if (activeSearchQuery) {
        const isKaraoke = settings.searchSource === "karaoke";
        next =
          settings.searchSource === "ytmusic"
            ? await api.ytmSearch(hl, gl, activeSearchQuery, token, activeSearchParams)
            : await api.ytSearch(hl, gl, activeSearchQuery, token, activeSearchParams, isKaraoke);
      } else if (
        token.startsWith("karaoke_all:") ||
        token.startsWith("karaoke_mood_more:") ||
        (section === "discover" && (discoverTab === "home" || discoverTab === "karaoke"))
      ) {
        next = await api.ytKaraoke(hl, gl, activeKaraokeMood, false, token);
      } else if (section === "ytmusic" && ytMusicTab === "explore") {
        next = await api.ytmExplore(hl, gl, token);
      } else {
        next = await api.ytmHome(hl, gl, token);
      }
      setFeedPage((prev) => (prev ? mergePages(prev, next) : next));
    } catch {
      showToast(t.errorLoading);
    } finally {
      setFeedLoadingMore(false);
    }
  }, [feedPage?.continuation, feedLoadingMore, activeSearchQuery, activeSearchParams, settings.searchSource, section, discoverTab, activeKaraokeMood, ytMusicTab, hl, gl, showToast, t.errorLoading]);

  // Search autocomplete debounce
  useEffect(() => {
    const q = searchInput.trim();
    if (!q || q === activeSearchQuery) {
      setSuggestions([]);
      return;
    }
    const id = window.setTimeout(() => {
      const req =
        settings.searchSource === "ytmusic"
          ? api.ytmSuggest(hl, gl, q)
          : api.ytSuggest(hl, gl, q, settings.searchSource === "karaoke");
      req
        .then((res) => setSuggestions(res.suggestions ?? []))
        .catch(() => setSuggestions([]));
    }, 220);
    return () => window.clearTimeout(id);
  }, [searchInput, activeSearchQuery, settings.searchSource, hl, gl]);

  // Close suggest dropdown on outside click
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const runSearch = useCallback((q: string, params?: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setDetailRoute(null);
    setSuggestOpen(false);
    setSearchInput(trimmed);
    setActiveSearchQuery(trimmed);
    setActiveSearchParams(params);
    if (section !== "discover" && section !== "ytmusic") {
      setSection("discover");
    }
  }, [section]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    setActiveSearchQuery("");
    setActiveSearchParams(undefined);
    setSuggestions([]);
    setSuggestOpen(false);
  }, []);

  // Detail route loader
  const openDetailRoute = useCallback(
    async (route: DetailRoute) => {
      setDetailRoute(route);
      setDetailError(null);
      setMobileMenuOpen(false);
      if (route.type === "local_playlist") {
        setDetailPage(null);
        setDetailLoading(false);
        return;
      }
      setDetailLoading(true);
      setDetailPage(null);
      try {
        let res: FeedPage;
        if (route.type === "yt_playlist") res = await api.ytPlaylist(hl, gl, route.url);
        else if (route.type === "yt_channel") res = await api.ytChannel(hl, gl, route.url);
        else res = await api.ytmBrowse(hl, gl, route.url);
        setDetailPage(res);
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : String(err));
      } finally {
        setDetailLoading(false);
      }
    },
    [hl, gl],
  );

  const handleOpenItem = useCallback(
    (item: FeedItem) => {
      if (item.kind === "video") {
        playItem(item);
        return;
      }
      const url = item.url ?? "";
      if (item.kind === "tag") {
        if (url && (url.includes("music.youtube.com") || url.includes("/browse/"))) {
          void openDetailRoute({ type: "ytm_browse", url, title: item.title });
        } else {
          runSearch(item.title);
        }
        return;
      }
      if (item.kind === "channel") {
        if (url.includes("music.youtube.com")) {
          void openDetailRoute({ type: "ytm_browse", url, title: item.title });
        } else if (url) {
          void openDetailRoute({ type: "yt_channel", url, title: item.title });
        }
        return;
      }
      // Playlist / Album
      if (url.includes("music.youtube.com") || (item.album && !extractListId(url))) {
        void openDetailRoute({ type: "ytm_browse", url: url || `https://music.youtube.com/browse/${item.id}`, title: item.title });
      } else {
        const plUrl = url || `https://www.youtube.com/playlist?list=${item.id}`;
        void openDetailRoute({ type: "yt_playlist", url: plUrl, title: item.title });
      }
    },
    [openDetailRoute, playItem, runSearch],
  );

  const handleDetailLoadMore = useCallback(async () => {
    if (!detailRoute || !detailPage?.continuation || detailLoadingMore) return;
    setDetailLoadingMore(true);
    try {
      let next: FeedPage;
      if (detailRoute.type === "yt_playlist") next = await api.ytPlaylist(hl, gl, detailRoute.url, detailPage.continuation);
      else if (detailRoute.type === "yt_channel") next = await api.ytChannel(hl, gl, detailRoute.url, detailPage.continuation);
      else next = await api.ytmBrowse(hl, gl, detailRoute.url, detailPage.continuation);
      setDetailPage((prev) => (prev ? mergePages(prev, next) : next));
    } catch {
      showToast(t.errorLoading);
    } finally {
      setDetailLoadingMore(false);
    }
  }, [detailRoute, detailPage?.continuation, detailLoadingMore, hl, gl, showToast, t.errorLoading]);

  const handleChipClick = useCallback(
    async (chip: FeedChip) => {
      if (!chip.token) {
        if (chip.title) runSearch(chip.title);
        return;
      }
      setFeedLoading(true);
      setFeedError(null);
      try {
        if (chip.token.startsWith("karaoke_mood:")) {
          const moodId = chip.token.slice("karaoke_mood:".length) || "all";
          setActiveKaraokeMood(moodId);
          const res = await api.ytKaraoke(hl, gl, moodId);
          setFeedPage(res);
          return;
        }
        const isKaraoke = settings.searchSource === "karaoke";
        const res =
          activeSearchQuery && (settings.searchSource === "youtube" || isKaraoke)
            ? await api.ytSearch(hl, gl, "", chip.token, undefined, isKaraoke)
            : settings.searchSource === "ytmusic" || section === "ytmusic"
            ? await api.ytmHome(hl, gl, chip.token)
            : await api.ytSearch(hl, gl, "", chip.token, undefined, isKaraoke);
        setFeedPage((prev) => ({
          ...res,
          chips: prev?.chips?.map((c) => ({ ...c, selected: c.title === chip.title })),
        }));
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : String(err));
      } finally {
        setFeedLoading(false);
      }
    },
    [activeSearchQuery, settings.searchSource, section, hl, gl, runSearch],
  );

  const handleSectionCta = useCallback(
    (sec: FeedSection) => {
      const deeplink = sec.header?.ctaDeeplink;
      if (deeplink) {
        if (deeplink.includes("music.youtube.com")) {
          void openDetailRoute({ type: "ytm_browse", url: deeplink, title: sec.header?.title });
        } else if (deeplink.includes("/playlist")) {
          void openDetailRoute({ type: "yt_playlist", url: deeplink, title: sec.header?.title });
        } else {
          void openDetailRoute({ type: "yt_channel", url: deeplink, title: sec.header?.title });
        }
        return;
      }
      if (sec.header?.ctaToken) {
        void handleChipClick({ title: sec.header.title ?? "", token: sec.header.ctaToken });
      }
    },
    [openDetailRoute, handleChipClick],
  );

  // Library mutations
  const isLiked = useCallback((id: string) => liked.some((i) => i.id === id), [liked]);

  const toggleLike = useCallback(
    (item: FeedItem) => {
      setLiked((prev) => {
        const exists = prev.some((i) => i.id === item.id);
        showToast(exists ? t.toastUnliked : t.toastLiked);
        return exists ? prev.filter((i) => i.id !== item.id) : [item, ...prev];
      });
    },
    [showToast, t.toastLiked, t.toastUnliked],
  );

  const copyTextToClipboard = useCallback(async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to textarea fallback (iframe safe)
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }, []);

  const saveRef = useCallback(
    (item: FeedItem) => {
      const url =
        item.kind === "video"
          ? `https://www.youtube.com/watch?v=${item.id}`
          : item.url
          ? item.url.startsWith("http")
            ? item.url
            : `https://www.youtube.com${item.url}`
          : window.location.href;
      void copyTextToClipboard(url).then((ok) => {
        showToast(ok ? (isVi ? "Đã sao chép link" : "Link copied") : url);
      });
    },
    [copyTextToClipboard, showToast, isVi],
  );

  const createPlaylist = useCallback(
    (name: string, initialItems: FeedItem[] = []) => {
      const pl: LocalPlaylist = {
        id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        items: initialItems,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setPlaylists((prev) => [pl, ...prev]);
      showToast(t.toastPlaylistCreated);
      return pl;
    },
    [showToast, t.toastPlaylistCreated],
  );

  const toggleTrackInPlaylist = useCallback(
    (playlistId: string, track: FeedItem) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = pl.items.some((i) => i.id === track.id);
          return {
            ...pl,
            updatedAt: Date.now(),
            items: exists ? pl.items.filter((i) => i.id !== track.id) : [...pl.items, track],
          };
        }),
      );
      showToast(t.toastAddedPlaylist);
    },
    [showToast, t.toastAddedPlaylist],
  );

  const toggleSaveChannel = useCallback(
    (ch: { id: string; title: string; url: string; thumbs?: FeedItem["thumbs"]; subtitle?: string }) => {
      setSavedChannels((prev) => {
        const exists = prev.some((c) => c.id === ch.id);
        return exists ? prev.filter((c) => c.id !== ch.id) : [{ ...ch, savedAt: Date.now() }, ...prev];
      });
    },
    [],
  );

  const itemHandlers: ItemActionHandlers = useMemo(
    () => ({
      onPlay: playItem,
      onOpen: handleOpenItem,
      onPlayNext: (item) => {
        if (item.kind !== "video") return;
        setQueue((prev) => {
          if (prev.length === 0) {
            setQueueIndex(0);
            player.loadVideo(item.id);
            pushHistory(item);
            return [item];
          }
          const next = [...prev];
          next.splice(Math.min(queueIndex + 1, next.length), 0, item);
          return next;
        });
        showToast(t.toastPlayNext);
      },
      onAddToQueue: (item) => {
        if (item.kind !== "video") return;
        setQueue((prev) => {
          if (prev.length === 0) {
            setQueueIndex(0);
            player.loadVideo(item.id);
            pushHistory(item);
            return [item];
          }
          return [...prev, item];
        });
        showToast(t.toastAddedQueue);
      },
      onAddToPlaylist: (item) => {
        if (item.kind === "video") setPlaylistModalTrack(item);
      },
      onToggleLike: toggleLike,
      onSaveRef: saveRef,
      isLiked,
    }),
    [playItem, handleOpenItem, queueIndex, player, pushHistory, showToast, t.toastPlayNext, t.toastAddedQueue, toggleLike, saveRef, isLiked],
  );

  // Global keyboard shortcuts matching ShortcutsModal (F1)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);

      if (e.key === "F1") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        if (shortcutsOpen) return setShortcutsOpen(false);
        if (filterOpen) return setFilterOpen(false);
        if (eqOpen) return setEqOpen(false);
        if (speedPitchOpen) return setSpeedPitchOpen(false);
        if (playlistModalTrack) return setPlaylistModalTrack(null);
        if (suggestOpen) return setSuggestOpen(false);
        if (videoFullscreen) return closeVideoFullscreen();
        if (nowPlayingOpen) return setNowPlayingOpen(false);
        if (signInOpen) return setSignInOpen(false);
        return;
      }
      if (e.key === "F5" || (e.ctrlKey && e.key.toLowerCase() === "r")) {
        e.preventDefault();
        void loadFeed(true);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        if (currentTrack) setNowPlayingOpen((v) => !v);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        setSidebarOpen((v) => !v);
        return;
      }
      if (e.ctrlKey && e.key === "ArrowLeft") {
        e.preventDefault();
        prevTrack();
        return;
      }
      if (e.ctrlKey && e.key === "ArrowRight") {
        e.preventDefault();
        nextTrack();
        return;
      }
      if (e.ctrlKey && e.key === "ArrowUp") {
        e.preventDefault();
        handleVolumeChange(settings.volume + 5);
        return;
      }
      if (e.ctrlKey && e.key === "ArrowDown") {
        e.preventDefault();
        handleVolumeChange(settings.volume - 5);
        return;
      }

      if (inInput) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === " " || e.key.toLowerCase() === "k") {
        if (currentTrack) {
          e.preventDefault();
          player.togglePlay();
        }
      } else if (e.key.toLowerCase() === "j" || e.key === "ArrowLeft") {
        if (currentTrack) {
          e.preventDefault();
          player.seekTo(Math.max(0, player.currentTime - 10));
        }
      } else if (e.key.toLowerCase() === "l" || e.key === "ArrowRight") {
        if (currentTrack) {
          e.preventDefault();
          player.seekTo(Math.min(player.duration || player.currentTime + 10, player.currentTime + 10));
        }
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        player.toggleMute();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    shortcutsOpen,
    filterOpen,
    eqOpen,
    speedPitchOpen,
    playlistModalTrack,
    suggestOpen,
    videoFullscreen,
    closeVideoFullscreen,
    nowPlayingOpen,
    signInOpen,
    currentTrack,
    player,
    prevTrack,
    nextTrack,
    handleVolumeChange,
    settings.volume,
    loadFeed,
  ]);

  const navigateSection = (next: MainSection) => {
    setSection(next);
    setDetailRoute(null);
    setSignInOpen(false);
    setActiveSearchQuery("");
    setActiveSearchParams(undefined);
    setMobileMenuOpen(false);
  };

  const handleDirectYouTubeUrl = (raw: string): boolean => {
    try {
      const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const parsed = new URL(candidate);
      if (parsed.hostname === "music.youtube.com" && (parsed.pathname === "/" || parsed.pathname === "")) {
        navigateSection("ytmusic");
        return true;
      }
      if (
        (parsed.hostname === "www.youtube.com" || parsed.hostname === "youtube.com") &&
        (parsed.pathname === "/" || parsed.pathname === "")
      ) {
        navigateSection("discover");
        return true;
      }
      const ytVideoId =
        (parsed.hostname.endsWith("youtube.com") && parsed.pathname === "/watch"
          ? parsed.searchParams.get("v")
          : parsed.hostname === "youtu.be"
          ? parsed.pathname.slice(1).split("/")[0]
          : null) ?? "";
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(ytVideoId)) {
        playItem({
          kind: "video",
          id: ytVideoId,
          title: `YouTube ${ytVideoId}`,
          url: `https://www.youtube.com/watch?v=${ytVideoId}`,
        });
        setNowPlayingOpen(true);
        return true;
      }
    } catch {
      // not a URL
    }
    return false;
  };

  const handleSubmitCookie = async (raw: string) => {
    const res = await api.verifyAccount(raw, hl, gl);
    const cookieToSave = res.normalizedCookie ?? raw;
    setAuthCookieHeader(cookieToSave);
    setAuthCookie(cookieToSave);
    storage.saveAuthCookie(cookieToSave);
    const info: StoredAccountInfo = {
      signedIn: res.signedIn,
      name: res.name,
      handle: res.handle,
      avatar: res.avatar,
      cookieCount: res.cookieCount,
      hasAuthToken: res.hasAuthToken,
    };
    setAccountInfo(info);
    storage.saveAccountInfo(info);
    showToast(
      res.name
        ? isVi
          ? `Đã đăng nhập: ${res.name}`
          : `Signed in as ${res.name}`
        : isVi
        ? `Đã lưu ${res.cookieCount} cookie YouTube`
        : `Saved ${res.cookieCount} YouTube cookies`,
    );
    void loadFeed(true);
  };

  const handleVerifyCurrentCookie = async () => {
    if (!authCookie) return;
    await handleSubmitCookie(authCookie);
  };

  const handleSignOutCookie = () => {
    setAuthCookieHeader("");
    setAuthCookie("");
    storage.saveAuthCookie("");
    setAccountInfo(null);
    storage.saveAccountInfo(null);
    showToast(isVi ? "Đã đăng xuất phiên Cookie" : "Signed out");
    void loadFeed(true);
  };

  const activeLocalPlaylist = useMemo(
    () => (detailRoute?.type === "local_playlist" ? playlists.find((p) => p.id === detailRoute.localId) : undefined),
    [detailRoute, playlists],
  );

  const isDetailChannelSaved = useMemo(() => {
    const cid = detailPage?.pageHeader?.channelId;
    return cid ? savedChannels.some((c) => c.id === cid) : false;
  }, [detailPage?.pageHeader?.channelId, savedChannels]);

  const navGroup1: Array<{ id: MainSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "discover", label: t.sectionDiscover, icon: MonitorPlay },
    { id: "ytmusic", label: t.sectionYtMusic, icon: PlayCircle },
    { id: "library", label: t.sectionLibrary, icon: Library },
  ];
  const navGroup2: Array<{ id: MainSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "play_again", label: t.sectionPlayAgain, icon: History },
    { id: "settings", label: t.sectionSettings, icon: Settings },
  ];

  const renderNavBtn = (item: { id: MainSection; label: string; icon: React.ComponentType<{ className?: string }> }) => {
    const Icon = item.icon;
    const active = section === item.id && !detailRoute && !activeSearchQuery;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => navigateSection(item.id)}
        title={item.label}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left text-[13px] font-medium transition-colors ${
          active ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]/70"
        }`}
        style={
          active
            ? { backgroundColor: "color-mix(in srgb, var(--ym-accent) 16%, transparent)" }
            : undefined
        }
      >
        <Icon className="h-[19px] w-[19px] shrink-0" />
        {(sidebarOpen || mobileMenuOpen) && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--ym-surface-dim)]">
      {/* Header: Hamburger + Red YouTube v9.9.9.9 Logo */}
      <div className="flex h-14 shrink-0 items-center gap-3 px-3.5">
        <button
          type="button"
          onClick={() => {
            if (window.innerWidth < 1024) setMobileMenuOpen(false);
            else setSidebarOpen((v) => !v);
          }}
          aria-label={sidebarOpen ? t.collapseMenu : t.expandMenu}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
        >
          <Menu className="h-5 w-5" />
        </button>
        {(sidebarOpen || mobileMenuOpen) && (
          <button
            type="button"
            onClick={() => navigateSection("discover")}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <YMusicLogo size={28} className="shrink-0" />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[14.5px] font-bold text-[var(--ym-ink-strong)]">{t.appName}</div>
              <div className="text-[10.5px] font-medium text-[var(--ym-ink-secondary)]">{t.appVersion}</div>
            </div>
          </button>
        )}
      </div>

      {/* Scrollable Nav Groups */}
      <nav className="flex-1 space-y-2 overflow-y-auto px-2.5 py-2">
        <div className="space-y-0.5">{navGroup1.map(renderNavBtn)}</div>

        <div className="my-2 border-t border-[var(--ym-divider)]" />

        <div className="space-y-0.5">{navGroup2.map(renderNavBtn)}</div>

        <div className="my-2 border-t border-[var(--ym-divider)]" />
        <a
          href="https://github.com/vu141285-commits/karaoke/issues"
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center gap-3.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[var(--ym-ink-soft)] transition-colors hover:bg-[var(--ym-placeholder)]/70 hover:text-[var(--ym-ink-strong)]"
        >
          <MessageSquare className="h-[17px] w-[17px] shrink-0" />
          {(sidebarOpen || mobileMenuOpen) && <span className="truncate">{isVi ? "Phản hồi" : "Feedback"}</span>}
        </a>

        {(sidebarOpen || mobileMenuOpen) && playlists.length > 0 && (
          <>
            <div className="my-2 border-t border-[var(--ym-divider)]" />
            <div className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ym-ink-secondary)]">
              {t.libraryPlaylists}
            </div>
            <div className="space-y-0.5 pb-4">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => void openDetailRoute({ type: "local_playlist", url: "", title: pl.name, localId: pl.id })}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)]/70 hover:text-[var(--ym-ink-strong)]"
                >
                  <ListMusic className="h-4 w-4 shrink-0" />
                  <span className="truncate">{pl.name}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </nav>
    </div>
  );

  const hasSearchFilters = Boolean(activeSearchQuery && feedPage?.filterGroups && feedPage.filterGroups.length > 0);
  const sectionTitle =
    activeSearchQuery
      ? `${settings.searchSource === "karaoke" ? (isVi ? "Karaoke cho" : "Karaoke results for") : t.searchResultsFor}: "${activeSearchQuery}"`
      : section === "discover"
      ? discoverTab === "home" || discoverTab === "karaoke"
        ? isVi
          ? "Karaoke Hot nhất & Hay nhất"
          : "Trending & Best Karaoke"
        : t.sectionDiscover
      : section === "ytmusic"
      ? t.sectionYtMusic
      : section === "library"
      ? t.sectionLibrary
      : section === "play_again"
      ? t.sectionPlayAgain
      : section === "downloads"
      ? t.sectionDownloads
      : t.sectionSettings;

  const toggleLightDark = () => {
    const next = settings.theme === "light" ? "amoled" : "light";
    updateSettings({ theme: next });
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--ym-surface)] text-[var(--ym-ink)]">
      {/* Persistent single-instance YouTube IFrame wrapper */}
      <div
        ref={playerWrapperRef}
        className="overflow-hidden bg-black"
        style={{ position: "fixed", top: -100, left: -100, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
      >
        <div id={PLAYER_ELEMENT_ID} className="h-full w-full" />
      </div>

      {/* Main Split Shell above PlayerBar */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden shrink-0 border-r border-[var(--ym-divider)] transition-all duration-200 lg:block ${
            sidebarOpen ? "w-[236px]" : "w-[68px]"
          }`}
        >
          {sidebarContent}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div className="w-[248px] max-w-[80vw] border-r border-[var(--ym-divider)] shadow-2xl">
              {sidebarContent}
            </div>
            <div className="flex-1 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Content Column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Single Clean Top Header for YouTube & YouTube Music */}
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--ym-divider)] bg-[var(--ym-surface-dim)] px-3 sm:px-4">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t.expandMenu}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (detailRoute) setDetailRoute(null);
                else if (activeSearchQuery) clearSearch();
              }}
              title={t.back}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)] sm:flex"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void loadFeed(true)}
              title={t.refresh}
              aria-label={t.refresh}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
            >
              <RefreshCw className={`h-4 w-4 ${feedLoading ? "animate-spin" : ""}`} />
            </button>

            {/* Unified YouTube & YT Music Search Bar (also accepts YouTube video URLs) */}
            <div ref={searchBoxRef} className="relative flex min-w-0 flex-1 items-center">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const raw = searchInput.trim();
                  if (!raw) return;
                  if (handleDirectYouTubeUrl(raw)) {
                    setSuggestOpen(false);
                    return;
                  }
                  runSearch(raw);
                }}
                className="flex w-full max-w-2xl items-center overflow-hidden rounded-full border border-[var(--ym-divider)] bg-[var(--ym-field-pill)] focus-within:border-[var(--ym-accent)]"
              >
                <Search className="ml-3.5 h-4 w-4 shrink-0 text-[var(--ym-ink-secondary)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchInput}
                  onFocus={() => setSuggestOpen(true)}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setSuggestOpen(true);
                  }}
                  placeholder={
                    settings.searchSource === "karaoke"
                      ? isVi
                        ? "Tìm bài hát karaoke, tone nam/nữ, bolero..."
                        : "Search karaoke songs, beats, instrumentals..."
                      : isVi
                      ? "Tìm bài hát, video hoặc dán link YouTube..."
                      : "Search songs, videos or paste YouTube link..."
                  }
                  className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-sm text-[var(--ym-ink-strong)] outline-none placeholder:text-[var(--ym-ink-secondary)]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label={t.searchClear}
                    className="p-1.5 text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="hidden h-4 w-px bg-[var(--ym-divider)] md:block" />
                <div className="hidden shrink-0 items-center p-0.5 md:flex">
                  {(["ytmusic", "youtube", "karaoke"] as SearchSource[]).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => {
                        updateSettings({ searchSource: src });
                        if (src === "karaoke" && !activeSearchQuery) {
                          setDetailRoute(null);
                          setSection("discover");
                          setDiscoverTab("karaoke");
                        }
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        settings.searchSource === src
                          ? "bg-[var(--ym-accent)] text-white"
                          : "text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)]"
                      }`}
                    >
                      {src === "ytmusic"
                        ? t.searchYtMusic
                        : src === "karaoke"
                        ? t.searchKaraoke
                        : t.searchYouTube}
                    </button>
                  ))}
                </div>
              </form>

              {suggestOpen && suggestions.length > 0 && (
                <div className="absolute top-10 right-0 left-0 z-30 max-w-2xl overflow-hidden rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] py-1 shadow-2xl">
                  {suggestions.slice(0, 8).map((sg) => (
                    <button
                      key={sg}
                      type="button"
                      onClick={() => runSearch(sg)}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ym-ink-secondary)]" />
                      <span className="truncate">{sg}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Action Pills */}
            <div className="flex shrink-0 items-center gap-1.5">
              {hasSearchFilters && (
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  title={isVi ? "Bộ lọc tìm kiếm" : "Search filters"}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--ym-divider)] px-2.5 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
                >
                  <Filter className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
                  <span className="hidden lg:inline">{isVi ? "Lọc" : "Filter"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const url = currentTrack
                    ? `https://www.youtube.com/watch?v=${currentTrack.id}`
                    : window.location.href;
                  void copyTextToClipboard(url).then((ok) => {
                    showToast(
                      ok
                        ? currentTrack
                          ? isVi
                            ? "Đã sao chép link bài hát"
                            : "Track link copied"
                          : isVi
                          ? "Đã sao chép link trang"
                          : "Page link copied"
                        : url,
                    );
                  });
                }}
                title={currentTrack ? (isVi ? "Sao chép link bài đang phát" : "Copy current track link") : (isVi ? "Sao chép link" : "Copy link")}
                className="hidden h-8 items-center gap-1.5 rounded-full bg-[var(--ym-accent)] px-3 text-xs font-semibold text-white hover:opacity-90 sm:inline-flex"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>{isVi ? "Copy link" : "Copy link"}</span>
              </button>

              <button
                type="button"
                onClick={() => setEqOpen(true)}
                className="hidden h-8 items-center gap-1.5 rounded-full border border-[var(--ym-divider)] bg-[var(--ym-settings-card)] px-3 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)] md:inline-flex"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
                <span>DSP EQ</span>
              </button>

              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                  authCookie
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-[var(--ym-divider)] bg-[var(--ym-settings-card)] text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)]"
                }`}
              >
                {accountInfo?.avatar ? (
                  <img src={accountInfo.avatar} alt="" className="h-4 w-4 rounded-full object-cover" />
                ) : (
                  <Cookie className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{authCookie ? (accountInfo?.name ? accountInfo.name.split(" ")[0] : "Cookie") : "Cookie"}</span>
              </button>

              <button
                type="button"
                onClick={() => navigateSection("settings")}
                title={isVi ? "SponsorBlock & AdGuard" : "SponsorBlock & AdGuard"}
                className="hidden h-8 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20 xl:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>AdGuard</span>
              </button>

              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                title={isVi ? "Phím tắt (F1)" : "Keyboard shortcuts (F1)"}
                aria-label="Shortcuts"
                className="hidden h-8 w-8 items-center justify-center rounded-full text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)] lg:flex"
              >
                <Keyboard className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleLightDark}
                title={settings.theme === "light" ? t.themeAmoled : t.themeLight}
                aria-label="Toggle theme"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
              >
                {settings.theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                title={isVi ? "Đăng nhập" : "Sign in"}
                className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
              >
                {accountInfo?.avatar ? (
                  <img src={accountInfo.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <UserCircle2 className="h-5 w-5" />
                )}
              </button>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
            {detailRoute ? (
              <DetailView
                route={detailRoute}
                page={detailPage}
                localPlaylist={activeLocalPlaylist}
                loading={detailLoading}
                loadingMore={detailLoadingMore}
                error={detailError}
                currentVideoId={currentTrack?.id}
                isChannelSaved={isDetailChannelSaved}
                t={t}
                handlers={itemHandlers}
                onBack={() => setDetailRoute(null)}
                onPlayAll={playAll}
                onTabSelect={(tab: PageTab) => {
                  if (tab.url) {
                    void openDetailRoute({ ...detailRoute, url: tab.url });
                  }
                }}
                onChipClick={(chip) => void handleChipClick(chip)}
                onLoadMore={() => void handleDetailLoadMore()}
                onRetry={() => void openDetailRoute(detailRoute)}
                onSectionCta={handleSectionCta}
                onToggleSaveChannel={toggleSaveChannel}
                onSaveAsLocalPlaylist={(title, items) => createPlaylist(title, items)}
                onRemoveFromLocalPlaylist={(pid, itemId) =>
                  setPlaylists((prev) =>
                    prev.map((pl) => (pl.id === pid ? { ...pl, items: pl.items.filter((i) => i.id !== itemId) } : pl)),
                  )
                }
                onDeleteLocalPlaylist={(pid) => {
                  setPlaylists((prev) => prev.filter((pl) => pl.id !== pid));
                  setDetailRoute(null);
                }}
              />
            ) : (
              <>
                {/* Page Title + Subtabs */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-1">
                  <h1 className="truncate text-xl font-bold tracking-tight text-[var(--ym-ink-strong)] sm:text-2xl">
                    {sectionTitle}
                  </h1>
                  {activeSearchQuery && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="rounded-md border border-[var(--ym-divider)] px-2.5 py-1 text-xs font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
                    >
                      {t.searchClear}
                    </button>
                  )}
                </div>

                {/* Compact Search Source Switcher (visible on narrow screens / split preview) */}
                <div className="mb-3 flex flex-wrap items-center gap-1.5 px-1 md:hidden">
                  {(["ytmusic", "youtube", "karaoke"] as SearchSource[]).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => {
                        updateSettings({ searchSource: src });
                        if (src === "karaoke" && !activeSearchQuery) {
                          setDetailRoute(null);
                          setSection("discover");
                          setDiscoverTab("karaoke");
                        }
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        settings.searchSource === src
                          ? "border-[var(--ym-accent)] bg-[var(--ym-accent)] text-white"
                          : "border-[var(--ym-divider)] bg-[var(--ym-settings-card)] text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)]"
                      }`}
                    >
                      {src === "ytmusic"
                        ? t.searchYtMusic
                        : src === "karaoke"
                        ? t.searchKaraoke
                        : t.searchYouTube}
                    </button>
                  ))}
                </div>

                {!activeSearchQuery && section === "discover" && (
                  <div className="no-scrollbar mb-5 flex gap-1.5 overflow-x-auto border-b border-[var(--ym-divider)] pb-2">
                    {([
                      { id: "home", label: t.tabHome },
                      { id: "trending", label: t.tabTrending },
                      { id: "karaoke", label: t.tabKaraoke },
                      { id: "recommended", label: t.tabRecommended },
                      { id: "top_tracks", label: t.tabTopTracks },
                    ] as Array<{ id: DiscoverTab; label: string }>).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setDiscoverTab(tab.id);
                          if (tab.id === "karaoke") {
                            updateSettings({ searchSource: "karaoke" });
                          }
                        }}
                        className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          discoverTab === tab.id
                            ? "bg-[var(--ym-accent)] text-white"
                            : "bg-[var(--ym-settings-card)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {!activeSearchQuery && section === "ytmusic" && (
                  <div className="no-scrollbar mb-5 flex gap-1.5 overflow-x-auto border-b border-[var(--ym-divider)] pb-2">
                    {([
                      { id: "home", label: t.tabHome },
                      { id: "explore", label: t.tabExplore },
                      { id: "charts", label: t.tabCharts },
                      { id: "new_releases", label: t.tabNewReleases },
                    ] as Array<{ id: YtMusicTab; label: string }>).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setYtMusicTab(tab.id)}
                        className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          ytMusicTab === tab.id
                            ? "bg-[var(--ym-accent)] text-white"
                            : "bg-[var(--ym-settings-card)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Section Body */}
                {activeSearchQuery || section === "discover" || section === "ytmusic" ? (
                  <FeedView
                    page={feedPage}
                    loading={feedLoading}
                    loadingMore={feedLoadingMore}
                    error={feedError}
                    currentVideoId={currentTrack?.id}
                    t={t}
                    handlers={itemHandlers}
                    onChipClick={(chip) => void handleChipClick(chip)}
                    onLoadMore={() => void handleLoadMoreFeed()}
                    onRetry={() => void loadFeed(true)}
                    onSectionCta={handleSectionCta}
                  />
                ) : section === "library" ? (
                  <LibraryView
                    playlists={playlists}
                    liked={liked}
                    savedChannels={savedChannels}
                    currentVideoId={currentTrack?.id}
                    t={t}
                    handlers={itemHandlers}
                    onCreatePlaylist={(name) => createPlaylist(name)}
                    onOpenLocalPlaylist={(pl) =>
                      void openDetailRoute({ type: "local_playlist", url: "", title: pl.name, localId: pl.id })
                    }
                    onDeletePlaylist={(pid) => setPlaylists((prev) => prev.filter((p) => p.id !== pid))}
                    onOpenChannel={(ch) =>
                      void openDetailRoute({
                        type: ch.url.includes("music.youtube.com") ? "ytm_browse" : "yt_channel",
                        url: ch.url,
                        title: ch.title,
                      })
                    }
                    onRemoveChannel={(id) => setSavedChannels((prev) => prev.filter((c) => c.id !== id))}
                    onPlayAll={playAll}
                  />
                ) : section === "play_again" ? (
                  <HistoryView
                    entries={history}
                    currentVideoId={currentTrack?.id}
                    t={t}
                    handlers={itemHandlers}
                    onPlayAll={(items) => playAll(items, false)}
                    onClearHistory={() => {
                      setHistory([]);
                      showToast(t.settingsClearHistoryDone);
                    }}
                  />
                ) : (
                  <SettingsView
                    settings={settings}
                    t={t}
                    onUpdate={updateSettings}
                    onOpenEq={() => setEqOpen(true)}
                    onOpenSpeedPitch={() => setSpeedPitchOpen(true)}
                    onOpenShortcuts={() => setShortcutsOpen(true)}
                    onClearHistory={() => {
                      setHistory([]);
                      showToast(t.settingsClearHistoryDone);
                    }}
                    onResetSettings={() => {
                      setSettings(DEFAULT_SETTINGS);
                      player.setVolume(DEFAULT_SETTINGS.volume);
                      player.setPlaybackRate(DEFAULT_SETTINGS.playbackRate);
                      setAudioOnly(DEFAULT_SETTINGS.audioOnlyDefault);
                    }}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Fullscreen Now Playing Overlay */}
      {currentTrack && (
        <NowPlayingView
          open={nowPlayingOpen}
          videoFullscreen={videoFullscreen}
          isNativeFullscreen={isNativeFullscreen}
          track={currentTrack}
          details={videoDetails}
          queue={queue}
          queueIndex={queueIndex}
          related={relatedTracks}
          isPlaying={player.isPlaying}
          isBuffering={player.isBuffering}
          currentTime={player.currentTime}
          duration={player.duration}
          shuffle={shuffle}
          loopMode={loopMode}
          audioOnly={audioOnly}
          playbackRate={settings.playbackRate}
          sleepRemainingSec={sleepRemainingSec}
          sponsorSegments={sponsorSegments}
          sponsorEnabled={settings.sponsorBlockEnabled}
          liked={isLiked(currentTrack.id)}
          activeTab={nowPlayingTab}
          comments={comments}
          commentsLoading={commentsLoading}
          commentsHasMore={Boolean(commentsContinuation)}
          queueLoadingMore={queueLoadingMore}
          isVi={isVi}
          videoStageRef={videoStageRef}
          t={t}
          onTabChange={setNowPlayingTab}
          onLoadMoreComments={() => void loadComments(commentsContinuation, true)}
          onLoadMoreQueue={() => void loadMoreQueueTracks("queue")}
          onLoadMoreRelated={() => void loadMoreQueueTracks("related")}
          onOpenEq={() => setEqOpen(true)}
          onOpenSpeedPitch={() => setSpeedPitchOpen(true)}
          onClose={() => closeVideoFullscreen()}
          onEnterFullscreen={openVideoFullscreen}
          onMinimizeFullscreen={minimizeVideoFullscreen}
          onToggleNativeFullscreen={toggleNativeFullscreen}
          onCloseFullscreen={closeVideoFullscreen}
          onTogglePlay={player.togglePlay}
          onPrev={prevTrack}
          onNext={nextTrack}
          onSeek={player.seekTo}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleLoop={cycleLoop}
          onToggleAudioOnly={() => {
            const next = !audioOnly;
            setAudioOnly(next);
            if (next && videoFullscreenRef.current) {
              minimizeVideoFullscreen();
            }
          }}
          onRateChange={handleRateChange}
          onSetSleepMinutes={setSleepMinutes}
          onToggleLike={() => toggleLike(currentTrack)}
          onAddToPlaylist={(item) => setPlaylistModalTrack(item)}
          onSaveRef={saveRef}
          onPlayQueueIndex={playQueueIndex}
          onRemoveQueueIndex={(idx) => {
            setQueue((prev) => prev.filter((_, i) => i !== idx));
            if (idx < queueIndex) setQueueIndex((q) => q - 1);
            else if (idx === queueIndex && queue.length <= 1) setQueueIndex(-1);
          }}
          onMoveQueueItem={(from, to) => {
            setQueue((prev) => {
              const copy = [...prev];
              const [moved] = copy.splice(from, 1);
              copy.splice(to, 0, moved);
              return copy;
            });
            if (queueIndex === from) setQueueIndex(to);
            else if (from < queueIndex && to >= queueIndex) setQueueIndex((q) => q - 1);
            else if (from > queueIndex && to <= queueIndex) setQueueIndex((q) => q + 1);
          }}
          onClearQueue={() => {
            if (currentTrack) {
              setQueue([currentTrack]);
              setQueueIndex(0);
            }
          }}
          onPlayRelated={(item) => playItem(item, relatedTracks, false)}
          onOpenChannel={(url, title) =>
            void openDetailRoute({
              type: url.includes("music.youtube.com") ? "ytm_browse" : "yt_channel",
              url,
              title,
            })
          }
        />
      )}

      {/* Always-visible Bottom Player Bar */}
      <PlayerBar
        track={currentTrack}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={settings.volume}
        muted={player.muted}
        shuffle={shuffle}
        loopMode={loopMode}
        audioOnly={audioOnly}
        playbackRate={settings.playbackRate}
        sleepRemainingSec={sleepRemainingSec}
        sponsorSegments={sponsorSegments}
        sponsorEnabled={settings.sponsorBlockEnabled}
        nowPlayingOpen={nowPlayingOpen}
        t={t}
        onTogglePlay={player.togglePlay}
        onPrev={prevTrack}
        onNext={nextTrack}
        onSeek={player.seekTo}
        onVolumeChange={handleVolumeChange}
        onToggleMute={player.toggleMute}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleLoop={cycleLoop}
        onToggleAudioOnly={() => setAudioOnly((a) => !a)}
        onRateChange={handleRateChange}
        onSetSleepMinutes={setSleepMinutes}
        onToggleNowPlaying={() => setNowPlayingOpen((o) => !o)}
        onOpenQueue={() => {
          setNowPlayingTab("queue");
          setNowPlayingOpen(true);
        }}
        onOpenEq={() => setEqOpen(true)}
        onOpenSpeedPitch={() => setSpeedPitchOpen(true)}
      />

      {/* Modals */}
      <PlaylistModal
        track={playlistModalTrack}
        playlists={playlists}
        t={t}
        onClose={() => setPlaylistModalTrack(null)}
        onToggleTrackInPlaylist={toggleTrackInPlaylist}
        onCreatePlaylistWithTrack={(name, track) => {
          createPlaylist(name, [track]);
          setPlaylistModalTrack(null);
        }}
      />

      <EqualizerModal
        open={eqOpen}
        dsp={settings.dsp}
        isVi={isVi}
        onChange={(dsp: DspSettings) => updateSettings({ dsp })}
        onClose={() => setEqOpen(false)}
      />

      <SpeedPitchModal
        open={speedPitchOpen}
        volume={settings.volume}
        speed={settings.playbackRate}
        pitch={settings.pitch}
        isVi={isVi}
        onVolumeChange={handleVolumeChange}
        onSpeedChange={handleRateChange}
        onPitchChange={(pitch) => updateSettings({ pitch })}
        onClose={() => setSpeedPitchOpen(false)}
      />

      <SearchFilterModal
        open={filterOpen}
        groups={feedPage?.filterGroups ?? []}
        isVi={isVi}
        onSelect={(params) => {
          if (activeSearchQuery) {
            setActiveSearchParams(params);
          }
        }}
        onClose={() => setFilterOpen(false)}
      />

      <ShortcutsModal open={shortcutsOpen} isVi={isVi} onClose={() => setShortcutsOpen(false)} />

      <SignInView
        open={signInOpen}
        isVi={isVi}
        account={accountInfo}
        hasCookie={Boolean(authCookie)}
        onBack={() => setSignInOpen(false)}
        onSubmitCookie={handleSubmitCookie}
        onVerifyCurrent={handleVerifyCurrentCookie}
        onSignOut={handleSignOutCookie}
      />

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] px-4 py-2 text-xs font-medium text-[var(--ym-ink-strong)] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
