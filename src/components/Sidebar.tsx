import { useState } from 'react';

type Lesson = { slug: string; title: string; published: boolean; url: string };
type Chapter = { number: number; title: string; lessons: Lesson[] };

export default function Sidebar({ courseTitle, courseUrl, chapters, currentSlug }: {
  courseTitle: string; courseUrl: string; chapters: Chapter[]; currentSlug: string;
}) {
  const currentChapter = chapters.find((c) => c.lessons.some((l) => l.slug === currentSlug))?.number;
  const [open, setOpen] = useState<Set<number>>(new Set(currentChapter ? [currentChapter] : []));
  const toggle = (n: number) => setOpen((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });

  return (
    <nav className="side" aria-label={`${courseTitle} outline`}>
      <div className="label"><a href={courseUrl} style={{ color: 'inherit' }}>{courseTitle}</a></div>
      {chapters.map((c) => {
        const isOpen = open.has(c.number);
        return (
          <div key={c.number} className={isOpen ? 'ch-open' : ''}>
            <button type="button" className="ch" aria-expanded={isOpen} onClick={() => toggle(c.number)}>
              <span>{c.number} · {c.title}</span>
              <span className="chev" aria-hidden="true">{isOpen ? '−' : '+'}</span>
            </button>
            {isOpen && (
              <div className="ch-lessons">
                {c.lessons.map((l) =>
                  l.published ? (
                    <a key={l.slug} href={l.url} aria-current={l.slug === currentSlug ? 'page' : undefined}>{l.title}</a>
                  ) : (
                    <span key={l.slug} title="Coming soon">{l.title}</span>
                  ),
                )}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
