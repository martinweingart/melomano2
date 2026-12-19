import type { TrackSummary } from "@melomano/api-types";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { streamUrl } from "../api/client";
import { useMediaSession } from "./mediaSession";
import { type QueueEntry, queueReducer, type RepeatMode } from "./queue";
import { loadPosition, loadQueue, savePosition, saveQueue } from "./storage";

export type { QueueEntry, RepeatMode };

// While playing, the position is saved at most this often (and always on pause and on leaving).
const SAVE_POSITION_EVERY_MS = 5000;

export interface Player {
  audio: HTMLAudioElement;
  queue: QueueEntry[];
  index: number;
  current: QueueEntry | undefined;
  playing: boolean;
  repeat: RepeatMode;
  failed: TrackSummary | undefined;
  /** Replaces the queue with `tracks` and plays `tracks[start]`. */
  play(tracks: TrackSummary[], start?: number): void;
  /** Inserts the tracks after the current one and plays the first, keeping the rest of the queue. */
  playNow(tracks: TrackSummary[]): void;
  /** Adds the tracks at the end of the queue. */
  enqueue(tracks: TrackSummary[]): void;
  /** Adds the tracks right after the current one. */
  playNext(tracks: TrackSummary[]): void;
  jump(index: number): void;
  toggle(): void;
  next(): void;
  /** Restarts the track if it has played for a few seconds, otherwise goes back one. */
  previous(): void;
  seek(seconds: number): void;
  move(from: number, to: number): void;
  remove(index: number): void;
  /** Takes every track of an album out of the queue (it was deleted). */
  removeAlbum(albumId: number): void;
  clear(): void;
  /** Off → repeat the queue → repeat the track → off. */
  cycleRepeat(): void;
}

const NEXT_REPEAT: Record<RepeatMode, RepeatMode> = { off: "all", all: "one", one: "off" };

const PlayerContext = createContext<Player | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [audio] = useState(() => new Audio());
  // The queue saved in this browser comes back paused, at the saved position.
  const [state, dispatch] = useReducer(queueReducer, undefined, loadQueue);
  const restorePosition = useRef(loadPosition());
  const current = state.queue[state.index];
  const currentKey = current?.key;
  const currentId = current?.track.id;

  // Load the current track when it changes (a repeated track has another key).
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the entry changes, even if the track is the same
  useEffect(() => {
    if (currentId === undefined) {
      restorePosition.current = 0;
      audio.removeAttribute("src");
      audio.load();
      return;
    }
    audio.src = streamUrl(currentId);
    const position = restorePosition.current;
    if (position > 0) {
      const src = audio.src;
      audio.addEventListener(
        "loadedmetadata",
        () => {
          // Only for the restored track, not for another one chosen before it loaded.
          if (audio.src === src) audio.currentTime = position;
          restorePosition.current = 0;
        },
        { once: true },
      );
    }
  }, [audio, currentKey, currentId]);

  // Play or pause; runs after the effect above when the track changes. `restart` plays the
  // same entry again: play() on an ended element starts over.
  // biome-ignore lint/correctness/useExhaustiveDependencies: restart is a trigger, not read
  useEffect(() => {
    if (currentKey === undefined) return;
    if (state.playing) {
      audio.play().catch((error: unknown) => {
        // AbortError: a newer track replaced this one before it started. Anything else
        // (e.g. the browser blocked autoplay) leaves the player paused.
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          dispatch({ type: "setPlaying", playing: false });
        }
      });
    } else {
      audio.pause();
    }
  }, [audio, state.playing, currentKey, state.restart]);

  // Follow the element when something else plays or pauses it (e.g. media keys).
  useEffect(() => {
    const onPlay = () => dispatch({ type: "setPlaying", playing: true });
    const onPause = () => dispatch({ type: "setPlaying", playing: false });
    // "pause" also fires right before "ended", which then moves on and resumes playing.
    const onEnded = () => dispatch({ type: "ended" });
    const onError = () => {
      if (audio.getAttribute("src")) dispatch({ type: "failed" });
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [audio]);

  // Persistence: the queue when it changes, the position now and then.
  const { queue, index, repeat } = state;
  useEffect(() => saveQueue({ queue, index, repeat }), [queue, index, repeat]);
  useEffect(() => {
    let lastSave = 0;
    const save = () => {
      // Before the restored position is applied, currentTime is still 0.
      if (restorePosition.current === 0) savePosition(audio.currentTime);
    };
    const onTimeUpdate = () => {
      if (Date.now() - lastSave < SAVE_POSITION_EVERY_MS) return;
      lastSave = Date.now();
      save();
    };
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("pause", save);
    audio.addEventListener("seeked", save);
    window.addEventListener("pagehide", save);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("pause", save);
      audio.removeEventListener("seeked", save);
      window.removeEventListener("pagehide", save);
    };
  }, [audio]);

  const player = useMemo<Player>(
    () => ({
      audio,
      queue: state.queue,
      index: state.index,
      current,
      playing: state.playing,
      repeat: state.repeat,
      failed: state.failed,
      play: (tracks, start = 0) => dispatch({ type: "play", tracks, start }),
      playNow: (tracks) => dispatch({ type: "playNow", tracks }),
      enqueue: (tracks) => dispatch({ type: "enqueue", tracks }),
      playNext: (tracks) => dispatch({ type: "playNext", tracks }),
      jump: (index) => {
        if (index === state.index) audio.currentTime = 0;
        dispatch({ type: "jump", index });
      },
      toggle: () => dispatch({ type: "setPlaying", playing: !state.playing }),
      next: () => dispatch({ type: "next" }),
      previous: () => {
        if (audio.currentTime > 3 || (state.index <= 0 && state.repeat !== "all")) {
          audio.currentTime = 0;
        } else {
          dispatch({ type: "previous" });
        }
      },
      seek: (seconds) => {
        audio.currentTime = seconds;
      },
      move: (from, to) => dispatch({ type: "move", from, to }),
      remove: (index) => dispatch({ type: "remove", index }),
      removeAlbum: (albumId) => dispatch({ type: "removeAlbum", albumId }),
      clear: () => dispatch({ type: "clear" }),
      cycleRepeat: () => dispatch({ type: "setRepeat", repeat: NEXT_REPEAT[state.repeat] }),
    }),
    [audio, state, current],
  );

  useMediaSession(player);

  return <PlayerContext value={player}>{children}</PlayerContext>;
}

export function usePlayer(): Player {
  const player = useContext(PlayerContext);
  if (!player) throw new Error("usePlayer must be used inside PlayerProvider");
  return player;
}

/**
 * Current position and duration of the audio element, in seconds. Besides listening to its
 * events, it reads the element a few times per second, so the position never stays stale
 * even if a browser skips an event (e.g. around a seek).
 */
export function useAudioTime(audio: HTMLAudioElement) {
  const [time, setTime] = useState({ current: audio.currentTime, duration: audio.duration });
  useEffect(() => {
    const update = () =>
      setTime((previous) =>
        previous.current === audio.currentTime && Object.is(previous.duration, audio.duration)
          ? previous
          : { current: audio.currentTime, duration: audio.duration },
      );
    const events = [
      "timeupdate",
      "durationchange",
      "seeking",
      "seeked",
      "emptied",
      "loadedmetadata",
    ];
    for (const event of events) audio.addEventListener(event, update);
    const timer = setInterval(update, 250);
    update();
    return () => {
      for (const event of events) audio.removeEventListener(event, update);
      clearInterval(timer);
    };
  }, [audio]);
  return time;
}
