import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Play, RefreshCw } from "lucide-react";
import type { Dict } from "../lib/i18n";
import { pickBestThumb } from "../lib/theme";
import type { FeedChip, FeedItem, FeedPage, FeedSection } from "../types/ymusic";
import { ItemCard, type ItemActionHandlers } from "./ItemCard";

interface FeedViewProps {
  page: FeedPage | null;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  currentVideoId?: string;
  t: Dict;
  handlers: ItemActionHandlers;
  onChipClick?: (chip: FeedChip) => void;
  onLoadMore?: () => void;
  onRetry?: () => void;
  onSectionCta?: (section: FeedSection) => void;
}

function SectionBlock({
  section,
  currentVideoId,
  t,
  handlers,
  onSectionCta,
}: {
  section: FeedSection;
  currentVideoId?: string;
  t: Dict;
  handlers: ItemActionHandlers;
  onSectionCta?: (section: FeedSection) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  const items = section.items ?? [];
  if (items.length === 0) return null;

  const isTags = section.layout === "tags" || items.every((i) => i.kind === "tag");
  const isCarousel = !isTags && section.layout === "carousel";
  const isList = !isTags && section.layout === "list";
  const collapsible = section.collapsible && !isCarousel && items.length > 8;
  const visibleItems = collapsible && !expanded ? items.slice(0, 8) : items;

  const playableItems = items.filter((i) => i.kind === "video");
  const header = section.header;
  const iconThumb = pickBestThumb(header?.iconThumbs, 64);

  const scrollByDir = (dir: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: dir * 520, behavior: "smooth" });
  };

  return (
    <section className="mb-8">
      {(header?.title || header?.ctaText || isCarousel) && (
        <div className="mb-3 flex items-center justify-between gap-3 px-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {iconThumb && (
              <img src={iconThumb} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" />
            )}
            {header?.title && (
              <h2 className="truncate text-lg font-semibold tracking-tight text-[var(--ym-ink-strong)]">
                {header.title}
              </h2>
            )}
            {header?.count && (
              <span className="shrink-0 text-xs font-medium text-[var(--ym-ink-secondary)]">
                {header.count}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {playableItems.length > 1 && (header?.ctaAction === "playAll" || isCarousel) && (
              <button
                type="button"
                onClick={() => handlers.onPlay(playableItems[0], playableItems)}
                className="flex items-center gap-1.5 rounded-md border border-[var(--ym-divider)] px-2.5 py-1 text-xs font-medium text-[var(--ym-ink)] transition-colors hover:bg-[var(--ym-surface-dim)]"
              >
                <Play className="h-3 w-3 fill-current" />
                {t.playAll}
              </button>
            )}
            {header?.ctaText && (header.ctaDeeplink || header.ctaToken) && (
              <button
                type="button"
                onClick={() => onSectionCta?.(section)}
                className="rounded-md px-2 py-1 text-xs font-medium text-[var(--ym-accent)] transition-colors hover:bg-[var(--ym-surface-dim)]"
              >
                {header.ctaText}
              </button>
            )}
            {isCarousel && (
              <div className="hidden items-center gap-1 sm:flex">
                <button
                  type="button"
                  onClick={() => scrollByDir(-1)}
                  aria-label="Scroll left"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--ym-divider)] text-[var(--ym-ink-soft)] hover:bg-[var(--ym-surface-dim)] hover:text-[var(--ym-ink-strong)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollByDir(1)}
                  aria-label="Scroll right"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--ym-divider)] text-[var(--ym-ink-soft)] hover:bg-[var(--ym-surface-dim)] hover:text-[var(--ym-ink-strong)]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {isTags ? (
        <div className="grid grid-cols-2 gap-2.5 px-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {visibleItems.map((item, idx) => (
            <ItemCard
              key={`${item.id}-${idx}`}
              item={item}
              layout="tags"
              t={t}
              handlers={handlers}
            />
          ))}
        </div>
      ) : isCarousel ? (
        <div ref={scrollRef} className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {visibleItems.map((item, idx) => (
            <ItemCard
              key={`${item.id}-${idx}`}
              item={item}
              layout="carousel"
              active={item.kind === "video" && item.id === currentVideoId}
              contextItems={playableItems}
              t={t}
              handlers={handlers}
            />
          ))}
        </div>
      ) : isList ? (
        <div className="flex flex-col gap-0.5">
          {visibleItems.map((item, idx) => (
            <ItemCard
              key={`${item.id}-${idx}`}
              item={item}
              layout="list"
              active={item.kind === "video" && item.id === currentVideoId}
              contextItems={playableItems}
              t={t}
              handlers={handlers}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-2 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleItems.map((item, idx) => (
            <ItemCard
              key={`${item.id}-${idx}`}
              item={item}
              layout="grid"
              active={item.kind === "video" && item.id === currentVideoId}
              contextItems={playableItems}
              t={t}
              handlers={handlers}
            />
          ))}
        </div>
      )}

      {collapsible && (
        <div className="mt-2 px-2">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="rounded-md border border-[var(--ym-divider)] px-3 py-1.5 text-xs font-medium text-[var(--ym-ink)] hover:bg-[var(--ym-surface-dim)]"
          >
            {expanded ? t.showLess : t.showMore}
          </button>
        </div>
      )}
    </section>
  );
}

