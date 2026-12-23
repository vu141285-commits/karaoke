import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ExternalLink,
  Gauge,
  Headphones,
  Heart,
  Link2,
  ListMusic,
  Loader2,
  Maximize2,
  Minimize,
  Minimize2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type { Dict } from "../lib/i18n";
import { formatTime, pickBestThumb } from "../lib/theme";
import type { CommentItem, FeedItem, LoopMode, SponsorSegment, VideoDetails } from "../types/ymusic";
import { SeekBar } from "./PlayerBar";

interface NowPlayingViewProps {
  open: boolean;
  videoFullscreen: boolean;
  isNativeFullscreen: boolean;
  track: FeedItem;
  details: VideoDetails | null;
  queue: FeedItem[];
  queueIndex: number;
  related: FeedItem[];
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  loopMode: LoopMode;
  audioOnly: boolean;
  playbackRate: number;
  sleepRemainingSec: number | null;
  sponsorSegments: SponsorSegment[];
  sponsorEnabled: boolean;
  liked: boolean;
  activeTab: "queue" | "related" | "details" | "comments";
  comments: CommentItem[];
  commentsLoading: boolean;
  commentsHasMore: boolean;
  queueLoadingMore?: boolean;
  isVi: boolean;
  videoStageRef: React.RefObject<HTMLDivElement | null>;
  t: Dict;
  onTabChange: (tab: "queue" | "related" | "details" | "comments") => void;
  onLoadMoreComments: () => void;
  onLoadMoreQueue?: () => void;
  onLoadMoreRelated?: () => void;
  onOpenEq: () => void;
  onOpenSpeedPitch: () => void;
  onClose: () => void;
  onEnterFullscreen: () => void;
  onMinimizeFullscreen: () => void;
  onToggleNativeFullscreen: () => void;
  onCloseFullscreen: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleLoop: () => void;
  onToggleAudioOnly: () => void;
  onRateChange: (rate: number) => void;
  onSetSleepMinutes: (min: number | null) => void;
  onToggleLike: () => void;
  onAddToPlaylist: (item: FeedItem) => void;
  onSaveRef: (item: FeedItem) => void;
  onPlayQueueIndex: (index: number) => void;
  onRemoveQueueIndex: (index: number) => void;
  onMoveQueueItem: (from: number, to: number) => void;
  onClearQueue: () => void;
  onPlayRelated: (item: FeedItem) => void;
  onOpenChannel: (channelUrl: string, title?: string) => void;
}

const SLEEP_OPTIONS = [5, 15, 30, 45, 60];

