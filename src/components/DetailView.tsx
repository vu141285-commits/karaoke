import React from "react";
import { ArrowLeft, Bookmark, BookmarkCheck, Download, Play, Shuffle, Trash2 } from "lucide-react";
import type { Dict } from "../lib/i18n";
import { exportPlaylistAsJson, exportPlaylistAsM3u } from "../lib/storage";
import { pickBestThumb } from "../lib/theme";
import type { DetailRoute, FeedChip, FeedItem, FeedPage, FeedSection, LocalPlaylist, PageTab } from "../types/ymusic";
import { FeedView } from "./FeedView";
import { ItemCard, type ItemActionHandlers } from "./ItemCard";

interface DetailViewProps {
  route: DetailRoute;
  page: FeedPage | null;
  localPlaylist?: LocalPlaylist;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  currentVideoId?: string;
  isChannelSaved: boolean;
  t: Dict;
  handlers: ItemActionHandlers;
  onBack: () => void;
  onPlayAll: (items: FeedItem[], shuffle?: boolean) => void;
  onTabSelect: (tab: PageTab) => void;
  onChipClick: (chip: FeedChip) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onSectionCta: (section: FeedSection) => void;
  onToggleSaveChannel: (channel: { id: string; title: string; url: string; thumbs?: FeedItem["thumbs"]; subtitle?: string }) => void;
  onSaveAsLocalPlaylist: (title: string, items: FeedItem[]) => void;
  onRemoveFromLocalPlaylist?: (playlistId: string, itemId: string) => void;
  onDeleteLocalPlaylist?: (playlistId: string) => void;
}

