import type { TrackSummary } from "@melomano/api-types";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { formatDuration } from "../lib/format";
import { usePlayer } from "../player/PlayerContext";
import { PlayIcon, PlayNextIcon, PlusIcon } from "./icons";

interface Props {
  tracks: TrackSummary[];
  /** "track": the tag's track number (album view); "index": the position in the list. */
  numbering?: "track" | "index";
  showArtist?: boolean;
  showAlbum?: boolean;
  /** Shows "Disco N" headings when the tracks span several discs. */
  discHeadings?: boolean;
}

export function TrackList({
  tracks,
  numbering = "index",
  showArtist = true,
  showAlbum = true,
  discHeadings = false,
}: Props) {
  const player = usePlayer();
  // Clicking a track plays only that track: the rest of the list is not queued.
  const play = (track: TrackSummary) => player.playNow([track]);
  const currentId = player.current?.track.id;
  const multiDisc = discHeadings && new Set(tracks.map((track) => track.discNumber ?? 1)).size > 1;

  return (
    <ol className="divide-y divide-line/60">
      {tracks.map((track, i) => {
        const disc = track.discNumber ?? 1;
        const newDisc = multiDisc && (i === 0 || (tracks[i - 1]?.discNumber ?? 1) !== disc);
        const isCurrent = track.id === currentId;
        return (
          // A list may repeat a track (e.g. a playlist), so the position is part of the key.
          // biome-ignore lint/suspicious/noArrayIndexKey: lists are replaced, never reordered in place
          <Fragment key={`${track.id}-${i}`}>
            {newDisc && (
              <li className="pt-4 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                Disco {disc}
              </li>
            )}
            <li
              className={`group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded px-2 py-1.5 hover:bg-surface ${
                showAlbum ? "md:grid-cols-[2.5rem_minmax(0,3fr)_minmax(0,2fr)_auto]" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => play(track)}
                aria-label={`Reproducir ${track.title}`}
                className="grid h-8 place-items-center text-sm text-muted tabular-nums"
              >
                <span className={`group-hover:hidden ${isCurrent ? "text-accent" : ""}`}>
                  {numbering === "track" ? (track.trackNumber ?? "–") : i + 1}
                </span>
                <PlayIcon className="hidden text-text group-hover:block" width={16} height={16} />
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => play(track)}
                  className={`block max-w-full truncate text-left ${isCurrent ? "text-accent" : ""}`}
                >
                  {track.title}
                </button>
                {showArtist && (
                  <Link
                    to={`/artists/${track.artist.id}`}
                    className="block truncate text-sm text-muted hover:underline"
                  >
                    {track.artist.name}
                  </Link>
                )}
              </div>
              {showAlbum && (
                <Link
                  to={`/albums/${track.album.id}`}
                  className="hidden truncate text-sm text-muted hover:underline md:block"
                >
                  {track.album.title}
                </Link>
              )}
              <div className="flex items-center gap-1">
                {/* Shown on hover with a mouse, always on touch screens (they have no hover). */}
                <span className="hidden items-center gap-1 group-focus-within:flex group-hover:flex pointer-coarse:flex">
                  <RowAction
                    label="Reproducir a continuación"
                    onClick={() => player.playNext([track])}
                  >
                    <PlayNextIcon width={18} height={18} />
                  </RowAction>
                  <RowAction label="Agregar a la cola" onClick={() => player.enqueue([track])}>
                    <PlusIcon width={18} height={18} />
                  </RowAction>
                </span>
                <span className="w-12 text-right text-sm text-muted tabular-nums">
                  {formatDuration(track.durationMs)}
                </span>
              </div>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

function RowAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text"
    >
      {children}
    </button>
  );
}
