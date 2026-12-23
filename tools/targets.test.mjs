// Easier days, and where the lifts and the cardio are going, on made-up months.   node --test tools/targets.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { easier, lightPlan, normal } from '../src/lib/easier.ts'
import { STAND_FOR, foldTape, liftRoute, pickLifts, setAfter, tapeOf } from '../src/lib/targets.ts'
import { often, stageBy, windRoutes } from '../src/cardio/route.ts'
import { LIBRARY } from '../src/data/exercises.ts'
import { SEED_ROUTINES } from '../src/data/templates.ts'
import { aimOf, plusDays } from '../src/arbor-core/horizon.ts'
const D = '2027-02-14', back = (n) => plusDays(D, -n), by = new Map(LIBRARY.map((e) => [e.id, e])), big = (id) => by.get(id).secondary.length > 0, AIM = aimOf({}, 'strong')
const s = (ago, ...sets) => ({ at: `${back(ago)}T12:00:00Z`, day: back(ago), sets: sets.map(([kg, reps]) => ({ kg, reps })) })
const press = (...sessions) => ({ id: 'incline-db-press', name: 'Incline Dumbbell Press', type: 'weight', repMin: 6, repMax: 10, step: 2.5, sessions })

test('a short day is about ten sets, the big ones first, in their own order; a light one drops a set of each; the routine is not touched', () => {
  for (const r of SEED_ROUTINES) {
    const was = JSON.stringify(r), a = easier(r.items, 'short', big), b = easier(r.items, 'light', big), n = (l) => l.reduce((k, x) => k + x.sets, 0)
    assert.ok(n(a) <= 10 && n(a) >= 8, `${r.id} ${n(a)}`); assert.deepEqual(a.map((x) => x.uid), r.items.filter((x) => a.some((y) => y.uid === x.uid)).map((x) => x.uid)); for (const x of r.items.filter((y) => big(y.exerciseId)).slice(0, 2)) assert.ok(a.some((y) => y.uid === x.uid), `${r.id} keeps ${x.exerciseId}`)
    for (const x of a) if (x.superset) assert.equal(a.filter((y) => y.superset === x.superset).length, 2); assert.equal(b.length, r.items.length); assert.ok(n(b) < n(r.items)); assert.equal(JSON.stringify(r), was)
  }
})
test('a light day asks a tenth less, in the steps the machine has, and is not what the next load is judged by', () => {
  const p = (kg, step = 2.5, as = 'weight') => lightPlan({ targets: [{ kg, reps: '8' }], hint: null, up: true }, step, as); assert.deepEqual(p('50').targets, [{ kg: '45', reps: '8' }]); assert.equal(p('22.5').targets[0].kg, '20'); assert.equal(p('', 2.5).targets[0].kg, ''); assert.equal(p('30', 5, 'assisted').targets[0].kg, '35', 'more help, not less');
  // no load, or one too small to take a tenth off: fewer reps instead, never less load than there is
  for (const [kg, step, as] of [['', 2.5, 'bodyweight'], ['5', 2.5], ['2.5', 2.5], ['10', 2.5], ['20', 5, 'assisted']]) assert.deepEqual(p(kg, step, as).targets, [{ kg, reps: '5' }], `${kg} ${as}`); assert.equal(p('', 0, 'duration').targets[0].reps, '6'); assert.equal(p('50').up, false)
  assert.deepEqual(normal([{ id: 'a', effort: 'light' }, { id: 'b', effort: 'short' }, { id: 'c' }]).map((w) => w.id), ['b', 'c'])
})
test('growth is told as a set that can be done: loads there are, reps in the range, never less than now', () => {
  assert.deepEqual(setAfter(press(), { kg: 22.5, reps: 8 }, 0), { kg: 22.5, reps: 8 })
  for (const by of [0.02, 0.05, 0.1, 0.2]) for (const kg of [10, 22.5, 60]) for (const reps of [6, 8, 10]) { const x = setAfter(press(), { kg, reps }, by); assert.ok(x.kg % 2.5 === 0 && x.reps >= 6 && x.reps <= 10 && x.kg * (1 + x.reps / 30) >= kg * (1 + reps / 30) - 1e-9 && x.kg * (1 + x.reps / 30) <= kg * (1 + reps / 30) * (1 + by) + 1e-6, `${by} ${kg}x${reps} -> ${x.kg}x${x.reps}`) }
  assert.ok(setAfter({ ...press(), step: 5 }, { kg: 10, reps: 20 }, 0.05).reps >= 20, 'never a smaller set'); assert.ok(setAfter(press(), { kg: 0, reps: 12 }, 0.05).reps >= 12, 'no load is no NaN')
  assert.deepEqual(setAfter({ type: 'bodyweight', repMin: 6, repMax: 12, step: 2.5 }, { kg: null, reps: 8 }, 0.09), { kg: null, reps: 11 }); assert.ok(setAfter({ type: 'assisted', repMin: 6, repMax: 10, step: 5 }, { kg: 30, reps: 8 }, 0.09).kg < 30)
})
test('a lift: January is the baseline, the estimate slows down, a stretch is never less, a break and a standstill are said', () => {
  const r = liftRoute(press(s(3, [25, 6]), s(10, [22.5, 10]), s(20, [22.5, 9]), s(38, [22.5, 8])), D, AIM); assert.equal(r.base, '22.5 kg × 9'); assert.equal(r.now, '25 kg × 6'); const kg = (t) => { const [, a, b] = /([\d.]+) kg × (\d+)/.exec(t); return a * (1 + b / 30) }
  assert.ok(kg(r.expected) > 30 - 1e-9 && kg(r.stretch) >= kg(r.expected)); const ahead = r.marks.filter((m) => m.day > D); assert.equal(ahead.length, 4); ahead.slice(1).forEach((m, i) => assert.ok(kg(m.text) >= kg(ahead[i].text)))
  assert.match(liftRoute(press(s(17, [25, 6])), D, AIM).note, /17 days|2 weeks/); assert.match(liftRoute(press(...[3, 10, 17, 24, 31, 38].map((d) => s(d, [25, 6]))), D, AIM).note, /Nothing beaten in 4/); assert.equal(liftRoute(press(), D, AIM).now, null)
  const own = liftRoute(press(s(3, [30, 8]), s(10, [29, 8]), s(30, [27, 8]), s(50, [25, 8]), s(60, [24, 8])), D, AIM), slow = liftRoute(press(s(3, [30, 8]), s(10, [30, 8]), s(30, [30, 8]), s(50, [30, 8]), s(60, [30, 8])), D, AIM); assert.ok(kg(own.expected) > kg(slow.expected), 'your own rate counts')
})
test('a press, a pull, a row and the legs, out of the split; the most done; a choice stands', () => {
  const split = [...new Set(SEED_ROUTINES.flatMap((r) => r.items.map((i) => i.exerciseId)))].map((id) => by.get(id)); assert.deepEqual(pickLifts(split, () => 0, []), ['incline-db-press', 'pull-up', 'chest-supported-row', 'leg-press']); assert.equal(pickLifts(split, (id) => (id === 'lat-pulldown' ? 9 : 1), [])[1], 'lat-pulldown')
  assert.equal(pickLifts(split, () => 0, ['', 'neutral-grip-pulldown'])[1], 'neutral-grip-pulldown'); assert.equal(pickLifts(split, () => 0, ['gone'])[0], 'incline-db-press'); assert.equal(pickLifts([], () => 0, []).filter(Boolean).length, 0); assert.equal(STAND_FOR.length, 4)
})
test('the body is its own list: the latest of a day stands, a day can be taken back, nonsense is nothing', () => {
  const row = (part, cm, t, x = {}) => ({ type: 'body_tape', day: D, at: t, payload: { part, cm, ...x } }), l = [row('waist', 80, '1'), row('waist', 79.5, '2'), row('arm', 33, '1'), row('arm', undefined, '3', { gone: true }), row('nose', 5, '1'), row('chest', -4, '1')]
  for (const o of [l, [...l].reverse()]) { const t = foldTape({}, o); assert.deepEqual(tapeOf(t, 'waist'), [{ day: D, cm: 79.5 }]); assert.deepEqual([tapeOf(t, 'arm'), tapeOf(t, 'chest'), t.nose], [[], [], undefined]) }
})
const c = (ago, o = {}) => ({ id: `c${ago}`, activity: 'cycle', mode: 'easy', stage: 1, planned: 20, minutes: 20, startedAt: `${back(ago)}T12:00:00Z`, finishedAt: `${back(ago)}T12:20:00Z`, day: back(ago), feel: 'right', ...o })
test('Second Wind: the plan itself run forward, by how often it has really been; the check by the tape of the machine', () => {
  assert.equal(stageBy([], D, plusDays(D, 7), 3), 1); assert.ok(stageBy([], D, '2027-05-31', 4) > stageBy([], D, '2027-05-31', 1)); assert.ok(Math.abs(often([24, 20, 16, 12, 8, 4, 1].map((n) => c(n)), D) - 7 / (25 / 7)) < 0.01); assert.equal(often([c(2)], D), 3)
  const cut = [24, 20, 16, 12, 8, 4, 1].map((n) => c(n, { minutes: 6 })); assert.ok(often(cut, D) < 0.7)
  const none = windRoutes([], D, aimOf({}, 'wind')); assert.equal(none.stage.now, null); assert.match(none.check.expected, /first check/); assert.match(none.stage.expected, /^Stage [2-5]/)
  const d = { level: 5, seat: 9 }, r = windRoutes([c(30, { check: true, dials: d, km: 7 }), c(20), c(10), c(3, { check: true, dials: d, km: 7.2 })], D, aimOf({}, 'wind')); assert.equal(r.check.base, '7.0 km'); assert.equal(r.check.now, '7.2 km'); assert.ok(parseFloat(r.check.expected) > 7.2 && parseFloat(r.check.stretch) > parseFloat(r.check.expected)); assert.match(r.check.standard, /20 minutes on the cycle at level 5,/)
  assert.equal(windRoutes([c(30, { check: true, dials: d, km: 7 }), c(3, { check: true, dials: { level: 8 }, km: 9 })], D, aimOf({}, 'wind')).check.base, '9.0 km', 'another setting is another measure')
})
