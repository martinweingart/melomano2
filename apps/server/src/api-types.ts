/**
 * Shapes of the REST API responses (see docs/api.md).
 *
 * This file has no imports on purpose: the web client imports it (type-only) without
 * pulling in server code, Node types or better-sqlite3.
 */

export type ArtistSort = "name" | "recent";
export type AlbumSort = "title" | "artist" | "year" | "recent";
export type TrackSort = "artist" | "title" | "album" | "recent";

/** Parts of the library, by folder: the main catalog, classical music and albums on trial. */
export type Section = "main" | "classical" | "trial";

export interface SectionSummary {
  id: Section;
  /** Whether the server has a folder for it. */
  configured: boolean;
  albumCount: number;
}

export interface Paging {
  limit: number;
  offset: number;
}

export interface Page<T> extends Paging {
  items: T[];
  total: number;
}

export interface Ref {
  id: number;
  name: string;
}

export interface ArtistSummary {
  id: number;
  name: string;
  albumCount: number;
  trackCount: number;
}

export interface ArtistDetail extends ArtistSummary {
  sortName: string | null;
  musicbrainzId: string | null;
  albums: AlbumSummary[];
}

export interface AlbumSummary {
  id: number;
  title: string;
  section: Section;
  artist: Ref;
  year: number | null;
  trackCount: number;
  durationMs: number;
  coverId: string | null;
}

export interface AlbumDetail extends AlbumSummary {
  musicbrainzId: string | null;
  tracks: TrackSummary[];
}

export interface TrackSummary {
  id: number;
  title: string;
  artist: Ref;
  album: { id: number; title: string };
  discNumber: number | null;
  trackNumber: number | null;
  year: number | null;
  durationMs: number | null;
  coverId: string | null;
}

export interface TrackDetail extends TrackSummary {
  albumArtist: Ref;
  genres: Ref[];
  codec: string | null;
  container: string | null;
  bitrate: number | null;
  sampleRate: number | null;
  fileSize: number;
  musicbrainzId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface GenreSummary {
  id: number;
  name: string;
  trackCount: number;
}

export interface GenreDetail extends Ref {
  artistCount: number;
  albumCount: number;
  trackCount: number;
}

export interface SearchResults {
  artists: ArtistSummary[];
  albums: AlbumSummary[];
  tracks: TrackSummary[];
  genres: GenreSummary[];
  playlists: PlaylistSummary[];
}

export interface PlaylistSummary {
  id: number;
  name: string;
  description: string | null;
  trackCount: number;
  durationMs: number;
  /** Cover of the first track that has one. */
  coverId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface PlaylistItem {
  /** Id of the entry, not of the track: the same track can appear more than once. */
  id: number;
  addedAt: number;
  track: TrackSummary;
}

export interface PlaylistDetail extends PlaylistSummary {
  items: PlaylistItem[];
}

export interface ScanStats {
  files: number;
  added: number;
  updated: number;
  unchanged: number;
  removed: number;
  errors: number;
  durationMs: number;
}

export interface ScanStatus {
  running: boolean;
  lastScan: {
    id: number;
    status: "running" | "completed" | "failed";
    startedAt: number;
    finishedAt: number | null;
    stats: ScanStats | null;
  } | null;
}
