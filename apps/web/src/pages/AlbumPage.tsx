import { useState } from "react";
import { Link } from "react-router";
import { useAlbum } from "../api/queries";
import { NewPlaylistDialog, PlaylistPickerItems, useAddTo } from "../components/AddToPlaylist";
import { AlbumMenu, TrialBanner } from "../components/AlbumActions";
import { Cover } from "../components/Cover";
import { PlayIcon, PlaylistIcon, PlusIcon } from "../components/icons";
import { Menu } from "../components/Menu";
import { Button } from "../components/PageHeader";
import { ErrorMessage, Loading } from "../components/states";
import { TrackList } from "../components/TrackList";
import { formatLength, plural } from "../lib/format";
import { useIdParam } from "../lib/params";
import { usePlayer } from "../player/PlayerContext";

export function AlbumPage() {
  const album = useAlbum(useIdParam());
  const player = usePlayer();
  const [creating, setCreating] = useState(false);

  if (album.isPending) return <Loading />;
  if (album.isError) return <ErrorMessage error={album.error} />;
  const { data } = album;
  // Compilations: show each track's artist when it differs from the album artist.
  const mixedArtists = data.tracks.some((track) => track.artist.id !== data.artist.id);

  return (
    <>
      <header className="mb-8 flex flex-col gap-6 sm:flex-row sm:items-end">
        <Cover
          coverId={data.coverId}
          className="size-48 shrink-0 rounded-lg shadow-lg sm:size-56"
        />
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Álbum</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{data.title}</h1>
          <p className="mt-2 text-sm text-muted">
            <Link
              to={`/artists/${data.artist.id}`}
              className="font-medium text-text hover:underline"
            >
              {data.artist.name}
            </Link>
            {data.year && ` · ${data.year}`} · {plural(data.trackCount, "canción", "canciones")} ·{" "}
            {formatLength(data.durationMs)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button primary onClick={() => player.play(data.tracks)}>
              <PlayIcon width={16} height={16} /> Reproducir
            </Button>
            <Button onClick={() => player.enqueue(data.tracks)}>
              <PlusIcon width={16} height={16} /> Agregar a la cola
            </Button>
            <Menu
              label="Agregar el álbum a una playlist"
              trigger={
                <>
                  <PlaylistIcon width={16} height={16} /> Agregar a playlist
                </>
              }
              className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-surface-2"
            >
              <AlbumPlaylistItems albumId={data.id} onCreate={() => setCreating(true)} />
            </Menu>
            {data.section !== "trial" && <AlbumMenu album={data} />}
          </div>
        </div>
      </header>
      {data.section === "trial" && <TrialBanner album={data} />}
      <TrackList
        tracks={data.tracks}
        numbering="track"
        showArtist={mixedArtists}
        showAlbum={false}
        discHeadings
      />
      {creating && (
        <NewPlaylistDialog target={{ albumId: data.id }} onClose={() => setCreating(false)} />
      )}
    </>
  );
}

// Inside the menu, so the hooks only run while it is open.
function AlbumPlaylistItems({ albumId, onCreate }: { albumId: number; onCreate: () => void }) {
  const addTo = useAddTo({ albumId });
  return <PlaylistPickerItems onPick={addTo} onCreate={onCreate} />;
}
