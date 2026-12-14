#!/usr/bin/env node
'use strict';
// grade-path: the fastest way to the grade you want, from your own Canvas data.
//   grade-path                      list your courses
//   grade-path <course_id> [--target 80] [--json]
//   grade-path --demo [--target 80] run on built-in sample data (no token needed)
const path = require('path');
const { plan } = require('../lib/plan');

const args = process.argv.slice(2);
const flag = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const target = flag('--target') != null ? Number(flag('--target')) : 80;
const json = args.includes('--json');
const courseId = args.find(a => /^\d+$/.test(a) && a !== flag('--target'));

const bar = (pct, width = 24) => {
  const n = Math.max(0, Math.min(width, Math.round(pct / 100 * width)));
  return '█'.repeat(n) + '░'.repeat(width - n);
};
const pad = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n));

function print(p) {
  console.log(`\n  Now (if nothing else gets done)  ${bar(p.term_end_if_nothing_more)} ${p.term_end_if_nothing_more}%`);
  if (p.pending.length) console.log(`  After ungraded work is graded   ${bar(p.pending_if_graded_full)} ${p.pending_if_graded_full}%`);
  console.log(`  Ceiling (everything done)       ${bar(p.max_possible_if_all_done)} ${p.max_possible_if_all_done}%\n`);
  console.log('  Best points per hour');
  for (const r of p.ranked.slice(0, 8)) {
    console.log(`  +${String(r.grade_points).padStart(4)} pts  ${String(r.est_minutes).padStart(3)} min  ${String(r.per_hour).padStart(5)}/hr  ${pad(r.title, 44)}${r.done_pct ? ` (${r.done_pct}% done)` : ''}`);
  }
  const t = p.plan_to_target;
  if (t) {
    console.log(`\n  Path to ${t.target}%: ${t.reached ? `${t.steps.length} items, about ${t.hours} h` : `not reachable; best is ${p.max_possible_if_all_done}%`}`);
    for (const [i, s] of t.steps.entries()) console.log(`  ${String(i + 1).padStart(2)}. ${pad(s.title, 46)} ${String(s.est_minutes).padStart(3)} min → ${s.grade_after}%`);
  }
  console.log('');
}

(async () => {
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: grade-path [course_id] [--target 80] [--json] [--demo]\nEnv: CANVAS_URL, CANVAS_TOKEN');
    return;
  }
  if (args.includes('--demo')) {
    const p = plan(require(path.join(__dirname, '..', 'examples', 'sample-course.json')), { target });
    return json ? console.log(JSON.stringify(p, null, 2)) : print(p);
  }
  const canvas = require('../lib/canvas');
  if (!courseId) {
    for (const c of await canvas.courses()) console.log(`${String(c.id).padEnd(10)} ${c.score == null ? '   -' : String(c.score).padStart(5) + '%'}  ${c.name}`);
    console.log('\nRun: grade-path <course_id> --target 80');
    return;
  }
  const p = plan(await canvas.groups(courseId), { target });
  json ? console.log(JSON.stringify(p, null, 2)) : print(p);
})().catch(e => { console.error(e.message); process.exit(1); });
