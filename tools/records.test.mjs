// Strong's records and stalls, on made-up sets.   node --test tools/records.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { beaten, lighter, sinceBetter, STALL, stallAdvice } from '../src/lib/records.ts'
const s = (...l) => l.map(([kg, reps]) => ({ kg, reps }))
test('a first session is a baseline, and doing the same again is not a record', () => {
  assert.equal(beaten('weight', [], s([60, 10])), null); assert.equal(beaten('weight', s([60, 10]), s([60, 10])), null); assert.equal(beaten('weight', s([60, 10]), s([50, 12])), null)
})
test('one good set is one record, named by the biggest thing it did', () => {
  const r = beaten('weight', s([60, 10]), s([62.5, 10])); assert.equal(r.kind, 'load'); assert.deepEqual(r.also, ['strength']); assert.equal(r.kg, 62.5)
  assert.equal(beaten('weight', s([60, 8], [50, 12]), s([60, 9])).kind, 'strength')
  assert.equal(beaten('weight', s([80, 5], [60, 10]), s([60, 11])).kind, 'reps')
})
test('more reps with less weight than a harder set already did is nothing new', () => { assert.equal(beaten('weight', s([80, 12], [60, 10]), s([60, 11])), null) })
test('assistance: less is better, and more reps with more help is not a record', () => {
  assert.equal(beaten('assisted', s([20, 8]), s([15, 6])).kind, 'help'); assert.equal(beaten('assisted', s([20, 8]), s([30, 14])), null); assert.equal(beaten('assisted', s([20, 8]), s([20, 9])).kind, 'reps')
})
test('bodyweight and holds', () => { assert.equal(beaten('bodyweight', s([null, 10]), s([null, 11])).kind, 'reps'); assert.equal(beaten('duration', s([null, 30]), s([null, 31])).kind, 'hold'); assert.equal(beaten('duration', s([null, 30]), s([null, 30])), null) })
test('an empty set neither beats nor is beaten', () => { assert.equal(beaten('assisted', s([20, 8]), s([0, 0])), null); assert.equal(beaten('weight', s([100, 0]), s([60, 5])), null) })
test('a lift that has stopped is said once it has, and a new best clears it', () => {
  const flat = Array.from({ length: STALL + 1 }, () => s([60, 8], [60, 8]))
  assert.equal(sinceBetter('weight', flat), STALL); assert.match(stallAdvice('weight', flat), /55 kg/); assert.equal(stallAdvice('weight', flat.slice(1)), null)
  assert.equal(stallAdvice('weight', [s([62.5, 8]), ...flat]), null); assert.equal(stallAdvice('weight', []), null)
})
test('the lighter load goes up in the steps this lift uses, and never for a lift with no load', () => {
  const flat = (kg) => Array.from({ length: STALL + 1 }, () => s([kg, 8]))
  assert.equal(lighter('weight', flat(60)), 55); assert.equal(lighter('weight', flat(60), 5), 55); assert.equal(lighter('weighted', flat(2.5)), null); assert.equal(lighter('bodyweight', flat(null)), null); assert.equal(lighter('assisted', flat(20)), null); assert.equal(lighter('weight', flat(60).slice(1)), null)
})