export function FeedSkeleton() {
  return (
    <div className="space-y-8 px-2 py-2">
      <div>
        <div className="mb-3 h-5 w-44 animate-pulse rounded bg-[var(--ym-placeholder)]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="aspect-video w-full animate-pulse rounded-lg bg-[var(--ym-placeholder)]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--ym-placeholder)]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--ym-placeholder)]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FeedView({
  page,
  loading,
  loadingMore,
  error,
  currentVideoId,
  t,
  handlers,
  onChipClick,
  onLoadMore,
  onRetry,
  onSectionCta,
}: FeedViewProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !page?.continuation || loadingMore || loading || error) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onLoadMoreRef.current?.();
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [page?.continuation, page?.sections.length, loadingMore, loading, error]);

  if (loading) return <FeedSkeleton />;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
        <p className="text-sm font-medium text-[var(--ym-ink-strong)]">{t.errorLoading}</p>
        <p className="max-w-md text-xs text-[var(--ym-ink-secondary)]">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[var(--ym-accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.retry}
          </button>
        )}
      </div>
    );
  }

  if (!page || page.sections.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
        <p className="text-sm font-medium text-[var(--ym-ink-strong)]">
          {page?.emptyTitle ?? t.searchNoResults}
        </p>
        {page?.emptyMessage && (
          <p className="max-w-md text-xs text-[var(--ym-ink-secondary)]">{page.emptyMessage}</p>
        )}
      </div>
    );
  }

  return (
    <div className="w-full">
      {page.chips && page.chips.length > 0 && (
        <div
          className={`no-scrollbar mb-5 flex gap-2 px-2 ${
            page.chipsWrap ? "flex-wrap" : "overflow-x-auto pb-1"
          }`}
        >
          {page.chips.map((chip, idx) => (
            <button
              key={`${chip.title}-${idx}`}
              type="button"
              onClick={() => onChipClick?.(chip)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                chip.selected
                  ? "bg-[var(--ym-ink-strong)] text-[var(--ym-on-ink)]"
                  : "bg-[var(--ym-settings-card)] text-[var(--ym-ink)] hover:bg-[var(--ym-placeholder)]"
              }`}
            >
              {chip.title}
            </button>
          ))}
        </div>
      )}

      {page.sections.map((section, idx) => (
        <SectionBlock
          key={`${section.header?.title ?? "sec"}-${idx}`}
          section={section}
          currentVideoId={currentVideoId}
          t={t}
          handlers={handlers}
          onSectionCta={onSectionCta}
        />
      ))}

      {page.continuation && onLoadMore && (
        <div ref={sentinelRef} className="mt-4 flex justify-center pb-8">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="inline-flex items-center gap-2 rounded-md border border-[var(--ym-divider)] bg-[var(--ym-surface-elevated)] px-5 py-2 text-xs font-medium text-[var(--ym-ink-strong)] transition-colors hover:bg-[var(--ym-surface-dim)] disabled:opacity-60"
          >
            {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {loadingMore ? "..." : t.loadMore}
          </button>
        </div>
      )}
    </div>
  );
}
