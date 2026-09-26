import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/connection.js";
import { createApp } from "../src/http/app.js";
import { VERSION } from "../src/version.js";

describe("http app", () => {
  const db = openDatabase(":memory:");
  const app = createApp({ db });

  it("GET /api/health reports status and version", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok", version: VERSION });
  });

  it("unknown routes return the standard error shape", async () => {
    const res = await app.inject({ method: "GET", url: "/api/nope" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      error: { code: "not_found", message: "Route GET /api/nope not found" },
    });
  });
});
