'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './collection-controls';
import { assetPath } from '../lib/asset-path';

type ArenaSet = { code: string; name: string; releasedAt: string; standard: boolean; icon: string };
type SetIndex = { updatedAt: string; sourceUpdatedAt: string; sets: ArenaSet[] };

export function SetLegend({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<'standard' | 'historic'>('standard');
  const [data, setData] = useState<SetIndex | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog.current?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    fetch(assetPath('/data/arena-sets.json'), { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(value => { const index = value as SetIndex; if (!Array.isArray(index.sets)) throw new Error(); setData(index); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [retry]);
  const sets = data?.sets.filter(set => scope === 'historic' || set.standard) ?? [];
  return <dialog ref={dialog} className="set-legend-dialog" aria-labelledby="set-legend-title" onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) { const rect=event.currentTarget.getBoundingClientRect(); if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) close(); } }}>
    <header className="set-legend-header"><div><p className="eyebrow">MAGIC ARENA</p><h2 id="set-legend-title">Set legend</h2></div><button autoFocus className="icon-button" aria-label="Close set legend" onClick={close}><Icon name="close" /></button></header>
    <div className="set-legend-toolbar"><div className="set-legend-switch" aria-label="Sets to show"><button aria-pressed={scope === 'standard'} onClick={() => setScope('standard')}>Standard</button><button aria-pressed={scope === 'historic'} onClick={() => setScope('historic')}>All Historic sets</button></div><span role="status">{data ? `${sets.length} sets` : 'Loading sets…'}</span></div>
    <p className="set-legend-description">{scope === 'standard' ? 'Current Standard sets on Arena. Older printings of legal cards can also be used.' : 'The full Arena set archive, including Standard, older sets and digital releases. Some sets have only selected cards on Arena.'}</p>
    {error ? <div className="empty-state" role="alert"><p>Set details could not be loaded.</p><button className="secondary-button" onClick={() => setRetry(value => value + 1)}>Try again</button></div>
      : <ul className="set-legend-grid" aria-label={scope === 'standard' ? 'Standard sets' : 'All Arena sets'}>{sets.map(set => <li key={set.code}><span className="set-symbol"><img src={assetPath(set.icon)} alt="" width="32" height="32" /></span><div><strong>{set.name}</strong><span>{set.code.toUpperCase()}</span></div></li>)}</ul>}
    <footer className="set-legend-footer"><span>Set symbols don’t determine individual card legality.</span>{data && <span>Updated {new Date(data.sourceUpdatedAt).toLocaleDateString()}</span>}</footer>
  </dialog>;
}
