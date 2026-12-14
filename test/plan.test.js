'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { plan } = require('../dist/plan');
const sample = require('../examples/sample-course.json');

const item = (id, points, submission, ext) => ({
  id, name: `Item ${id}`, points_possible: points, submission,
  submission_types: ext ? ['external_tool'] : ['online_upload'],
});

test('weighted grade counts missing work as zero', () => {
  const p = plan([
    { name: 'A', group_weight: 50, assignments: [item(1, 10, { score: 10 }), item(2, 10, {})] },
    { name: 'B', group_weight: 50, assignments: [item(3, 10, { score: 10 })] },
  ]);
  assert.equal(p.term_end_if_nothing_more, 75);
  assert.equal(p.ranked.length, 1);
  assert.equal(p.ranked[0].grade_points, 25);
});

test('zero-weight groups are ignored', () => {
  const p = plan([
    { name: 'Real', group_weight: 100, assignments: [item(1, 10, { score: 5 }, true)] },
    { name: 'Bonus', group_weight: 0, assignments: [item(2, 10, {})] },
  ]);
  assert.equal(p.term_end_if_nothing_more, 50);
  assert.deepEqual(p.ranked.map(r => r.id), [1]);
});

test('unweighted courses fall back to raw points', () => {
  const p = plan([
    { name: 'A', group_weight: 0, assignments: [item(1, 30, { score: 30 })] },
    { name: 'B', group_weight: 0, assignments: [item(2, 10, {})] },
  ]);
  assert.equal(p.term_end_if_nothing_more, 75);
});

test('partly scored external-tool work stays open and costs only what is left', () => {
  const p = plan([{ name: 'A', group_weight: 100, assignments: [item(1, 100, { score: 50, submitted_at: 'x' }, true)] }]);
  assert.equal(p.ranked[0].done_pct, 50);
  assert.equal(p.ranked[0].grade_points, 50);
  assert.ok(p.ranked[0].est_minutes < 45);
});

test('turned-in but ungraded work is pending, not to-do', () => {
  const p = plan([{ name: 'A', group_weight: 100, assignments: [item(1, 10, { score: null, submitted_at: 'x', workflow_state: 'submitted' })] }]);
  assert.deepEqual(p.pending, ['Item 1']);
  assert.equal(p.ranked.length, 0);
  assert.equal(p.pending_if_graded_full, 100);
});

test('items are ranked by grade points per hour', () => {
  const p = plan(sample);
  for (let i = 1; i < p.ranked.length; i++) assert.ok(p.ranked[i - 1].per_hour >= p.ranked[i].per_hour);
});

test('plan to target stops as soon as the target is reached', () => {
  const p = plan(sample, { target: 80 });
  const t = p.plan_to_target;
  assert.equal(t.reached, true);
  assert.ok(t.steps.at(-1).grade_after >= 80);
  if (t.steps.length > 1) assert.ok(t.steps.at(-2).grade_after < 80);
});

test('unreachable target says so', () => {
  const p = plan(sample, { target: 101 });
  assert.equal(p.plan_to_target.reached, false);
  assert.equal(p.plan_to_target.steps.length, p.ranked.length);
});
