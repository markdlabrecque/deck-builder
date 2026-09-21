'use client';

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CARD_TYPES, COLOR_OPTIONS, PROPERTY_OPTIONS, RARITIES, labelFor, unique, type Card, type Filters, type TextFilter } from '../lib/collection';
import { DetailPages, type DetailBlock } from './detail-pages';
import symbolData from '../lib/mana-symbols.json';
import { assetPath } from '../lib/asset-path';

export function Icon({ name, size = 18 }: { name: 'search' | 'filter' | 'grid' | 'list' | 'close' | 'chevron' | 'arrow' | 'external' | 'cards' | 'check' | 'trash'; size?: number }) {
  const paths: Record<typeof name, ReactNode> = {
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
    filter: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" /></>,
    grid: <><rect x="3.5" y="3.5" width="6" height="6" rx="1" /><rect x="14.5" y="3.5" width="6" height="6" rx="1" /><rect x="3.5" y="14.5" width="6" height="6" rx="1" /><rect x="14.5" y="14.5" width="6" height="6" rx="1" /></>,
    list: <><path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1" /></>,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    chevron: <path d="m8 5 7 7-7 7" />,
    arrow: <path d="M8 3v18m-4-4 4 4 4-4M16 21V3m-4 4 4-4 4 4" />,
    external: <><path d="M14 4h6v6m0-6L10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5" /></>,
    cards: <><rect x="8" y="5" width="12" height="16" rx="2" /><path d="m5 17-2-12a2 2 0 0 1 2-2l10-1" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const manaSymbols: Record<string, { src: string; label: string }> = symbolData;

function ManaSymbol({ value }: { value: string }) {
  const symbol = manaSymbols[value];
  return symbol ? <img className="mana-symbol" src={assetPath(symbol.src)} width={20} height={20} alt="" aria-hidden="true" draggable={false} /> : <span className="mana-symbol mana-fallback" aria-hidden="true">{value.slice(1, -1)}</span>;
}

export function ManaCost({ value }: { value: string }) {
  const symbols = value.match(/\{[^}]+\}|\/\//g) ?? [];
  const description = symbols.map(symbol => symbol === '//' ? 'other face' : manaSymbols[symbol]?.label ?? symbol).join(', ');
  return <span className="mana-cost" role="img" aria-label={description ? `Mana cost: ${description}` : 'No mana cost'} title={value || 'No mana cost'}>{symbols.map((symbol, index) => symbol === '//' ? <span key={index} aria-hidden="true">/</span> : <ManaSymbol key={index} value={symbol} />)}</span>;
}

function Field({ label, value, onChange, options, placeholder = 'Any', exact = false }: { label: string; value: string; onChange: (value: string) => void; options?: string[]; placeholder?: string; exact?: boolean }) {
  const id = useId();
  return <label className="field"><span>{label}</span>{exact ? <select value={value} onChange={(event) => onChange(event.target.value)}><option value="">{placeholder}</option>{options?.map((option) => <option key={option} value={option}>{labelFor(option)}</option>)}</select> : <><input list={options ? id : undefined} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete="off" />{options && <datalist id={id}>{options.map((option) => <option key={option} value={option} />)}</datalist>}</>}</label>;
}

function FilterSection({ title, count = 0, open = false, children }: { title: string; count?: number; open?: boolean; children: ReactNode }) {
  return <details className="filter-section" open={open}><summary>{title}{count > 0 && <span className="section-count">{count}</span>}<Icon name="chevron" size={14} /></summary><div className="filter-section-body">{children}</div></details>;
}

export function FilterSidebar({ filters, cards, update, toggle, clear, close, resultCount }: {
  filters: Filters; cards: Card[]; update: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  toggle: (key: 'colors' | 'rarities' | 'types' | 'properties', value: string) => void;
  clear: () => void; close: () => void; resultCount: number;
}) {
  const pick = (key: TextFilter, label: string, options?: string[], exact = false, placeholder?: string) => <Field key={key} label={label} value={filters[key]} onChange={(value) => update(key, value)} options={options} exact={exact} placeholder={placeholder} />;
  const range = (label: string, min: TextFilter, max: TextFilter, allowNegative = false) => <fieldset className="range-field"><legend>{label}</legend><div><input aria-label={`${label} minimum`} type="number" step="any" min={allowNegative ? undefined : 0} placeholder="Min" value={filters[min]} onChange={(event) => update(min, event.target.value)} /><span>—</span><input aria-label={`${label} maximum`} type="number" step="any" min={allowNegative ? undefined : 0} placeholder="Max" value={filters[max]} onChange={(event) => update(max, event.target.value)} /></div></fieldset>;
  return <>
    <div className="sidebar-heading"><h2><Icon name="filter" /> Filters</h2><button className="text-button" onClick={clear}>Reset</button><button className="icon-button mobile-close" onClick={close} aria-label="Close filters"><Icon name="close" /></button></div>
    <div className="sidebar-scroll">
      <FilterSection title="Colors" open count={filters.colors.length}>
        <div className="segment-control"><button aria-pressed={filters.colorSource === 'colors'} onClick={() => update('colorSource', 'colors')}>Card color</button><button aria-pressed={filters.colorSource === 'colorIdentity'} onClick={() => update('colorSource', 'colorIdentity')}>Identity</button></div>
        <div className="color-options">{COLOR_OPTIONS.map(({ value, label }) => <button key={value} className={`color-option color-${value.toLowerCase()}`} aria-label={label} title={label} aria-pressed={filters.colors.includes(value)} onClick={() => toggle('colors', value)}><ManaSymbol value={`{${value}}`} />{filters.colors.includes(value) && <i><Icon name="check" size={10} /></i>}</button>)}</div>
        <label className="field inline-field"><span>Match</span><select aria-label="Color matching" value={filters.colorMode} onChange={(event) => update('colorMode', event.target.value as Filters['colorMode'])}><option value="any">Any selected color</option><option value="all">All selected colors</option><option value="exact">Exactly these colors</option><option value="within">Within these colors</option></select></label>
        {filters.colorMode === 'within' && <p className="field-note">Includes colorless cards. Useful for a commander’s color identity.</p>}
      </FilterSection>
      <FilterSection title="Rarity" open count={filters.rarities.length}><div className="check-grid">{RARITIES.map((rarity) => <label className="check-option" key={rarity}><input type="checkbox" checked={filters.rarities.includes(rarity)} onChange={() => toggle('rarities', rarity)} /><span className={`rarity-dot rarity-${rarity}`} />{labelFor(rarity)}</label>)}</div></FilterSection>
      <FilterSection title="Mana value" open count={Number(Boolean(filters.manaMin || filters.manaMax))}>
        <div className="mana-values">{['0','1','2','3','4','5','6','7+'].map((value) => <button key={value} aria-pressed={filters.manaMin === value.replace('+', '') && filters.manaMax === (value === '7+' ? '' : value)} onClick={() => { update('manaMin', value.replace('+', '')); update('manaMax', value === '7+' ? '' : value); }}>{value}</button>)}</div>
        {range('Custom range', 'manaMin', 'manaMax')}
      </FilterSection>
      <FilterSection title="Card type" open count={filters.types.length}><div className="check-grid">{CARD_TYPES.map((type) => <label className="check-option" key={type}><input type="checkbox" checked={filters.types.includes(type)} onChange={() => toggle('types', type)} />{type}</label>)}</div>{pick('subtype', 'Subtype', unique(cards, (c) => c.typeLine.split(' // ').flatMap((face) => (face.split(' — ')[1] ?? '').split(' '))), false, 'e.g. Elf, Dragon, Equipment')}
      <label className="check-option"><input type="checkbox" checked={filters.properties.includes('legendary')} onChange={() => toggle('properties', 'legendary')} />Legendary only</label></FilterSection>
      <FilterSection title="Set & ownership" open count={Number(Boolean(filters.setName)) + Number(Boolean(filters.owned))}>
        {pick('setName', 'Set', unique(cards, (c) => c.setName), false, 'Search sets…')}
        <label className="field"><span>Copies owned</span><select value={filters.owned} onChange={(event) => update('owned', event.target.value)}><option value="">Any quantity</option><option value="1">1 copy</option><option value="2">2 copies</option><option value="3">3 copies</option><option value="4+">4+ · Complete playset</option><option value="<4">Fewer than 4 · Incomplete playset</option></select></label>
      </FilterSection>
      <FilterSection title="Format & abilities" count={Number(Boolean(filters.format)) + Number(Boolean(filters.keyword)) + Number(Boolean(filters.oracle))}>
        {pick('format', 'Format', unique(cards, (c) => Object.keys(c.legalities)), true)}
        <label className="field"><span>Legality</span><select disabled={!filters.format} value={filters.legality} onChange={(event) => update('legality', event.target.value)}><option value="">Legal</option><option value="banned">Banned</option><option value="restricted">Restricted</option><option value="not_legal">Not legal</option></select></label>
        {pick('keyword', 'Keyword', unique(cards, (c) => c.keywords), false, 'e.g. Flying, Trample')}
        {pick('oracle', 'Rules text', undefined, false, 'e.g. draw a card')}
        {pick('producedMana', 'Mana produced', unique(cards, (c) => c.producedMana), true)}
      </FilterSection>
      <FilterSection title="Power, toughness & loyalty" count={['powerMin','powerMax','toughnessMin','toughnessMax','loyaltyMin','loyaltyMax'].filter((key) => filters[key as TextFilter]).length}>{range('Power', 'powerMin', 'powerMax', true)}{range('Toughness', 'toughnessMin', 'toughnessMax', true)}{range('Starting loyalty', 'loyaltyMin', 'loyaltyMax')}<p className="field-note">Numeric ranges exclude values such as *.</p></FilterSection>
      <FilterSection title="Printing & artwork" count={['artist','layout','finish','borderColor','frame','frameEffect','promoType','lang'].filter((key) => filters[key as TextFilter]).length}>
        {pick('artist', 'Artist', unique(cards, (c) => c.artist), false, 'Search artists…')}
        {pick('layout', 'Layout', unique(cards, (c) => c.layout), true)}
        {pick('finish', 'Available finish', unique(cards, (c) => c.finishes), true)}
        {pick('borderColor', 'Border', unique(cards, (c) => c.borderColor), true)}
        {pick('frame', 'Frame', unique(cards, (c) => c.frame), true)}
        {pick('frameEffect', 'Frame effect', unique(cards, (c) => c.frameEffects), true)}
        {pick('promoType', 'Promo type', unique(cards, (c) => c.promoTypes), true)}
        {pick('lang', 'Language', unique(cards, (c) => c.lang), true)}
        <p className="field-note">Finishes describe available printings, not Arena ownership.</p>
      </FilterSection>
      <FilterSection title="Release & paper price" count={['releasedAfter','releasedBefore','priceMin','priceMax','game','setType'].filter((key) => filters[key as TextFilter]).length}>
        <label className="field"><span>Released since</span><input type="date" value={filters.releasedAfter} onChange={(event) => update('releasedAfter', event.target.value)} /></label>
        <label className="field"><span>Released until</span><input type="date" value={filters.releasedBefore} onChange={(event) => update('releasedBefore', event.target.value)} /></label>
        {pick('setType', 'Set type', unique(cards, (c) => c.setType), true)}
        {pick('game', 'Available in', unique(cards, (c) => c.games), true)}
        {range('Paper price · USD', 'priceMin', 'priceMax')}
        <p className="field-note">Scryfall price snapshot. Cards without a price are excluded from price ranges.</p>
      </FilterSection>
      <FilterSection title="Special properties" count={filters.properties.filter((value) => value !== 'legendary').length}><div className="check-stack">{PROPERTY_OPTIONS.filter(([value]) => value !== 'legendary').map(([value, label]) => <label className="check-option" key={value}><input type="checkbox" checked={filters.properties.includes(value)} onChange={() => toggle('properties', value)} />{label}</label>)}</div></FilterSection>
      <FilterSection title="Card identifiers" count={Number(Boolean(filters.arenaId)) + Number(Boolean(filters.collectorNumber))}>{pick('arenaId', 'Arena ID', undefined, false, 'Exact ID')}{pick('collectorNumber', 'Collector number', undefined, false, 'Exact number')}</FilterSection>
    </div>
    <button className="primary-button mobile-filter-done" onClick={close}>Show {resultCount.toLocaleString()} cards</button>
  </>;
}

export function CardImage({ card, large = false }: { card: Card; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [highResolution, setHighResolution] = useState(false);
  if (failed || !card.image) return <div className="image-fallback"><Icon name="cards" size={34} /><span>{card.name}</span><small>Image unavailable</small></div>;
  if (large) return <span className="progressive-image">
    {/* Keep the normal image visible underneath while the PNG downloads and decodes. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={card.image} alt={card.name} width="488" height="680" onError={() => setFailed(true)} />
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {card.imagePng && <img className={highResolution ? 'high-resolution is-ready' : 'high-resolution'} src={card.imagePng} alt="" aria-hidden="true" width="488" height="680" decoding="async" onLoad={() => setHighResolution(true)} />}
  </span>;
  // Scryfall provides image sizes directly; avoid proxying thousands of card images.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={card.image} alt="" loading="lazy" decoding="async" width="488" height="680" onError={() => setFailed(true)} />;
}

type DetailTab = 'art' | 'rules' | 'printing' | 'legality';
const subscribeToNarrowDetails = (listener: () => void) => {
  const media = window.matchMedia('(max-width: 680px)');
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
};
const narrowDetailSnapshot = () => window.matchMedia('(max-width: 680px)').matches;

export function CardDetails({ card, close, onAdd, onRemove, activeDeckName, deckCount = 0, deckLimit = 4, addDisabled = false, addDisabledReason = '', removeDisabled = false }: { card: Card; close: () => void; onAdd?: () => void; onRemove?: () => void; activeDeckName?: string; deckCount?: number; deckLimit?: number; addDisabled?: boolean; addDisabledReason?: string; removeDisabled?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const narrow = useSyncExternalStore(subscribeToNarrowDetails, narrowDetailSnapshot, () => false);
  const [selectedTab, setSelectedTab] = useState<DetailTab | null>(null);
  const tab = selectedTab === 'art' && !narrow ? 'rules' : selectedTab ?? (narrow ? 'art' : 'rules');

  const rules = useMemo<DetailBlock[]>(() => {
    const blocks: DetailBlock[] = card.oracleText.split('\n').filter(Boolean).map((text) => ({ kind: 'rules', text }));
    if (card.power !== null) blocks.push({ kind: 'stat', label: 'Power / toughness', text: `${card.power} / ${card.toughness}` });
    if (card.loyalty !== null) blocks.push({ kind: 'stat', label: 'Starting loyalty', text: card.loyalty });
    if (card.defense !== null) blocks.push({ kind: 'stat', label: 'Defense', text: card.defense });
    if (card.flavorText) blocks.push({ kind: 'flavor', text: card.flavorText });
    return blocks.length ? blocks : [{ kind: 'rules', text: 'This card has no rules text.' }];
  }, [card]);

  const printing = useMemo<DetailBlock[]>(() => [
    ['Set', card.setName], ['Printing', `${card.set.toUpperCase()} · #${card.collectorNumber}`],
    ['Rarity', labelFor(card.rarity)], ['Artist', card.artist || 'Unknown'],
    ['Released', card.releasedAt], ['Arena ID', String(card.arenaId)],
    ['Owned', `${card.owned} ${card.owned === 1 ? 'copy' : 'copies'}`],
    ['Paper price', card.prices.usd ? `${Number(card.prices.usd).toFixed(2)} USD` : 'Unavailable'],
    ['Finishes', card.finishes.map(labelFor).join(', ')], ['Keywords', card.keywords.join(', ') || 'None'],
  ].map(([label, text]) => ({ kind: 'fact', label, text })), [card]);

  const legalities = useMemo<DetailBlock[]>(() => {
    const entries: DetailBlock[] = Object.entries(card.legalities)
      .filter(([, status]) => status !== 'not_legal')
      .map(([format, status]) => ({ kind: 'format', label: labelFor(format), text: labelFor(status), status }));
    return entries.length ? entries : [{ kind: 'rules', text: 'Not legal in any listed format.' }];
  }, [card]);

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { element?.close(); document.body.style.overflow = previousOverflow; };
  }, []);

  const tabOptions: { key: DetailTab; label: string }[] = [
    ...(narrow ? [{ key: 'art' as const, label: 'Card' }] : []),
    { key: 'rules', label: 'Rules' }, { key: 'printing', label: 'Printing' }, { key: 'legality', label: 'Legality' },
  ];
  return <dialog ref={dialog} className="card-dialog" aria-labelledby="card-detail-title" onCancel={close} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="detail-shell">
      <header className="detail-header">
        <div className="detail-heading"><p className="eyebrow" title={card.setName}>{card.setName}</p><h2 id="card-detail-title">{card.name}</h2><ManaCost value={card.manaCost} /></div>
        <button className="icon-button detail-close" onClick={close} aria-label="Close card details" autoFocus><Icon name="close" size={22} /></button>
      </header>
      <div className="detail-layout">
        {!narrow && <figure className="detail-art"><div className="detail-art-stage"><CardImage card={card} large /></div><figcaption className="detail-owned"><Icon name="cards" size={16} />{card.owned} {card.owned === 1 ? 'copy' : 'copies'} in your collection</figcaption></figure>}
        <section className="detail-info">
          <div className="detail-tabs" ref={tabs} role="tablist" aria-label="Card information" onKeyDown={(event) => {
            const index = tabOptions.findIndex((option) => option.key === tab);
            let nextIndex = index;
            if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabOptions.length;
            else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabOptions.length) % tabOptions.length;
            else if (event.key === 'Home') nextIndex = 0;
            else if (event.key === 'End') nextIndex = tabOptions.length - 1;
            else return;
            event.preventDefault();
            setSelectedTab(tabOptions[nextIndex].key);
            tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
          }}>
            {tabOptions.map((option) => <button key={option.key} id={`detail-tab-${option.key}`} role="tab" aria-selected={tab === option.key} aria-controls="detail-tabpanel" tabIndex={tab === option.key ? 0 : -1} onClick={() => setSelectedTab(option.key)}>{option.label}</button>)}
          </div>
          <div className="detail-tabpanel" role="tabpanel" id="detail-tabpanel" aria-labelledby={`detail-tab-${tab}`}>
            {tab === 'art' ? <figure className="detail-art"><div className="detail-art-stage"><CardImage card={card} large /></div><figcaption className="detail-owned">{card.owned} {card.owned === 1 ? 'copy' : 'copies'} owned</figcaption></figure> : <>
              <h3 className="detail-subheading">{tab === 'rules' ? card.typeLine : tab === 'printing' ? 'Printing & collection' : 'Format legality'}</h3>
              <DetailPages key={tab} blocks={tab === 'rules' ? rules : tab === 'printing' ? printing : legalities} label={tab === 'rules' ? 'Rules' : tab === 'printing' ? 'Printing' : 'Legality'} />
            </>}
          </div>
          <footer className="detail-footer">{onAdd && <div className="detail-deck-controls" role="group" aria-label={`Copies in ${activeDeckName}`} title={activeDeckName}>
            <button className="detail-remove-button" onClick={onRemove} disabled={removeDisabled || !onRemove} aria-label={`Remove one ${card.name} from deck`} title="Remove one copy">−</button>
            <span className="detail-deck-count" role="status" aria-live="polite" title={deckLimit === Infinity ? 'Basic land: no copy limit' : `Maximum ${deckLimit} copies across all printings`}><strong>{deckCount}{Number.isFinite(deckLimit) && ` / ${deckLimit}`}</strong><small>in deck</small></span>
            <button className="detail-add-button" onClick={onAdd} disabled={addDisabled} title={addDisabledReason || `Add to ${activeDeckName}`} aria-label={`Add ${card.name} to deck`}>+</button>
          </div>}<a href={card.scryfallUri} target="_blank" rel="noreferrer"><span className="scryfall-prefix">View on </span>Scryfall <Icon name="external" size={16} /></a></footer>
        </section>
      </div>
    </div>
  </dialog>;
}
