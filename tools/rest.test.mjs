// The rest between sets: how long, what is next, and when it grows.   node --test tools/rest.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { restAfter, restFor, nextSet } from '../src/lib/rest.ts'
import { LIBRARY } from '../src/data/exercises.ts'
import { SEED_ROUTINES } from '../src/data/templates.ts'
const def = (id) => LIBRARY.find((e) => e.id === id), ex = (uid, id, sets, superset = null) => ({ uid, exerciseId: id, superset, note: '', repMin: null, repMax: null, sets: sets.map(([kg, reps, done = true]) => ({ kg: String(kg), reps: String(reps), done })) }), T = (n) => Array.from({ length: n }, () => ['', '', false])
test('every exercise of the week gets the rest it should', () => {
  const sec = (id) => restFor(def(id))
  for (const id of ['leg-press', 'romanian-deadlift', 'back-squat', 'hip-thrust', 'walking-lunge', 'deadlift']) assert.equal(sec(id), 240, id)
  for (const id of ['incline-db-press', 'incline-machine-press', 'pull-up', 'neutral-grip-pulldown', 'lat-pulldown', 'chest-supported-row', 'seated-cable-row', 'dip', 'overhead-press', 'close-grip-bench']) assert.equal(sec(id), 180, id)
  for (const id of ['low-to-high-cable-fly', 'pec-deck', 'lateral-raise', 'cable-crunch', 'reverse-pec-deck', 'incline-db-curl', 'leg-extension', 'seated-leg-curl', 'adductor-machine', 'standing-calf-raise', 'triceps-pushdown', 'overhead-cable-extension', 'straight-arm-pulldown', 'hanging-leg-raise', 'upright-row', 'plank']) assert.equal(sec(id), 120, id)
  assert.equal(restFor({ id: 'custom-1', name: 'Pendulum Squat' }), 240); assert.ok(SEED_ROUTINES.every((r) => r.items.every((i) => restFor(def(i.exerciseId)) >= 120)))
})
test('three fewer reps at the same load rests a minute longer, up to five; a lighter set does not', () => {
  const r = (id, a, b) => restAfter([ex('a', id, [a, b, ...T(1)])], 'a', 1, def)
  assert.deepEqual(r('incline-db-press', [30, 10], [30, 7]), { sec: 240, more: true }); assert.deepEqual(r('incline-db-press', [30, 10], [30, 8]), { sec: 180, more: false }); assert.deepEqual(r('incline-db-press', [30, 10], [25, 7]), { sec: 180, more: false }); assert.equal(r('leg-press', [100, 12], [100, 8]).sec, 300)
  assert.equal(restAfter([ex('a', 'pull-up', [['', 10], ['', 7], ...T(1)])], 'a', 1, def).sec, 240, 'bodyweight too')
})
test('a superset goes round, two minutes a move, and its last set rests for what comes after', () => {
  const l = [ex('a', 'pec-deck', [[40, 12], ...T(1)], 's'), ex('b', 'lateral-raise', T(2), 's'), ex('c', 'leg-press', T(1))]
  assert.equal(nextSet(l, 'a').ex.uid, 'b'); assert.equal(restAfter(l, 'a', 0, def).sec, 120); l[1].sets[0].done = true; assert.deepEqual([nextSet(l, 'b').ex.uid, nextSet(l, 'b').set], ['a', 1]); l[0].sets[1].done = l[1].sets[1].done = true; assert.equal(nextSet(l, 'b').ex.uid, 'c')
})
test('a skipped set is still offered, and after the last one there is nothing to rest for', () => {
  const l = [ex('a', 'pull-up', T(1)), ex('b', 'pec-deck', [[40, 12]])]; assert.equal(nextSet(l, 'b').ex.uid, 'a'); l[0].sets[0].done = true; assert.equal(nextSet(l, 'b'), null); assert.equal(restAfter(l, 'b', 0, def), null)
})
