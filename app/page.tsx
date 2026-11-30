'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CardDetails, CardImage, FilterSidebar, Icon, ManaCost } from './collection-controls';
import { AddToDeck, CollectionDeckBar, DeckBuilder, DeckStorageNotice } from './deck-builder';
import { useDecks } from './use-decks';
import { useCollection } from './use-collection';
import { CollectionUpload } from './collection-upload';
import { SetLegend } from './set-legend';
import { isLegalForFormat } from '../lib/formats';
import { deckName } from '../lib/decks';
import {
  COLOR_OPTIONS, EMPTY_FILTERS, PROPERTY_OPTIONS, SORT_OPTIONS, TEXT_FILTERS,
  filterCards, labelFor, sortCards, unique,
  type Card, type Filters, type SortKey, type TextFilter,
} from '../lib/collection';

const PAGE_SIZE = 48;
type MultiFilter = 'colors' | 'rarities' | 'types' | 'properties';

export default function Home() {
  const collectionStore = useCollection();
  const { collection, error } = collectionStore;
  const collectionUpdatedAt = collection?.generatedAt ? new Date(collection.generatedAt) : null;
  const validUpdatedAt = collectionUpdatedAt && Number.isFinite(collectionUpdatedAt.getTime()) ? collectionUpdatedAt : null;
  const deckStore = useDecks(collectionStore.catalog);
  const [mode, setMode] = useState<'collection' | 'decks'>('collection');
  const scrollPositions = useRef({ collection: 0, decks: 0 });
  const switchMode = (next: 'collection' | 'decks') => {
    if (next === mode) return;
    scrollPositions.current[mode] = window.scrollY;
    setMode(next);
    requestAnimationFrame(() => window.scrollTo({ top: scrollPositions.current[next], behavior: 'instant' }));
  };
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortKey>('name');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [selected, setSelected] = useState<Card | null>(null);
  const [showSetLegend, setShowSetLegend] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (!selected && !showSetLegend && !mobileFilters && mode === 'collection') { event.preventDefault(); searchRef.current?.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, showSetLegend, mobileFilters, mode]);

  useEffect(() => {
    if (!mobileFilters) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const panel = sidebarRef.current;
    const focusables = () => Array.from(panel?.querySelectorAll<HTMLElement>('button, input, select, summary') ?? []).filter((element) => !element.hasAttribute('disabled') && element.getClientRects().length > 0);
    focusables()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileFilters(false);
      if (event.key !== 'Tab') return;
      const items = focusables();
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    const onResize = () => { if (window.innerWidth > 900) setMobileFilters(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      filterButtonRef.current?.focus();
    };
  }, [mobileFilters]);

  const activeFormat = deckStore.active?.format;
  const allCards = useMemo(() => (collection?.cards ?? []).filter(card => isLegalForFormat(card, activeFormat)), [collection, activeFormat]);
  const cards = useMemo(() => sortCards(filterCards(allCards, query, filters), sort, direction), [allCards, query, filters, sort, direction]);
  useEffect(() => {
    setVisible(PAGE_SIZE);
    setFilters(current => ({ ...current, format: '', legality: '' }));
  }, [deckStore.active?.id, activeFormat]);
  const stats = useMemo(() => {
    const source = collection?.cards ?? [];
    return { unique: collection?.totalUnique ?? 0, copies: collection?.totalOwned ?? 0, sets: unique(source, (card) => card.set).length };
  }, [collection]);
  const matchesOwned = cards.reduce((sum, card) => sum + card.owned, 0);
  const update = <K extends keyof Filters,>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value, ...(key === 'format' && !value ? { legality: '' } : {}) }));
    setVisible(PAGE_SIZE);
  };
  const toggle = (key: MultiFilter, value: string) => {
    setFilters((current) => ({ ...current, [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value] }));
    setVisible(PAGE_SIZE);
  };
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setVisible(PAGE_SIZE); };
  const resetAll = () => { clearFilters(); setQuery(''); };
  const updateQuery = (value: string) => { setQuery(value); setVisible(PAGE_SIZE); };
  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (query) chips.push({ key: 'query', label: 'Search: ' + query, clear: () => updateQuery('') });
  for (const key of ['colors', 'rarities', 'types', 'properties'] as const) {
    for (const value of filters[key]) {
      const label = key === 'colors' ? COLOR_OPTIONS.find((item) => item.value === value)?.label ?? value
        : key === 'properties' ? PROPERTY_OPTIONS.find(([property]) => property === value)?.[1] ?? value : labelFor(value);
      chips.push({ key: key + value, label, clear: () => toggle(key, value) });
    }
  }
  for (const [key, label] of Object.entries(TEXT_FILTERS) as [TextFilter, string][]) {
    if (filters[key]) chips.push({ key, label: label + ': ' + labelFor(filters[key]), clear: () => update(key, '') });
  }
  const filterCount = chips.length - Number(Boolean(query));
  const preset = (name: 'all' | 'legendary' | 'playsets' | 'rare') => {
    const next = { ...EMPTY_FILTERS };
    if (name === 'legendary') next.properties = ['legendary'];
    if (name === 'playsets') next.owned = '4+';
    if (name === 'rare') next.rarities = ['rare', 'mythic'];
    setFilters(next); setVisible(PAGE_SIZE);
  };
  const activePreset = filterCount === 0 ? 'all'
    : filterCount === 1 && filters.properties.includes('legendary') ? 'legendary'
    : filterCount === 1 && filters.owned === '4+' ? 'playsets'
    : filterCount === 2 && filters.rarities.includes('rare') && filters.rarities.includes('mythic') ? 'rare' : '';
  const setSorting = (value: SortKey) => { setSort(value); setVisible(PAGE_SIZE); };

  return (
    <div className="app-shell">
      <a className="skip-link" href={mode === 'collection' ? '#collection' : '#decks-panel'}>Skip to content</a>
      <header className="topbar" inert={mobileFilters}>
        <a className="brand" href="#collection" onClick={() => switchMode('collection')} aria-label="Vault collection"><span className="brand-mark"><Icon name="cards" size={22} /></span><span className="brand-word">vault<span className="brand-period">.</span></span></a>
        <span className="header-divider" />
        <nav className="mode-tabs" role="tablist" aria-label="Library mode" onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'collection' : event.key === 'End' ? 'decks' : mode === 'collection' ? 'decks' : 'collection';
          switchMode(next);
          event.currentTarget.querySelector<HTMLButtonElement>(`#mode-${next}`)?.focus();
        }}>
          <button id="mode-collection" role="tab" aria-selected={mode === 'collection'} aria-controls="collection-panel" tabIndex={mode === 'collection' ? 0 : -1} onClick={() => switchMode('collection')}>Collection</button>
          <button id="mode-decks" role="tab" aria-selected={mode === 'decks'} aria-controls="decks-panel" tabIndex={mode === 'decks' ? 0 : -1} onClick={() => switchMode('decks')}>Deck Builder</button>
        </nav>
        <button className="secondary-button set-legend-trigger" onClick={() => setShowSetLegend(true)}>Set Legend</button>
        <div className="header-right"><span className="arena-badge">MTG Arena</span><span className="local-label">Personal library</span></div>
      </header>

      <div className="workspace" id="collection-panel" role="tabpanel" aria-labelledby="mode-collection" hidden={mode !== 'collection'}>
        {mobileFilters && <button className="sidebar-backdrop" tabIndex={-1} aria-label="Close filters" onClick={() => setMobileFilters(false)} />}
        <aside ref={sidebarRef} className={'filter-sidebar' + (mobileFilters ? ' is-open' : '')} role={mobileFilters ? 'dialog' : undefined} aria-modal={mobileFilters ? true : undefined} aria-label="Collection filters">
          <FilterSidebar filters={filters} cards={allCards} update={update} toggle={toggle} clear={clearFilters} close={() => setMobileFilters(false)} resultCount={cards.length} />
        </aside>

        <main id="collection" className="collection-main" inert={mobileFilters}>
          <section className="collection-heading">
            <div><p className="eyebrow">YOUR CARD LIBRARY</p><h1>Collection<span className="title-period">.</span></h1></div>
            <div className="collection-summary">
              <dl className="collection-stats"><div><dt>Unique cards</dt><dd>{collection ? stats.unique.toLocaleString() : '—'}</dd></div><div><dt>Total copies</dt><dd>{collection ? stats.copies.toLocaleString() : '—'}</dd></div><div><dt>Sets</dt><dd>{collection ? stats.sets : '—'}</dd></div></dl>
              {validUpdatedAt && <p className="collection-updated">Collection last updated: <time dateTime={validUpdatedAt.toISOString()}>{validUpdatedAt.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}</time></p>}
            </div>
          </section>

          <DeckStorageNotice store={deckStore} />
          <CollectionUpload store={collectionStore} onReplaced={() => { resetAll(); setSelected(null); }} />
          <CollectionDeckBar store={deckStore} open={() => switchMode('decks')} />
          <section className="browse-controls" aria-label="Browse collection">
            <div className="search-row">
              <label className="search-box"><Icon name="search" size={21} /><input ref={searchRef} aria-label="Search collection" value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Search cards, abilities, types, artists…" />{query ? <button aria-label="Clear search" onClick={() => updateQuery('')}><Icon name="close" size={16} /></button> : <kbd>Ctrl / ⌘ K</kbd>}</label>
              <button ref={filterButtonRef} className="secondary-button mobile-filter-button" aria-expanded={mobileFilters} onClick={() => setMobileFilters(true)}><Icon name="filter" />Filters{filterCount > 0 && <span className="count-badge">{filterCount}</span>}</button>
            </div>
            <div className="browse-toolbar">
              <div className="quick-filters" aria-label="Quick filters">{([['all', 'All cards'], ['legendary', 'Legendary'], ['rare', 'Rare & mythic'], ['playsets', 'Playsets']] as const).map(([value, label]) => <button key={value} aria-pressed={activePreset === value} onClick={() => preset(value)}>{label}</button>)}</div>
              <div className="view-switch" aria-label="Display mode"><button aria-label="Gallery view" title="Gallery view" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><Icon name="grid" size={17} /></button><button aria-label="List view" title="List view" aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={18} /></button></div>
            </div>
          </section>

          {chips.length > 0 && <div className="active-filters" aria-label="Active filters">{chips.map((chip) => <button key={chip.key} onClick={chip.clear} title={'Remove ' + chip.label}><span>{chip.label}</span><Icon name="close" size={13} /></button>)}<button className="clear-all" onClick={resetAll}>Clear all</button></div>}
          <div className="results-toolbar">
            <p role="status" aria-live="polite"><strong>{collection ? cards.length.toLocaleString() : '—'}</strong> cards <span className="results-copies">· {matchesOwned.toLocaleString()} copies</span></p>
            <div className="sort-controls"><label><span>Sort by</span><select aria-label="Sort cards by" value={sort} onChange={(event) => setSorting(event.target.value as SortKey)}>{SORT_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><button className="icon-button sort-direction" title={direction === 'asc' ? 'Ascending · click to reverse' : 'Descending · click to reverse'} aria-label={direction === 'asc' ? 'Sort descending' : 'Sort ascending'} onClick={() => { setDirection((value) => value === 'asc' ? 'desc' : 'asc'); setVisible(PAGE_SIZE); }}><Icon name="arrow" size={16} /><span>{direction === 'asc' ? '↑' : '↓'}</span></button></div>
          </div>

          {error && <div className="empty-state" role="alert"><Icon name="cards" size={32} /><h2>Unable to open your collection</h2><p>{error}</p><button className="primary-button" onClick={collectionStore.reload}>Try again</button></div>}
          {!collection && !error && <div className="card-gallery loading-gallery" aria-label="Loading cards">{Array.from({ length: 8 }, (_, index) => <div className="loading-card" key={index} />)}</div>}
          {collection && cards.length === 0 && <div className="empty-state"><Icon name="search" size={32} /><h2>{collection.totalUnique === 0 ? 'Your collection is empty' : collection.cards.length === 0 ? 'Card details are unavailable' : 'No cards match these filters'}</h2><p>{collection.totalUnique === 0 ? 'Upload a collection above to start browsing. Your saved decks are still available.' : collection.cards.length === 0 ? 'Ownership counts are saved, but these Arena IDs have no matching card metadata yet.' : 'Remove a filter above or start again with your whole collection.'}</p>{chips.length > 0 && <button className="primary-button" onClick={resetAll}>Clear search & filters</button>}</div>}

          {view === 'grid' ? <div className="card-gallery">{cards.slice(0, visible).map((card) => (
            <article className="card-tile" key={card.arenaId}>
              <button className="card-open" onClick={() => setSelected(card)} aria-label={'View ' + card.name}>
              <div className="card-art"><CardImage card={card} /><span className="owned-badge"><span>×</span>{card.owned}</span><span className="card-preview-label">View card <Icon name="external" size={13} /></span></div>
              <div className="card-caption"><h2 title={card.name}>{card.name}</h2><p title={card.typeLine}>{card.typeLine}</p><div className="card-caption-bottom"><span title={card.setName} className="card-set">{card.set.toUpperCase()} <span>#{card.collectorNumber}</span></span><span className="card-rarity"><i className={'rarity-dot rarity-' + card.rarity} />{labelFor(card.rarity)}</span></div></div>
              </button><AddToDeck card={card} store={deckStore} />
            </article>
          ))}</div> : cards.length > 0 && <div className="table-scroll"><table className="card-table"><thead><tr><th>Card</th><th>Mana</th><th>Type</th><th>Set</th><th>Rarity</th><th>Owned</th>{deckStore.active && <th>Deck</th>}</tr></thead><tbody>{cards.slice(0, visible).map((card) => <tr key={card.arenaId}><td><button className="table-card-button" onClick={() => setSelected(card)}><span className="table-art"><CardImage card={card} /></span><span>{card.name}</span></button></td><td><ManaCost value={card.manaCost} /></td><td>{card.typeLine}</td><td title={card.setName}>{card.set.toUpperCase()}</td><td><span className="card-rarity"><i className={'rarity-dot rarity-' + card.rarity} />{labelFor(card.rarity)}</span></td><td><span className="table-owned">×{card.owned}</span></td>{deckStore.active && <td><AddToDeck card={card} store={deckStore} /></td>}</tr>)}</tbody></table></div>}

          {collection && cards.length > 0 && <div className="pagination"><p>Showing {Math.min(visible, cards.length).toLocaleString()} of {cards.length.toLocaleString()} cards</p>{visible < cards.length && <button className="secondary-button" onClick={() => setVisible((count) => count + PAGE_SIZE)}>Load {Math.min(PAGE_SIZE, cards.length - visible)} more <Icon name="chevron" size={15} /></button>}</div>}
          <footer className="collection-footer"><p>Card data & imagery by <a href="https://scryfall.com" target="_blank" rel="noreferrer">Scryfall</a></p>{collection && <span>Updated {new Date(collection.sourceUpdatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>}</footer>
        </main>
      </div>
      <div id="decks-panel" role="tabpanel" aria-labelledby="mode-decks" hidden={mode !== 'decks'}><DeckBuilder store={deckStore} cards={collectionStore.catalog} loading={!collection && !error} collectionUpdatedAt={collection?.generatedAt ?? null} browse={() => switchMode('collection')} inspect={setSelected} /></div>
      {selected && <CardDetails card={selected} close={() => setSelected(null)} activeDeckName={deckStore.active ? deckName(deckStore.active) : undefined} deckCount={deckStore.countCopies(selected.arenaId)} deckLimit={deckStore.copyLimit(selected.arenaId)} addDisabledReason={deckStore.addIssue(selected.arenaId)} addDisabled={deckStore.blocked || !!deckStore.addIssue(selected.arenaId)} removeDisabled={deckStore.blocked || deckStore.countCopies(selected.arenaId) === 0} onAdd={deckStore.active ? () => deckStore.adjust(deckStore.active!.id, selected.arenaId, 1) : undefined} onRemove={deckStore.active ? () => deckStore.removeCopy(deckStore.active!.id, selected.arenaId) : undefined} />}
      {showSetLegend && <SetLegend close={() => setShowSetLegend(false)} />}
    </div>
  );
}
