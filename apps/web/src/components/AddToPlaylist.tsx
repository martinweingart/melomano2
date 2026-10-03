import type { PlaylistSummary } from "@melomano/api-types";
import { useEffect } from "react";
import { useAddToPlaylist, useCreatePlaylist, usePlaylists } from "../api/playlists";
import { plural } from "../lib/format";
import { PlusIcon } from "./icons";
import { MenuItem, MenuLabel, MenuSeparator } from "./Menu";
import { PlaylistDialog } from "./PlaylistDialog";
import { useToast } from "./Toast";

export type PlaylistTarget = { trackIds: number[] } | { albumId: number };

function addedText(target: PlaylistTarget, playlist: string) {
  if ("albumId" in target) return `Álbum agregado a «${playlist}»`;
  return target.trackIds.length === 1
    ? `Canción agregada a «${playlist}»`
    : `${plural(target.trackIds.length, "canción agregada", "canciones agregadas")} a «${playlist}»`;
}

/** Adds tracks or an album to a playlist, showing a toast. */
export function useAddTo(target: PlaylistTarget) {
  const add = useAddToPlaylist();
  const toast = useToast();
  // A promise and not mutate() callbacks: those are skipped if the menu that called it has
  // already unmounted, which is the usual case.
  return (playlist: Pick<PlaylistSummary, "id" | "name">) =>
    add.mutateAsync({ playlistId: playlist.id, ...target }).then(
      () => toast(addedText(target, playlist.name)),
      (error: Error) => toast(`No se pudo agregar: ${error.message}`, { error: true }),
    );
}

/**
 * Creates a playlist and adds the target to it. Rendered by the owner of the menu that
 * opens it, since the menu closes first.
 */
export function NewPlaylistDialog({
  target,
  onClose,
}: {
  target: PlaylistTarget;
  onClose: () => void;
}) {
  const create = useCreatePlaylist();
  const add = useAddToPlaylist();
  const toast = useToast();
  return (
    <PlaylistDialog
      title="Nueva playlist"
      submitLabel="Crear y agregar"
      onClose={onClose}
      onSubmit={async (input) => {
        const playlist = await create.mutateAsync(input);
        await add.mutateAsync({ playlistId: playlist.id, ...target });
        toast(addedText(target, playlist.name));
      }}
    />
  );
}

/** Menu items to pick a playlist (or create one). */
export function PlaylistPickerItems({
  onPick,
  onCreate,
  exclude,
}: {
  onPick: (playlist: PlaylistSummary) => void;
  onCreate: () => void;
  /** A playlist not to offer (the one being viewed). */
  exclude?: number;
}) {
  const playlists = usePlaylists();
  // When shown as a second view of an open menu, the focused item has just disappeared.
  useEffect(() => {
    document.querySelector<HTMLElement>("[role=menu] [role=menuitem]")?.focus();
  }, []);
  const options = playlists.data?.filter((playlist) => playlist.id !== exclude) ?? [];
  return (
    <>
      <MenuLabel>Agregar a playlist</MenuLabel>
      <MenuItem onSelect={onCreate}>
        <PlusIcon width={18} height={18} /> Nueva playlist…
      </MenuItem>
      <MenuSeparator />
      {playlists.isPending ? (
        <p className="px-3 py-2 text-sm text-muted">Cargando…</p>
      ) : playlists.isError ? (
        <p className="px-3 py-2 text-sm text-red-500">No se pudieron cargar las playlists</p>
      ) : options.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted">
          {exclude === undefined ? "Todavía no hay playlists" : "No hay otras playlists"}
        </p>
      ) : (
        options.map((playlist) => (
          <MenuItem key={playlist.id} onSelect={() => onPick(playlist)}>
            <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
            <span className="text-xs text-muted tabular-nums">{playlist.trackCount}</span>
          </MenuItem>
        ))
      )}
    </>
  );
}
