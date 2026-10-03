import { useState } from "react";
import { useNavigate } from "react-router";
import { useCreatePlaylist, usePlaylists } from "../api/playlists";
import { PlusIcon } from "../components/icons";
import { Button, PageHeader } from "../components/PageHeader";
import { PlaylistDialog } from "../components/PlaylistDialog";
import { PlaylistGrid } from "../components/PlaylistGrid";
import { Empty, ErrorMessage, Loading } from "../components/states";
import { plural } from "../lib/format";

export function PlaylistsPage() {
  const playlists = usePlaylists();
  const create = useCreatePlaylist();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        title="Playlists"
        subtitle={playlists.data && plural(playlists.data.length, "playlist", "playlists")}
        actions={
          <Button primary onClick={() => setCreating(true)}>
            <PlusIcon width={16} height={16} /> Nueva playlist
          </Button>
        }
      />
      {playlists.isPending ? (
        <Loading />
      ) : playlists.isError ? (
        <ErrorMessage error={playlists.error} />
      ) : playlists.data.length === 0 ? (
        <Empty>
          Todavía no hay playlists. Creá una, o agregá canciones desde el menú ⋯ de cualquier
          canción.
        </Empty>
      ) : (
        <PlaylistGrid playlists={playlists.data} />
      )}
      {creating && (
        <PlaylistDialog
          title="Nueva playlist"
          submitLabel="Crear"
          onClose={() => setCreating(false)}
          onSubmit={async (input) => {
            const playlist = await create.mutateAsync(input);
            navigate(`/playlists/${playlist.id}`);
          }}
        />
      )}
    </>
  );
}
