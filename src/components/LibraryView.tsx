import React, { useMemo, useState } from "react";
import { Download, Heart, ListMusic, Play, Plus, Search, Shuffle, Trash2, UserRound } from "lucide-react";
import type { Dict } from "../lib/i18n";
import { exportPlaylistAsJson, exportPlaylistAsM3u } from "../lib/storage";
import { pickBestThumb } from "../lib/theme";
import type { FeedItem, LocalPlaylist, SavedChannel } from "../types/ymusic";
import { ItemCard, type ItemActionHandlers } from "./ItemCard";

interface LibraryViewProps {
  playlists: LocalPlaylist[];
  liked: FeedItem[];
  savedChannels: SavedChannel[];
  currentVideoId?: string;
  t: Dict;
  handlers: ItemActionHandlers;
  onCreatePlaylist: (name: string) => void;
  onOpenLocalPlaylist: (playlist: LocalPlaylist) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onOpenChannel: (channel: SavedChannel) => void;
  onRemoveChannel: (id: string) => void;
  onPlayAll: (items: FeedItem[], shuffle?: boolean) => void;
}

export function LibraryView({
  playlists,
  liked,
  savedChannels,
  currentVideoId,
  t,
  handlers,
  onCreatePlaylist,
  onOpenLocalPlaylist,
  onDeletePlaylist,
  onOpenChannel,
  onRemoveChannel,
  onPlayAll,
}: LibraryViewProps) {
  const [tab, setTab] = useState<"playlists" | "liked" | "channels">("playlists");
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const q = query.trim().toLowerCase();

  const filteredPlaylists = useMemo(
    () => (q ? playlists.filter((p) => p.name.toLowerCase().includes(q)) : playlists),
    [playlists, q],
  );

  const filteredLiked = useMemo(
    () =>
      q
        ? liked.filter(
            (i) =>
              i.title.toLowerCase().includes(q) ||
              (i.channelTitle ?? i.subtitleLine1 ?? "").toLowerCase().includes(q),
          )
        : liked,
    [liked, q],
  );

  const filteredChannels = useMemo(
    () => (q ? savedChannels.filter((c) => c.title.toLowerCase().includes(q)) : savedChannels),
    [savedChannels, q],
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewName("");
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 border-b border-[var(--ym-divider)] sm:border-b-0">
          {([
            { id: "playlists", label: `${t.libraryPlaylists} (${playlists.length})`, icon: ListMusic },
            { id: "liked", label: `${t.libraryLiked} (${liked.length})`, icon: Heart },
            { id: "channels", label: `${t.libraryChannels} (${savedChannels.length})`, icon: UserRound },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                tab === id
                  ? "bg-[var(--ym-ink-strong)] text-[var(--ym-on-ink)]"
                  : "bg-[var(--ym-settings-card)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ym-ink-secondary)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.librarySearch}
            className="w-full rounded-md bg-[var(--ym-field-pill)] py-1.5 pr-3 pl-8 text-xs text-[var(--ym-ink-strong)] outline-none placeholder:text-[var(--ym-ink-secondary)] focus:ring-1 focus:ring-[var(--ym-accent)]"
          />
        </div>
      </div>

      {/* Playlists Tab */}
      {tab === "playlists" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreate((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.libraryNewPlaylist}
            </button>
          </div>

          {showCreate && (
            <form onSubmit={handleCreate} className="flex max-w-md gap-2">
              <input
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.libraryPlaylistName}
                className="flex-1 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-field-pill)] px-3 py-2 text-xs text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
              />
              <button
                type="submit"
                disabled={!newName.trim()}
                className="rounded-md bg-[var(--ym-ink-strong)] px-4 py-2 text-xs font-semibold text-[var(--ym-on-ink)] disabled:opacity-50"
              >
                {t.create}
              </button>
            </form>
          )}

          {filteredPlaylists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--ym-divider)] py-16 text-center text-sm text-[var(--ym-ink-secondary)]">
              {t.libraryEmptyPlaylists}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredPlaylists.map((pl) => {
                const th = pickBestThumb(pl.items[0]?.thumbs, 320);
                return (
                  <div
                    key={pl.id}
                    onClick={() => onOpenLocalPlaylist(pl)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-settings-card)] transition-colors hover:border-[var(--ym-outline)]"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[var(--ym-placeholder)]">
                      {th ? (
                        <img src={th} alt={pl.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <ListMusic className="h-8 w-8 text-[var(--ym-ink-faint)]" />
                        </div>
                      )}
                      {pl.items.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayAll(pl.items, false);
                          }}
                          className="absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ym-accent)] text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100"
                        >
                          <Play className="ml-0.5 h-4 w-4 fill-white" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[var(--ym-ink-strong)]">{pl.name}</div>
                        <div className="text-[11px] text-[var(--ym-ink-secondary)]">
                          {pl.items.length} {t.tracksCount}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePlaylist(pl.id);
                        }}
                        aria-label={t.delete}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-placeholder)] hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Liked Tab */}
      {tab === "liked" && (
        <div className="space-y-4">
          {filteredLiked.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onPlayAll(filteredLiked, false)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5 fill-white" />
                {t.playAll}
              </button>
              <button
                type="button"
                onClick={() => onPlayAll(filteredLiked, true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3.5 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                {t.shuffle}
              </button>
              <button
                type="button"
                onClick={() => exportPlaylistAsM3u(t.libraryLiked, filteredLiked)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.libraryExportM3u}
              </button>
              <button
                type="button"
                onClick={() => exportPlaylistAsJson(t.libraryLiked, filteredLiked)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-2 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.libraryExportJson}
              </button>
            </div>
          )}

          {filteredLiked.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--ym-divider)] py-16 text-center text-sm text-[var(--ym-ink-secondary)]">
              {t.libraryEmptyLiked}
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {filteredLiked.map((item, idx) => (
                <ItemCard
                  key={`${item.id}-${idx}`}
                  item={item}
                  layout="list"
                  index={idx}
                  active={item.id === currentVideoId}
                  contextItems={filteredLiked}
                  t={t}
                  handlers={handlers}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Saved Channels Tab */}
      {tab === "channels" && (
        <div>
          {filteredChannels.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--ym-divider)] py-16 text-center text-sm text-[var(--ym-ink-secondary)]">
              {t.libraryEmptyChannels}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filteredChannels.map((ch) => {
                const th = pickBestThumb(ch.thumbs, 240);
                return (
                  <div
                    key={ch.id}
                    onClick={() => onOpenChannel(ch)}
                    className="group relative flex cursor-pointer flex-col items-center rounded-xl bg-[var(--ym-settings-card)] p-4 text-center transition-colors hover:bg-[var(--ym-placeholder)]"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveChannel(ch.id);
                      }}
                      className="absolute top-2 right-2 rounded p-1 text-[var(--ym-ink-secondary)] opacity-0 hover:text-red-500 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <div className="h-20 w-20 overflow-hidden rounded-full bg-[var(--ym-placeholder)]">
                      {th ? (
                        <img src={th} alt={ch.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <UserRound className="h-8 w-8 text-[var(--ym-ink-faint)]" />
                        </div>
                      )}
                    </div>
                    <div className="mt-3 w-full truncate text-sm font-medium text-[var(--ym-ink-strong)]">
                      {ch.title}
                    </div>
                    {ch.subtitle && (
                      <div className="mt-0.5 w-full truncate text-[11px] text-[var(--ym-ink-secondary)]">
                        {ch.subtitle}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
