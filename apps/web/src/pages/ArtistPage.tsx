import { useArtist, useTracks } from "../api/queries";
import { AlbumGrid } from "../components/AlbumGrid";
import { PlayIcon, PlusIcon } from "../components/icons";
import { Button, PageHeader } from "../components/PageHeader";
import { ErrorMessage, Loading, LoadMore } from "../components/states";
import { TrackList } from "../components/TrackList";
import { plural } from "../lib/format";
import { useIdParam } from "../lib/params";
import { usePlayAll } from "../lib/usePlayAll";

export function ArtistPage() {
  const id = useIdParam();
  const artist = useArtist(id);
  const tracks = useTracks({ sort: "album", artistId: id });
  const playAll = usePlayAll("album", { artistId: id });

  if (artist.isPending) return <Loading />;
  if (artist.isError) return <ErrorMessage error={artist.error} />;
  const { data } = artist;
  // Albums where the artist only appears on some tracks (e.g. compilations) show their artist.
  const otherArtists = data.albums.some((album) => album.artist.id !== data.id);

  return (
    <>
      <PageHeader
        title={data.name}
        subtitle={`${plural(data.albumCount, "álbum", "álbumes")} · ${plural(data.trackCount, "canción", "canciones")}`}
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
      <h2 className="mb-4 text-xl font-semibold">Álbumes</h2>
      <AlbumGrid albums={data.albums} showArtist={otherArtists} />
      <h2 className="mt-10 mb-2 text-xl font-semibold">Canciones</h2>
      {tracks.isPending ? (
        <Loading />
      ) : tracks.isError ? (
        <ErrorMessage error={tracks.error} />
      ) : (
        <>
          <TrackList tracks={tracks.items} showArtist={otherArtists} />
          <LoadMore {...tracks} />
        </>
      )}
    </>
  );
}
