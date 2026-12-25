// The cardio coach, on made-up weeks.   node --test tools/cardio.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { ACTIVITIES, activityOf, choicesFor } from '../src/cardio/activities.ts'
import { blockAt, blocksFor, checkDue, comparable, credit, daysApart, decide, dialsFor, elsewhere, nextStageLine, secondsOf, settingsFor, standing, weekMinutes } from '../src/cardio/coach.ts'
const D0 = Date.parse('2027-01-04T12:00:00Z'), day = (n) => new Date(D0 + n * 86400000).toISOString().slice(0, 10)
let id = 0
const done = (n, o = {}) => ({ id: `s${id++}`, activity: 'cycle', mode: 'easy', stage: 1, planned: 20, minutes: 20, startedAt: `${day(n)}T10:00:00Z`, finishedAt: `${day(n)}T10:20:00Z`, day: day(n), feel: 'right', ...o })
/** do whatever the coach says, on the days given */
const follow = (days, feel = () => 'right', legs = () => false) => { const all = [], log = []; for (const n of days) { const t = decide(all, day(n), legs(n)); log.push(t); all.push(done(n, { activity: t.activity, mode: t.mode, stage: t.stage, planned: t.minutes, minutes: t.minutes, feel: feel(n, t), ...(t.check ? { check: true, dials: t.check.dials } : {}) })) } return { all, log } }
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
  assert.deepEqual(choicesFor('easy', 1).map((a) => a.id), ['cycle', 'treadmill', 'cross', 'stairs', 'rope', 'room']); assert.deepEqual(choicesFor('easy', 1, true).map((a) => a.id), ['stairs', 'rope', 'room']); assert.equal(choicesFor('intervals', 3).some((a) => a.id === 'sprint'), false); assert.equal(activityOf('rowing').name, 'rowing')
})
test('minutes by calendar week, Monday first, the two kinds apart, over a new year', () => {
  const w = weekMinutes([done(0), done(6, { minutes: 30 }), done(7, { mode: 'intervals', minutes: 31 }), done(-1, { minutes: 9 })], day(8), 3); assert.deepEqual(w, [{ from: '2026-12-28', easy: 9, hard: 0 }, { from: '2027-01-04', easy: 50, hard: 0 }, { from: '2027-01-11', easy: 0, hard: 31 }])
})

