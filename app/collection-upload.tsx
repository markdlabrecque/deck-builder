'use client';

import { useRef, useState } from 'react';
import { MAX_COLLECTION_BYTES, parseCollectionUpload } from '../lib/collection-import';
import type { useCollection } from './use-collection';

export function CollectionUpload({ store, onReplaced }: { store: ReturnType<typeof useCollection>; onReplaced: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  const upload = async (file?: File) => {
    if (!file) return;
    setReading(true); setFeedback(''); setFailed(false);
    try {
      if (file.size > MAX_COLLECTION_BYTES) throw new Error('Choose a collection JSON file smaller than 5 MB.');
      const entries = parseCollectionUpload(await file.text());
      const owned = entries.filter(entry => entry.owned > 0);
      const copies = owned.reduce((sum, entry) => sum + entry.owned, 0);
      if (!window.confirm(`Replace your collection with ${owned.length.toLocaleString()} cards (${copies.toLocaleString()} copies) from “${file.name}”?${owned.length ? '' : ' This will empty your collection.'}\n\nSaved decks, their quantities, and card details will be kept. This replaces only the collection saved in this browser.`)) return;
      const missing = await store.replace(entries, file.name);
      onReplaced();
      setFeedback(`Collection replaced and saved in this browser. Your decks are unchanged.${missing ? ` ${missing} Arena IDs could not be matched and are not displayed; their ownership counts have been saved.` : ''}`);
    } catch (reason) { setFailed(true); setFeedback(reason instanceof Error ? reason.message : 'Upload failed. Your collection has not changed.'); }
    finally { setReading(false); if (input.current) input.current.value = ''; }
  };
  const disabled = !store.ready || reading || store.busy || !!store.storageIssue;
  return <section className="collection-upload" aria-label="Collection upload">
    <div className="collection-upload-row">
      <div><strong>{store.fileName ? 'Your uploaded collection' : 'Update your collection'}</strong><p>{store.fileName || 'Arena JSON · replaces ownership, keeps your decks'}</p></div>
      <button className="secondary-button" disabled={disabled} onClick={() => input.current?.click()}>{store.busy ? 'Uploading…' : reading ? 'Reading…' : 'Upload collection'}</button>
      <input ref={input} type="file" hidden accept=".json,application/json" aria-label="Upload collection JSON" onChange={event => void upload(event.target.files?.[0])} />
    </div>
    {store.busy && <div className="collection-upload-progress"><p role="status">{store.progress}</p>{!store.progress.startsWith('Saving') && <button className="text-button" onClick={store.cancel}>Cancel upload</button>}</div>}
    {store.storageIssue && <div className="collection-upload-message" role="alert"><p>{store.storageIssue} Uploads are disabled to protect saved data.</p><button className="secondary-button" onClick={store.reload}>Reload collection</button></div>}
    {feedback && <p className="collection-upload-message" role={failed ? 'alert' : 'status'}>{feedback}</p>}
    {!feedback && !store.busy && !!store.collection?.missingArenaIds.length && <p className="collection-upload-message" role="status">{store.collection.missingArenaIds.length} Arena IDs have no available card details and are not displayed.</p>}
  </section>;
}