export function DetailView({
  route,
  page,
  localPlaylist,
  loading,
  loadingMore,
  error,
  currentVideoId,
  isChannelSaved,
  t,
  handlers,
  onBack,
  onPlayAll,
  onTabSelect,
  onChipClick,
  onLoadMore,
  onRetry,
  onSectionCta,
  onToggleSaveChannel,
  onSaveAsLocalPlaylist,
  onRemoveFromLocalPlaylist,
  onDeleteLocalPlaylist,
}: DetailViewProps) {
  // Local playlist detail view
  if (route.type === "local_playlist" && localPlaylist) {
    const heroThumb = pickBestThumb(localPlaylist.items[0]?.thumbs, 400);
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-surface-dim)] hover:text-[var(--ym-ink-strong)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.back}
        </button>

        <div className="flex flex-col gap-5 rounded-xl bg-[var(--ym-settings-card)] p-5 sm:flex-row sm:items-end">
          <div className="h-36 w-36 shrink-0 overflow-hidden rounded-lg bg-[var(--ym-placeholder)]">
            {heroThumb && <img src={heroThumb} alt={localPlaylist.name} className="h-full w-full object-cover" />}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ym-accent)]">
              {t.libraryPlaylists}
            </div>
            <h1 className="truncate text-2xl font-bold tracking-tight text-[var(--ym-ink-strong)]">
              {localPlaylist.name}
            </h1>
            <p className="text-xs text-[var(--ym-ink-secondary)]">
              {localPlaylist.items.length} {t.tracksCount}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {localPlaylist.items.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onPlayAll(localPlaylist.items, false)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <Play className="h-3.5 w-3.5 fill-white" />
                    {t.playAll}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayAll(localPlaylist.items, true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-surface-dim)]"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    {t.shuffle}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPlaylistAsM3u(localPlaylist.name, localPlaylist.items)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.libraryExportM3u}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPlaylistAsJson(localPlaylist.name, localPlaylist.items)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.libraryExportJson}
                  </button>
                </>
              )}
              {onDeleteLocalPlaylist && (
                <button
                  type="button"
                  onClick={() => onDeleteLocalPlaylist(localPlaylist.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 px-3 py-2 text-xs font-medium text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.delete}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          {localPlaylist.items.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--ym-ink-secondary)]">{t.searchNoResults}</p>
          ) : (
            localPlaylist.items.map((item, idx) => (
              <ItemCard
                key={`${item.id}-${idx}`}
                item={item}
                layout="list"
                index={idx}
                active={item.id === currentVideoId}
                contextItems={localPlaylist.items}
                t={t}
                handlers={{
                  ...handlers,
                  onRemove: onRemoveFromLocalPlaylist
                    ? () => onRemoveFromLocalPlaylist(localPlaylist.id, item.id)
                    : undefined,
                }}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  // Remote YouTube / YTMusic detail view
  const header = page?.pageHeader;
  const banner = pickBestThumb(header?.banner, 800);
  const avatar = pickBestThumb(header?.thumbs, 320);
  const allPlayable = page?.sections.flatMap((s) => s.items.filter((i) => i.kind === "video")) ?? [];
  const isChannel = route.type === "yt_channel" || Boolean(header?.channelId);

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-surface-dim)] hover:text-[var(--ym-ink-strong)]"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.back}
      </button>

      {header && (
        <div className="overflow-hidden rounded-xl bg-[var(--ym-settings-card)]">
          {banner && (
            <div className="h-32 w-full overflow-hidden bg-[var(--ym-placeholder)] sm:h-44">
              <img src={banner} alt="" className="h-full w-full object-cover" />
            </div>
          )}
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end">
            {avatar && (
              <img
                src={avatar}
                alt={header.title ?? route.title ?? ""}
                className={`h-28 w-28 shrink-0 bg-[var(--ym-placeholder)] object-cover shadow-md sm:h-32 sm:w-32 ${
                  isChannel ? "rounded-full" : "rounded-lg"
                }`}
              />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--ym-ink-strong)]">
                {header.title ?? route.title}
              </h1>
              {header.subtitleLine1 && (
                <p className="text-sm text-[var(--ym-ink-soft)]">{header.subtitleLine1}</p>
              )}
              {header.subtitleLine2 && (
                <p className="text-xs text-[var(--ym-ink-secondary)]">{header.subtitleLine2}</p>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {allPlayable.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => onPlayAll(allPlayable, false)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                    >
                      <Play className="h-3.5 w-3.5 fill-white" />
                      {t.playAll}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayAll(allPlayable, true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ym-ink-strong)] hover:bg-[var(--ym-surface-dim)]"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      {t.shuffle}
                    </button>
                    {!isChannel && (
                      <button
                        type="button"
                        onClick={() =>
                          onSaveAsLocalPlaylist(header.title ?? route.title ?? "Playlist", allPlayable)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        {t.savePlaylist}
                      </button>
                    )}
                  </>
                )}

                {isChannel && header.channelId && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleSaveChannel({
                        id: header.channelId!,
                        title: header.title ?? route.title ?? "Channel",
                        url: route.url,
                        thumbs: header.thumbs,
                        subtitle: header.subtitleLine2 ?? header.subtitleLine1,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                      isChannelSaved
                        ? "border border-[var(--ym-divider)] bg-[var(--ym-surface)] text-[var(--ym-accent)]"
                        : "bg-[var(--ym-ink-strong)] text-[var(--ym-on-ink)]"
                    }`}
                  >
                    {isChannelSaved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                    {isChannelSaved ? t.savedChannel : t.saveChannel}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {page?.pageTabs && page.pageTabs.length > 0 && (
        <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-[var(--ym-divider)]">
          {page.pageTabs.map((tab, idx) => (
            <button
              key={`${tab.title}-${idx}`}
              type="button"
              onClick={() => tab.url && onTabSelect(tab)}
              className={`relative shrink-0 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab.selected
                  ? "text-[var(--ym-accent)]"
                  : "text-[var(--ym-ink-soft)] hover:text-[var(--ym-ink-strong)]"
              }`}
            >
              {tab.title}
              {tab.selected && <span className="absolute right-2 bottom-0 left-2 h-0.5 bg-[var(--ym-accent)]" />}
            </button>
          ))}
        </div>
      )}

      <FeedView
        page={page}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        currentVideoId={currentVideoId}
        t={t}
        handlers={handlers}
        onChipClick={onChipClick}
        onLoadMore={onLoadMore}
        onRetry={onRetry}
        onSectionCta={onSectionCta}
      />
    </div>
  );
}
