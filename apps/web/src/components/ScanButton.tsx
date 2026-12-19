import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ApiError } from "../api/client";
import { useScanStatus, useStartScan } from "../api/scan";
import { RefreshIcon } from "./icons";
import { useToast } from "./Toast";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "short", timeStyle: "short" });

/** Starts a scan and follows it; when it ends, every list is reloaded. */
export function ScanButton() {
  const status = useScanStatus();
  const start = useStartScan();
  const client = useQueryClient();
  const toast = useToast();
  const running = status.data?.running ?? false;
  const lastScan = status.data?.lastScan;
  const wasRunning = useRef(false);

  useEffect(() => {
    if (wasRunning.current && !running && lastScan) {
      client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "/api/scan" });
      const stats = lastScan.stats;
      if (lastScan.status === "completed" && stats) {
        toast(
          `Biblioteca actualizada: ${stats.added} nuevas, ${stats.updated} modificadas, ${stats.removed} eliminadas`,
        );
      } else {
        toast("El scan falló; revisá el log del server", { error: true });
      }
    }
    wasRunning.current = running;
  }, [running, lastScan, client, toast]);

  const onClick = () =>
    start.mutate(undefined, {
      // A small library can finish before the first status poll, so the start itself
      // counts as "was running": the next status that is not running is the result.
      onSuccess: () => {
        wasRunning.current = true;
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === "scan_in_progress") return;
        toast(
          error instanceof ApiError && error.code === "no_music_dirs"
            ? "Configurá las carpetas de música (MELOMANO_MUSIC_DIRS) en el server para poder escanear"
            : `No se pudo iniciar el scan: ${error.message}`,
          { error: true },
        );
      },
    });

  const busy = running || start.isPending;
  return (
    <div className="shrink-0 md:mt-auto">
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label="Actualizar biblioteca"
        title="Buscar canciones nuevas, modificadas o eliminadas"
        className="flex w-full items-center gap-2 rounded-md p-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text disabled:hover:bg-transparent md:px-3"
      >
        <RefreshIcon width={18} height={18} className={busy ? "animate-spin" : ""} />
        <span className="hidden md:inline">{busy ? "Actualizando…" : "Actualizar biblioteca"}</span>
      </button>
      {lastScan?.finishedAt && !busy && (
        <p className="hidden px-3 text-xs text-muted md:block">
          Último: {dateFormat.format(lastScan.finishedAt)}
        </p>
      )}
    </div>
  );
}
