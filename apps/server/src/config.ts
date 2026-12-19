import { delimiter, resolve } from "node:path";
import type { MusicRoot } from "./modules/library/roots.js";

export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface Config {
  host: string;
  port: number;
  /** Absolute path where the database and derived files (artwork) are stored. */
  dataDir: string;
  logLevel: LogLevel;
  /** Folders to scan for music, with the section of the library each one is. */
  musicRoots: MusicRoot[];
}

export class ConfigError extends Error {}

const DEFAULT_PORT = 4747;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const errors: string[] = [];

  const host = env.MELOMANO_HOST?.trim() || "0.0.0.0";

  const rawPort = env.MELOMANO_PORT?.trim() || String(DEFAULT_PORT);
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(`MELOMANO_PORT must be an integer between 1 and 65535 (got "${rawPort}")`);
  }

  const dataDir = resolve(env.MELOMANO_DATA_DIR?.trim() || "./data");

  const rawLogLevel = env.MELOMANO_LOG_LEVEL?.trim() || "info";
  if (!isLogLevel(rawLogLevel)) {
    errors.push(
      `MELOMANO_LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")} (got "${rawLogLevel}")`,
    );
  }

  const musicRoots: MusicRoot[] = [
    ...parseDirs(env.MELOMANO_MUSIC_DIRS).map((dir) => ({ dir, section: "main" as const })),
    ...parseDirs(env.MELOMANO_CLASSICAL_DIRS).map((dir) => ({
      dir,
      section: "classical" as const,
    })),
    ...parseDirs(env.MELOMANO_TRIAL_DIRS).map((dir) => ({ dir, section: "trial" as const })),
  ];
  const repeated = musicRoots.find(({ dir }, i) => musicRoots.findIndex((r) => r.dir === dir) < i);
  if (repeated) {
    errors.push(`${repeated.dir} is in more than one of the MELOMANO_*_DIRS variables`);
  }

  if (errors.length > 0) {
    throw new ConfigError(`Invalid configuration:\n  - ${errors.join("\n  - ")}`);
  }

  return { host, port, dataDir, logLevel: rawLogLevel as LogLevel, musicRoots };
}

/** Absolute paths of a list of folders separated by ":", without repeated ones. */
function parseDirs(value: string | undefined): string[] {
  const dirs = (value ?? "").split(delimiter).map((dir) => dir.trim());
  return [...new Set(dirs.filter((dir) => dir !== "").map((dir) => resolve(dir)))];
}

function isLogLevel(value: string): value is LogLevel {
  return (LOG_LEVELS as readonly string[]).includes(value);
}

/** Loads the config for an entry point, exiting with a readable message if it is invalid. */
export function loadConfigOrExit(): Config {
  try {
    return loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
