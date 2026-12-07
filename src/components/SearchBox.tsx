import { useEffect, useMemo, useRef, useState } from 'react';

type Item = { title: string; summary: string; chapter: string; course: string; url: string };

export default function SearchBox({ indexUrl }: { indexUrl: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) {
      input.current?.focus();
      if (!items.length) fetch(indexUrl).then((r) => r.json()).then(setItems).catch(() => {});
    }
  }, [open]);

  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return items.slice(0, 8);
    return items
      .map((i) => {
        const hay = `${i.title} ${i.chapter} ${i.summary}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return null;
        const score = terms.reduce((s, t) => s + (i.title.toLowerCase().includes(t) ? 3 : 0) + (i.chapter.toLowerCase().includes(t) ? 1 : 0), 0);
        return { i, score };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b.score - a.score)
      .slice(0, 10)
      .map((x: any) => x.i);
  }, [q, items]);

  useEffect(() => setCursor(0), [q]);

  return (
    <>
      <button type="button" className="search-btn" onClick={() => setOpen(true)} aria-label="Search notes">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        Search notes <span aria-hidden="true">⌘K</span>
      </button>
      {open && (
        <div className="search-overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="search-box" role="dialog" aria-label="Search notes">
            <input
              ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lessons…" aria-label="Search lessons"
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
                if (e.key === 'Enter' && results[cursor]) window.location.href = results[cursor].url;
              }}
            />
            <div className="search-results">
              {results.length === 0 && <div className="search-empty">No notes match “{q}”.</div>}
              {results.map((r, i) => (
                <a key={r.url} href={r.url} className={i === cursor ? 'on' : ''}>
                  {r.title}
                  <small>{r.course} · {r.chapter}</small>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
