import type {
  AlbumDetail,
  AlbumSort,
  AlbumSummary,
  ArtistDetail,
  ArtistSort,
  ArtistSummary,
  GenreDetail,
  GenreSummary,
  Page,
  Paging,
  Ref,
  Section,
  SectionSummary,
  TrackDetail,
  TrackSort,
  TrackSummary,
} from "../../api-types.js";
import type { Db } from "../../db/connection.js";

// The first one is the default.
export const ARTIST_SORTS = ["name", "recent"] as const satisfies readonly ArtistSort[];
export const ALBUM_SORTS = [
  "title",
  "artist",
  "year",
  "recent",
] as const satisfies readonly AlbumSort[];
export const TRACK_SORTS = [
  "artist",
  "title",
  "album",
  "recent",
] as const satisfies readonly TrackSort[];

/** SQLite treats a negative LIMIT as "no limit"; used for embedded lists. */
const ALL: Paging = { limit: -1, offset: 0 };

// An artist's albums/tracks are the ones they perform on plus the ones where they are the
// album artist, so "Various Artists" lists its compilations.
const ARTIST_COLUMNS = `
  a.id, a.name,
  (SELECT count(*) FROM albums WHERE artist_id = a.id)
  + (SELECT count(DISTINCT t.album_id) FROM tracks t JOIN albums al ON al.id = t.album_id
     WHERE t.artist_id = a.id AND al.artist_id <> a.id) AS albumCount,
  (SELECT count(*) FROM tracks WHERE artist_id = a.id)
  + (SELECT count(*) FROM albums al JOIN tracks t ON t.album_id = al.id
     WHERE al.artist_id = a.id AND t.artist_id <> a.id) AS trackCount`;

const ARTIST_ORDER: Record<ArtistSort, string> = {
  name: "a.sort_key, a.id",
  recent: "(SELECT max(created_at) FROM tracks WHERE artist_id = a.id) DESC, a.id DESC",
};

const ALBUM_FROM = "albums al JOIN artists ar ON ar.id = al.artist_id";

const ALBUM_YEAR = "(SELECT min(year) FROM tracks WHERE album_id = al.id)";

// An album's cover is the one of its first track (by disc and number) that has one.
const albumCover = (albumId: string) => `
  (SELECT cover_hash FROM tracks WHERE album_id = ${albumId} AND cover_hash IS NOT NULL
   ORDER BY coalesce(disc_number, 1), track_number IS NULL, track_number, id LIMIT 1)`;

const ALBUM_COLUMNS = `
  al.id, al.title, al.section, ar.id AS artistId, ar.name AS artistName,
  ${ALBUM_YEAR} AS year,
  (SELECT count(*) FROM tracks WHERE album_id = al.id) AS trackCount,
  (SELECT coalesce(sum(duration_ms), 0) FROM tracks WHERE album_id = al.id) AS durationMs,
  ${albumCover("al.id")} AS coverId`;

const ALBUM_ORDER: Record<AlbumSort, string> = {
  title: "al.sort_key, ar.sort_key, al.id",
  artist: `ar.sort_key, ${ALBUM_YEAR} IS NULL, ${ALBUM_YEAR}, al.sort_key, al.id`,
  year: `${ALBUM_YEAR} IS NULL, ${ALBUM_YEAR}, al.sort_key, al.id`,
  recent: "(SELECT max(created_at) FROM tracks WHERE album_id = al.id) DESC, al.id DESC",
};

const TRACK_FROM = `
  tracks t
  JOIN artists ar ON ar.id = t.artist_id
  JOIN albums al ON al.id = t.album_id`;

/** A track's cover: its own or, if it has none, its album's. `t` is the tracks alias. */
export const trackCover = (t: string) =>
  `coalesce(${t}.cover_hash, ${albumCover(`${t}.album_id`)})`;

const TRACK_COLUMNS = `
  t.id, t.title, ar.id AS artistId, ar.name AS artistName, al.id AS albumId,
  al.title AS albumTitle, t.disc_number AS discNumber, t.track_number AS trackNumber,
  t.year, t.duration_ms AS durationMs, ${trackCover("t")} AS coverId`;

const DISC_ORDER = "coalesce(t.disc_number, 1), t.track_number IS NULL, t.track_number";

