import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export class ScanInProgressError extends Error {
  constructor(readonly pid: number) {
    super(`A scan is already running (pid ${pid})`);
  }
}

let heldByThisProcess = false;

/**
 * Takes the scan lock shared by the server and the CLI: a file holding the owner's
 * PID. A lock whose process is gone is stale and gets replaced. Returns a release
 * function; throws ScanInProgressError if another scan is running.
 */
export function acquireScanLock(dataDir: string): () => void {
  const file = lockFile(dataDir);
  mkdirSync(dataDir, { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(file, String(process.pid), { flag: "wx" });
      heldByThisProcess = true;
      return () => {
        heldByThisProcess = false;
        rmSync(file, { force: true });
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const owner = lockOwner(file);
      if (owner !== undefined) throw new ScanInProgressError(owner);
      rmSync(file, { force: true });
    }
  }
  throw new Error(`Could not acquire scan lock ${file}`);
}

export function isScanRunning(dataDir: string): boolean {
  return lockOwner(lockFile(dataDir)) !== undefined;
}

function lockFile(dataDir: string) {
  return join(dataDir, "scan.lock");
}

/** PID of the live process holding the lock, or undefined if free or stale. */
function lockOwner(file: string): number | undefined {
  let pid: number;
  try {
    pid = Number(readFileSync(file, "utf8").trim());
  } catch {
    return undefined;
  }
  if (!Number.isInteger(pid) || pid <= 0) return undefined;
  // Our own PID in the file without us holding it is a leftover from a previous
  // run that got the same PID (common in containers, where the server is PID 1).
  if (pid === process.pid) return heldByThisProcess ? pid : undefined;
  try {
    process.kill(pid, 0);
    return pid;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM" ? pid : undefined;
  }
}