test('stopped after six minutes: kept, a little of the week, and neither the day, the week nor the stage is taken for done', () => {
  const six = (n) => done(n, { minutes: 6 }), t = decide([six(0)], day(0)); assert.deepEqual([t.doneToday, t.cut, t.rest, t.week, t.have, t.minutes], [null, 6, false, 0.3, 0, 20])
  const w = [0, 1, 3, 5].map(six); assert.equal(decide(w, day(6)).rest, false); assert.equal(decide(w, day(6)).week, 1.2); assert.equal(decide([...w, done(6)], day(6)).rest, true, 'done for today')
  // two halves on one day are that day's session, and a break is still a break from the last thing done
  assert.ok(decide([done(0, { minutes: 9 }), done(0, { minutes: 9, startedAt: `${day(0)}T18:00:00Z` })], day(0)).doneToday); assert.equal(decide([done(0), six(10)], day(20)).back, 0)
  // an interval day given up in the warm-up is still to come
  const { all } = follow(four.slice(0, 14)), n = four[14]; assert.equal(decide(all, day(n)).mode, 'intervals'); assert.equal(decide([...all, done(n, { mode: 'intervals', stage: 3, planned: 30, minutes: 7 })], day(n + 1)).mode, 'intervals')
})
test('the short version closes the day, is part of a week, and leaves the stage where it is', () => {
  const s = done(0, { stage: 2, planned: 12, minutes: 12, short: true }), t = decide([s], day(0)); assert.ok(t.doneToday); assert.equal(credit({ ...s }), 0.4); assert.equal(standing([s], day(0)).have, 0)
  assert.equal(secondsOf(blocksFor('intervals', 5, 'cycle', 0, 'short')), 720); assert.equal(blocksFor('intervals', 5, 'cycle', 0, 'short').some((b) => b.phase === 'hard'), false)
})
test('a machine is set as it was left, a step on for how that felt; the seat stays', () => {
  const a = activityOf('cycle'), at = (n, dials, o = {}) => done(n, { dials, ...o }); assert.deepEqual(dialsFor([], a, 'easy', 0, day(0)), { level: 5 })
  assert.deepEqual(dialsFor([at(0, { level: 7, seat: 12 })], a, 'easy', 0, day(1)), { level: 7, seat: 12 }); assert.equal(dialsFor([at(0, { level: 7 }, { feel: 'easy' })], a, 'easy', 1, day(1)).level, 8); assert.equal(dialsFor([at(0, { level: 7 }, { feel: 'hard' })], a, 'easy', -1, day(1)).level, 6)
  assert.equal(dialsFor([at(0, { level: 7 })], a, 'easy', 0, day(20)).level, 6, 'a break'); assert.deepEqual(dialsFor([at(0, { level: 7, seat: 12 })], a, 'intervals', 0, day(1)), { level: 8, seat: 12 }); assert.deepEqual(dialsFor([at(0, { level: 7 })], activityOf('cross'), 'easy', 0, day(1)), { level: 5 }, 'another machine is another machine')
  assert.deepEqual(settingsFor(a, 'steady', 0, { level: 9 })[0], { label: 'Level', value: '9' }); assert.equal(settingsFor(a, 'warm', 0, { level: 9 })[0].value, '3'); assert.equal(settingsFor(activityOf('treadmill'), 'steady', 0, { speed: 5.2 })[1].value, '5.2 km/h')
})
test('the check: once the machine is known, once a month, at the first one\'s setting, and only like is set against like', () => {
  const three = [0, 1, 3].map((n) => done(n, { dials: { level: 6, seat: 9 } })); assert.equal(checkDue(three.slice(0, 2), day(4), 0), null)
  const c = checkDue(three, day(5), 0); assert.deepEqual([c.activity, c.dials.level, c.first], ['cycle', 6, null]); assert.equal(decide(three, day(5)).minutes, 20)
  const one = [...three, done(5, { check: true, dials: { level: 6, seat: 9 }, km: 7, feel: 'easy' })]; assert.equal(standing(one, day(6)).notch.easy, 0, 'a fixed setting is not a verdict'); assert.equal(checkDue(one, day(20), 0), null)
  const feb = checkDue([...one, done(20, { dials: { level: 8 } }), done(26, { dials: { level: 9 } })], day(32), 3); assert.equal(feb.dials.level, 6); assert.equal(feb.first.km, 7)
  assert.equal(comparable([...one, done(32, { check: true, dials: { level: 6, seat: 10 }, km: 7.3 })]).length, 2); assert.equal(comparable([...one, done(32, { check: true, dials: { level: 8 }, km: 7.3 })]).length, 1)
})
test('cardio the band has and Strong does not is part of the week, once; what both have is one session', () => {
  const at = (n) => done(n, { startedAt: `${day(n)}T12:00:00`, finishedAt: `${day(n)}T12:20:00` }); assert.deepEqual(elsewhere([at(0)], { [day(0)]: { min: 22 }, [day(1)]: { min: 30 }, [day(2)]: { min: 4 } }), { [day(1)]: 30 })
  const t = decide([at(0)], day(2), false, { [day(0)]: { min: 22 }, [day(1)]: { min: 30 } }); assert.deepEqual([t.week, t.other.week, t.have, t.rest], [2, 30, 1, false]); assert.equal(decide([], day(1), false, { [day(1)]: { min: 30 } }).rest, true, 'a run outside was today\'s')
  // begun after midnight, filed under the evening before, and the band has it on the next date
  assert.deepEqual(elsewhere([done(0, { startedAt: `${day(1)}T00:30:00` })], { [day(1)]: { min: 21 } }), {})
})
test('the check leaves the seat where it is now', () => {
  const l = [0, 2, 4].map((n) => done(n, { dials: { level: 5, seat: 9 } })), a = done(6, { check: true, dials: { level: 5, seat: 9 }, km: 7 }), b = done(20, { dials: { level: 5, seat: 12 } }), c = checkDue([...l, a, b], day(40), 0); assert.equal(c.dials.level, 5); assert.equal(c.dials.seat, undefined)
})
test('two halves of a session are the day', () => { assert.equal(decide([done(0, { minutes: 10 })], day(0)).doneToday, null); assert.ok(decide([done(0, { minutes: 10 }), done(0, { minutes: 10, startedAt: `${day(0)}T18:00:00Z` })], day(0)).doneToday) })
test('with no gym it is rope, room and stairs, no machine check, and on a leg day the room', () => {
  const all = []; for (let n = 0; n < 24; n++) { const t = decide(all, day(n * 2), false, {}, true); assert.ok(['rope', 'room', 'stairs'].includes(t.activity), t.activity); assert.equal(t.check, null); all.push(done(n * 2, { activity: t.activity, mode: t.mode, stage: t.stage, planned: t.minutes, minutes: t.minutes })) }
  assert.ok(new Set(all.map((x) => x.activity)).size === 3); assert.equal(decide([], day(0), true, {}, true).activity, 'room'); assert.equal(decide([], day(0), false, {}, true).activity, 'rope'); assert.equal(activityOf('rope').kind, 'skip')
})