const TRACK_ORDER: Record<TrackSort, string> = {
  artist: `ar.sort_key, al.sort_key, ${DISC_ORDER}, t.sort_key, t.id`,
  title: "t.sort_key, ar.sort_key, t.id",
  album: `al.sort_key, ${DISC_ORDER}, t.sort_key, t.id`,
  recent: "t.created_at DESC, t.id DESC",
};

/** SQL for albums (`al`) in some of these sections, which come from a fixed list. */
export const albumInSections = (sections: readonly Section[]) =>
  `al.section IN (${sections.map((section) => `'${section}'`).join(", ")})`;

/** SQL for artists (`a`) with some album or track in these sections. */
export const artistInSections = (sections: readonly Section[]) => `
  (a.id IN (SELECT al.artist_id FROM albums al WHERE ${albumInSections(sections)})
   OR a.id IN (SELECT t.artist_id FROM tracks t JOIN albums al ON al.id = t.album_id
               WHERE ${albumInSections(sections)}))`;

/** Every album by title and the order of every track by artist, for the catalog. */
export const ALBUM_LIST_SQL = `
  SELECT al.id, al.title, al.section, al.artist_id AS artistId, ${ALBUM_YEAR} AS year,
    ${albumCover("al.id")} AS coverId
  FROM ${ALBUM_FROM} ORDER BY ${ALBUM_ORDER.title}`;
export const TRACK_LIST_ORDER = TRACK_ORDER.artist;

type Params = Record<string, number>;

interface SectionFilter {
  sections?: readonly Section[];
}

interface Source {
  from: string;
  id: string;
  columns: string;
}

const ARTISTS: Source = { from: "artists a", id: "a.id", columns: ARTIST_COLUMNS };
const ALBUMS: Source = { from: ALBUM_FROM, id: "al.id", columns: ALBUM_COLUMNS };
const TRACKS: Source = { from: TRACK_FROM, id: "t.id", columns: TRACK_COLUMNS };

interface AlbumRow extends Omit<AlbumSummary, "artist"> {
  artistId: number;
  artistName: string;
}

interface TrackRow extends Omit<TrackSummary, "artist" | "album"> {
  artistId: number;
  artistName: string;
  albumId: number;
  albumTitle: string;
}

