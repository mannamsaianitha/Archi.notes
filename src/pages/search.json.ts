import { getCollection } from 'astro:content';
import { getCourses } from '../lib/courses';

export async function GET() {
  const courses = await getCourses();
  const entries = await getCollection('lessons');
  const items = entries.flatMap((e) => {
    const [cid, slug] = e.id.split('/');
    const course = courses.find((c) => c.id === cid);
    const chapter = course?.chapters.find((c) => c.lessons.some((l) => l.slug === slug));
    const lesson = chapter?.lessons.find((l) => l.slug === slug);
    if (!course || !lesson) return [];
    return [{ title: e.data.title, summary: e.data.summary, chapter: chapter!.title, course: course.title, url: lesson.url }];
  });
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } });
}
