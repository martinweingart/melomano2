import { useEffect, useRef } from "react";
import { artworkUrl } from "../api/client";
import type { Player } from "./PlayerContext";

const SEEK_STEP = 10;

/**
 * Media Session: the current track in the system's media controls (notification, lock
 * screen, media overlay) and the media keys acting on the player.
 */
export function useMediaSession(player: Player) {
  // Handlers are registered once and read the latest player from here.
  const latest = useRef(player);
  latest.current = player;
  const { audio, current, playing } = player;
  const track = current?.track;

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const seekBy = (seconds: number) =>
      latest.current.seek(Math.max(0, Math.min(audio.currentTime + seconds, audio.duration || 0)));
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => latest.current.playing || latest.current.toggle()],
      ["pause", () => latest.current.playing && latest.current.toggle()],
      ["previoustrack", () => latest.current.previous()],
      ["nexttrack", () => latest.current.next()],
      ["seekbackward", (details) => seekBy(-(details.seekOffset ?? SEEK_STEP))],
      ["seekforward", (details) => seekBy(details.seekOffset ?? SEEK_STEP)],
      [
        "seekto",
        (details) => details.seekTime !== undefined && latest.current.seek(details.seekTime),
      ],
      ["stop", () => latest.current.playing && latest.current.toggle()],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // The browser does not support this action.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {}
      }
    };
  }, [audio]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = track
      ? new MediaMetadata({
          title: track.title,
          artist: track.artist.name,
          album: track.album.title,
          artwork: track.coverId
            ? [{ src: new URL(artworkUrl(track.coverId), location.href).href }]
            : [],
        })
      : null;
  }, [track]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = track ? (playing ? "playing" : "paused") : "none";
  }, [track, playing]);

  // The position bar of the system controls; it extrapolates while playing.
  useEffect(() => {
    if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
    const update = () => {
      try {
        if (Number.isFinite(audio.duration)) {
          navigator.mediaSession.setPositionState({
            duration: audio.duration,
            playbackRate: audio.playbackRate,
            position: Math.min(audio.currentTime, audio.duration),
          });
        } else {
          navigator.mediaSession.setPositionState();
        }
      } catch {
        // Invalid state while loading; the next event fixes it.
      }
    };
    const events = ["loadedmetadata", "durationchange", "seeked", "play", "pause", "ratechange"];
    for (const event of events) audio.addEventListener(event, update);
    return () => {
      for (const event of events) audio.removeEventListener(event, update);
    };
  }, [audio]);
}
