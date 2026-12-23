import React from "react";
import { Play, Trash2 } from "lucide-react";
import type { Dict } from "../lib/i18n";
import type { FeedItem, HistoryEntry } from "../types/ymusic";
import { ItemCard, type ItemActionHandlers } from "./ItemCard";

interface HistoryViewProps {
  entries: HistoryEntry[];
  currentVideoId?: string;
  t: Dict;
  handlers: ItemActionHandlers;
  onPlayAll: (items: FeedItem[]) => void;
  onClearHistory: () => void;
}

export function HistoryView({
  entries,
  currentVideoId,
  t,
  handlers,
  onPlayAll,
  onClearHistory,
}: HistoryViewProps) {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--ym-divider)] py-16 text-center text-sm text-[var(--ym-ink-secondary)]">
        {t.historyEmpty}
      </div>
    );
  }

  const items = entries.map((e) => e.item);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={() => onPlayAll(items)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
        >
          <Play className="h-3.5 w-3.5 fill-white" />
          {t.playAll}
        </button>

        <button
          type="button"
          onClick={onClearHistory}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-3 py-1.5 text-xs font-medium text-[var(--ym-ink-soft)] hover:bg-[var(--ym-surface-dim)] hover:text-red-500"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t.clearAll}
        </button>
      </div>

      <div className="flex flex-col gap-0.5">
        {entries.map((entry, idx) => {
          const itemWithMeta: FeedItem = {
            ...entry.item,
            subtitleLine2: `${entry.playCount} ${t.historyPlays} · ${new Date(entry.playedAt).toLocaleString()}`,
          };
          return (
            <ItemCard
              key={`${entry.item.id}-${idx}`}
              item={itemWithMeta}
              layout="list"
              index={idx}
              active={entry.item.id === currentVideoId}
              contextItems={items}
              t={t}
              handlers={handlers}
            />
          );
        })}
      </div>
    </div>
  );
}
