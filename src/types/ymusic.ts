export interface Thumb {
  url: string;
  width?: number;
  height?: number;
}

export interface FeedItem {
  kind: "video" | "channel" | "playlist" | "tag" | string;
  id: string;
  title: string;
  url?: string;
  channelId?: string;
  channelTitle?: string;
  channelUrl?: string;
  subtitleLine1?: string;
  subtitleLine2?: string;
  thumbs?: Thumb[];
  duration?: string;
  durationMs?: number;
  live?: boolean;
  musicVideo?: boolean;
  album?: boolean;
  ownerBadge?: string;
  accent?: string;
  itemCount?: number;
}

export interface FeedChip {
  title: string;
  token?: string;
  selected?: boolean;
}

export interface PageHeader {
  title?: string;
  subtitleLine1?: string;
  subtitleLine2?: string;
  thumbs?: Thumb[];
  banner?: Thumb[];
  itemCount?: number;
  channelId?: string;
  savePlaylistId?: string;
}

export interface PageTab {
  title: string;
  params?: string;
  url?: string;
  home?: boolean;
  selected?: boolean;
}

export interface SectionHeader {
  title?: string;
  titleKey?: string;
  iconThumbs?: Thumb[];
  count?: string;
  ctaText?: string;
  ctaToken?: string;
  ctaDeeplink?: string;
  ctaAction?: string;
}

export interface FeedSection {
  header?: SectionHeader;
  layout: string;
  items: FeedItem[];
  collapsible?: boolean;
  collapsedRows?: number[];
  continuation?: string;
  playMode?: string;
}

export interface FilterOption {
  label: string;
  params?: string;
  selected?: boolean;
  disabled?: boolean;
}

export interface FilterGroup {
  title: string;
  options: FilterOption[];
}

export interface FeedPage {
  sections: FeedSection[];
  continuation?: string;
  chips?: FeedChip[];
  sort?: FeedChip[];
  chipsWrap?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  filterGroups?: FilterGroup[];
  pageHeader?: PageHeader;
  pageTabs?: PageTab[];
  autoplayVideoId?: string;
}

export interface VideoDetails {
  title?: string;
  channelTitle?: string;
  channelUrl?: string;
  channelThumbs?: Thumb[];
  subscribers?: string;
  factoids?: Array<{ value: string; label: string }>;
  likeCount?: string;
  description?: string;
  commentsCount?: string;
  commentsContinuation?: string;
}

export interface CommentItem {
  id: string;
  text: string;
  author?: string;
  authorThumbs?: Thumb[];
  published?: string;
  likes?: string;
}

export interface CommentPage {
  countText?: string;
  sort?: FeedChip[];
  comments: CommentItem[];
  continuation?: string;
}

export interface WatchResponse {
  details: VideoDetails;
  queue: FeedItem[];
}

export interface SponsorSegment {
  startTime: number;
  endTime: number;
  category: string;
  videoDuration: number;
}

export interface LocalPlaylist {
  id: string;
  name: string;
  description?: string;
  items: FeedItem[];
  createdAt: number;
  updatedAt: number;
}

export interface HistoryEntry {
  item: FeedItem;
  playedAt: number;
  playCount: number;
}

export interface SavedChannel {
  id: string;
  title: string;
  url: string;
  thumbs?: Thumb[];
  subtitle?: string;
  savedAt: number;
}

export type ThemeMode = "system" | "light" | "dark" | "amoled";
export type LanguageCode = "vi" | "en";
export type LoopMode = "off" | "all" | "one";
export type SearchSource = "ytmusic" | "youtube" | "karaoke";

export interface DspSettings {
  enabled: boolean;
  clarity: number;
  ambience: number;
  surround: number;
  stereo: number;
  dynamic: number;
  bass: number;
}

export interface CaptionStyleSettings {
  scale: number;
  textColor: string;
  backgroundColor: string;
  backgroundOpacity: number;
}

export interface QuickDownloadPreset {
  format: "mp3" | "m4a" | "opus" | "mp4";
  resolution: number;
  quality: "best" | "high" | "medium";
  captionLang: string;
}

export interface SavedDownloadItem {
  item: FeedItem;
  status: "queued" | "completed" | "paused";
  addedAt: number;
  format: QuickDownloadPreset["format"];
}

export interface AppSettings {
  theme: ThemeMode;
  accent: string;
  language: LanguageCode;
  region: string;
  audioOnlyDefault: boolean;
  playbackRate: number;
  pitch: number;
  sponsorBlockEnabled: boolean;
  sponsorBlockCategories: string[];
  adGuardFilterEnabled: boolean;
  volume: number;
  searchSource: SearchSource;
  dsp: DspSettings;
  captionStyle: CaptionStyleSettings;
  quickDownload: QuickDownloadPreset;
}

export type MainSection = "discover" | "ytmusic" | "library" | "play_again" | "downloads" | "settings";
export type DiscoverTab = "home" | "trending" | "karaoke" | "recommended" | "top_tracks";
export type YtMusicTab = "home" | "explore" | "charts" | "new_releases";

export interface DetailRoute {
  type: "yt_playlist" | "yt_channel" | "ytm_browse" | "local_playlist";
  url: string;
  title?: string;
  localId?: string;
}
