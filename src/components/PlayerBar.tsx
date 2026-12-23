import React, { useState } from "react";
import {
  ChevronUp,
  Gauge,
  Headphones,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { APP_ICON_URL } from "./YMusicLogo";
import type { Dict } from "../lib/i18n";
import { formatTime, pickBestThumb, SPONSORBLOCK_CATEGORIES } from "../lib/theme";
import type { FeedItem, LoopMode, SponsorSegment } from "../types/ymusic";

interface PlayerBarProps {
  track: FeedItem | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  loopMode: LoopMode;
  audioOnly: boolean;
  playbackRate: number;
  sleepRemainingSec: number | null;
  sponsorSegments: SponsorSegment[];
  sponsorEnabled: boolean;
  nowPlayingOpen: boolean;
  t: Dict;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleLoop: () => void;
  onToggleAudioOnly: () => void;
  onRateChange: (rate: number) => void;
  onSetSleepMinutes: (min: number | null) => void;
  onToggleNowPlaying: () => void;
  onOpenQueue: () => void;
  onOpenEq?: () => void;
  onOpenSpeedPitch?: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SLEEP_OPTIONS = [5, 15, 30, 45, 60];

export function SeekBar({
  currentTime,
  duration,
  segments,
  sponsorEnabled,
  onSeek,
}: {
  currentTime: number;
  duration: number;
  segments: SponsorSegment[];
  sponsorEnabled: boolean;
  onSeek: (sec: number) => void;
}) {
  const safeDur = duration > 0 ? duration : 1;
  const pct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  return (
    <div className="flex w-full items-center gap-2.5">
      <span className="w-9 shrink-0 text-right text-[11px] font-medium tabular-nums text-[var(--ym-ink-soft)]">
        {formatTime(currentTime)}
      </span>
      <div
        onClick={handleClick}
        role="slider"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        className="group relative flex h-4 flex-1 cursor-pointer items-center"
      >
        <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/15">
          {sponsorEnabled &&
            duration > 0 &&
            segments.map((seg, idx) => {
              const left = Math.max(0, Math.min(100, (seg.startTime / duration) * 100));
              const width = Math.max(0.6, Math.min(100 - left, ((seg.endTime - seg.startTime) / duration) * 100));
              const color = SPONSORBLOCK_CATEGORIES.find((c) => c.id === seg.category)?.color ?? "#00d400";
              return (
                <div
                  key={`${seg.category}-${idx}`}
                  className="absolute top-0 bottom-0 opacity-85"
                  style={{ left: `${left}%`, width: `${width}%`, backgroundColor: color }}
                />
              );
            })}
          <div
            className="absolute top-0 bottom-0 left-0 bg-[var(--ym-accent)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ym-accent)] shadow transition-transform group-hover:scale-125"
          style={{ left: `${pct}%` }}
        />
      </div>
      <span className="w-9 shrink-0 text-[11px] font-medium tabular-nums text-[var(--ym-ink-soft)]">
        {formatTime(duration)}
      </span>
    </div>
  );
}

export function PlayerBar({
  track,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  loopMode,
  audioOnly,
  playbackRate,
  sleepRemainingSec,
  sponsorSegments,
  sponsorEnabled,
  nowPlayingOpen,
  t,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleLoop,
  onToggleAudioOnly,
  onRateChange,
  onSetSleepMinutes,
  onToggleNowPlaying,
  onOpenQueue,
  onOpenEq,
  onOpenSpeedPitch,
}: PlayerBarProps) {
  const [speedOpen, setSpeedOpen] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);

  const thumb = track ? pickBestThumb(track.thumbs, 120) : undefined;
  const effectiveVol = muted ? 0 : volume;

  return (
    <footer className="relative z-30 border-t border-[var(--ym-divider)] bg-[var(--ym-surface-dim)]">
      {/* Mobile slim progress strip */}
      <div className="h-[2px] w-full bg-white/10 md:hidden">
        <div
          className="h-full bg-[var(--ym-accent)]"
          style={{ width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%` }}
        />
      </div>

      <div className="flex h-[74px] items-center justify-between gap-3 px-3 sm:px-5">
        {/* Track Info */}
        <div
          onClick={() => track && onToggleNowPlaying()}
          className={`flex min-w-0 flex-1 items-center gap-3 md:w-[310px] md:flex-none lg:w-[360px] ${
            track ? "cursor-pointer" : ""
          }`}
        >
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[var(--ym-placeholder)]">
            {thumb ? (
              <img src={thumb} alt={track?.title ?? ""} className="h-full w-full object-cover" />
            ) : (
              <img src={APP_ICON_URL} alt="YMusic Web" className="h-full w-full object-cover" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-semibold text-[var(--ym-ink-strong)]">
              {track ? track.title : t.appName}
            </div>
            <div className="truncate text-xs text-[var(--ym-ink-soft)]">
              {track ? (track.channelTitle ?? track.subtitleLine1 ?? "") : t.appVersion}
            </div>
          </div>
        </div>

        {/* Center Transport & Seek */}
        <div className="flex shrink-0 flex-col items-center gap-1.5 md:flex-1 md:max-w-[540px]">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={t.shuffle}
              className={`hidden h-7 w-7 items-center justify-center rounded-md transition-colors md:flex ${
                shuffle
                  ? "text-[var(--ym-accent)]"
                  : "text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)]"
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              disabled={!track}
              aria-label="Previous"
              className="hidden h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)] disabled:opacity-35 sm:flex"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!track}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow transition-transform hover:scale-105 active:scale-95 disabled:opacity-40"
            >
              {isBuffering ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-5 w-5 fill-black" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-black" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!track}
              aria-label="Next"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-strong)] hover:bg-[var(--ym-placeholder)] disabled:opacity-35"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={onCycleLoop}
              aria-label={loopMode}
              className={`hidden h-7 w-7 items-center justify-center rounded-md transition-colors md:flex ${
                loopMode !== "off"
                  ? "text-[var(--ym-accent)]"
                  : "text-[var(--ym-ink-secondary)] hover:text-[var(--ym-ink-strong)]"
              }`}
            >
              {loopMode === "one" ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            </button>
          </div>
          <div className="hidden w-full md:flex">
            <SeekBar
              currentTime={currentTime}
              duration={duration}
              segments={sponsorSegments}
              sponsorEnabled={sponsorEnabled}
              onSeek={onSeek}
            />
          </div>
        </div>

        {/* Right Controls matching screenshot */}
        <div className="flex shrink-0 items-center gap-1 md:w-[270px] md:justify-end lg:w-[320px]">
          {/* Speed / Audio FX Popover */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => {
                setSpeedOpen((v) => !v);
                setSleepOpen(false);
              }}
              title={`${t.speed} (${playbackRate}x)`}
              aria-label={t.speed}
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                playbackRate !== 1
                  ? "text-[var(--ym-accent)]"
                  : "text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            {speedOpen && (
              <div className="absolute right-0 bottom-11 z-40 w-40 overflow-hidden rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] py-1 shadow-2xl">
                <div className="flex items-center gap-1.5 border-b border-[var(--ym-divider)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ym-ink-secondary)]">
                  <Gauge className="h-3.5 w-3.5" />
                  {t.speed}
                </div>
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      onRateChange(sp);
                      setSpeedOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-medium hover:bg-[var(--ym-placeholder)] ${
                      playbackRate === sp ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink)]"
                    }`}
                  >
                    <span>{sp}x</span>
                    {playbackRate === sp && <span className="h-1.5 w-1.5 rounded-full bg-[var(--ym-accent)]" />}
                  </button>
                ))}
                {(onOpenEq || onOpenSpeedPitch) && (
                  <div className="mt-1 border-t border-[var(--ym-divider)] pt-1">
                    {onOpenEq && (
                      <button
                        type="button"
                        onClick={() => {
                          setSpeedOpen(false);
                          onOpenEq();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
                        DSP Equalizer
                      </button>
                    )}
                    {onOpenSpeedPitch && (
                      <button
                        type="button"
                        onClick={() => {
                          setSpeedOpen(false);
                          onOpenSpeedPitch();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                      >
                        <Gauge className="h-3.5 w-3.5 text-[var(--ym-accent)]" />
                        Speed &amp; Pitch
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Audio/Video Mode Toggle */}
          <button
            type="button"
            onClick={onToggleAudioOnly}
            title={audioOnly ? t.modeAudio : t.modeVideo}
            aria-label={audioOnly ? t.modeAudio : t.modeVideo}
            className={`hidden h-8 w-8 items-center justify-center rounded-md transition-colors sm:flex ${
              audioOnly
                ? "text-[var(--ym-accent)]"
                : "text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
            }`}
          >
            {audioOnly ? <Headphones className="h-4 w-4" /> : <Video className="h-4 w-4" />}
          </button>

          {/* Sleep Timer Popover */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => {
                setSleepOpen((v) => !v);
                setSpeedOpen(false);
              }}
              title={sleepRemainingSec !== null ? formatTime(sleepRemainingSec) : t.sleepTimer}
              aria-label={t.sleepTimer}
              className={`flex h-8 items-center justify-center gap-1 rounded-md px-1.5 transition-colors ${
                sleepRemainingSec !== null
                  ? "text-[var(--ym-accent)]"
                  : "text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
              }`}
            >
              <Timer className="h-4 w-4" />
              {sleepRemainingSec !== null && (
                <span className="text-[11px] font-medium tabular-nums">{formatTime(sleepRemainingSec)}</span>
              )}
            </button>
            {sleepOpen && (
              <div className="absolute right-0 bottom-11 z-40 w-36 overflow-hidden rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] py-1 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    onSetSleepMinutes(null);
                    setSleepOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)]"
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
                    className="w-full px-3 py-1.5 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
                  >
                    {m} {t.sleepTimerMinutes}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Queue button */}
          <button
            type="button"
            onClick={onOpenQueue}
            disabled={!track}
            aria-label={t.tabQueue}
            title={t.tabQueue}
            className="hidden h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)] disabled:opacity-35 sm:flex"
          >
            <ListMusic className="h-4 w-4" />
          </button>

          {/* Filled accent Volume Slider */}
          <div className="ml-1 hidden items-center gap-2 lg:flex">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Mute"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-soft)] hover:text-[var(--ym-ink-strong)]"
            >
              {effectiveVol === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                onVolumeChange(Math.round(ratio * 100));
              }}
              role="slider"
              aria-label="Volume"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={effectiveVol}
              tabIndex={0}
              className="group relative flex h-4 w-24 cursor-pointer items-center"
            >
              <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="absolute top-0 bottom-0 left-0 bg-[var(--ym-accent)]"
                  style={{ width: `${effectiveVol}%` }}
                />
              </div>
              <div
                className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ym-accent)] shadow"
                style={{ left: `${effectiveVol}%` }}
              />
            </div>
          </div>

          {track && (
            <button
              type="button"
              onClick={onToggleNowPlaying}
              aria-label={t.nowPlaying}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-soft)] hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
            >
              <ChevronUp className={`h-4 w-4 transition-transform ${nowPlayingOpen ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
