import { serialize } from 'node:v8';

const RUN_TTL = 60 * 60 * 1000;
const MAX_RUNS = 128;
const MAX_BYTES = 32 * 1024 * 1024;

export class RunTooLargeError extends Error {
  constructor() {
    super('这次运行的步骤过多，无法缓存。请减少输入后重试。');
  }
}

export function createRunStore({ maxRuns = MAX_RUNS, maxBytes = MAX_BYTES, now = Date.now } = {}) {
  const runs = new Map();
  let totalBytes = 0;

  function remove(runId, entry) {
    runs.delete(runId);
    totalBytes -= entry.bytes;
  }

  function pruneExpired(time = now()) {
    for (const [runId, entry] of runs) {
      if (time - entry.run.createdAt > RUN_TTL) remove(runId, entry);
    }
  }

  function createRun(runData) {
    const createdAt = now();
    let runId;
    do {
      runId = 'run_' + Math.random().toString(36).substring(2, 10);
    } while (runs.has(runId));
    const run = { ...runData, runId, createdAt };
    // The encoding accounts for shared snapshots once, as they are stored in memory.
    const bytes = serialize(run).byteLength;
    if (bytes > maxBytes) throw new RunTooLargeError();

    pruneExpired(createdAt);
    while (runs.size >= maxRuns || totalBytes + bytes > maxBytes) {
      const [oldestId, oldest] = runs.entries().next().value;
      remove(oldestId, oldest);
    }
    runs.set(runId, { run, bytes });
    totalBytes += bytes;
    return run;
  }

  function getRun(runId) {
    const entry = runs.get(runId);
    if (!entry) return null;
    if (now() - entry.run.createdAt > RUN_TTL) {
      remove(runId, entry);
      return null;
    }
    return entry.run;
  }

  return { createRun, getRun, pruneExpired };
}

const runStore = createRunStore();
export const { createRun, getRun } = runStore;
setInterval(runStore.pruneExpired, 60 * 1000).unref();
