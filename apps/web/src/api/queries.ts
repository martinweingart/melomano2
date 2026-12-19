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
  SearchResults,
  SectionSummary,
  TrackSort,
  TrackSummary,
} from "@melomano/api-types";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getJson, withQuery } from "./client";

const PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 500;

type Params = Record<string, string | number | undefined>;

/** A paginated list loaded page by page (for infinite scroll). */
function usePagedList<T>(path: string, params: Params) {
  const query = useInfiniteQuery({
    queryKey: [path, params],
    queryFn: ({ pageParam, signal }) =>
      getJson<Page<T>>(withQuery(path, { ...params, limit: PAGE_SIZE, offset: pageParam }), signal),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.offset + last.items.length;
      return next < last.total ? next : undefined;
    },
  });
  return {
    ...query,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    total: query.data?.pages[0]?.total,
  };
}

function useDetail<T>(path: string) {
  return useQuery({ queryKey: [path], queryFn: ({ signal }) => getJson<T>(path, signal) });
}

/** `section` in the filters: one or more sections separated by commas; omitted, all. */
export const useArtists = (params: { sort: ArtistSort; genreId?: number; section?: string }) =>
  usePagedList<ArtistSummary>("/api/artists", params);

export const useAlbums = (params: {
  sort: AlbumSort;
  artistId?: number;
  genreId?: number;
  section?: string;
}) => usePagedList<AlbumSummary>("/api/albums", params);

export interface TrackFilters {
  artistId?: number;
  albumId?: number;
  genreId?: number;
  section?: string;
}

export const useTracks = (params: { sort: TrackSort } & TrackFilters) =>
  usePagedList<TrackSummary>("/api/tracks", { ...params });

export const useArtist = (id: number) => useDetail<ArtistDetail>(`/api/artists/${id}`);
export const useAlbum = (id: number) => useDetail<AlbumDetail>(`/api/albums/${id}`);
export const useGenre = (id: number, section: string) =>
  useDetail<GenreDetail>(withQuery(`/api/genres/${id}`, { section }));

export const useSections = () =>
  useQuery({
    queryKey: ["/api/sections"],
    queryFn: ({ signal }) => getJson<{ items: SectionSummary[] }>("/api/sections", signal),
    select: (data) => data.items,
  });

export const useGenres = (section: string) =>
  useQuery({
    queryKey: ["/api/genres", section],
    queryFn: ({ signal }) =>
      getJson<{ items: GenreSummary[] }>(withQuery("/api/genres", { section }), signal),
    select: (data) => data.items,
  });

export function useSearch(q: string, section: string) {
  const text = q.trim();
  return useQuery({
    queryKey: ["/api/search", text, section],
    queryFn: ({ signal }) =>
      getJson<SearchResults>(withQuery("/api/search", { q: text, limit: 8, section }), signal),
    enabled: text !== "",
    // Keep showing the previous results while the next ones load.
    placeholderData: keepPreviousData,
  });
}

/** Every track matching the filters, in the given order (to play an artist or a genre). */
export async function fetchAllTracks(sort: TrackSort, filters: TrackFilters) {
  const tracks: TrackSummary[] = [];
  for (let offset = 0; ; offset += MAX_PAGE_SIZE) {
    const page = await getJson<Page<TrackSummary>>(
      withQuery("/api/tracks", { ...filters, sort, limit: MAX_PAGE_SIZE, offset }),
    );
    tracks.push(...page.items);
    if (tracks.length >= page.total || page.items.length === 0) return tracks;
  }
}
