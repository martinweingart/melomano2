import { delimiter, resolve } from "node:path";

export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface Config {
  host: string;
  port: number;
  /** Absolute path where the database and derived files (artwork) are stored. */
  dataDir: string;
  logLevel: LogLevel;
  /** Absolute paths of the folders to scan for music. */
  musicDirs: string[];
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

  const musicDirs = [
    ...new Set(
      (env.MELOMANO_MUSIC_DIRS ?? "")
        .split(delimiter)
        .map((dir) => dir.trim())
        .filter((dir) => dir !== "")
        .map((dir) => resolve(dir)),
    ),
  ];

  if (errors.length > 0) {
    throw new ConfigError(`Invalid configuration:\n  - ${errors.join("\n  - ")}`);
  }

  return { host, port, dataDir, logLevel: rawLogLevel as LogLevel, musicDirs };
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