export function NowPlayingView({
  open,
  videoFullscreen,
  isNativeFullscreen,
  track,
  details,
  queue,
  queueIndex,
  related,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  shuffle,
  loopMode,
  audioOnly,
  playbackRate,
  sleepRemainingSec,
  sponsorSegments,
  sponsorEnabled,
  liked,
  activeTab,
  comments,
  commentsLoading,
  commentsHasMore,
  queueLoadingMore = false,
  isVi,
  videoStageRef,
  t,
  onTabChange,
  onLoadMoreComments,
  onLoadMoreQueue,
  onLoadMoreRelated,
  onOpenEq,
  onOpenSpeedPitch,
  onClose,
  onEnterFullscreen,
  onMinimizeFullscreen,
  onToggleNativeFullscreen,
  onCloseFullscreen,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleLoop,
  onToggleAudioOnly,
  onRateChange,
  onSetSleepMinutes,
  onToggleLike,
  onAddToPlaylist,
  onSaveRef,
  onPlayQueueIndex,
  onRemoveQueueIndex,
  onMoveQueueItem,
  onClearQueue,
  onPlayRelated,
  onOpenChannel,
}: NowPlayingViewProps) {
  const [sleepOpen, setSleepOpen] = useState(false);
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);
  const listSentinelRef = useRef<HTMLDivElement | null>(null);
  const onLoadMoreQueueRef = useRef(onLoadMoreQueue);
  const onLoadMoreRelatedRef = useRef(onLoadMoreRelated);
  onLoadMoreQueueRef.current = onLoadMoreQueue;
  onLoadMoreRelatedRef.current = onLoadMoreRelated;

  useEffect(() => {
    if (!open || (activeTab !== "queue" && activeTab !== "related") || queueLoadingMore) return;
    const root = sidebarScrollRef.current;
    const sentinel = listSentinelRef.current;
    if (!root || !sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          if (activeTab === "queue") onLoadMoreQueueRef.current?.();
          else onLoadMoreRelatedRef.current?.();
        }
      },
      { root, rootMargin: "220px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, activeTab, queue.length, related.length, queueLoadingMore]);

  const handleSidebarScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (queueLoadingMore || (activeTab !== "queue" && activeTab !== "related")) return;
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
      if (activeTab === "queue") onLoadMoreQueueRef.current?.();
      else onLoadMoreRelatedRef.current?.();
    }
  };

  if (!open) return null;

  const canNativeFullscreen =
    typeof document !== "undefined" &&
    Boolean(document.documentElement.requestFullscreen || (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen);

  if (videoFullscreen && !audioOnly) {
    return (
      <div className="fixed inset-0 z-[50] flex h-[100dvh] w-screen flex-col overflow-hidden bg-black">
        {/* Always-visible slim top bar above YouTube iframe so Close is never hidden or intercepted */}
        <div
          className="relative z-[70] flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-black/95 px-3 py-2 text-white"
          style={{
            paddingTop: "max(0.5rem, env(safe-area-inset-top))",
            paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
            paddingRight: "max(0.75rem, env(safe-area-inset-right))",
          }}
        >
          <div className="min-w-0 flex-1 pr-2">
            <div className="truncate text-sm font-semibold leading-tight text-white">
              {details?.title ?? track.title}
            </div>
            {(details?.channelTitle ?? track.channelTitle ?? track.subtitleLine1) && (
              <div className="truncate text-[11px] text-white/60">
                {details?.channelTitle ?? track.channelTitle ?? track.subtitleLine1}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onMinimizeFullscreen}
              title={isVi ? "Thu nhỏ (xem hàng chờ)" : "Minimize (queue)"}
              aria-label={isVi ? "Thu nhỏ" : "Minimize"}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95 sm:px-3"
            >
              <Minimize2 className="h-4 w-4" />
              <span className="hidden sm:inline">{isVi ? "Thu nhỏ" : "Minimize"}</span>
            </button>

            {canNativeFullscreen && (
              <button
                type="button"
                onClick={onToggleNativeFullscreen}
                title={isNativeFullscreen ? (isVi ? "Thoát toàn màn hình trình duyệt" : "Exit browser fullscreen") : (isVi ? "Toàn màn hình trình duyệt" : "Browser fullscreen")}
                aria-label={isNativeFullscreen ? (isVi ? "Thoát toàn màn hình" : "Exit fullscreen") : (isVi ? "Toàn màn hình" : "Fullscreen")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                {isNativeFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={onCloseFullscreen}
              aria-label={t.close}
              title={t.close}
              className="inline-flex h-10 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-rose-500 active:scale-95"
            >
              <X className="h-5 w-5" />
              <span>{t.close}</span>
            </button>
          </div>
        </div>

        {/* Full remaining viewport stage where the single persistent YouTube iframe mounts */}
        <div
          className="relative min-h-0 flex-1 w-full bg-black"
          style={{
            paddingBottom: "env(safe-area-inset-bottom)",
            paddingLeft: "env(safe-area-inset-left)",
            paddingRight: "env(safe-area-inset-right)",
          }}
        >
          <div ref={videoStageRef} className="h-full w-full bg-black" />
        </div>
      </div>
    );
  }

  const largeThumb = pickBestThumb(track.thumbs, 640);

  return (
    <div className="fixed inset-0 bottom-[72px] z-20 flex flex-col overflow-hidden bg-[var(--ym-surface)]">
      {/* Top Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--ym-divider)] px-4">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
        >
          <ChevronDown className="h-5 w-5" />
          <span className="hidden sm:inline">{t.nowPlaying}</span>
        </button>

        {/* Audio / Video Switch */}
        <div className="flex items-center rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface-dim)] p-0.5">
          <button
            type="button"
            onClick={() => audioOnly && onToggleAudioOnly()}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
              !audioOnly
                ? "bg-[var(--ym-surface-elevated)] text-[var(--ym-ink-strong)] shadow-sm"
                : "text-[var(--ym-ink-soft)] hover:text-[var(--ym-ink-strong)]"
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            {t.modeVideo}
          </button>
          <button
            type="button"
            onClick={() => !audioOnly && onToggleAudioOnly()}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
              audioOnly
                ? "bg-[var(--ym-surface-elevated)] text-[var(--ym-accent)] shadow-sm"
                : "text-[var(--ym-ink-soft)] hover:text-[var(--ym-ink-strong)]"
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            {t.modeAudio}
          </button>
        </div>

        <div className="flex items-center gap-1">
          {!audioOnly && (
            <button
              type="button"
              onClick={onEnterFullscreen}
              title={isVi ? "Toàn màn hình" : "Fullscreen"}
              aria-label={isVi ? "Toàn màn hình" : "Fullscreen"}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-surface-dim)] hover:text-[var(--ym-ink-strong)]"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-surface-dim)] hover:text-[var(--ym-ink-strong)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left: Stage + Controls */}
        <div className="flex flex-1 flex-col items-center justify-center gap-5 p-4 sm:p-6 lg:overflow-y-auto">
          {/* Video Stage / Artwork */}
          <div className="relative w-full max-w-[760px]">
            <div
              ref={videoStageRef}
              className={`relative aspect-video w-full overflow-hidden rounded-xl bg-black ${
                audioOnly ? "hidden" : "block"
              }`}
            />

            {audioOnly && (
              <div className="mx-auto flex aspect-square w-full max-w-[340px] flex-col items-center justify-center overflow-hidden rounded-xl bg-[var(--ym-surface-dim)] shadow-xl ring-1 ring-[var(--ym-divider)]">
                {largeThumb ? (
                  <img src={largeThumb} alt={track.title} className="h-full w-full object-cover" />
                ) : (
                  <ListMusic className="h-16 w-16 text-[var(--ym-ink-faint)]" />
                )}
              </div>
            )}
          </div>

          {/* Track Meta + Quick Actions */}
          <div className="w-full max-w-[760px]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="line-clamp-2 text-lg font-semibold tracking-tight text-[var(--ym-ink-strong)] sm:text-xl">
                  {details?.title ?? track.title}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--ym-ink-soft)]">
                  {(details?.channelUrl || track.channelUrl) ? (
                    <button
                      type="button"
                      onClick={() => {
                        const url = details?.channelUrl ?? track.channelUrl;
                        if (url) {
                          onClose();
                          onOpenChannel(url, details?.channelTitle ?? track.channelTitle);
                        }
                      }}
                      className="font-medium hover:text-[var(--ym-accent)] hover:underline"
                    >
                      {details?.channelTitle ?? track.channelTitle ?? track.subtitleLine1}
                    </button>
                  ) : (
                    <span>{details?.channelTitle ?? track.channelTitle ?? track.subtitleLine1}</span>
                  )}
                  {details?.subscribers && (
                    <span className="text-xs text-[var(--ym-ink-secondary)]">• {details.subscribers}</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleLike}
                  className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-1.5 text-xs font-medium transition-colors ${
                    liked
                      ? "border-[var(--ym-accent)] text-[var(--ym-accent)]"
                      : "text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${liked ? "fill-[var(--ym-accent)]" : ""}`} />
                  {details?.likeCount ?? (liked ? t.actionUnlike : t.actionLike)}
                </button>
                <button
                  type="button"
                  onClick={() => onAddToPlaylist(track)}
                  title={t.actionAddPlaylist}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ym-divider)] text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSaveRef(track)}
                  title={t.actionSaveOffline}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ym-divider)] text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                >
                  <Link2 className="h-4 w-4" />
                </button>
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(track.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={isVi ? "Mở trên YouTube" : "Open on YouTube"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ym-divider)] text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            {/* Seekbar & Transport (prominent for audio-only & mobile) */}
            <div className="mt-4">
              <SeekBar
                currentTime={currentTime}
                duration={duration}
                segments={sponsorSegments}
                sponsorEnabled={sponsorEnabled}
                onSeek={onSeek}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              {/* Speed & Sleep Timer */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={onOpenSpeedPitch}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--ym-divider)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                  >
                    <Gauge className="h-3.5 w-3.5" />
                    {playbackRate}x
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenEq}
                  title="DSP Equalizer"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--ym-divider)] px-2.5 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
                  <span className="hidden sm:inline">EQ</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setSleepOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border border-[var(--ym-divider)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--ym-surface-dim)] ${
                      sleepRemainingSec !== null ? "border-[var(--ym-accent)] text-[var(--ym-accent)]" : "text-[var(--ym-ink)]"
                    }`}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    {sleepRemainingSec !== null ? formatTime(sleepRemainingSec) : t.sleepTimer}
                  </button>
                  {sleepOpen && (
                    <div className="absolute bottom-10 left-0 z-30 flex w-36 flex-col overflow-hidden rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] py-1 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          onSetSleepMinutes(null);
                          setSleepOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-surface-dim)]"
                      >
                        {t.sleepTimerOff}
                      </button>
                      {SLEEP_OPTIONS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            onSetSleepMinutes(m);
                            setSleepOpen(false);
                          }}
                          className="px-3 py-1.5 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                        >
                          {m} {t.sleepTimerMinutes}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Transport */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className={`flex h-9 w-9 items-center justify-center rounded-md ${
                    shuffle ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-surface-dim)]"
                  }`}
                >
                  <Shuffle className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onPrev}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                >
                  <SkipBack className="h-5 w-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ym-accent)] text-white shadow transition-transform active:scale-95"
                >
                  {isBuffering ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                >
                  <SkipForward className="h-5 w-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onCycleLoop}
                  className={`flex h-9 w-9 items-center justify-center rounded-md ${
                    loopMode !== "off" ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-surface-dim)]"
                  }`}
                >
                  {loopMode === "one" ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
                </button>
              </div>

              {/* SponsorBlock indicator */}
              <div className="hidden items-center gap-1.5 text-xs text-[var(--ym-ink-secondary)] sm:flex">
                <ShieldCheck className={`h-4 w-4 ${sponsorEnabled && sponsorSegments.length > 0 ? "text-emerald-500" : ""}`} />
                <span>
                  {sponsorEnabled
                    ? sponsorSegments.length > 0
                      ? `SponsorBlock (${sponsorSegments.length})`
                      : "SponsorBlock"
                    : "SponsorBlock Off"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Queue / Related / Details */}
        <aside className="flex w-full shrink-0 flex-col border-t border-[var(--ym-divider)] bg-[var(--ym-surface-dim)]/50 lg:w-[380px] lg:border-l lg:border-t-0">
          <div className="flex h-11 shrink-0 items-center border-b border-[var(--ym-divider)] px-1">
            {(["queue", "related", "details", "comments"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => onTabChange(tab)}
                className={`relative flex-1 py-2.5 text-[11px] font-semibold uppercase tracking-wide transition-colors ${
                  activeTab === tab
                    ? "text-[var(--ym-accent)]"
                    : "text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)]"
                }`}
              >
                {tab === "queue"
                  ? `${t.tabQueue}`
                  : tab === "related"
                  ? t.tabRelated
                  : tab === "details"
                  ? t.tabDetails
                  : details?.commentsCount
                  ? `${isVi ? "Bình luận" : "Comments"} (${details.commentsCount})`
                  : isVi
                  ? "Bình luận"
                  : "Comments"}
                {activeTab === tab && (
                  <span className="absolute right-2 bottom-0 left-2 h-0.5 bg-[var(--ym-accent)]" />
                )}
              </button>
            ))}
          </div>

          <div ref={sidebarScrollRef} onScroll={handleSidebarScroll} className="flex-1 overflow-y-auto p-3">
            {activeTab === "queue" && (
              <div className="space-y-1">
                {queue.length > 1 && (
                  <div className="mb-2 flex justify-end">
                    <button
                      type="button"
                      onClick={onClearQueue}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t.queueClear}
                    </button>
                  </div>
                )}
                {queue.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--ym-ink-secondary)]">{t.queueEmpty}</p>
                ) : (
                  queue.map((item, idx) => {
                    const isCurrent = idx === queueIndex;
                    const th = pickBestThumb(item.thumbs, 120);
                    return (
                      <div
                        key={`${item.id}-${idx}`}
                        onClick={() => onPlayQueueIndex(idx)}
                        className={`group flex cursor-pointer items-center gap-2.5 rounded-md p-2 transition-colors ${
                          isCurrent ? "bg-[var(--ym-placeholder)]" : "hover:bg-[var(--ym-surface-dim)]"
                        }`}
                      >
                        <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded bg-[var(--ym-placeholder)]">
                          {th && <img src={th} alt="" className="h-full w-full object-cover" />}
                          {item.duration && (
                            <span className="absolute right-0.5 bottom-0.5 rounded bg-black/75 px-1 text-[9px] text-white">
                              {item.duration}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`truncate text-xs font-medium ${
                              isCurrent ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink-strong)]"
                            }`}
                          >
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-[var(--ym-ink-secondary)]">
                            {item.channelTitle ?? item.subtitleLine1}
                          </div>
                        </div>
                        <div
                          className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveQueueItem(idx, idx - 1)}
                            className="p-1 text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queue.length - 1}
                            onClick={() => onMoveQueueItem(idx, idx + 1)}
                            className="p-1 text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveQueueIndex(idx)}
                            className="p-1 text-[var(--ym-ink-secondary)] hover:text-red-500"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                {(onLoadMoreQueue && queue.length > 0) && (
                  <div ref={listSentinelRef} className="flex justify-center py-3">
                    <button
                      type="button"
                      disabled={queueLoadingMore}
                      onClick={onLoadMoreQueue}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)] disabled:opacity-60"
                    >
                      {queueLoadingMore && <Loader2 className="h-3 w-3 animate-spin" />}
                      {queueLoadingMore
                        ? isVi
                          ? "Đang tải thêm..."
                          : "Loading more..."
                        : isVi
                        ? "Tải thêm bài vào hàng chờ"
                        : "Load more tracks"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === "related" && (
              <div className="space-y-1">
                {related.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--ym-ink-secondary)]">{t.searchNoResults}</p>
                ) : (
                  related.map((item, idx) => {
                    const th = pickBestThumb(item.thumbs, 120);
                    return (
                      <div
                        key={`${item.id}-${idx}`}
                        onClick={() => onPlayRelated(item)}
                        className="flex cursor-pointer items-center gap-2.5 rounded-md p-2 transition-colors hover:bg-[var(--ym-surface-dim)]"
                      >
                        <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded bg-[var(--ym-placeholder)]">
                          {th && <img src={th} alt="" className="h-full w-full object-cover" />}
                          {item.duration && (
                            <span className="absolute right-0.5 bottom-0.5 rounded bg-black/75 px-1 text-[9px] text-white">
                              {item.duration}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="line-clamp-2 text-xs font-medium text-[var(--ym-ink-strong)]">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-[var(--ym-ink-secondary)]">
                            {item.channelTitle ?? item.subtitleLine1}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {(onLoadMoreRelated && related.length > 0) && (
                  <div ref={listSentinelRef} className="flex justify-center py-3">
                    <button
                      type="button"
                      disabled={queueLoadingMore}
                      onClick={onLoadMoreRelated}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)] disabled:opacity-60"
                    >
                      {queueLoadingMore && <Loader2 className="h-3 w-3 animate-spin" />}
                      {queueLoadingMore
                        ? isVi
                          ? "Đang tải thêm..."
                          : "Loading more..."
                        : isVi
                        ? "Tải thêm đề xuất"
                        : "Load more"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === "details" && (
              <div className="space-y-4">
                {details?.factoids && details.factoids.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {details.factoids.slice(0, 3).map((f, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface)] p-2.5 text-center"
                      >
                        <div className="text-sm font-semibold text-[var(--ym-ink-strong)]">{f.value}</div>
                        <div className="text-[11px] text-[var(--ym-ink-secondary)]">{f.label}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="whitespace-pre-wrap rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface)] p-3 text-xs leading-relaxed text-[var(--ym-ink)]">
                  {details?.description || t.noDescription}
                </div>
              </div>
            )}

            {activeTab === "comments" && (
              <div className="space-y-3">
                {commentsLoading && comments.length === 0 ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--ym-accent)]" />
                  </div>
                ) : comments.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--ym-ink-secondary)]">
                    {isVi ? "Chưa có bình luận hoặc bình luận bị tắt." : "No comments available."}
                  </p>
                ) : (
                  <>
                    {comments.map((c, idx) => {
                      const av = pickBestThumb(c.authorThumbs, 48);
                      return (
                        <div key={`${c.id}-${idx}`} className="flex gap-2.5 rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface)] p-2.5">
                          <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-[var(--ym-placeholder)]">
                            {av && <img src={av} alt="" className="h-full w-full object-cover" />}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="truncate font-semibold text-[var(--ym-ink-strong)]">
                                {c.author ?? "User"}
                              </span>
                              {c.published && (
                                <span className="shrink-0 text-[var(--ym-ink-secondary)]">{c.published}</span>
                              )}
                            </div>
                            <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--ym-ink)]">
                              {c.text}
                            </p>
                            {c.likes && (
                              <div className="text-[10.5px] text-[var(--ym-ink-secondary)]">👍 {c.likes}</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {commentsHasMore && (
                      <button
                        type="button"
                        disabled={commentsLoading}
                        onClick={onLoadMoreComments}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)] disabled:opacity-50"
                      >
                        {commentsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {t.loadMore}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
