/** An error whose status and code are sent to the client as-is. */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function notFound(entity: string, id: number): never {
  throw new HttpError(404, "not_found", `${entity} ${id} not found`);
}
