// The long view of training, on made-up months.   node --test tools/trend.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { bestSet, comeback, comebackText, liftStory, trainingStory } from '../src/lib/trend.ts'
const NOW = new Date(2026, 11, 22, 12), ago = (d) => new Date(2026, 11, 22 - d, 10).toISOString(), at = (d, ...sets) => ({ at: ago(d), sets: sets.map(([kg, reps]) => ({ kg, reps })) })
test('a break asks for less, by how long it was, and a short one for nothing', () => {
  const l = (d) => [at(d, [100, 5]), at(d + 7, [110, 5])]
  assert.equal(comeback('weight', l(20), NOW), null); assert.equal(comeback('weight', l(21), NOW).kg, 90); assert.equal(comeback('weight', l(50), NOW).kg, 80); assert.equal(comeback('weight', l(120), NOW).kg, 70)
  assert.match(comebackText(comeback('weight', l(50), NOW), 'weight'), /^7 weeks .* 80 kg/); assert.equal(comeback('weight', [], NOW), null)
  assert.equal(comeback('weight', [at(30, [2.5, 10])], NOW).kg, null, 'nothing lighter to offer'); assert.equal(comeback('weight', [at(30, [50, 10])], NOW, 5).kg, 45, 'in the steps this machine has')
  for (const t of ['bodyweight', 'duration', 'assisted']) { const c = comeback(t, [at(30, [t === 'assisted' ? 20 : null, 10])], NOW); assert.equal(c.kg, null); assert.ok(comebackText(c, t).includes('Start')) }
})
test('the best set is the strongest, the longest, or the one with least help; an empty set is none', () => {
  assert.deepEqual(bestSet('weight', at(0, [100, 5], [90, 12], [200, 0]).sets), { kg: 90, reps: 12 }); assert.deepEqual(bestSet('assisted', at(0, [20, 12], [10, 6]).sets), { kg: 10, reps: 6 })
  assert.deepEqual(bestSet('duration', at(0, [null, 30], [null, 45]).sets), { kg: null, reps: 45 }); assert.equal(bestSet('weight', []), null)
})
test('one lift over the months: then and now, best ever, and only the months it was done in', () => {
  const l = [at(3, [66, 1]), at(30, [64, 1]), at(70, [60, 1]), at(100, [58, 1]), at(200, [80, 1])], s = liftStory('weight', l, NOW)
  assert.equal(s.now.kg, 66); assert.equal(s.before.kg, 60); assert.equal(s.change, 10); assert.equal(s.best.set.kg, 80); assert.equal(s.sessions, 5); assert.equal(s.first, l[4].at)
  assert.deepEqual(s.months.map((m) => m.sessions), [1, 1, 1, 1, 1]); assert.equal(s.months[0].month, '2026-12'); assert.equal(liftStory('weight', l.slice(0, 1), NOW), null)
  const help = liftStory('assisted', [at(3, [10, 8]), at(70, [20, 8])], NOW); assert.equal(help.change, null, 'never "-50%" for doing better'); assert.equal(help.now.kg, 10)
  assert.equal(liftStory('weight', [at(3, [60, 5]), at(300, [50, 5])], NOW).change, null, 'nothing to set it against is said as nothing')
})
test('the whole: weeks counted by the calendar, what grew, what was left, and the changeover of a year', () => {
  const bench = { id: 'bench', type: 'weight', sessions: [at(2, [66, 1]), at(9, [65, 1]), at(63, [60, 1])] }, row = { id: 'row', type: 'weight', sessions: [50, 57, 64, 71].map((d) => at(d, [40, 5])) }, once = { id: 'once', type: 'weight', sessions: [at(80, [40, 5])] }
  const all = [...bench.sessions, ...row.sessions].map((s) => ({ at: s.at, sets: 1 })), t = trainingStory(all, [bench, row, once], NOW)
  assert.deepEqual(t.up, [{ id: 'bench', pct: 10 }]); assert.deepEqual(t.left, [{ id: 'row', days: 50 }]); assert.equal(t.weeks.now, 6); assert.equal(t.weeks.before, 0); assert.equal(t.run, 4)
  assert.equal(t.months.reduce((n, m) => n + m.workouts, 0), 7); assert.equal(trainingStory([], [], NOW), null)
  const jan = new Date(2027, 0, 4, 12), over = trainingStory([{ at: new Date(2027, 0, 3, 23).toISOString(), sets: 3 }, { at: new Date(2026, 11, 28, 1).toISOString(), sets: 3 }], [], jan)
  assert.equal(over.weeks.now, 1, 'Monday the 28th and Sunday the 3rd are one week'); assert.equal(over.months.length, 2)
})
