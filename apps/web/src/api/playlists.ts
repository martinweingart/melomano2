import type { PlaylistDetail, PlaylistSummary } from "@melomano/api-types";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getJson, sendJson } from "./client";

const LIST = "/api/playlists";
const detailPath = (id: number) => `/api/playlists/${id}`;

export interface PlaylistInput {
  name: string;
  description: string | null;
}

export const usePlaylists = () =>
  useQuery({
    queryKey: [LIST],
    queryFn: ({ signal }) => getJson<{ items: PlaylistSummary[] }>(LIST, signal),
    select: (data) => data.items,
  });

export const usePlaylist = (id: number) =>
  useQuery({
    queryKey: [detailPath(id)],
    queryFn: ({ signal }) => getJson<PlaylistDetail>(detailPath(id), signal),
  });

/** After a change: the server's new detail goes to the cache; lists and searches refetch. */
function saved(client: QueryClient, detail: PlaylistDetail) {
  client.setQueryData([detailPath(detail.id)], detail);
  client.invalidateQueries({ queryKey: [LIST] });
  client.invalidateQueries({ queryKey: ["/api/search"] });
}

export function useCreatePlaylist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaylistInput) => sendJson<PlaylistDetail>("POST", LIST, input),
    onSuccess: (detail) => saved(client, detail),
  });
}

export function useUpdatePlaylist(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaylistInput) => sendJson<PlaylistDetail>("PUT", detailPath(id), input),
    onSuccess: (detail) => saved(client, detail),
  });
}

export function useDeletePlaylist(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => sendJson<void>("DELETE", detailPath(id)),
    onSuccess: () => {
      client.removeQueries({ queryKey: [detailPath(id)] });
      client.invalidateQueries({ queryKey: [LIST] });
      client.invalidateQueries({ queryKey: ["/api/search"] });
    },
  });
}

export type AddItems = { playlistId: number } & ({ trackIds: number[] } | { albumId: number });

// The server accepts up to 5000 track ids per request (e.g. saving a long queue).
const MAX_TRACKS_PER_REQUEST = 5000;

async function addItems({ playlistId, ...body }: AddItems): Promise<PlaylistDetail> {
  const path = `${detailPath(playlistId)}/items`;
  if (!("trackIds" in body) || body.trackIds.length <= MAX_TRACKS_PER_REQUEST) {
    return sendJson<PlaylistDetail>("POST", path, body);
  }
  let detail: PlaylistDetail | undefined;
  for (let i = 0; i < body.trackIds.length; i += MAX_TRACKS_PER_REQUEST) {
    const trackIds = body.trackIds.slice(i, i + MAX_TRACKS_PER_REQUEST);
    detail = await sendJson<PlaylistDetail>("POST", path, { trackIds });
  }
  return detail as PlaylistDetail;
}

export function useAddToPlaylist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: addItems,
    onSuccess: (detail) => saved(client, detail),
  });
}

/**
 * Moving and removing entries update the cached detail right away (so a dragged row does
 * not jump back while the request runs) and roll back if the server rejects the change.
 */
function useOptimisticItems<V>(
  id: number,
  request: (vars: V) => Promise<PlaylistDetail>,
  apply: (items: PlaylistDetail["items"], vars: V) => PlaylistDetail["items"],
) {
  const client = useQueryClient();
  const key = [detailPath(id)];
  return useMutation({
    mutationFn: request,
    onMutate: async (vars: V) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<PlaylistDetail>(key);
      if (previous) client.setQueryData(key, { ...previous, items: apply(previous.items, vars) });
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
    },
    onSuccess: (detail) => saved(client, detail),
  });
}

export function useMovePlaylistItem(id: number) {
  return useOptimisticItems(
    id,
    ({ itemId, position }: { itemId: number; position: number }) =>
      sendJson<PlaylistDetail>("PATCH", `${detailPath(id)}/items/${itemId}`, { position }),
    (items, { itemId, position }) => {
      const moved = items.find((item) => item.id === itemId);
      if (!moved) return items;
      const rest = items.filter((item) => item.id !== itemId);
      rest.splice(position, 0, moved);
      return rest;
    },
  );
}

export function useRemovePlaylistItem(id: number) {
  return useOptimisticItems(
    id,
    (itemId: number) => sendJson<PlaylistDetail>("DELETE", `${detailPath(id)}/items/${itemId}`),
    (items, itemId) => items.filter((item) => item.id !== itemId),
  );
}
