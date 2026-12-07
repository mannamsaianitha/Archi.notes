import { getCollection } from 'astro:content';

export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const withBase = (p: string) => `${BASE}${p.startsWith('/') ? p : '/' + p}`;

const metaFiles = import.meta.glob('../content/courses/*/course.json', { eager: true, import: 'default' }) as Record<string, any>;
const outlineFiles = import.meta.glob('../content/courses/*/outline.json', { eager: true, import: 'default' }) as Record<string, any[]>;
const byFolder = <T,>(files: Record<string, T>) =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/')[3], v]));

export type LessonRef = { slug: string; title: string; published: boolean; url: string };
export type Chapter = { number: number; title: string; slug: string; summary: string; lessons: LessonRef[]; publishedCount: number };
export type Course = {
  id: string; title: string; number: number; tagline: string; description: string; status: string;
  stages: { title: string; blurb: string; chapters: number[] }[];
  chapters: Chapter[]; totalLessons: number; publishedLessons: number; url: string;
};

export async function getCourses(): Promise<Course[]> {
  const metas = byFolder(metaFiles);
  const outlines = byFolder(outlineFiles);
  const entries = await getCollection('lessons');
  return Object.keys(metas)
    .map((id) => {
      const published = new Set(entries.filter((e) => e.id.startsWith(id + '/')).map((e) => e.id.split('/')[1]));
      const chapters: Chapter[] = (outlines[id] ?? []).map((c: any) => {
        const lessons = c.lessons.map((l: any) => ({
          ...l,
          published: published.has(l.slug),
          url: withBase(`/courses/${id}/${l.slug}/`),
        }));
        return { number: c.number, title: c.title, slug: c.slug, summary: c.summary ?? '', lessons, publishedCount: lessons.filter((l: LessonRef) => l.published).length };
      });
      const all = chapters.flatMap((c) => c.lessons);
      return {
        id, ...metas[id], chapters,
        totalLessons: all.length, publishedLessons: all.filter((l) => l.published).length,
        url: withBase(`/courses/${id}/`),
      } as Course;
    })
    .sort((a, b) => a.number - b.number);
}

export async function getCourse(id: string) {
  return (await getCourses()).find((c) => c.id === id);
}

/** Published lessons in reading order, with chapter info, for prev/next. */
export function readingOrder(course: Course) {
  return course.chapters.flatMap((c) => c.lessons.filter((l) => l.published).map((l) => ({ ...l, chapter: c })));
}
