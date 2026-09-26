import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/connection.js";
import { type Migration, migrate } from "../src/db/migrate.js";

const m1: Migration = {
  version: 1,
  name: "create_a",
  sql: "CREATE TABLE a (id INTEGER PRIMARY KEY);",
};
const m2: Migration = {
  version: 2,
  name: "create_b",
  sql: "CREATE TABLE b (id INTEGER PRIMARY KEY);",
};

const userVersion = (db: ReturnType<typeof openDatabase>) =>
  db.pragma("user_version", { simple: true });
const tables = (db: ReturnType<typeof openDatabase>) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();

describe("migrate", () => {
  it("applies pending migrations and records the version", () => {
    const db = openDatabase(":memory:");
    expect(migrate(db, [m1, m2])).toBe(2);
    expect(userVersion(db)).toBe(2);
    expect(tables(db)).toEqual(["a", "b"]);
  });

  it("only applies migrations newer than the current version", () => {
    const db = openDatabase(":memory:");
    migrate(db, [m1]);
    expect(migrate(db, [m1, m2])).toBe(1);
    expect(migrate(db, [m1, m2])).toBe(0);
    expect(userVersion(db)).toBe(2);
  });

  it("rolls back a failing migration entirely", () => {
    const db = openDatabase(":memory:");
    const broken: Migration = {
      version: 2,
      name: "broken",
      sql: "CREATE TABLE c (id INTEGER); INSERT INTO nope VALUES (1);",
    };
    expect(() => migrate(db, [m1, broken])).toThrow();
    expect(userVersion(db)).toBe(1);
    expect(tables(db)).toEqual(["a"]);
  });

  it("rejects out-of-order migration lists", () => {
    const db = openDatabase(":memory:");
    expect(() => migrate(db, [m2])).toThrow(/expected 1/);
  });

  it("refuses to run against a newer database", () => {
    const db = openDatabase(":memory:");
    migrate(db, [m1, m2]);
    expect(() => migrate(db, [m1])).toThrow(/newer/);
  });
});
