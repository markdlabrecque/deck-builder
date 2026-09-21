'use client';

import { useLayoutEffect, useRef, useState } from 'react';

export type DetailBlock = {
  kind: 'rules' | 'flavor' | 'fact' | 'format' | 'stat';
  text: string;
  label?: string;
  status?: string;
};

function measureBlock(block: DetailBlock) {
  const element = document.createElement('div');
  element.className = `detail-block block-${block.kind}${block.status ? ` status-${block.status}` : ''}`;
  if (block.label) {
    const label = document.createElement('h4');
    label.textContent = block.label;
    element.appendChild(label);
  }
  const text = document.createElement('p');
  text.textContent = block.text;
  element.appendChild(text);
  return element;
}

// Split text into pages using its rendered size. Font size remains unchanged,
// and a long paragraph can continue onto the next page without being clipped.
export function DetailPages({ blocks, label }: { blocks: DetailBlock[]; label: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<DetailBlock[][]>([[]]);
  const [index, setIndex] = useState(0);

  useLayoutEffect(() => {
    const box = viewport.current;
    const measuring = measure.current;
    if (!box || !measuring) return;
    let cancelled = false;
    let frame = 0;
    const paginate = () => {
      if (cancelled || box.clientHeight < 1 || box.clientWidth < 1) return;
      measuring.style.display = 'flex';
      measuring.style.width = `${box.clientWidth}px`;
      measuring.replaceChildren();
      const limit = box.clientHeight - 2;
      const result: DetailBlock[][] = [];
      let current: DetailBlock[] = [];
      const flush = () => {
        if (current.length) result.push(current);
        current = [];
        measuring.replaceChildren();
      };
      for (const source of blocks) {
        let pending: DetailBlock | null = source;
        while (pending) {
          const element = measureBlock(pending);
          measuring.appendChild(element);
          if (measuring.getBoundingClientRect().height <= limit) {
            current.push(pending);
            pending = null;
            continue;
          }
          element.remove();
          if (current.length) { flush(); continue; }
          const words: string[] = pending.text.split(/\s+/).filter(Boolean);
          let low = 1;
          let high = words.length;
          let count = 1;
          while (low <= high) {
            const middle = Math.floor((low + high) / 2);
            const candidate = measureBlock({ ...pending, text: words.slice(0, middle).join(' ') });
            measuring.replaceChildren(candidate);
            if (measuring.getBoundingClientRect().height <= limit) { count = middle; low = middle + 1; }
            else high = middle - 1;
          }
          current.push({ ...pending, text: words.slice(0, count).join(' ') });
          flush();
          pending = count < words.length ? { ...pending, text: words.slice(count).join(' '), label: pending.label ? `${source.label} (continued)` : undefined } : null;
        }
      }
      flush();
      measuring.style.display = 'none';
      setPages(result.length ? result : [[]]);
      setIndex(0);
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paginate); };
    paginate();
    const observer = new ResizeObserver(schedule);
    observer.observe(box);
    document.fonts.ready.then(schedule);
    return () => { cancelled = true; cancelAnimationFrame(frame); observer.disconnect(); };
  }, [blocks]);

  const page = Math.min(index, pages.length - 1);
  return <div className="detail-reader">
    <div ref={viewport} className="detail-reading-viewport">
      <div className="detail-reading-content" data-detail-page>
        {pages[page].map((block, blockIndex) => <div key={blockIndex} className={`detail-block block-${block.kind}${block.status ? ` status-${block.status}` : ''}`}>
          {block.label && <h4>{block.label}</h4>}<p>{block.text}</p>
        </div>)}
      </div>
      <div ref={measure} className="detail-reading-content detail-measure" aria-hidden="true" />
    </div>
    <nav className="detail-pagination" aria-label={`${label} pages`}>
      <button aria-label={`Previous ${label.toLowerCase()} page`} disabled={page === 0} onClick={() => setIndex((value) => value - 1)}>← <span>Previous</span></button>
      <span role="status" aria-live="polite">{page + 1} / {pages.length}</span>
      <button aria-label={`Next ${label.toLowerCase()} page`} disabled={page >= pages.length - 1} onClick={() => setIndex((value) => value + 1)}><span>Next</span> →</button>
    </nav>
  </div>;
}
