import type { AlbumSort } from "@melomano/api-types";
import { useAlbums } from "../api/queries";
import { AlbumGrid } from "../components/AlbumGrid";
import { PageHeader, SortSelect } from "../components/PageHeader";
import { Empty, ErrorMessage, Loading, LoadMore } from "../components/states";
import { TrialAlbums } from "../components/TrialAlbums";
import { plural } from "../lib/format";
import { useMode } from "../lib/mode";
import { useChoiceParam } from "../lib/params";

const SORTS: Record<AlbumSort, string> = {
  title: "Título",
  artist: "Artista",
  year: "Año",
  recent: "Agregados recientemente",
};

export function AlbumsPage() {
  const [sort, setSort] = useChoiceParam("sort", SORTS);
  const { mode } = useMode();
  const albums = useAlbums({ sort, section: mode });

  return (
    <>
      <PageHeader
        title="Álbumes"
        subtitle={albums.total !== undefined && plural(albums.total, "álbum", "álbumes")}
        actions={<SortSelect value={sort} options={SORTS} onChange={setSort} />}
      />
      <TrialAlbums />
      {albums.isPending ? (
        <Loading />
      ) : albums.isError ? (
        <ErrorMessage error={albums.error} />
      ) : albums.items.length === 0 ? (
        <LibraryEmpty />
      ) : (
        <>
          <AlbumGrid albums={albums.items} />
          <LoadMore {...albums} />
        </>
      )}
    </>
  );
}

export function LibraryEmpty() {
  const { mode } = useMode();
  return (
    <Empty>
      {mode === "classical" ? "No hay música clásica" : "La biblioteca está vacía"}. Configurá{" "}
      <code>{mode === "classical" ? "MELOMANO_CLASSICAL_DIRS" : "MELOMANO_MUSIC_DIRS"}</code> y
      ejecutá un scan (<code>npm run scan</code>).
    </Empty>
  );
}
