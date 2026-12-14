'use strict';
// Pure grade math. Takes Canvas assignment groups (with assignments + submission) and returns
// where your grade ends up, every unfinished item ranked by grade points per hour, and the
// shortest list of items that reaches a target. No network, so it is easy to test.

// Rough minutes for a fresh item, guessed from its title. Override with opts.minutes(title).
const defaultMinutes = n =>
  /participation|reading/i.test(n) ? 30 : /challenge/i.test(n) ? 45 : /final/i.test(n) ? 90
    : /quiz|exam/i.test(n) ? 25 : /discussion/i.test(n) ? 60 : 45;

const round = x => +x.toFixed(1);

function plan(groups, { target, minutes = defaultMinutes } = {}) {
  const weighted = groups.some(g => g.group_weight > 0);
  const categories = [], todo = [], pending = [];
  let termEnd = 0, weightSum = 0;

  for (const g of groups) {
    const list = (g.assignments || []).filter(a => a.points_possible > 0 && !a.omit_from_final_grade);
    const total = list.reduce((s, a) => s + a.points_possible, 0);
    if (!total || (weighted && !g.group_weight)) continue;
    const w = weighted ? g.group_weight : total;
    const earned = list.reduce((s, a) => s + ((a.submission && a.submission.score) || 0), 0);
    termEnd += w * earned / total;
    weightSum += w;
    categories.push({ category: g.name, weight: w, earned, possible: total });

    for (const a of list) {
      const s = a.submission || {};
      const score = s.score || 0;
      if (score >= a.points_possible) continue;
      // External tools (zyBooks, Pearson, McGraw Hill...) keep syncing a score, so a partial one is still open work.
      const redoable = (a.submission_types || []).includes('external_tool');
      // Canvas can show 0 on turned-in work the teacher has not graded yet.
      const ungraded = s.submitted_at && (s.score == null || s.workflow_state === 'submitted' || s.workflow_state === 'pending_review');
      if (ungraded && !redoable) { pending.push({ title: a.name.trim(), points: a.points_possible, w, total }); continue; }
      if ((s.submitted_at || score > 0) && !redoable) continue;
      todo.push({ id: a.id, title: a.name.trim(), due: a.due_at || null, locks: a.lock_at || null, points: a.points_possible - score,
        done_pct: Math.round(100 * score / a.points_possible), category: g.name, w, total, url: a.html_url || null });
    }
  }
  if (!weightSum) return { term_end_if_nothing_more: null, categories, pending: [], ranked: [] };

  const gainOf = t => 100 * t.w * t.points / t.total / weightSum;
  const ranked = todo.map(t => {
    const gain = gainOf(t);
    // A half-finished item only costs the half that is left.
    const m = Math.max(10, Math.round(minutes(t.title) * (1 - t.done_pct / 100)));
    return { id: t.id, title: t.title, category: t.category, done_pct: t.done_pct, grade_points: round(gain),
      est_minutes: m, per_hour: round(gain * 60 / m), due: t.due, locks: t.locks, url: t.url };
  }).sort((a, b) => b.per_hour - a.per_hour);

  const now = 100 * termEnd / weightSum;
  const pendingGain = pending.reduce((s, p) => s + gainOf(p), 0);
  const out = {
    term_end_if_nothing_more: round(now),
    pending_if_graded_full: round(now + pendingGain),
    max_possible_if_all_done: round(now + pendingGain + ranked.reduce((s, r) => s + r.grade_points, 0)),
    categories,
    pending: pending.map(p => p.title),
    ranked,
  };

  if (target != null) {
    // Greedy by points per hour. Each item is small next to the gap, so greedy is close to optimal here.
    let g = now + pendingGain, mins = 0;
    const steps = [];
    for (const r of ranked) {
      if (g >= target) break;
      g += r.grade_points; mins += r.est_minutes;
      steps.push({ title: r.title, est_minutes: r.est_minutes, grade_after: round(g) });
    }
    out.plan_to_target = { target, reached: g >= target, hours: round(mins / 60), steps };
  }
  return out;
}

module.exports = { plan, defaultMinutes };
