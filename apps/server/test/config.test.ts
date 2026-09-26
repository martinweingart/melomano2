import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({
      host: "0.0.0.0",
      port: 4747,
      dataDir: resolve("./data"),
      logLevel: "info",
      musicDirs: [],
    });
  });

  it("reads values from the environment", () => {
    const config = loadConfig({
      MELOMANO_HOST: "127.0.0.1",
      MELOMANO_PORT: "8080",
      MELOMANO_DATA_DIR: "/var/lib/melomano",
      MELOMANO_LOG_LEVEL: "debug",
      MELOMANO_MUSIC_DIRS: "/music:/mnt/more: :/music",
    });
    expect(config).toEqual({
      host: "127.0.0.1",
      port: 8080,
      dataDir: "/var/lib/melomano",
      logLevel: "debug",
      musicDirs: ["/music", "/mnt/more"],
    });
  });

  it("reports every invalid value at once", () => {
    const load = () => loadConfig({ MELOMANO_PORT: "abc", MELOMANO_LOG_LEVEL: "loud" });
    expect(load).toThrow(ConfigError);
    expect(load).toThrow(/MELOMANO_PORT[\s\S]*MELOMANO_LOG_LEVEL/);
  });

  it.each(["0", "65536", "80.5"])("rejects port %s", (port) => {
    expect(() => loadConfig({ MELOMANO_PORT: port })).toThrow(ConfigError);
  });
});
