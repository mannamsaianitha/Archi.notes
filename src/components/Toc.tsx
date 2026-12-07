import { useEffect, useState } from 'react';

export default function Toc({ headings }: { headings: { depth: number; slug: string; text: string }[] }) {
  const [active, setActive] = useState(headings[0]?.slug);
  useEffect(() => {
    const els = headings.map((h) => document.getElementById(h.slug)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => { const v = entries.find((e) => e.isIntersecting); if (v) setActive(v.target.id); },
      { rootMargin: '-80px 0px -70% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [headings]);
  if (!headings.length) return null;
  return (
    <nav className="toc" aria-label="On this page">
      <div className="label">On this page</div>
      <ul>
        {headings.map((h) => (
          <li key={h.slug} className={h.depth === 3 ? 'l3' : ''}>
            <a href={`#${h.slug}`} className={active === h.slug ? 'on' : ''}>{h.text}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
