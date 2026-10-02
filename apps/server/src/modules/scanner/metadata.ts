import { basename, extname } from "node:path";
import { type IAudioMetadata, parseFile } from "music-metadata";

export const UNKNOWN_ARTIST = "Unknown Artist";
export const UNKNOWN_ALBUM = "Unknown Album";
export const VARIOUS_ARTISTS = "Various Artists";

export interface TrackTags {
  title: string;
  artist: string;
  artistSort?: string;
  artistMbid?: string;
  albumArtist: string;
  albumArtistSort?: string;
  albumArtistMbid?: string;
  album: string;
  albumMbid?: string;
  trackNumber?: number;
  discNumber?: number;
  year?: number;
  genres: string[];
  durationMs?: number;
  codec?: string;
  container?: string;
  bitrate?: number;
  sampleRate?: number;
  recordingMbid?: string;
  /** Embedded cover image, if any. */
  cover?: Uint8Array;
}

export async function readTrackTags(path: string): Promise<TrackTags> {
  // duration: true reads the whole file when needed (e.g. VBR MP3 without header).
  const metadata = await parseFile(path, { duration: true });
  // Parsers are lenient: garbage with an audio extension may "parse" with no audio stream.
  if (!metadata.format.codec && !metadata.format.duration) {
    throw new Error("no audio stream found");
  }
  return toTrackTags(path, metadata);
}

/** Maps music-metadata output to our model, applying fallbacks for missing tags. */
export function toTrackTags(path: string, { common, format }: IAudioMetadata): TrackTags {
  const artist = text(common.artist) ?? text(common.artists?.join(", ")) ?? UNKNOWN_ARTIST;
  const albumArtist = text(common.albumartist) ?? (common.compilation ? VARIOUS_ARTISTS : artist);
  const albumArtistMbids =
    common.musicbrainz_albumartistid ??
    (text(common.albumartist) ? undefined : common.musicbrainz_artistid);

  return {
    title: text(common.title) ?? basename(path, extname(path)),
    artist,
    artistSort: text(common.artistsort),
    artistMbid: singleMbid(common.musicbrainz_artistid),
    albumArtist,
    albumArtistSort: text(common.albumartistsort),
    albumArtistMbid: albumArtist === VARIOUS_ARTISTS ? undefined : singleMbid(albumArtistMbids),
    album: text(common.album) ?? UNKNOWN_ALBUM,
    albumMbid: text(common.musicbrainz_albumid),
    trackNumber: positiveInt(common.track.no),
    discNumber: positiveInt(common.disk.no),
    year: positiveInt(common.year),
    genres: splitGenres(common.genre ?? []),
    durationMs: format.duration === undefined ? undefined : Math.round(format.duration * 1000),
    codec: text(format.codec),
    container: text(format.container),
    bitrate: format.bitrate === undefined ? undefined : Math.round(format.bitrate),
    sampleRate: positiveInt(format.sampleRate),
    recordingMbid: text(common.musicbrainz_recordingid),
    // Prefer the front cover; files often carry only one picture without a type.
    cover: (common.picture?.find((p) => p.type === "Cover (front)") ?? common.picture?.[0])?.data,
  };
}

function text(value: string | undefined | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function positiveInt(value: number | undefined | null): number | undefined {
  return value != null && Number.isInteger(value) && value > 0 ? value : undefined;
}

/**
 * An MBID is only trusted when it identifies exactly one artist; a combined
 * credit like "A feat. B" carries one MBID per artist and is stored as its own
 * entity (decision 0003).
 */
function singleMbid(ids: string[] | undefined): string | undefined {
  return ids?.length === 1 ? text(ids[0]) : undefined;
}

/** Genres may come as several values and/or separated by ";". */
function splitGenres(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const genres: string[] = [];
  for (const value of values) {
    for (const part of value.split(";")) {
      const genre = part.trim();
      const key = genre.toLowerCase();
      if (genre && !seen.has(key)) {
        seen.add(key);
        genres.push(genre);
      }
    }
  }
  return genres;
}
