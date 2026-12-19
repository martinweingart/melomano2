import type { AlbumDetail, AlbumSummary } from "@melomano/api-types";
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Mode } from "../lib/mode";
import { ApiError, sendJson } from "./client";

const albumPath = (id: number) => `/api/albums/${id}`;

/** Lists, counts, search and playlists can all change with an album. */
const reloadLibrary = (client: QueryClient, except?: string) =>
  client.invalidateQueries({
    predicate: ({ queryKey: [path] }) => path !== "/api/scan" && path !== except,
  });

/** Moves the files of an album to the catalog or to classical music. */
export function useMoveAlbum() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ album, section }: { album: AlbumSummary; section: Mode }) =>
      sendJson<AlbumDetail>("POST", `${albumPath(album.id)}/move`, { section }),
    onSuccess: (detail) => {
      client.setQueryData([albumPath(detail.id)], detail);
      void reloadLibrary(client);
    },
  });
}

/** Deletes an album and its files, which stay in the server's trash for 30 days. */
export function useDeleteAlbum() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (album: AlbumSummary) => sendJson<void>("DELETE", albumPath(album.id)),
    onSuccess: (_result, album) => {
      // Its page is still open: it must not load again, only if someone goes back to it.
      const path = albumPath(album.id);
      void client.invalidateQueries({ queryKey: [path], refetchType: "none" });
      void reloadLibrary(client, path);
    },
  });
}

const MESSAGES: Record<string, string> = {
  album_exists: "ese disco ya está ahí",
  destination_exists: "ya hay una carpeta con ese nombre en el destino",
  disk_full: "no hay espacio en el disco de destino",
  files_unavailable: "no se encuentran sus archivos; probá actualizar la biblioteca",
  not_writable: "el server no tiene permiso para modificar la carpeta de música",
  scan_in_progress: "se está actualizando la biblioteca; probá cuando termine",
  section_not_configured: "falta configurar esa carpeta en el server",
};

export const albumErrorMessage = (error: Error) =>
  (error instanceof ApiError && MESSAGES[error.code]) || error.message;
