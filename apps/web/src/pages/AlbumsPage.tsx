import type { AlbumSort } from "@melomano/api-types";
import { useAlbums } from "../api/queries";
import { AlbumGrid } from "../components/AlbumGrid";
import { PageHeader, SortSelect } from "../components/PageHeader";
import { Empty, ErrorMessage, Loading, LoadMore } from "../components/states";
import { plural } from "../lib/format";
import { useChoiceParam } from "../lib/params";

const SORTS: Record<AlbumSort, string> = {
  title: "Título",
  artist: "Artista",
  year: "Año",
  recent: "Agregados recientemente",
};

export function AlbumsPage() {
  const [sort, setSort] = useChoiceParam("sort", SORTS);
  const albums = useAlbums({ sort });

  return (
    <>
      <PageHeader
        title="Álbumes"
        subtitle={albums.total !== undefined && plural(albums.total, "álbum", "álbumes")}
        actions={<SortSelect value={sort} options={SORTS} onChange={setSort} />}
      />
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
  return (
    <Empty>
      La biblioteca está vacía. Configurá <code>MELOMANO_MUSIC_DIRS</code> y ejecutá un scan (
      <code>npm run scan</code>).
    </Empty>
  );
}
