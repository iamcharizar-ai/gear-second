// The cardio coach, on made-up weeks.   node --test tools/cardio.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { ACTIVITIES, activityOf, choicesFor } from '../src/cardio/activities.ts'
import { blockAt, blocksFor, daysApart, decide, nextStageLine, secondsOf, standing, weekMinutes } from '../src/cardio/coach.ts'
const D0 = Date.parse('2027-01-04T12:00:00Z'), day = (n) => new Date(D0 + n * 86400000).toISOString().slice(0, 10)
let id = 0
const done = (n, o = {}) => ({ id: `s${id++}`, activity: 'cycle', mode: 'easy', stage: 1, planned: 20, minutes: 20, startedAt: `${day(n)}T10:00:00Z`, finishedAt: `${day(n)}T10:20:00Z`, day: day(n), feel: 'right', ...o })
/** do whatever the coach says, on the days given */
const follow = (days, feel = () => 'right', legs = () => false) => { const all = [], log = []; for (const n of days) { const t = decide(all, day(n), legs(n)); log.push(t); all.push(done(n, { activity: t.activity, mode: t.mode, stage: t.stage, planned: t.minutes, minutes: t.minutes, feel: feel(n, t) })) } return { all, log } }
const four = Array.from({ length: 80 }, (_, i) => Math.floor(i / 4) * 7 + [0, 2, 4, 5][i % 4])

