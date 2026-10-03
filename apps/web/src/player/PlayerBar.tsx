import { type ReactNode, useState } from "react";
import { Link, NavLink } from "react-router";
import { Cover } from "../components/Cover";
import {
  MuteIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  QueueIcon,
  RepeatIcon,
  RepeatOneIcon,
  VolumeIcon,
} from "../components/icons";
import { formatDuration } from "../lib/format";
import { useAudioTime, usePlayer } from "./PlayerContext";

const REPEAT_LABELS = {
  off: "Repetir: no (al terminar la cola se detiene)",
  all: "Repetir: la cola",
  one: "Repetir: la canción",
} as const;

export function PlayerBar() {
  const player = usePlayer();
  const { current, playing, failed } = player;
  const track = current?.track;
  const disabled = !track;

  return (
    <footer className="fixed inset-x-0 bottom-0 z-20 grid h-20 grid-cols-[1fr_auto] items-center gap-4 border-t border-line bg-surface px-4 md:grid-cols-[1fr_2fr_1fr]">
      <div className="flex min-w-0 items-center gap-3">
        {track ? (
          <>
            <Cover coverId={track.coverId} className="size-12 shrink-0 rounded" />
            <div className="min-w-0">
              <Link
                to={`/albums/${track.album.id}`}
                className="block truncate font-medium hover:underline"
              >
                {track.title}
              </Link>
              <Link
                to={`/artists/${track.artist.id}`}
                className="block truncate text-sm text-muted hover:underline"
              >
                {track.artist.name}
              </Link>
            </div>
          </>
        ) : (
          <span className="text-sm text-muted">Nada en reproducción</span>
        )}
      </div>

      <div className="flex flex-col items-center gap-1">
        <div className="flex items-center gap-2">
          <ControlButton label="Anterior" onClick={player.previous} disabled={disabled}>
            <PreviousIcon />
          </ControlButton>
          <button
            type="button"
            onClick={player.toggle}
            disabled={disabled}
            aria-label={playing ? "Pausar" : "Reproducir"}
            className="grid size-10 place-items-center rounded-full bg-text text-bg transition hover:scale-105 disabled:opacity-40"
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <ControlButton
            label="Siguiente"
            onClick={player.next}
            disabled={
              disabled || (player.index >= player.queue.length - 1 && player.repeat !== "all")
            }
          >
            <NextIcon />
          </ControlButton>
          <button
            type="button"
            onClick={player.cycleRepeat}
            aria-label={REPEAT_LABELS[player.repeat]}
            title={REPEAT_LABELS[player.repeat]}
            className={`rounded-full p-2 hover:text-text ${
              player.repeat === "off" ? "text-muted" : "text-accent"
            }`}
          >
            {player.repeat === "one" ? <RepeatOneIcon /> : <RepeatIcon />}
          </button>
        </div>
        {failed ? (
          <p className="text-xs text-red-500">No se pudo reproducir «{failed.title}»</p>
        ) : (
          <SeekBar fallbackDurationMs={track?.durationMs ?? null} />
        )}
      </div>

      <div className="hidden items-center justify-end gap-3 md:flex">
        <NavLink
          to="/queue"
          aria-label="Cola de reproducción"
          className={({ isActive }) =>
            `rounded p-1.5 hover:bg-surface-2 ${isActive ? "text-accent" : "text-muted"}`
          }
        >
          <QueueIcon />
        </NavLink>
        <VolumeControl />
      </div>
    </footer>
  );
}

function ControlButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="rounded-full p-2 text-muted hover:text-text disabled:opacity-40 disabled:hover:text-muted"
    >
      {children}
    </button>
  );
}

function SeekBar({ fallbackDurationMs }: { fallbackDurationMs: number | null }) {
  const { audio, seek } = usePlayer();
  const time = useAudioTime(audio);
  const duration = Number.isFinite(time.duration)
    ? time.duration
    : (fallbackDurationMs ?? 0) / 1000;

  // The bar always shows the element's position and every change seeks right away, so
  // there is no separate "dragging" state that could get out of sync with the audio.
  return (
    <div className="flex w-full max-w-xl items-center gap-2 text-xs text-muted tabular-nums">
      <span className="w-10 text-right">{formatDuration(time.current * 1000)}</span>
      <input
        type="range"
        aria-label="Posición"
        min={0}
        max={duration || 0}
        step="any"
        value={Math.min(time.current, duration || 0)}
        disabled={!duration}
        onChange={(e) => seek(Number(e.target.value))}
        className="h-1 flex-1 cursor-pointer accent-accent"
      />
      <span className="w-10">{duration ? formatDuration(duration * 1000) : "–:––"}</span>
    </div>
  );
}

function VolumeControl() {
  const { audio } = usePlayer();
  const [volume, setVolume] = useState(audio.volume);
  const [muted, setMuted] = useState(audio.muted);

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={muted ? "Activar sonido" : "Silenciar"}
        onClick={() => {
          audio.muted = !muted;
          setMuted(!muted);
        }}
        className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text"
      >
        {muted || volume === 0 ? <MuteIcon /> : <VolumeIcon />}
      </button>
      <input
        type="range"
        aria-label="Volumen"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        onChange={(e) => {
          const value = Number(e.target.value);
          audio.volume = value;
          audio.muted = false;
          setVolume(value);
          setMuted(false);
        }}
        className="h-1 w-24 cursor-pointer accent-accent"
      />
    </div>
  );
}
