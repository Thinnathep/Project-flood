import { api } from './api';
import type { HelpRequest } from '../types';

export interface QueuedSosItem {
  localId: string;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
}

const DB_NAME = 'project-flood-offline-db';
const STORE_NAME = 'sos_queue';
const FALLBACK_KEY = 'pf_offline_sos_queue_v2';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallback(): QueuedSosItem[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as QueuedSosItem[]) : [];
  } catch {
    return [];
  }
}

function writeFallback(items: QueuedSosItem[]) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export async function listQueuedSos(): Promise<QueuedSosItem[]> {
  const db = await openDb();
  if (!db) return readFallback();

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as QueuedSosItem[]) || []);
      req.onerror = () => resolve(readFallback());
    } catch {
      resolve(readFallback());
    }
  });
}

export async function enqueueSos(payload: Record<string, unknown>): Promise<QueuedSosItem> {
  const item: QueuedSosItem = {
    localId: `sos_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    payload: {
      ...payload,
      offline_captured_at: payload.offline_captured_at || new Date().toISOString(),
    },
    createdAt: new Date().toISOString(),
    attempts: 0,
  };

  const db = await openDb();
  if (!db) {
    const items = readFallback();
    items.push(item);
    writeFallback(items);
    return item;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = () => {
        const items = readFallback();
        items.push(item);
        writeFallback(items);
        resolve(item);
      };
    } catch {
      resolve(item);
    }
  });
}

export async function removeQueuedSos(localId: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    writeFallback(readFallback().filter((i) => i.localId !== localId));
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function flushSosQueue(): Promise<{
  synced: HelpRequest[];
  remaining: number;
}> {
  const items = await listQueuedSos();
  if (items.length === 0) return { synced: [], remaining: 0 };

  const synced: HelpRequest[] = [];
  for (const item of items) {
    try {
      const res = await api.createHelpRequest({
        ...item.payload,
        trigger_source:
          item.payload.trigger_source === 'manual_form'
            ? 'offline_sync'
            : item.payload.trigger_source || 'offline_sync',
      });
      if (res.request) {
        synced.push(res.request);
        await removeQueuedSos(item.localId);
      }
    } catch {
      // keep in queue for next connectivity window
    }
  }

  const left = await listQueuedSos();
  return { synced, remaining: left.length };
}
