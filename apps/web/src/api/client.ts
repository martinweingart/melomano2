/** Error returned by the API: `{ "error": { "code", "message" } }` (see docs/api.md). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new ApiError(
      response.status,
      body?.error?.code ?? "http_error",
      body?.error?.message ?? `HTTP ${response.status}`,
    );
  }
  // 204 No Content (e.g. a delete) has no body.
  return (response.status === 204 ? undefined : response.json()) as Promise<T>;
}

export const getJson = <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal });

/** POST, PUT, PATCH or DELETE, with an optional JSON body. */
export const sendJson = <T>(method: string, path: string, body?: unknown) =>
  request<T>(
    path,
    body === undefined
      ? { method }
      : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );

/** Builds `path?key=value` skipping undefined values. */
export function withQuery(path: string, params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

export const streamUrl = (trackId: number) => `/api/stream/${trackId}`;
export const artworkUrl = (coverId: string) => `/api/artwork/${coverId}`;
