"use client";

/** The student's own alarm sound, kept in IndexedDB on this device. Up to 3 MB. */
export const MAX_SOUND_BYTES = 3 * 1024 * 1024;

const DB = "studybuddy";
const STORE = "media";
const ID = "alarm-sound";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export function saveAlarmSound(file: Blob): Promise<IDBValidKey> {
  return run("readwrite", (s) => s.put(file, ID));
}

export async function loadAlarmSound(): Promise<Blob | null> {
  try {
    return ((await run("readonly", (s) => s.get(ID))) as Blob | undefined) ?? null;
  } catch {
    return null;
  }
}

export function deleteAlarmSound(): Promise<undefined> {
  return run("readwrite", (s) => s.delete(ID));
}
