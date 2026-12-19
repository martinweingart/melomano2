import { useAlbums, useArtists, useGenre, useTracks } from "../api/queries";
import { AlbumGrid } from "../components/AlbumGrid";
import { ArtistList } from "../components/ArtistList";
import { PlayIcon, PlusIcon } from "../components/icons";
import { Button, PageHeader } from "../components/PageHeader";
import { ErrorMessage, Loading, LoadMore } from "../components/states";
import { TrackList } from "../components/TrackList";
import { plural } from "../lib/format";
import { useMode } from "../lib/mode";
import { useChoiceParam, useIdParam } from "../lib/params";
import { usePlayAll } from "../lib/usePlayAll";

const TABS = { albums: "Álbumes", artists: "Artistas", tracks: "Canciones" };

export function GenrePage() {
  const id = useIdParam();
  const { mode } = useMode();
  const genre = useGenre(id, mode);
  const [tab, setTab] = useChoiceParam("tab", TABS);
  const playAll = usePlayAll("artist", { genreId: id, section: mode });

  if (genre.isPending) return <Loading />;
  if (genre.isError) return <ErrorMessage error={genre.error} />;
  const { data } = genre;

  return (
    <>
      <PageHeader
        title={data.name}
        subtitle={[
          plural(data.artistCount, "artista", "artistas"),
          plural(data.albumCount, "álbum", "álbumes"),
          plural(data.trackCount, "canción", "canciones"),
        ].join(" · ")}
        actions={
          <>
            <Button primary onClick={playAll.play} disabled={playAll.loading}>
              <PlayIcon width={16} height={16} /> Reproducir todo
            </Button>
            <Button onClick={playAll.enqueue} disabled={playAll.loading}>
              <PlusIcon width={16} height={16} /> Agregar a la cola
            </Button>
          </>
        }
      />
      <div role="tablist" className="mb-6 flex gap-1 border-b border-line">
        {(Object.entries(TABS) as [keyof typeof TABS, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === key
                ? "border-accent text-text"
                : "border-transparent text-muted hover:text-text"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "albums" && <GenreAlbums genreId={id} />}
      {tab === "artists" && <GenreArtists genreId={id} />}
      {tab === "tracks" && <GenreTracks genreId={id} />}
    </>
  );
}

function GenreAlbums({ genreId }: { genreId: number }) {
  const { mode } = useMode();
  const albums = useAlbums({ sort: "artist", genreId, section: mode });
  if (albums.isPending) return <Loading />;
  if (albums.isError) return <ErrorMessage error={albums.error} />;
  return (
    <>
      <AlbumGrid albums={albums.items} />
      <LoadMore {...albums} />
    </>
  );
}

function GenreArtists({ genreId }: { genreId: number }) {
  const { mode } = useMode();
  const artists = useArtists({ sort: "name", genreId, section: mode });
  if (artists.isPending) return <Loading />;
  if (artists.isError) return <ErrorMessage error={artists.error} />;
  return (
    <>
      <ArtistList artists={artists.items} />
      <LoadMore {...artists} />
    </>
  );
}

function GenreTracks({ genreId }: { genreId: number }) {
  const { mode } = useMode();
  const tracks = useTracks({ sort: "artist", genreId, section: mode });
  if (tracks.isPending) return <Loading />;
  if (tracks.isError) return <ErrorMessage error={tracks.error} />;
  return (
    <>
      <TrackList tracks={tracks.items} />
      <LoadMore {...tracks} />
    </>
  );
}