test('day one: twenty easy minutes on the cycle, and never intervals before a base', () => {
  const t = decide([], day(0)); assert.deepEqual([t.mode, t.activity, t.minutes, t.stage, t.rest], ['easy', 'cycle', 20, 1, false]); assert.equal(nextStageLine(t), '6 more good sessions to stage 2')
  const { log } = follow(four); assert.deepEqual(log.slice(0, 14).map((x) => x.mode), Array(14).fill('easy')); assert.deepEqual([log[5].minutes, log[6].minutes, log[13].minutes, log[14].minutes, log[14].stage, log[14].mode, log[15].minutes], [20, 30, 30, 30, 3, 'intervals', 35])
})
test('from stage three: one interval day a week, six days apart, three easy between, up to 4 × 4', () => {
  const { log, all } = follow(four), hard = all.filter((x) => x.mode === 'intervals')
  assert.ok(hard.length >= 14); hard.slice(1).forEach((x, i) => assert.ok(daysApart(hard[i].day, x.day) >= 6))
  assert.deepEqual([...new Set(log.map((x) => x.stage))], [1, 2, 3, 4, 5]); assert.equal(hard[3].stage, 3); assert.equal(hard[4].stage, 4); assert.equal(hard[8].stage, 5); assert.equal(nextStageLine(log.at(-1)), null)
  assert.equal(log.filter((x) => x.stage < 5).some((x) => x.activity === 'sprint'), false); assert.ok(log.some((x) => x.activity === 'sprint'))
})
test('leg day: easy, and the intervals wait; a second one on a day is easy', () => {
  const { all } = follow(four.slice(0, 16)); let n = 28; while (!(decide(all, day(n)).mode === 'intervals')) { all.push(done(n, { minutes: 35, planned: 35 })); n++ }
  const legs = decide(all, day(n), true); assert.deepEqual([legs.mode, legs.waits], ['easy', true])
  all.push(done(n, { minutes: 35, planned: 35 })); assert.equal(decide(all, day(n)).mode, 'easy'); assert.equal(decide(all, day(n + 1)).mode, 'intervals')
})
test('how it felt moves that kind of day a notch, within limits; too hard or cut short does not count toward the next stage', () => {
  const s = (feels) => standing(feels.map((f, i) => done(i, { feel: f })), day(feels.length))
  assert.deepEqual(s(['easy', 'easy', 'hard']).notch, { easy: 1, intervals: 0 }); assert.equal(s(Array(20).fill('hard')).notch.easy, -3); assert.equal(s(Array(20).fill('hard')).stage, 1); assert.equal(s(['right', 'hard', 'easy']).have, 2)
  assert.equal(standing([done(0, { minutes: 10 }), done(1, { minutes: 16 })], day(2)).have, 1)
  assert.equal(activityOf('cycle').settings('steady', 1)[0].value, '6'); assert.equal(activityOf('treadmill').settings('steady', -1)[1].value, '4.7 km/h')
})
test('a missed day skips nothing; more than two weeks takes a stage back, once, and a long time takes more', () => {
  const { all } = follow(four.slice(0, 60)), last = four[59], at = (n) => decide(all, day(last + n))
  assert.equal(at(3).stage, 5); assert.equal(at(14).stage, 5); assert.deepEqual([at(15).stage, at(15).back], [4, 1]); assert.equal(at(42).stage, 4); assert.equal(at(43).stage, 3); assert.equal(at(400).stage, 1)
  const back = [...all, done(last + 15, { stage: 4, minutes: 35, planned: 35 })]; assert.equal(decide(back, day(last + 16)).stage, 4, 'the break is paid once')
})
test('four in seven days is enough, and says so without shutting the door', () => {
  const w = [0, 1, 3, 5].map((n) => done(n)); assert.deepEqual([decide(w, day(6)).week, decide(w, day(6)).rest], [4, true]); assert.equal(decide(w, day(7)).rest, false); assert.equal(decide(w.slice(0, 2), day(1)).rest, true, 'done for today')
})
test('the order rows arrive in, a row twice, and one taken back', () => {
  const { all } = follow(four.slice(0, 30)), t = day(53); assert.deepEqual(decide([...all].reverse(), t), decide(all, t)); assert.deepEqual(standing([...all, ...all], t), standing(all, t)); assert.notDeepEqual(standing(all.slice(0, 5), day(12)), standing(all.slice(0, 6), day(12)))
})
test('the clock: stretches add up to the plan, and every moment is in exactly one', () => {
  for (let st = 1; st <= 5; st++) assert.equal(secondsOf(blocksFor('easy', st, 'cycle')), [20, 30, 35, 35, 35][st - 1] * 60)
  const b = blocksFor('intervals', 5, 'cycle'); assert.equal(secondsOf(b), 480 + 4 * 240 + 3 * 180 + 300); assert.equal(b.at(-2).phase, 'hard', 'the last effort goes straight into the cool-down')
  assert.deepEqual([blockAt(b, 0).i, blockAt(b, 479).left, blockAt(b, 480).block.phase, blockAt(b, secondsOf(b))], [0, 1, 'hard', null])
  const run = blocksFor('intervals', 5, 'sprint', 9); assert.equal(run.filter((x) => x.phase === 'hard').length, 8)
})
test('the list: every activity can be set up in every stretch it has; the unknown is shown, not lost', () => {
  assert.equal(new Set(ACTIVITIES.map((a) => a.id)).size, ACTIVITIES.length)
  for (const a of ACTIVITIES) for (const m of a.modes) for (const n of [-3, 0, 6]) for (const b of blocksFor(m, 5, a.id, n)) for (const s of a.settings(b.phase, n)) assert.ok(s.label && s.value && !/NaN|undefined/.test(s.value))
  assert.deepEqual(choicesFor('easy', 1).map((a) => a.id), ['cycle', 'treadmill', 'cross']); assert.equal(choicesFor('intervals', 3).some((a) => a.id === 'sprint'), false); assert.equal(activityOf('rowing').name, 'rowing')
})
test('minutes by calendar week, Monday first, the two kinds apart, over a new year', () => {
  const w = weekMinutes([done(0), done(6, { minutes: 30 }), done(7, { mode: 'intervals', minutes: 31 }), done(-1, { minutes: 9 })], day(8), 3); assert.deepEqual(w, [{ from: '2026-12-28', easy: 9, hard: 0 }, { from: '2027-01-04', easy: 50, hard: 0 }, { from: '2027-01-11', easy: 0, hard: 31 }])
})
