import React, { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Disc3,
  Download,
  ExternalLink,
  Heart,
  ListMusic,
  ListPlus,
  MoreVertical,
  Music2,
  Play,
  PlaySquare,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";
import type { Dict } from "../lib/i18n";
import { parseAccentColor, pickBestThumb } from "../lib/theme";
import type { FeedItem } from "../types/ymusic";

export interface ItemActionHandlers {
  onPlay: (item: FeedItem, contextItems?: FeedItem[]) => void;
  onOpen: (item: FeedItem) => void;
  onPlayNext: (item: FeedItem) => void;
  onAddToQueue: (item: FeedItem) => void;
  onAddToPlaylist: (item: FeedItem) => void;
  onToggleLike: (item: FeedItem) => void;
  onSaveRef: (item: FeedItem) => void;
  isLiked: (id: string) => boolean;
  onRemove?: (item: FeedItem) => void;
}

interface ItemCardProps {
  item: FeedItem;
  layout: "grid" | "list" | "carousel" | "tags";
  index?: number;
  active?: boolean;
  contextItems?: FeedItem[];
  t: Dict;
  handlers: ItemActionHandlers;
}

function ItemMenu({
  item,
  t,
  handlers,
}: {
  item: FeedItem;
  t: Dict;
  handlers: ItemActionHandlers;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  if (item.kind !== "video") return null;
  const liked = handlers.isLiked(item.id);

  return (
    <div ref={ref} className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More actions"
        className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] transition-colors hover:bg-[var(--ym-placeholder)] hover:text-[var(--ym-ink-strong)]"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div
          className="absolute right-0 top-9 z-40 w-52 overflow-hidden rounded-lg border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] py-1 shadow-xl"
          role="menu"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              handlers.onPlayNext(item);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            <PlaySquare className="h-3.5 w-3.5" />
            {t.actionPlayNext}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              handlers.onAddToQueue(item);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            <ListPlus className="h-3.5 w-3.5" />
            {t.actionAddQueue}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              handlers.onAddToPlaylist(item);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.actionAddPlaylist}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              handlers.onToggleLike(item);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            <Heart className={`h-3.5 w-3.5 ${liked ? "fill-[var(--ym-accent)] text-[var(--ym-accent)]" : ""}`} />
            {liked ? t.actionUnlike : t.actionLike}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              handlers.onSaveRef(item);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t.actionSaveOffline}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              handlers.onOpen(item);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {item.kind === "video" ? t.actionPlay : t.actionOpenYouTube}
          </button>
          {handlers.onRemove && (
            <>
              <div className="my-1 border-t border-[var(--ym-divider)]" />
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  handlers.onRemove?.(item);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-red-500 hover:bg-[var(--ym-surface-dim)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t.actionRemove}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FallbackIcon({ kind }: { kind: string }) {
  if (kind === "channel") return <UserRound className="h-6 w-6 text-[var(--ym-ink-faint)]" />;
  if (kind === "playlist") return <ListMusic className="h-6 w-6 text-[var(--ym-ink-faint)]" />;
  return <Music2 className="h-6 w-6 text-[var(--ym-ink-faint)]" />;
}

export function ItemCard({ item, layout, index, active, contextItems, t, handlers }: ItemCardProps) {
  const thumb = pickBestThumb(item.thumbs, layout === "list" ? 120 : 400);
  const isChannel = item.kind === "channel";
  const isPlaylist = item.kind === "playlist";
  const isVideo = item.kind === "video";
  const liked = isVideo && handlers.isLiked(item.id);

  const handleClick = () => {
    if (isVideo) handlers.onPlay(item, contextItems);
    else handlers.onOpen(item);
  };

  if (layout === "tags" || item.kind === "tag") {
    const stripeColor = parseAccentColor(item.accent) ?? "var(--ym-accent)";
    return (
      <button
        type="button"
        onClick={handleClick}
        className="flex h-12 items-center overflow-hidden rounded-lg bg-[var(--ym-settings-card)] text-left text-sm font-medium text-[var(--ym-ink-strong)] transition-colors hover:bg-[var(--ym-placeholder)]"
        style={{ borderLeft: `5px solid ${stripeColor}` }}
      >
        <span className="truncate px-3.5">{item.title}</span>
      </button>
    );
  }

  if (layout === "list") {
    return (
      <div
        onClick={handleClick}
        className={`group flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${
          active ? "bg-[var(--ym-placeholder)]/70" : "hover:bg-[var(--ym-surface-dim)]"
        }`}
      >
        {typeof index === "number" && (
          <span className="w-6 shrink-0 text-center text-xs font-medium text-[var(--ym-ink-secondary)]">
            {active ? (
              <span className="inline-block h-2 w-2 rounded-full bg-[var(--ym-accent)]" />
            ) : (
              index + 1
            )}
          </span>
        )}

        <div
          className={`relative shrink-0 overflow-hidden bg-[var(--ym-placeholder)] ${
            isChannel ? "h-12 w-12 rounded-full" : isVideo ? "h-12 w-20 rounded-md" : "h-12 w-12 rounded-md"
          }`}
        >
          {thumb ? (
            <img src={thumb} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <FallbackIcon kind={item.kind} />
            </div>
          )}
          {isVideo && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
              <Play className="h-5 w-5 fill-white text-white" />
            </div>
          )}
          {isVideo && item.duration && !item.live && (
            <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 text-[10px] font-medium leading-none text-white">
              {item.duration}
            </span>
          )}
          {isVideo && item.live && (
            <span className="absolute bottom-1 right-1 rounded bg-red-600 px-1 py-0.5 text-[9px] font-semibold leading-none text-white">
              {t.liveBadge}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`truncate text-sm font-medium ${
                active ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink-strong)]"
              }`}
            >
              {item.title}
            </span>
            {item.album && <Disc3 className="h-3.5 w-3.5 shrink-0 text-[var(--ym-ink-secondary)]" />}
            {(item.ownerBadge === "artist" || item.ownerBadge === "verified") && (
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[var(--ym-ink-secondary)]" />
            )}
          </div>
          {item.subtitleLine1 && (
            <div className="truncate text-xs text-[var(--ym-ink-soft)]">{item.subtitleLine1}</div>
          )}
          {item.subtitleLine2 && (
            <div className="truncate text-[11px] text-[var(--ym-ink-secondary)]">{item.subtitleLine2}</div>
          )}
        </div>

        {isVideo && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlers.onToggleLike(item);
            }}
            aria-label={liked ? t.actionUnlike : t.actionLike}
            className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors sm:flex ${
              liked
                ? "text-[var(--ym-accent)]"
                : "text-[var(--ym-ink-secondary)] opacity-0 hover:bg-[var(--ym-placeholder)] group-hover:opacity-100"
            }`}
          >
            <Heart className={`h-4 w-4 ${liked ? "fill-[var(--ym-accent)]" : ""}`} />
          </button>
        )}

        <ItemMenu item={item} t={t} handlers={handlers} />
      </div>
    );
  }

  // Grid or Carousel card
  const isCarousel = layout === "carousel";
  const isSquareArt = isPlaylist || item.album || (isCarousel && isVideo && item.thumbs?.[0]?.width === item.thumbs?.[0]?.height);

  return (
    <div
      onClick={handleClick}
      className={`group flex cursor-pointer flex-col rounded-lg p-2 transition-colors hover:bg-[var(--ym-surface-dim)] ${
        isCarousel ? (isChannel ? "w-[148px] shrink-0" : isSquareArt ? "w-[180px] shrink-0" : "w-[232px] shrink-0") : "w-full"
      }`}
    >
      <div
        className={`relative w-full overflow-hidden bg-[var(--ym-placeholder)] ${
          isChannel
            ? "mx-auto aspect-square max-w-[148px] rounded-full"
            : isSquareArt
            ? "aspect-square rounded-lg"
            : "aspect-video rounded-lg"
        }`}
      >
        {thumb ? (
          <img
            src={thumb}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <FallbackIcon kind={item.kind} />
          </div>
        )}

        {isVideo && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white shadow-lg">
              <Play className="ml-0.5 h-5 w-5 fill-white" />
            </span>
          </div>
        )}

        {isPlaylist && (
          <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {item.album ? <Disc3 className="h-3 w-3" /> : <ListMusic className="h-3 w-3" />}
            {item.album ? "Album" : "Playlist"}
          </span>
        )}

        {isVideo && item.duration && !item.live && (
          <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white">
            {item.duration}
          </span>
        )}

        {isVideo && item.live && (
          <span className="absolute bottom-2 right-2 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
            {t.liveBadge}
          </span>
        )}
      </div>

      <div className={`mt-2.5 flex items-start justify-between gap-1 ${isChannel ? "text-center" : ""}`}>
        <div className="min-w-0 flex-1">
          <div
            className={`line-clamp-2 text-[13.5px] font-medium leading-snug ${
              active ? "text-[var(--ym-accent)]" : "text-[var(--ym-ink-strong)]"
            }`}
          >
            {item.title}
          </div>
          {item.subtitleLine1 && (
            <div className="mt-1 truncate text-xs text-[var(--ym-ink-soft)]">{item.subtitleLine1}</div>
          )}
          {item.subtitleLine2 && (
            <div className="truncate text-[11px] text-[var(--ym-ink-secondary)]">{item.subtitleLine2}</div>
          )}
        </div>
        {isVideo && <ItemMenu item={item} t={t} handlers={handlers} />}
      </div>
    </div>
  );
}
