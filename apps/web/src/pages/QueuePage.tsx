import { useState } from "react";
import { Link } from "react-router";
import { NewPlaylistDialog } from "../components/AddToPlaylist";
import { Cover } from "../components/Cover";
import { CloseIcon, GripIcon } from "../components/icons";
import { Button, PageHeader } from "../components/PageHeader";
import { Empty } from "../components/states";
import { formatDuration, formatLength, plural } from "../lib/format";
import { useReorder } from "../lib/useReorder";
import { usePlayer } from "../player/PlayerContext";

export function QueuePage() {
  const player = usePlayer();
  const { queue, index } = player;
  const reorder = useReorder(queue.length, player.move);
  const [saving, setSaving] = useState(false);
  const remainingMs = queue
    .slice(Math.max(index, 0))
    .reduce((sum, entry) => sum + (entry.track.durationMs ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Cola de reproducción"
        subtitle={
          queue.length > 0 &&
          `${plural(queue.length, "canción", "canciones")} · quedan ${formatLength(remainingMs)}`
        }
        actions={
          queue.length > 0 && (
            <>
              <Button onClick={() => setSaving(true)}>Guardar como playlist</Button>
              <Button onClick={player.clear}>Vaciar la cola</Button>
            </>
          )
        }
      />
      {saving && (
        <NewPlaylistDialog
          target={{ trackIds: queue.map((entry) => entry.track.id) }}
          onClose={() => setSaving(false)}
        />
      )}
      {queue.length === 0 ? (
        <Empty>La cola está vacía. Reproducí un álbum, un artista o una canción.</Empty>
      ) : (
        <ol className={`divide-y divide-line/60 ${reorder.dragging ? "select-none" : ""}`}>
          {queue.map((entry, i) => {
            const { track } = entry;
            const isCurrent = i === index;
            return (
              <li
                key={entry.key}
                ref={reorder.rowRef(i)}
                className={`group flex items-center gap-3 rounded px-2 py-1.5 hover:bg-surface ${
                  i < index ? "opacity-50" : ""
                } ${reorder.rowClass(i)}`}
              >
                <button
                  type="button"
                  aria-label={`Mover ${track.title} (flechas arriba y abajo)`}
                  title="Arrastrar para mover"
                  {...reorder.handleProps(i)}
                  className="grid h-8 w-6 shrink-0 cursor-grab place-items-center text-muted hover:text-text active:cursor-grabbing"
                >
                  <GripIcon width={18} height={18} />
                </button>
                <Cover coverId={track.coverId} className="size-10 shrink-0 rounded" />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => player.jump(i)}
                    className={`block max-w-full truncate text-left ${isCurrent ? "font-medium text-accent" : ""}`}
                  >
                    {track.title}
                  </button>
                  <p className="truncate text-sm text-muted">
                    <Link to={`/artists/${track.artist.id}`} className="hover:underline">
                      {track.artist.name}
                    </Link>
                    {" · "}
                    <Link to={`/albums/${track.album.id}`} className="hover:underline">
                      {track.album.title}
                    </Link>
                  </p>
                </div>
                <span className="text-sm text-muted tabular-nums">
                  {formatDuration(track.durationMs)}
                </span>
                <button
                  type="button"
                  onClick={() => player.remove(i)}
                  aria-label={`Quitar ${track.title} de la cola`}
                  title="Quitar de la cola"
                  className="rounded p-1 text-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 hover:bg-surface-2 hover:text-text"
                >
                  <CloseIcon width={18} height={18} />
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
