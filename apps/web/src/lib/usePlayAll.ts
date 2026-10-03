import type { TrackSort } from "@melomano/api-types";
import { useState } from "react";
import { fetchAllTracks, type TrackFilters } from "../api/queries";
import { usePlayer } from "../player/PlayerContext";

/** Plays or enqueues every track of an artist or genre, fetching them first. */
export function usePlayAll(sort: TrackSort, filters: TrackFilters) {
  const player = usePlayer();
  const [loading, setLoading] = useState(false);
  const run = (action: "play" | "enqueue") => async () => {
    setLoading(true);
    try {
      const tracks = await fetchAllTracks(sort, filters);
      if (action === "play") player.play(tracks);
      else player.enqueue(tracks);
    } finally {
      setLoading(false);
    }
  };
  return { loading, play: run("play"), enqueue: run("enqueue") };
}
