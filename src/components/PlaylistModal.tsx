import React, { useState } from "react";
import { Check, ListMusic, Plus, X } from "lucide-react";
import type { Dict } from "../lib/i18n";
import type { FeedItem, LocalPlaylist } from "../types/ymusic";

interface PlaylistModalProps {
  track: FeedItem | null;
  playlists: LocalPlaylist[];
  t: Dict;
  onClose: () => void;
  onToggleTrackInPlaylist: (playlistId: string, track: FeedItem) => void;
  onCreatePlaylistWithTrack: (name: string, track: FeedItem) => void;
}

export function PlaylistModal({
  track,
  playlists,
  t,
  onClose,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
}: PlaylistModalProps) {
  const [name, setName] = useState("");

  if (!track) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreatePlaylistWithTrack(trimmed, track);
    setName("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-xl border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--ym-divider)] px-4 py-3">
          <h3 className="text-sm font-semibold text-[var(--ym-ink-strong)]">{t.actionAddPlaylist}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ym-ink-secondary)] hover:bg-[var(--ym-surface-dim)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-60 overflow-y-auto p-2">
          {playlists.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-[var(--ym-ink-secondary)]">
              {t.libraryEmptyPlaylists}
            </p>
          ) : (
            playlists.map((pl) => {
              const has = pl.items.some((i) => i.id === track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onToggleTrackInPlaylist(pl.id, track)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--ym-surface-dim)]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--ym-placeholder)] text-[var(--ym-ink-soft)]">
                    <ListMusic className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--ym-ink-strong)]">{pl.name}</div>
                    <div className="text-[11px] text-[var(--ym-ink-secondary)]">
                      {pl.items.length} {t.tracksCount}
                    </div>
                  </div>
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded border ${
                      has
                        ? "border-[var(--ym-accent)] bg-[var(--ym-accent)] text-white"
                        : "border-[var(--ym-outline)]"
                    }`}
                  >
                    {has && <Check className="h-3.5 w-3.5" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={handleCreate} className="flex gap-2 border-t border-[var(--ym-divider)] p-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.libraryPlaylistName}
            className="flex-1 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-field-pill)] px-3 py-1.5 text-xs text-[var(--ym-ink-strong)] outline-none focus:border-[var(--ym-accent)]"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex items-center gap-1 rounded-md bg-[var(--ym-accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.create}
          </button>
        </form>
      </div>
    </div>
  );
}
