import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "./config";
import type { SceneRecord, ScenesDb } from "./types";

/**
 * File-based scene store: a single JSON file (data/scenes.json) keyed by
 * scene id. Chosen over an in-memory map because records must survive a
 * server restart (work order AC4), and in-process memory is additionally
 * unreliable across Next dev/Turbopack module re-evaluations.
 *
 * Concurrency: all read-modify-write cycles run through a single in-process
 * promise chain (mutex) so concurrent updates cannot interleave; writes are
 * atomic (temp file + rename on the same filesystem). Plain reads go straight
 * to disk and always observe a complete file thanks to rename atomicity.
 */

function dbPath(): string {
  return path.join(config.dataDir, "scenes.json");
}

/** Serializes read-modify-write cycles so concurrent updates can't interleave. */
let writeChain: Promise<unknown> = Promise.resolve();

async function readDb(): Promise<ScenesDb> {
  try {
    const raw = await readFile(dbPath(), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("scenes" in parsed) ||
      typeof (parsed as ScenesDb).scenes !== "object"
    ) {
      throw new Error(`corrupt ${dbPath()}: expected an object with a "scenes" map`);
    }
    return { scenes: { ...(parsed as ScenesDb).scenes } };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { scenes: {} };
    throw err;
  }
}

async function writeDb(db: ScenesDb): Promise<void> {
  await mkdir(config.dataDir, { recursive: true });
  const tmp = `${dbPath()}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(db, null, 2) + "\n", "utf8");
  await rename(tmp, dbPath()); // atomic replace on the same filesystem
}

/** Runs fn under the write mutex: read fresh state, mutate the db object, atomic write. */
async function mutate<T>(fn: (db: ScenesDb) => T | Promise<T>): Promise<T> {
  const run = writeChain.then(async () => {
    const db = await readDb();
    const result = await fn(db);
    await writeDb(db);
    return result;
  });
  // Keep the chain alive even if this cycle fails, so later writes still queue.
  writeChain = run.catch(() => undefined);
  return run;
}

export async function getScene(sceneId: string): Promise<SceneRecord | null> {
  const db = await readDb();
  return db.scenes[sceneId] ?? null;
}

export async function createScene(rec: SceneRecord): Promise<void> {
  await mutate((db) => {
    db.scenes[rec.sceneId] = rec;
  });
}

/** Applies a partial patch to a scene; returns the updated record, or null if unknown. */
export async function updateScene(
  sceneId: string,
  patch: Partial<Omit<SceneRecord, "sceneId" | "createdAt">>,
): Promise<SceneRecord | null> {
  return mutate((db) => {
    const rec = db.scenes[sceneId];
    if (!rec) return null;
    const next: SceneRecord = {
      ...rec,
      ...patch,
      sceneId: rec.sceneId,
      createdAt: rec.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.scenes[sceneId] = next;
    return next;
  });
}