import { useState } from "react";
import { useNavigate } from "react-router";
import {
  useDeletePlaylist,
  useMovePlaylistItem,
  usePlaylist,
  useRemovePlaylistItem,
  useUpdatePlaylist,
} from "../api/playlists";
import { Cover } from "../components/Cover";
import { CloseIcon, EditIcon, PlayIcon, PlusIcon, TrashIcon } from "../components/icons";
import { MenuItem } from "../components/Menu";
import { Button } from "../components/PageHeader";
import { PlaylistDialog } from "../components/PlaylistDialog";
import { Empty, ErrorMessage, Loading } from "../components/states";
import { useToast } from "../components/Toast";
import { TrackList } from "../components/TrackList";
import { formatLength, plural } from "../lib/format";
import { useIdParam } from "../lib/params";
import { usePlayer } from "../player/PlayerContext";

export function PlaylistPage() {
  const id = useIdParam();
  const playlist = usePlaylist(id);
  const update = useUpdatePlaylist(id);
  const remove = useDeletePlaylist(id);
  const moveItem = useMovePlaylistItem(id);
  const removeItem = useRemovePlaylistItem(id);
  const player = usePlayer();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  if (playlist.isPending) return <Loading />;
  if (playlist.isError) return <ErrorMessage error={playlist.error} />;
  const { data } = playlist;
  const tracks = data.items.map((item) => item.track);
  const onError = (error: Error) => toast(`No se pudo guardar: ${error.message}`, { error: true });

  const deletePlaylist = () => {
    if (!confirm(`¿Eliminar la playlist «${data.name}»? Las canciones no se borran.`)) return;
    remove.mutate(undefined, {
      onSuccess: () => {
        toast(`Playlist «${data.name}» eliminada`);
        navigate("/playlists", { replace: true });
      },
      onError,
    });
  };

  return (
    <>
      <header className="mb-8 flex flex-col gap-6 sm:flex-row sm:items-end">
        <Cover
          coverId={data.coverId}
          className="size-48 shrink-0 rounded-lg shadow-lg sm:size-56"
        />
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Playlist</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight break-words sm:text-4xl">
            {data.name}
          </h1>
          {data.description && (
            <p className="mt-2 whitespace-pre-line text-muted">{data.description}</p>
          )}
          <p className="mt-2 text-sm text-muted">
            {plural(data.trackCount, "canción", "canciones")} · {formatLength(data.durationMs)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button primary onClick={() => player.play(tracks)} disabled={tracks.length === 0}>
              <PlayIcon width={16} height={16} /> Reproducir
            </Button>
            <Button onClick={() => player.enqueue(tracks)} disabled={tracks.length === 0}>
              <PlusIcon width={16} height={16} /> Agregar a la cola
            </Button>
            <Button onClick={() => setEditing(true)}>
              <EditIcon width={16} height={16} /> Editar
            </Button>
            <Button onClick={deletePlaylist} disabled={remove.isPending}>
              <TrashIcon width={16} height={16} /> Eliminar
            </Button>
          </div>
        </div>
      </header>

      {tracks.length === 0 ? (
        <Empty>
          La playlist está vacía. Agregá canciones desde el menú ⋯ de cualquier canción, o un álbum
          entero desde su página.
        </Empty>
      ) : (
        <TrackList
          tracks={tracks}
          rowKey={(i) => data.items[i]?.id ?? i}
          playlistId={id}
          onMove={(from, to) => {
            const item = data.items[from];
            if (item) moveItem.mutate({ itemId: item.id, position: to }, { onError });
          }}
          menuExtra={(i) => {
            const item = data.items[i];
            return (
              item && (
                <MenuItem danger onSelect={() => removeItem.mutate(item.id, { onError })}>
                  <CloseIcon width={18} height={18} /> Quitar de esta playlist
                </MenuItem>
              )
            );
          }}
        />
      )}

      {editing && (
        <PlaylistDialog
          title="Editar playlist"
          submitLabel="Guardar"
          initial={{ name: data.name, description: data.description }}
          onClose={() => setEditing(false)}
          onSubmit={(input) => update.mutateAsync(input)}
        />
      )}
    </>
  );
}
