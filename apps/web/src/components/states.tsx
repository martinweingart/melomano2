import { type ReactNode, useEffect, useRef } from "react";
import { ApiError } from "../api/client";

export function Loading() {
  return <p className="py-8 text-center text-muted">Cargando…</p>;
}

export function ErrorMessage({ error }: { error: unknown }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <p className="py-8 text-center text-red-500">
      {notFound ? "No existe." : `No se pudo cargar: ${(error as Error)?.message ?? error}`}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-muted">{children}</p>;
}

/** Loads the next page when it scrolls into view (infinite scroll). */
export function LoadMore({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "600px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  if (!hasNextPage) return null;
  return (
    <div ref={ref} className="py-4 text-center text-sm text-muted">
      {isFetchingNextPage ? "Cargando…" : ""}
    </div>
  );
}