export function createLibraryQueries(db: Db) {
  /** Binds named parameters only when there are any (better-sqlite3 rejects extras). */
  const bind = (params: Params) => (Object.keys(params).length > 0 ? [params] : []);

  /**
   * Paginates in two steps: a cheap query orders and picks the page's ids, then the
   * (possibly expensive) columns are computed only for those rows. Otherwise SQLite
   * computes every column for every row before sorting when the order is not indexed.
   */
  function page<Row extends { id: number }, Item>(
    source: Source,
    filters: [string, Params][],
    order: string,
    { limit, offset }: Paging,
    toItem: (row: Row) => Item,
  ): Page<Item> {
    const params: Params = Object.assign({}, ...filters.map(([, p]) => p));
    const where = filters.length ? `WHERE ${filters.map(([sql]) => sql).join(" AND ")}` : "";
    const total = db
      .prepare(`SELECT count(*) FROM ${source.from} ${where}`)
      .pluck()
      .get(...bind(params)) as number;
    const ids = db
      .prepare(
        `SELECT ${source.id} FROM ${source.from} ${where}
         ORDER BY ${order} LIMIT @limit OFFSET @offset`,
      )
      .pluck()
      .all({ ...params, limit, offset }) as number[];
    return { items: rowsByIds<Row>(source, ids).map(toItem), total, limit, offset };
  }

  /** Fetches rows keeping the order of `ids`. */
  function rowsByIds<Row extends { id: number }>(source: Source, ids: number[]): Row[] {
    if (ids.length === 0) return [];
    const rows = db
      .prepare(
        `SELECT ${source.columns} FROM ${source.from}
         WHERE ${source.id} IN (${ids.map(() => "?").join(", ")})`,
      )
      .all(...ids) as Row[];
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  function listArtists(
    opts: Paging & SectionFilter & { sort: ArtistSort; genreId?: number },
  ): Page<ArtistSummary> {
    const filters: [string, Params][] = [];
    if (opts.genreId !== undefined) {
      filters.push([
        `a.id IN (SELECT t.artist_id FROM tracks t
                  JOIN track_genres tg ON tg.track_id = t.id
                  JOIN albums al ON al.id = t.album_id
                  WHERE tg.genre_id = @genreId
                    ${opts.sections ? `AND ${albumInSections(opts.sections)}` : ""})`,
        { genreId: opts.genreId },
      ]);
    } else if (opts.sections) {
      filters.push([artistInSections(opts.sections), {}]);
    }
    return page(ARTISTS, filters, ARTIST_ORDER[opts.sort], opts, (row: ArtistSummary) => row);
  }

  function listAlbums(
    opts: Paging & SectionFilter & { sort: AlbumSort; artistId?: number; genreId?: number },
  ): Page<AlbumSummary> {
    const filters: [string, Params][] = [];
    if (opts.artistId !== undefined) {
      filters.push([
        `(al.artist_id = @artistId
          OR al.id IN (SELECT album_id FROM tracks WHERE artist_id = @artistId))`,
        { artistId: opts.artistId },
      ]);
    }
    if (opts.genreId !== undefined) {
      filters.push([
        `al.id IN (SELECT t.album_id FROM tracks t
                   JOIN track_genres tg ON tg.track_id = t.id WHERE tg.genre_id = @genreId)`,
        { genreId: opts.genreId },
      ]);
    }
    if (opts.sections) filters.push([albumInSections(opts.sections), {}]);
    return page(ALBUMS, filters, ALBUM_ORDER[opts.sort], opts, toAlbum);
  }

  function listTracks(
    opts: Paging &
      SectionFilter & { sort: TrackSort; artistId?: number; albumId?: number; genreId?: number },
  ): Page<TrackSummary> {
    const filters: [string, Params][] = [];
    if (opts.artistId !== undefined) {
      filters.push([
        "(t.artist_id = @artistId OR al.artist_id = @artistId)",
        { artistId: opts.artistId },
      ]);
    }
    if (opts.albumId !== undefined) {
      filters.push(["t.album_id = @albumId", { albumId: opts.albumId }]);
    }
    if (opts.genreId !== undefined) {
      filters.push([
        "t.id IN (SELECT track_id FROM track_genres WHERE genre_id = @genreId)",
        { genreId: opts.genreId },
      ]);
    }
    if (opts.sections) filters.push([albumInSections(opts.sections), {}]);
    return page(TRACKS, filters, TRACK_ORDER[opts.sort], opts, toTrack);
  }

  function getArtist(id: number): ArtistDetail | undefined {
    const row = db
      .prepare<[number], ArtistSummary & Pick<ArtistDetail, "sortName" | "musicbrainzId">>(
        `SELECT ${ARTIST_COLUMNS}, a.sort_name AS sortName, a.musicbrainz_id AS musicbrainzId
         FROM artists a WHERE a.id = ?`,
      )
      .get(id);
    if (!row) return undefined;
    return { ...row, albums: listAlbums({ ...ALL, sort: "year", artistId: id }).items };
  }

  function getAlbum(id: number): AlbumDetail | undefined {
    const row = db
      .prepare<[number], AlbumRow & { musicbrainzId: string | null }>(
        `SELECT ${ALBUM_COLUMNS}, al.musicbrainz_id AS musicbrainzId
         FROM ${ALBUM_FROM} WHERE al.id = ?`,
      )
      .get(id);
    if (!row) return undefined;
    return {
      ...toAlbum(row),
      musicbrainzId: row.musicbrainzId,
      tracks: listTracks({ ...ALL, sort: "album", albumId: id }).items,
    };
  }

  function getTrack(id: number): TrackDetail | undefined {
    const row = db
      .prepare<
        [number],
        TrackRow & {
          albumArtistId: number;
          albumArtistName: string;
        } & Pick<
            TrackDetail,
            | "codec"
            | "container"
            | "bitrate"
            | "sampleRate"
            | "fileSize"
            | "musicbrainzId"
            | "createdAt"
            | "updatedAt"
          >
      >(
        `SELECT ${TRACK_COLUMNS}, aa.id AS albumArtistId, aa.name AS albumArtistName,
           t.codec, t.container, t.bitrate, t.sample_rate AS sampleRate, t.file_size AS fileSize,
           t.musicbrainz_id AS musicbrainzId, t.created_at AS createdAt, t.updated_at AS updatedAt
         FROM ${TRACK_FROM} JOIN artists aa ON aa.id = al.artist_id
         WHERE t.id = ?`,
      )
      .get(id);
    if (!row) return undefined;
    const genres = db
      .prepare<[number], Ref>(
        `SELECT g.id, g.name FROM genres g JOIN track_genres tg ON tg.genre_id = g.id
         WHERE tg.track_id = ? ORDER BY g.name`,
      )
      .all(id);
    return {
      ...toTrack(row),
      albumArtist: { id: row.albumArtistId, name: row.albumArtistName },
      genres,
      codec: row.codec,
      container: row.container,
      bitrate: row.bitrate,
      sampleRate: row.sampleRate,
      fileSize: row.fileSize,
      musicbrainzId: row.musicbrainzId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  function listGenres({ sections }: SectionFilter = {}): GenreSummary[] {
    const collator = new Intl.Collator(undefined, { sensitivity: "base" });
    return db
      .prepare<[], GenreSummary>(
        `SELECT g.id, g.name, count(*) AS trackCount
         FROM genres g JOIN track_genres tg ON tg.genre_id = g.id
         JOIN tracks t ON t.id = tg.track_id JOIN albums al ON al.id = t.album_id
         ${sections ? `WHERE ${albumInSections(sections)}` : ""} GROUP BY g.id`,
      )
      .all()
      .sort((a, b) => collator.compare(a.name, b.name));
  }

  /** With `sections`, it counts only what is in them (it can be nothing). */
  function getGenre(id: number, { sections }: SectionFilter = {}): GenreDetail | undefined {
    return db
      .prepare<[number], GenreDetail>(
        `SELECT g.id, g.name,
           count(DISTINCT t.artist_id) AS artistCount,
           count(DISTINCT t.album_id) AS albumCount,
           count(t.id) AS trackCount
         FROM genres g
         LEFT JOIN (track_genres tg JOIN tracks t ON t.id = tg.track_id
                    JOIN albums al ON al.id = t.album_id)
           ON tg.genre_id = g.id ${sections ? `AND ${albumInSections(sections)}` : ""}
         WHERE g.id = ? GROUP BY g.id`,
      )
      .get(id);
  }

  return {
    artistsByIds: (ids: number[]) => rowsByIds<ArtistSummary>(ARTISTS, ids),
    albumsByIds: (ids: number[]) => rowsByIds<AlbumRow>(ALBUMS, ids).map(toAlbum),
    tracksByIds: (ids: number[]) => rowsByIds<TrackRow>(TRACKS, ids).map(toTrack),
    listArtists,
    getArtist,
    listAlbums,
    getAlbum,
    listTracks,
    getTrack,
    listGenres,
    getGenre,

    /** Albums in each section. */
    albumCounts(): Pick<SectionSummary, "id" | "albumCount">[] {
      return db
        .prepare<[], Pick<SectionSummary, "id" | "albumCount">>(
          "SELECT section AS id, count(*) AS albumCount FROM albums GROUP BY section",
        )
        .all();
    },

    /** Path of the track's file, for streaming. Never sent to clients. */
    trackPath(id: number): string | undefined {
      return db.prepare<[number], string>("SELECT path FROM tracks WHERE id = ?").pluck().get(id);
    },
  };
}

function toAlbum(row: AlbumRow): AlbumSummary {
  return {
    id: row.id,
    title: row.title,
    section: row.section,
    artist: { id: row.artistId, name: row.artistName },
    year: row.year,
    trackCount: row.trackCount,
    durationMs: row.durationMs,
    coverId: row.coverId,
  };
}

function toTrack(row: TrackRow): TrackSummary {
  return {
    id: row.id,
    title: row.title,
    artist: { id: row.artistId, name: row.artistName },
    album: { id: row.albumId, title: row.albumTitle },
    discNumber: row.discNumber,
    trackNumber: row.trackNumber,
    year: row.year,
    durationMs: row.durationMs,
    coverId: row.coverId,
  };
}
