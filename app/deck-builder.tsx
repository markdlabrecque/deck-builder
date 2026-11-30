'use client';

import { useMemo, useRef, useState } from 'react';
import { CARD_TYPES, type Card } from '../lib/collection';
import { deckName, deckSize } from '../lib/decks';
import { ARENA_FORMATS, formatLabel } from '../lib/formats';
import { getDeckStats } from '../lib/deck-stats';
import { CardImage, Icon, ManaCost } from './collection-controls';
import type { DeckStore } from './use-decks';

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function exportDecks(store: DeckStore) {
  download(JSON.stringify(store.library, null, 2), `vault-decks-${new Date().toISOString().slice(0, 10)}.json`);
}

export function DeckStorageNotice({ store }: { store: DeckStore }) {
  if (!store.issue) return null;
  return <div className="deck-storage-warning" role="alert">
    <div><strong>{store.blocked ? 'Deck storage needs attention' : 'Check your deck backup'}</strong><p>{store.issue}</p></div>
    <div className="deck-warning-actions">
      <button className="secondary-button" onClick={() => exportDecks(store)} disabled={!store.library.decks.length}>Export decks</button>
      {store.blocked ? <>
        <button className="secondary-button" onClick={() => { if (window.confirm('Reload decks saved on this device? Changes that could not be saved will be lost. Export them first.')) store.reload(); }}>Reload saved decks</button>
        <button className="secondary-button" onClick={() => { const raw = store.recovery(); if (raw !== null) download(raw, 'vault-deck-recovery.json'); }} disabled={store.recovery() === null}>Download recovery copy</button>
        <button className="text-button danger-text" onClick={() => { if (window.confirm('Reset only Vault deck storage on this device? This removes saved decks. Download a recovery copy first.')) store.resetStorage(); }}>Reset deck storage</button>
      </> : <button className="secondary-button" onClick={store.retry}>Save decks</button>}
    </div>
  </div>;
}

export function DeckStatus({ store }: { store: DeckStore }) {
  return <span className={'deck-save-status' + (store.issue ? ' has-warning' : '')} role="status">{!store.ready ? 'Loading saved decks…' : store.issue ? 'Storage warning' : store.saved ? 'Saved on this device' : 'Decks save on this device'}</span>;
}

export function CollectionDeckBar({ store, open }: { store: DeckStore; open: () => void }) {
  return <section className="collection-deck-bar" aria-label="Active deck">
    <Icon name="cards" size={22} />
    {store.active ? <>
      <label className="active-deck-picker"><span>ADDING TO</span><select aria-label="Active deck" value={store.active.id} disabled={store.blocked} onChange={event => store.select(event.target.value)}>{store.library.decks.map(deck => <option key={deck.id} value={deck.id}>{deckName(deck)}</option>)}</select></label>
      <span className="active-deck-count">{deckSize(store.active)} cards</span>
      <span className="active-format-badge">{store.active.format ? `${formatLabel(store.active.format)} cards only` : 'No format selected'}</span>
      <button className="secondary-button" onClick={open}>Open deck <Icon name="chevron" size={15} /></button>
    </> : <><div className="deck-bar-intro"><strong>Build with your collection</strong><span>Create a deck, then use + Add on any card.</span></div><button className="secondary-button" disabled={!store.ready || store.blocked} onClick={() => { store.create(); open(); }}>Create a deck</button></>}
  </section>;
}

export function AddToDeck({ card, store }: { card: Card; store: DeckStore }) {
  const actions = useRef<HTMLDivElement>(null);
  if (!store.active) return null;
  const count = store.countCopies(card.arenaId);
  const reason = store.addIssue(card.arenaId);
  const showAdd = count === 0 || !reason;
  return <div ref={actions} className="collection-card-actions" role="group" aria-label={`Deck controls for ${card.name}`}>
    {showAdd && <button className="add-to-deck" disabled={store.blocked || !!reason} title={reason || `Add ${card.name} to ${deckName(store.active)}`} aria-label={`Add ${card.name} to deck`} onClick={() => {
      store.adjust(store.active!.id, card.arenaId, 1);
      if (count + 1 >= store.copyLimit(card.arenaId)) requestAnimationFrame(() => actions.current?.querySelector<HTMLButtonElement>('.remove-from-deck')?.focus());
    }}><span>{reason ? 'Not legal' : '+ Add'}</span>{!count && <small>to deck</small>}</button>}
    {count > 0 && <button className="add-to-deck remove-from-deck" disabled={store.blocked} title={`Remove one ${card.name} from ${deckName(store.active)}`} aria-label={`Remove one ${card.name} from deck`} onClick={() => {
      store.removeCopy(store.active!.id, card.arenaId);
      if (count === 1) requestAnimationFrame(() => actions.current?.querySelector<HTMLButtonElement>('.add-to-deck')?.focus());
    }}><span>− Remove</span><small aria-live="polite">{count} in deck</small></button>}
  </div>;
}

