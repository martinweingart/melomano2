import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useSearch } from "../api/queries";
import { AlbumGrid } from "../components/AlbumGrid";
import { ArtistList } from "../components/ArtistList";
import { PlaylistGrid } from "../components/PlaylistGrid";
import { Empty, ErrorMessage, Loading } from "../components/states";
import { TrackList } from "../components/TrackList";
import { useMode } from "../lib/mode";
import { useDebounced } from "../lib/useDebounced";
import { GenreChips } from "./GenresPage";

export function SearchPage() {
  const [params] = useSearchParams();
  const q = useDebounced(params.get("q") ?? "", 200);
  const { mode } = useMode();
  // Albums on trial are found in both modes.
  const search = useSearch(q, `${mode},trial`);

  if (q.trim() === "")
    return <Empty>Escribí para buscar artistas, álbumes, canciones, géneros y playlists.</Empty>;
  if (search.isPending) return <Loading />;
  if (search.isError) return <ErrorMessage error={search.error} />;
  const { artists, albums, tracks, genres, playlists } = search.data;
  if (artists.length + albums.length + tracks.length + genres.length + playlists.length === 0) {
    return <Empty>No hay resultados para «{q.trim()}».</Empty>;
  }

  return (
    <div className="space-y-10">
      {tracks.length > 0 && (
        <Section title="Canciones">
          <TrackList tracks={tracks} />
        </Section>
      )}
      {artists.length > 0 && (
        <Section title="Artistas">
          <ArtistList artists={artists} />
        </Section>
      )}
      {albums.length > 0 && (
        <Section title="Álbumes">
          <AlbumGrid albums={albums} />
        </Section>
      )}
      {playlists.length > 0 && (
        <Section title="Playlists">
          <PlaylistGrid playlists={playlists} />
        </Section>
      )}
      {genres.length > 0 && (
        <Section title="Géneros">
          <GenreChips genres={genres} />
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
