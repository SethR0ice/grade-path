'use strict';
// Minimal read-only Canvas REST client. Works with any Canvas school.
// CANVAS_URL  e.g. https://canvas.instructure.com or https://yourschool.instructure.com
// CANVAS_TOKEN  Account > Settings > "+ New Access Token"

function config() {
  const base = (process.env.CANVAS_URL || '').replace(/\/+$/, '');
  const token = (process.env.CANVAS_TOKEN || '').trim();
  if (!base || !token) {
    throw new Error('Set CANVAS_URL (your school\'s Canvas address) and CANVAS_TOKEN (Account > Settings > "+ New Access Token").');
  }
  return { base, token };
}

async function canvas(pathAndQuery, { all = false, max = 500 } = {}) {
  const { base, token } = config();
  let url = base + pathAndQuery;
  const out = [];
  for (let page = 0; page < 20 && url; page++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    if (res.status === 401) throw new Error('Canvas rejected the token (401). Make a new one in Account > Settings.');
    if (!res.ok) throw new Error(`Canvas API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = await res.json();
    if (!all || !Array.isArray(body)) return body;
    out.push(...body);
    if (out.length >= max) break;
    // Canvas paginates with an RFC 5988 Link header.
    const next = (res.headers.get('link') || '').split(',').find(p => /rel="next"/.test(p));
    url = next ? next.slice(next.indexOf('<') + 1, next.indexOf('>')) : null;
  }
  return out.slice(0, max);
}

const courses = () =>
  canvas('/api/v1/courses?enrollment_state=active&include[]=total_scores&per_page=50', { all: true })
    .then(list => list.filter(c => c.name).map(c => {
      const e = (c.enrollments || [])[0] || {};
      return { id: c.id, name: c.name, grade: e.computed_current_grade || null, score: e.computed_current_score ?? null };
    }));

const groups = courseId =>
  canvas(`/api/v1/courses/${Number(courseId)}/assignment_groups?include[]=assignments&include[]=submission&per_page=50`, { all: true });

module.exports = { canvas, courses, groups };
