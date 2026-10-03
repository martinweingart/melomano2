import { useState } from "react";
import { artworkUrl } from "../api/client";
import { NoteIcon } from "./icons";

/** Album artwork, or a placeholder when there is none (or it fails to load). */
export function Cover({ coverId, className = "" }: { coverId: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!coverId || failed) {
    return (
      <div className={`grid place-items-center bg-surface-2 text-muted ${className}`}>
        <NoteIcon width="40%" height="40%" />
      </div>
    );
  }
  return (
    <img
      src={artworkUrl(coverId)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`bg-surface-2 object-cover ${className}`}
    />
  );
}
