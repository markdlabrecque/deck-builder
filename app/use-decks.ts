'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DECK_STORAGE_KEY, cardCopyLimit, changeQuantity, countCardCopies, emptyLibrary, isBasicLand, limitDeckLibrary, mergeDeckImport, newDeck, parseDeckLibrary, type DeckLibrary } from '../lib/decks';
import { formatCopyLimit, formatLabel, isDeckFormat, isLegalForFormat, type FormatCard } from '../lib/formats';

const limitNotice = 'Older decks exceeded four copies of a nonbasic card. Those counts have been capped at four, including other printings. Basic lands are unlimited. Save the updated decks to keep this change.';

export function useDecks(cards?: (FormatCard & { arenaId: number; typeLine: string })[]) {
  const byId = useMemo(() => new Map(cards?.map(card => [card.arenaId, card])), [cards]);
  const names = useMemo(() => new Map(cards?.map(card => [card.arenaId, card.name])), [cards]);
  const basicLands = useMemo(() => new Set(cards?.filter(card => isBasicLand(card.typeLine)).map(card => card.arenaId)), [cards]);
  const cardNames = useRef(names);
  cardNames.current = names;
  const basicLandIds = useRef(basicLands);
  basicLandIds.current = basicLands;
  const [library, setLibrary] = useState<DeckLibrary>(emptyLibrary);
  const [ready, setReady] = useState(false);
  const [issue, setIssue] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [saved, setSaved] = useState(false);
  const current = useRef(library);
  const lastRaw = useRef<string | null>(null);
  const dirty = useRef(false);
  const locked = useRef(false);
  const metadataReconciled = useRef(false);

  const lock = (message: string) => { locked.current = true; setBlocked(true); setSaved(false); setIssue(message); };
  const accept = (next: DeckLibrary, raw: string | null) => {
    const limited = limitDeckLibrary(next, cardNames.current, basicLandIds.current);
    const adjusted = limited !== next;
    current.current = limited; lastRaw.current = raw; dirty.current = adjusted; locked.current = false;
    setLibrary(limited); setBlocked(false); setIssue(adjusted ? limitNotice : ''); setSaved(raw !== null && !adjusted);
  };
  const reload = () => {
    let raw: string | null;
    try {
      raw = localStorage.getItem(DECK_STORAGE_KEY);
    } catch {
      locked.current = false; setBlocked(false); setSaved(false); setReady(true);
      setIssue('This browser blocks local deck storage. You can work in this tab, but export a backup before closing.');
      return;
    }
    try {
      lastRaw.current = raw;
      accept(raw === null ? emptyLibrary() : parseDeckLibrary(raw), raw);
    } catch {
      lock('Saved decks could not be read. Existing data has not been overwritten. Download a recovery copy before resetting deck storage.');
    }
    setReady(true);
  };
  useEffect(() => {
    reload();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DECK_STORAGE_KEY && event.key !== null) return;
      if (dirty.current) {
        lock('Decks changed in another tab while you have unsaved changes. Export your decks before reloading the saved version.');
        return;
      }
      try { accept(event.newValue === null ? emptyLibrary() : parseDeckLibrary(event.newValue), event.newValue); }
      catch { lastRaw.current = event.newValue; lock('Deck storage changed to unreadable data. Your current decks are still here; export them before reloading.'); }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
    // Initialization runs once. All event handlers use refs, never stale deck state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Reconcile legacy saves once on startup, never as a side effect of
    // replacing collection ownership or expanding its metadata catalog.
    if (metadataReconciled.current || names.size === 0) return;
    metadataReconciled.current = true;
    const limited = limitDeckLibrary(current.current, names, basicLands);
    if (limited === current.current) return;
    current.current = limited; dirty.current = true;
    setLibrary(limited); setSaved(false); setIssue(limitNotice);
  }, [names, basicLands]);

  const commit = (update: (value: DeckLibrary) => DeckLibrary) => {
    if (!ready || locked.current) return false;
    // Avoid overwriting a different tab's edits before its storage event arrives.
    try {
      if (localStorage.getItem(DECK_STORAGE_KEY) !== lastRaw.current) {
        lock('Saved decks changed in another tab. Reload saved decks before editing to avoid overwriting them.');
        return false;
      }
    } catch { /* The write below reports unavailable storage without losing edits. */ }
    const next = limitDeckLibrary(update(current.current), cardNames.current, basicLandIds.current);
    current.current = next; setLibrary(next); dirty.current = true;
    try {
      const raw = JSON.stringify(next);
      localStorage.setItem(DECK_STORAGE_KEY, raw);
      lastRaw.current = raw; dirty.current = false; setSaved(true); setIssue('');
    } catch {
      setSaved(false);
      setIssue('Changes are only in memory: this browser could not save them. Export a backup before closing, or try saving again.');
    }
    return true;
  };

  const create = () => {
    const deck = newDeck();
    if (current.current.decks.length >= 500) { setIssue('You can save up to 500 decks. Export and remove an old deck first.'); return; }
    commit(value => ({ ...value, activeDeckId: deck.id, decks: [...value.decks, deck] }));
  };
  const select = (id: string) => commit(value => value.decks.some(deck => deck.id === id) ? { ...value, activeDeckId: id } : value);
  const rename = (id: string, name: string) => commit(value => ({ ...value, decks: value.decks.map(deck => deck.id === id ? { ...deck, name: name.slice(0, 120), updatedAt: new Date().toISOString() } : deck) }));
  const setFormat = (id: string, format: string) => {
    if (!isDeckFormat(format)) return;
    commit(value => ({ ...value, decks: value.decks.map(deck => deck.id === id ? { ...deck, format, updatedAt: new Date().toISOString() } : deck) }));
  };
  const remove = (id: string) => commit(value => ({ ...value, decks: value.decks.filter(deck => deck.id !== id), activeDeckId: value.activeDeckId === id ? value.decks.find(deck => deck.id !== id)?.id ?? null : value.activeDeckId }));
  const adjust = (id: string, arenaId: number, delta: number) => commit(value => ({ ...value, decks: value.decks.map(deck => {
    if (deck.id !== id || (delta > 0 && !isLegalForFormat(byId.get(arenaId), deck.format))) return deck;
    const limit = formatCopyLimit(byId.get(arenaId), deck.format, cardCopyLimit(arenaId, basicLandIds.current));
    return changeQuantity(deck, arenaId, delta, cardNames.current, basicLandIds.current, limit);
  }) }));
  const removeCopy = (id: string, arenaId: number) => commit(value => ({ ...value, decks: value.decks.map(deck => {
    if (deck.id !== id) return deck;
    const entry = deck.cards.find(item => item.arenaId === arenaId) ?? deck.cards.find(item => cardNames.current.has(arenaId) && cardNames.current.get(item.arenaId) === cardNames.current.get(arenaId));
    return entry ? changeQuantity(deck, entry.arenaId, -1, cardNames.current, basicLandIds.current) : deck;
  }) }));
  const importBackup = (raw: string) => {
    const imported = parseDeckLibrary(raw);
    if (!imported.decks.length) throw new Error('This backup contains no decks.');
    const count = imported.decks.length;
    if (!commit(value => mergeDeckImport(value, imported, cardNames.current, basicLandIds.current))) throw new Error('Resolve the storage warning before importing.');
    return count;
  };
  const resetStorage = () => {
    try { localStorage.removeItem(DECK_STORAGE_KEY); accept(emptyLibrary(), null); }
    catch { setIssue('Deck storage is unavailable. Allow website storage in your browser settings, then reload.'); }
  };
  const active = library.decks.find(deck => deck.id === library.activeDeckId) ?? null;
  const copyLimit = (arenaId: number) => formatCopyLimit(byId.get(arenaId), active?.format, cardCopyLimit(arenaId, basicLands));
  const legalityIssue = (arenaId: number) => isLegalForFormat(byId.get(arenaId), active?.format) ? '' : !byId.has(arenaId) ? 'Card legality is unavailable' : `Not legal in ${formatLabel(active?.format)}`;
  const addIssue = (arenaId: number) => legalityIssue(arenaId) || (active && countCardCopies(active, arenaId, names) >= copyLimit(arenaId) ? `Maximum ${copyLimit(arenaId)} ${copyLimit(arenaId) === 1 ? 'copy' : 'copies'} across all printings` : '');
  return { library, ready, issue, blocked, saved, create, select, rename, setFormat, remove, adjust, removeCopy, importBackup, reload, resetStorage, legalityIssue, addIssue,
    countCopies: (arenaId: number) => active ? countCardCopies(active, arenaId, names) : 0,
    copyLimit,
    retry: () => commit(value => value), recovery: () => lastRaw.current,
    active };
}

export type DeckStore = ReturnType<typeof useDecks>;