export function DeckBuilder({ store, cards, loading, collectionUpdatedAt, browse, inspect }: { store: DeckStore; cards: Card[]; loading: boolean; collectionUpdatedAt: string | null; browse: () => void; inspect: (card: Card) => void }) {
  const upload = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');
  const [importing, setImporting] = useState(false);
  const byId = useMemo(() => new Map(cards.map(card => [card.arenaId, card])), [cards]);
  const deck = store.active;
  const updatedAt = collectionUpdatedAt ? new Date(collectionUpdatedAt) : null;
  const validUpdatedAt = updatedAt && Number.isFinite(updatedAt.getTime()) ? updatedAt : null;
  const stats = useMemo(() => deck ? getDeckStats(deck, byId) : null, [deck, byId]);
  const rows = deck?.cards.map(entry => ({ ...entry, card: byId.get(entry.arenaId) })) ?? [];
  const review = rows.filter(row => store.legalityIssue(row.arenaId) || store.countCopies(row.arenaId) > store.copyLimit(row.arenaId));
  const typeOf = (card?: Card) => card ? CARD_TYPES.find(type => card.typeLine.split(' // ')[0].split(' — ')[0].includes(type)) ?? 'Other' : 'Unavailable cards';
  const groups = [...CARD_TYPES, 'Other', 'Unavailable cards'].map(type => ({ type, rows: rows.filter(row => !review.includes(row) && typeOf(row.card) === type).sort((a, b) => (a.card?.name ?? '').localeCompare(b.card?.name ?? '')) })).filter(group => group.rows.length);
  const missing = rows.reduce((count, row) => count + Math.max(0, row.quantity - (row.card?.owned ?? 0)), 0);

  const importFile = async (file?: File) => {
    if (!file) return;
    setImporting(true); setFeedback('');
    try {
      if (file.size > 2_000_000) throw new Error('Choose a Vault JSON backup smaller than 2 MB.');
      const count = store.importBackup(await file.text());
      setFeedback(`Imported ${count} ${count === 1 ? 'deck' : 'decks'} as new copies. Formats were preserved; incompatible cards are kept under Needs review. Existing decks were kept.`);
    } catch (error) { setFeedback(error instanceof Error ? error.message : 'The backup could not be imported. No decks were changed.'); }
    finally { setImporting(false); if (upload.current) upload.current.value = ''; }
  };

  return <main className="deck-builder">
    <header className="deck-page-heading"><div><p className="eyebrow">YOUR DECK LIBRARY</p><h1>Deck builder<span className="title-period">.</span></h1><DeckStatus store={store} />
      {validUpdatedAt && <p className="deck-collection-updated">Collection last updated: <time dateTime={validUpdatedAt.toISOString()}>{validUpdatedAt.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}</time></p>}
    </div><div className="deck-backup-actions">
      <button className="secondary-button" disabled={!store.library.decks.length} onClick={() => exportDecks(store)}>Export backup</button>
      <button className="secondary-button" disabled={!store.ready || store.blocked || importing} onClick={() => upload.current?.click()}>{importing ? 'Importing…' : 'Import backup'}</button>
      <input ref={upload} type="file" accept=".json,application/json" hidden aria-label="Import deck backup" onChange={event => void importFile(event.target.files?.[0])} />
    </div></header>
    <DeckStorageNotice store={store} />
    {feedback && <div className="deck-import-feedback" role="status">{feedback}<button className="icon-button" aria-label="Dismiss import message" onClick={() => setFeedback('')}><Icon name="close" /></button></div>}
    <div className="deck-workspace">
      <aside className="deck-library" aria-label="Saved decks">
        <div className="deck-library-heading"><h2>My decks <span>{store.library.decks.length}</span></h2><button className="secondary-button" disabled={!store.ready || store.blocked} onClick={store.create}>+ New deck</button></div>
        <div className="deck-library-list">{store.library.decks.map(item => <button key={item.id} className="deck-choice" aria-pressed={item.id === deck?.id} disabled={store.blocked} onClick={() => store.select(item.id)}><span className="deck-choice-icon"><Icon name="cards" size={20} /></span><span><strong>{deckName(item)}</strong><small>{deckSize(item)} cards · {item.cards.length} unique</small></span><Icon name="chevron" size={15} /></button>)}</div>
        {!store.library.decks.length && <p className="deck-library-empty">Your saved decks will appear here.</p>}
        <p className="deck-backup-note">Decks stay in this browser. Export a backup to keep a copy in Files or move to another device.</p>
      </aside>
      <section className="deck-editor" aria-label="Deck editor">
        {!store.ready ? <div className="empty-state"><h2>Opening your decks…</h2></div> : !deck ? <div className="empty-state deck-empty"><Icon name="cards" size={42} /><h2>Start with a blank deck</h2><p>Name your deck, then add cards from your collection. Changes save automatically on this device.</p><button className="primary-button" disabled={store.blocked} onClick={store.create}>Create your first deck</button></div> : <>
          <div className="deck-editor-heading"><label className="field deck-name-field"><span>Deck name</span><input aria-label="Deck name" maxLength={120} value={deck.name} disabled={store.blocked} onChange={event => store.rename(deck.id, event.target.value)} placeholder="Untitled deck" /></label><button className="icon-button deck-delete" title="Delete deck" aria-label="Delete deck" disabled={store.blocked} onClick={() => { if (window.confirm(`Delete “${deckName(deck)}”? This removes it from this device. Export a backup first if you want to keep it.`)) store.remove(deck.id); }}><Icon name="trash" size={19} /></button></div>
          <div className="deck-format-row"><label className="field"><span>Deck format</span><select aria-label="Deck format" value={deck.format ?? ''} disabled={store.blocked} onChange={event => store.setFormat(deck.id, event.target.value)}><option value="" disabled>Choose a format</option>{ARENA_FORMATS.map(format => <option value={format.value} key={format.value}>{format.label}</option>)}</select></label><p>{deck.format ? `The collection only shows cards legal in ${formatLabel(deck.format)}. Traditional means best-of-three.` : 'Choose a format to filter the collection. Your existing cards will be kept.'}</p></div>
          {!loading && review.length > 0 && <details className="deck-format-review"><summary>Needs review · {review.reduce((sum, row) => sum + row.quantity, 0)} cards</summary><p>These saved cards are not valid for this format or exceed its copy limit. They are kept here, separate from legal cards, and included in the totals below.</p>{review.map(row => <div className="deck-review-row" key={row.arenaId}><button className="text-button" disabled={!row.card} onClick={() => row.card && inspect(row.card)}>{row.quantity} × {row.card?.name ?? `Card #${row.arenaId}`}</button><small>{store.legalityIssue(row.arenaId) || `Maximum ${store.copyLimit(row.arenaId)} per name`}</small><button className="icon-button" aria-label={`Remove all ${row.card?.name ?? row.arenaId} from deck`} disabled={store.blocked} onClick={() => store.adjust(deck.id, row.arenaId, -row.quantity)}><Icon name="close" size={17} /></button></div>)}</details>}
          <div className="deck-summary"><dl aria-label="Deck composition"><div><dt>Total cards</dt><dd>{stats?.total ?? 0}</dd></div><div><dt>Creatures</dt><dd>{loading ? '—' : stats?.creatures ?? 0}</dd></div><div><dt>Other spells</dt><dd>{loading ? '—' : stats?.spells ?? 0}</dd></div><div><dt>Lands</dt><dd>{loading ? '—' : stats?.lands ?? 0}</dd></div></dl><button className="primary-button" onClick={browse}>+ Add cards</button></div>
          {stats && !loading && <figure className="mana-curve">
            <figcaption><div><h2>Mana curve</h2><p>Nonland cards · each copy counts</p></div><div className="mana-average"><strong>{stats.average === null ? '—' : stats.average.toFixed(1)}</strong><span>Avg. mana value</span></div></figcaption>
            <div className="curve-legend"><span><i className="curve-creatures" />Creatures</span><span><i className="curve-spells" />Other spells</span></div>
            <div className="curve-chart" style={{ gridTemplateColumns: `repeat(${stats.curve.length}, minmax(0, 1fr))` }}>
              {stats.curve.map(bucket => <div key={bucket.cost} className="curve-column" role="img" aria-label={`${bucket.cost === 7 ? '7 or more' : bucket.cost} mana: ${bucket.total} cards, ${bucket.creatures} creatures and ${bucket.spells} other spells`}>
                <span className={'curve-count' + (bucket.total ? '' : ' is-zero')} aria-hidden="true">{bucket.total}</span>
                <div className="curve-track" aria-hidden="true"><div className="curve-stack" style={{ height: `${bucket.total / Math.max(1, ...stats.curve.map(item => item.total)) * 100}%` }}><span className="curve-spells" style={{ height: `${bucket.total ? bucket.spells / bucket.total * 100 : 0}%` }} /><span className="curve-creatures" style={{ height: `${bucket.total ? bucket.creatures / bucket.total * 100 : 0}%` }} /></div></div>
                <span className="curve-cost" aria-hidden="true">{bucket.cost === 7 ? '7+' : bucket.cost}</span>
              </div>)}
            </div>
            <p className="curve-axis-label">Mana value</p>
            {stats.unavailable > 0 && <p className="curve-unavailable">{stats.unavailable} {stats.unavailable === 1 ? 'card has' : 'cards have'} unavailable metadata and {stats.unavailable === 1 ? 'is' : 'are'} excluded from the type counts and curve.</p>}
          </figure>}
          {!loading && missing > 0 && <p className="deck-ownership-note">{missing} {missing === 1 ? 'copy exceeds' : 'copies exceed'} your recorded collection. You can still plan the deck.</p>}
          {loading ? <p className="deck-library-empty">Loading card details…</p> : !rows.length ? <div className="empty-state deck-empty"><Icon name="cards" size={36} /><h2>Your deck is empty</h2><p>Open your collection and tap + Add on a card. It will appear here in this deck.</p><button className="secondary-button" onClick={browse}>Browse collection <Icon name="chevron" size={15} /></button></div> : groups.map(group => <section className="deck-card-group" key={group.type}><h2>{group.type}<span>{group.rows.reduce((total, row) => total + row.quantity, 0)}</span></h2><div>{group.rows.map(row => <div className="deck-card-row" key={row.arenaId}>
            <button className="deck-row-card" disabled={!row.card} aria-label={row.card ? `View ${row.card.name}` : `Card ${row.arenaId} unavailable`} onClick={() => row.card && inspect(row.card)}><span className="deck-row-art">{row.card ? <CardImage card={row.card} /> : <Icon name="cards" />}</span><span className="deck-row-description"><strong>{row.card?.name ?? `Card #${row.arenaId}`}</strong><small>{row.card ? `${row.card.set.toUpperCase()} · ${row.card.owned} owned` : 'Not in the current collection · kept in your deck'}</small>{row.card && <ManaCost value={row.card.manaCost} />}</span></button>
            <div className="deck-row-actions"><div className="quantity-control" aria-label={`Quantity for ${row.card?.name ?? row.arenaId}`}><button aria-label={`Remove one ${row.card?.name ?? row.arenaId}`} disabled={store.blocked} onClick={() => store.adjust(deck.id, row.arenaId, -1)}>−</button><span aria-live="polite">{row.quantity}</span><button aria-label={`Add one ${row.card?.name ?? row.arenaId}`} disabled={store.blocked || !!store.addIssue(row.arenaId)} title={store.addIssue(row.arenaId) || (store.copyLimit(row.arenaId) === Infinity ? 'Basic land: no copy limit' : `Maximum ${store.copyLimit(row.arenaId)} copies across all printings`)} onClick={() => store.adjust(deck.id, row.arenaId, 1)}>+</button></div><button className="icon-button" title="Remove from deck" aria-label={`Remove all ${row.card?.name ?? row.arenaId} from deck`} disabled={store.blocked} onClick={() => store.adjust(deck.id, row.arenaId, -row.quantity)}><Icon name="close" size={17} /></button></div>
          </div>)}</div></section>)}
          <p className="deck-rules-note">Basic lands are unlimited; other cards normally allow 4 copies per name. Restricted cards allow 1. Legality uses cached card data plus Arena best-of-one bans. Sideboards, minimum deck size, and card-text copy-limit exceptions are not yet supported.</p>
        </>}
      </section>
    </div>
  </main>;
}
