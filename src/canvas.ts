// Minimal read-only Canvas REST client. Works with any Canvas school.
// CANVAS_URL  e.g. https://canvas.instructure.com or https://yourschool.instructure.com
// CANVAS_TOKEN  Account > Settings > "+ New Access Token"
import type { AssignmentGroup } from './plan';

export interface Course { id: number; name: string; grade: string | null; score: number | null }

function config() {
  const base = (process.env.CANVAS_URL || '').replace(/\/+$/, '');
  const token = (process.env.CANVAS_TOKEN || '').trim();
  if (!base || !token) {
    throw new Error('Set CANVAS_URL (your school\'s Canvas address) and CANVAS_TOKEN (Account > Settings > "+ New Access Token").');
  }
  return { base, token };
}

export async function canvas<T = unknown>(pathAndQuery: string, { all = false, max = 500 } = {}): Promise<T> {
  const { base, token } = config();
  let url: string | null = base + pathAndQuery;
  const out: unknown[] = [];
  for (let page = 0; page < 20 && url; page++) {
    const res: Response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    if (res.status === 401) throw new Error('Canvas rejected the token (401). Make a new one in Account > Settings.');
    if (!res.ok) throw new Error(`Canvas API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body: unknown = await res.json();
    if (!all || !Array.isArray(body)) return body as T;
    out.push(...body);
    if (out.length >= max) break;
    // Canvas paginates with an RFC 5988 Link header.
    const next: string | undefined = (res.headers.get('link') || '').split(',').find((p: string) => /rel="next"/.test(p));
    url = next ? next.slice(next.indexOf('<') + 1, next.indexOf('>')) : null;
  }
  return out.slice(0, max) as T;
}

interface RawCourse { id: number; name?: string; enrollments?: { computed_current_grade?: string; computed_current_score?: number }[] }

export const courses = async (): Promise<Course[]> =>
  (await canvas<RawCourse[]>('/api/v1/courses?enrollment_state=active&include[]=total_scores&per_page=50', { all: true }))
    .filter(c => c.name)
    .map(c => {
      const e = (c.enrollments || [])[0] || {};
      return { id: c.id, name: c.name as string, grade: e.computed_current_grade || null, score: e.computed_current_score ?? null };
    });

export const groups = (courseId: number | string) =>
  canvas<AssignmentGroup[]>(`/api/v1/courses/${Number(courseId)}/assignment_groups?include[]=assignments&include[]=submission&per_page=50`, { all: true });
