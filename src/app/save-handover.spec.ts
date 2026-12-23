import { afterEach, expect, it, vi } from 'vite-plus/test';
import { IndexedDBHandover } from './save-handover';

afterEach(() => void vi.unstubAllGlobals());

function openingRequest() {
  const db = { close: vi.fn() };
  const opening = { result: db } as unknown as Record<'onblocked' | 'onsuccess', () => void>;
  const open = vi.fn(() => opening);
  vi.stubGlobal('indexedDB', { open });
  return { db, opening, open };
}

it('gives up on a database that is blocked, and closes it if it opens after all', async () => {
  const { db, opening } = openingRequest();
  const latest = new IndexedDBHandover('/Phlame/').latest('mine');
  opening.onblocked?.();
  const settled = await Promise.race([
    latest.catch((e: Error) => e.message),
    new Promise((resolve) => setTimeout(resolve, 0, 'hangs')),
  ]);
  expect(settled).toContain('blocked');

  opening.onsuccess();
  expect(db.close).toHaveBeenCalledOnce();
});

it('keeps to a database of its own base path', () => {
  const { open } = openingRequest();
  void new IndexedDBHandover('/Phlame/').latest('mine');
  void new IndexedDBHandover('/Fork/').latest('mine');
  const [[one], [other]] = open.mock.calls as unknown as string[][];
  expect(one).not.toBe(other);
});

it('refuses where there is no IndexedDB', async () => {
  await expect(new IndexedDBHandover('/Phlame/').latest('mine')).rejects.toThrow('indexedDB');
});
