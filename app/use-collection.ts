'use client';

import { useEffect, useRef, useState } from 'react';
import type { Card, Collection } from '../lib/collection';
import { assetPath } from '../lib/asset-path';
import { collectionFromSnapshot, resolveCollection, type CollectionSnapshot, type Ownership } from '../lib/collection-import';
import { readCollectionSnapshot, saveCollectionSnapshot } from '../lib/collection-storage';

export function useCollection() {
  const [collection, setCollection] = useState<Collection | null>(null);
  const [catalog, setCatalog] = useState<Card[]>([]);
  const [error, setError] = useState('');
  const [storageIssue, setStorageIssue] = useState('');
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [fileName, setFileName] = useState('');
  const revision = useRef<string | null>(null);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setReady(false); setError(''); setStorageIssue('');
    void (async () => {
      let snapshot: CollectionSnapshot | null = null;
      let storageFailure = '';
      const saved = readCollectionSnapshot().catch(reason => { storageFailure = reason instanceof Error ? reason.message : 'Collection storage is unavailable.'; return null; });
      let base: Collection | null = null;
      try {
        const response = await fetch(assetPath('/data/cards.json'), { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as Collection;
        if (!data || !Array.isArray(data.cards)) throw new Error();
        base = data;
      } catch { /* A saved snapshot can still be opened without the bundled file. */ }
      snapshot = await saved;
      if (controller.signal.aborted) return;
      setStorageIssue(storageFailure);
      if (snapshot) {
        const view = collectionFromSnapshot(snapshot);
        setCollection(view.collection); setCatalog(view.catalog);
        revision.current = snapshot.revision; setFileName(snapshot.fileName);
      } else if (base) {
        setCollection(base); setCatalog(base.cards); revision.current = null; setFileName('');
      } else { setError('Your collection could not be loaded. Please try again.'); }
      setReady(true);
    })();
    return () => controller.abort();
  }, [retry]);

  useEffect(() => () => operation.current?.abort(), []);

  const replace = async (entries: Ownership[], name: string): Promise<number> => {
    if (!ready || storageIssue || operation.current) throw new Error('Collection storage is not ready. Reload and try again.');
    const controller = new AbortController();
    operation.current = controller; setBusy(true); setProgress('Preparing collection…');
    try {
      const nextCatalog = await resolveCollection(entries, catalog, controller.signal, (done, total) =>
        setProgress(total ? `Looking up new cards · ${done} of ${total}` : 'Saving collection…'));
      setProgress('Saving collection…');
      const snapshot: CollectionSnapshot = {
        version: 1, revision: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''),
        importedAt: new Date().toISOString(), fileName: name.slice(0, 200), entries, catalog: nextCatalog,
      };
      await saveCollectionSnapshot(snapshot, revision.current);
      const next = collectionFromSnapshot(snapshot);
      revision.current = snapshot.revision;
      setCollection(next.collection); setCatalog(next.catalog); setFileName(snapshot.fileName); setError('');
      return next.collection.missingArenaIds.length;
    } catch (reason) {
      if (controller.signal.aborted) throw new Error('Upload cancelled. Your collection has not changed.');
      if (reason instanceof TypeError || (reason instanceof Error && reason.name === 'AbortError'))
        throw new Error('New card details could not be downloaded. Check your connection and try again. Your collection has not changed.');
      throw reason;
    } finally { operation.current = null; setBusy(false); setProgress(''); }
  };
  return { collection, catalog, error, storageIssue, ready, busy, progress, fileName, replace,
    reload: () => setRetry(value => value + 1), cancel: () => operation.current?.abort() };
}
