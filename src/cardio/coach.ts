// What today's cardio is. Pure: the sessions done so far in, one decision out. Nothing about the plan is stored, so two devices with the
// same sessions always agree, and a deleted session takes its effect with it.
//
// The plan: mostly easy, one day of intervals a week once there is a base. The order is a queue, so a missed day skips nothing.
//   stage 1   20 min easy                                  6 sessions that felt fine, then
//   stage 2   30 min easy                                  8 more, then
//   stage 3   35 min easy, and 4 × 2 min hard              4 interval days that felt fine, then
//   stage 4   the same with 4 × 3 min                      4 more, then
//   stage 5   4 × 4 min, which stays
// "Too easy" and "too hard" move the machine a notch, for that kind of day only. More than two weeks away: back one stage, and one more
// for every four weeks after that.
//
// What a session is worth is the share of a normal one that was done. Stopped after six minutes, it is kept and it is a little of a week, but it
// does not close the day, use up one of the week's four, or move the stage.
import { activityOf, type Activity, type Mode, type Phase, type Setting } from './activities.ts'

export type Feel = 'easy' | 'right' | 'hard'
export interface CardioSession {
  id: string
  activity: string
  mode: Mode
  stage: number
  /** minutes planned, and minutes done with the pauses left out */
  planned: number
  minutes: number
  startedAt: string
  finishedAt: string
  /** the day it is filed under */
  day: string
  feel: Feel
  /** the short version, chosen on purpose */
  short?: true
  /** the monthly check: the same machine, setting and minutes each time */
  check?: true
  /** what the machine was really set to */
  dials?: Dials
  /** what its display said at the end of a check */
  km?: number
}
export type Dials = Record<string, number>
export interface Block { phase: Phase; sec: number }

export const EASY_MIN = [20, 30, 35, 35, 35]
const HARD_SEC = [0, 0, 120, 180, 240]
const HARD_REPS = 4, REST_SEC = 180, WARM_SEC = 480, COOL_SEC = 300
/** what each stage asks before the next: so many easy sessions, or so many interval days */
export const TO_NEXT: ({ of: Mode; n: number } | null)[] = [{ of: 'easy', n: 6 }, { of: 'easy', n: 8 }, { of: 'intervals', n: 4 }, { of: 'intervals', n: 4 }, null]
export const STAGES = EASY_MIN.length
/** sessions in seven days that are enough; after that the card says to rest */
export const WEEK = 4
/** days between two interval days, and easy sessions between them */
const HARD_GAP = 6, EASY_BETWEEN = 3
const BREAK = 14, BREAK_MORE = 28
/** a session cut shorter than this part of its plan is kept, but does not move the plan on */
const ENOUGH = 0.8, HALF = 0.5
const NOTCH: [number, number] = [-3, 6]
/** the short version: a day without much time is still a day */
export const SHORT_MIN = 12
/** the check is always this long, whatever the stage, so that two of them compare */
export const CHECK_MIN = 20
/** sessions before the first check, so the machine is no longer new, and days between two */
const CHECK_AFTER = 3, CHECK_GAP = 24
/** the machines take turns, and the first sessions stay on one so it can be learnt */
const EASY_TURN = ['cycle', 'cycle', 'treadmill', 'cycle', 'treadmill', 'cross']
const HARD_TURN: Record<number, string[]> = { 3: ['cycle'], 4: ['cycle', 'cross'], 5: ['cycle', 'cross', 'cycle', 'sprint'] }
/** with no gym: the rope does most of the work for the minutes, the room and the stairs give the calves a day off */
const HOME_EASY = ['rope', 'room', 'rope', 'stairs'], HOME_HARD = ['rope', 'stairs']

export const daysApart = (a: string, b: string): number => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86_400_000)
const inOrder = (all: readonly CardioSession[]) => [...new Map(all.map((s) => [s.id, s])).values()].sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : a.id < b.id ? -1 : 1))
const stagesLost = (away: number): number => (away <= BREAK ? 0 : 1 + Math.floor((away - BREAK - 1) / BREAK_MORE))

/** The minutes a normal session of this kind has. */
const normal = (x: CardioSession): number => (x.short ? EASY_MIN[Math.max(0, Math.min(STAGES, x.stage) - 1)] : x.planned)
/** Did it do what it set out to do. */
export const enough = (x: CardioSession): boolean => x.minutes >= x.planned * ENOUGH
/** How much of a normal session it was, 0 to 1. */
export const credit = (x: CardioSession): number => { const p = normal(x) > 0 ? x.minutes / normal(x) : 0; return p >= ENOUGH ? 1 : Math.max(0, p) }

export interface Standing {
  /** 1 to 5 */
  stage: number
  /** sessions done toward the next stage */
  have: number
  /** notches up or down for each kind of day */
  notch: Record<Mode, number>
  easySince: number
  lastHard: string | null
  counts: Record<Mode, number>
  last: CardioSession | null
  /** stages just lost to a break */
  back: number
}
/** Where the sessions so far have led, as it stands on `today`. */
export function standing(all: readonly CardioSession[], today: string): Standing {
  const s: Standing = { stage: 1, have: 0, notch: { easy: 0, intervals: 0 }, easySince: 0, lastHard: null, counts: { easy: 0, intervals: 0 }, last: null, back: 0 }
  const rested = (day: string) => {
    const lost = s.last ? Math.min(s.stage - 1, stagesLost(daysApart(s.last.day, day))) : 0
    if (lost > 0) { s.stage -= lost; s.have = 0 }
    return lost
  }
  for (const x of inOrder(all)) {
    if (x.day > today) continue
    rested(x.day)
    const mode: Mode = x.mode === 'intervals' ? 'intervals' : 'easy', worth = credit(x)
    // hardly begun, it takes no turn: not on the machines, and not as the week's interval day
    if (worth >= HALF) { s.counts[mode]++; if (mode === 'intervals') { s.lastHard = x.day; s.easySince = 0 } else s.easySince++ }
    // a check is done at a fixed setting on purpose, so how it felt says nothing about the next session's
    if (x.feel !== 'right' && !x.check) s.notch[mode] = Math.max(NOTCH[0], Math.min(NOTCH[1], s.notch[mode] + (x.feel === 'easy' ? 1 : -1)))
    const next = TO_NEXT[s.stage - 1]
    if (next && next.of === mode && x.feel !== 'hard' && worth === 1 && ++s.have >= next.n) { s.stage++; s.have = 0 }
    s.last = x
  }
  s.back = rested(today)
  return s
}

/** A session, stretch by stretch. */
export type Length = 'full' | 'short' | 'check'
export function blocksFor(mode: Mode, stage: number, activity: string, notch = 0, length: Length = 'full'): Block[] {
  if (length !== 'full') { const warm = length === 'short' ? 120 : 180, all = (length === 'short' ? SHORT_MIN : CHECK_MIN) * 60; return [{ phase: 'warm', sec: warm }, { phase: 'steady', sec: all - warm - 120 }, { phase: 'cool', sec: 120 }] }
  if (mode === 'easy') return [{ phase: 'warm', sec: 180 }, { phase: 'steady', sec: EASY_MIN[stage - 1] * 60 - 300 }, { phase: 'cool', sec: 120 }]
  const own = activityOf(activity).own?.(notch), reps = own?.reps ?? HARD_REPS, hard = own?.hard ?? HARD_SEC[stage - 1], rest = own?.rest ?? REST_SEC
  return [{ phase: 'warm', sec: WARM_SEC }, ...Array.from({ length: reps }, (_, i): Block[] => [{ phase: 'hard', sec: hard }, ...(i < reps - 1 ? [{ phase: 'rest', sec: rest } as Block] : [])]).flat(), { phase: 'cool', sec: COOL_SEC }]
}
export const secondsOf = (blocks: readonly Block[]): number => blocks.reduce((n, b) => n + b.sec, 0)
/** The stretch a moment falls in, and what is left of it; null once it is all done. */
export function blockAt(blocks: readonly Block[], sec: number): { i: number; block: Block; left: number } | null {
  let t = Math.max(0, sec)
  for (let i = 0; i < blocks.length; i++) { if (t < blocks[i].sec) return { i, block: blocks[i], left: blocks[i].sec - t }; t -= blocks[i].sec }
  return null
}

// ── the machine, as it was left ──
/** What to set `activity` to: what it was last set to on this kind of day, a step up or down for how that felt. Nothing on record: the starting guess. */
export function dialsFor(all: readonly CardioSession[], a: Activity, mode: Mode, notch: number, today: string): Dials {
  const out: Dials = {}, own = inOrder(all).filter((x) => x.activity === a.id && x.day <= today && x.dials), last = own.filter((x) => x.mode === mode && !x.check).at(-1)
  a.dials?.forEach((d, i) => {
    // a seat is where it is, whatever the day and however it felt
    const kept = (d.fixed ? own.filter((x) => x.dials![d.id] !== undefined).at(-1) : last)?.dials?.[d.id]
    if (kept === undefined) { const v = d.from?.(mode, notch); if (v !== undefined) out[d.id] = v; return }
    const move = d.fixed || i > 0 || !last ? 0 : (last.feel === 'easy' ? 1 : last.feel === 'hard' ? -1 : 0) - (daysApart(last.day, today) > BREAK ? 1 : 0)
    out[d.id] = Math.round(Math.max(d.min, Math.min(d.max, kept + move * d.step)) * 100) / 100
  })
  return out
}
/** The settings to show for a stretch, with what this machine is really set to in place of the guess. */
export function settingsFor(a: Activity, phase: Phase, notch: number, dials: Dials | undefined): Setting[] {
  const work = phase === 'steady' || phase === 'hard', by = new Map((a.dials ?? []).map((d) => [d.label, d]))
  return a.settings(phase, notch).map((s) => { const d = by.get(s.label), v = d && dials?.[d.id]; return work && d && v !== undefined ? { ...s, value: dialText(d, v) } : s })
}
export const dialText = (d: { unit: string; step: number }, v: number): string => `${d.step < 1 ? v.toFixed(1) : v}${d.unit}`

// ── the monthly check ──
export interface Check { activity: string; dials: Dials; /** the first one, once there is one */ first: CardioSession | null }
const checksOf = (all: readonly CardioSession[]) => inOrder(all).filter((x) => x.check && enough(x))
/** The dials that make two checks the same: a seat does not. */
const same = (a: Activity, x: Dials | undefined, y: Dials | undefined) => (a.dials ?? []).every((d) => d.fixed || x?.[d.id] === y?.[d.id])
/** The checks that compare with the newest one, oldest first: the same machine at the same setting. */
export function comparable(all: readonly CardioSession[]): CardioSession[] {
  const l = checksOf(all), n = l.at(-1)
  return n ? l.filter((x) => x.activity === n.activity && same(activityOf(n.activity), x.dials, n.dials)) : []
}
/** Is today a day for one: once a month, on the machine used most, set as it was the first time. */
export function checkDue(all: readonly CardioSession[], today: string, notch: number): Check | null {
  const done = checksOf(all), last = done.at(-1), use = inOrder(all).filter((x) => x.day <= today && enough(x))
  if (last ? daysApart(last.day, today) < CHECK_GAP || last.day.slice(0, 7) === today.slice(0, 7) : use.length < CHECK_AFTER) return null
  if (last) { const first = comparable(all)[0], a = activityOf(last.activity); return { activity: a.id, dials: Object.fromEntries(Object.entries(last.dials ?? {}).filter(([k]) => !a.dials?.find((d) => d.id === k)?.fixed)), first } }
  const n = (id: string) => use.filter((x) => x.activity === id).length, a = ['cycle', 'cross', 'treadmill'].reduce((x, y) => (n(y) > n(x) ? y : x))
  return { activity: a, dials: dialsFor(all, activityOf(a), 'easy', notch, today), first: null }
}

// ── what was done elsewhere ──
/** A day's cardio as the band has it (Google Health, through Life OS): every recorded session of the day, ours among them. */
export type Band = Record<string, { min: number; kinds?: string }>
/** Less than this over ours is two clocks that disagree, not another session. */
const EXTRA = 10
/** Minutes a day that were recorded but not done here. Ours are taken off first, on the day they are filed under and the one the clock said. */
export function elsewhere(all: readonly CardioSession[], band: Band): Record<string, number> {
  const out: Record<string, number> = {}, local = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  for (const [day, b] of Object.entries(band)) { const more = b.min - inOrder(all).filter((x) => x.day === day || local(x.startedAt) === day).reduce((n, x) => n + x.minutes, 0); if (more >= EXTRA) out[day] = more }
  return out
}

export interface Today extends Standing {
  mode: Mode
  activity: string
  minutes: number
  /** intervals were next, and wait for a day that is not leg day */
  waits: boolean
  /** the session that was today's, when it is done */
  doneToday: CardioSession | null
  /** minutes begun and broken off today, when that is all there was */
  cut: number
  /** how many normal sessions the last seven days add up to, today included, other recorded cardio too */
  week: number
  /** enough for now */
  rest: boolean
  /** recorded by the band and not done here */
  other: { today: number; week: number }
  /** today is the monthly check */
  check: Check | null
}
/** The decision for `today`. `legs`: the gym session of the day trains legs. `band`: the cardio Google Health has for each day. */
export function decide(all: readonly CardioSession[], today: string, legs = false, band: Band = {}, home = false): Today {
  const s = standing(all, today), recent = (day: string) => { const d = daysApart(day, today); return d >= 0 && d < 7 }, usual = EASY_MIN[s.stage - 1]
  const more = Object.entries(elsewhere(all, band)).filter(([d]) => recent(d)), other = { today: more.find(([d]) => d === today)?.[1] ?? 0, week: more.reduce((n, [, m]) => n + m, 0) }
  const week = Math.round((inOrder(all).filter((x) => recent(x.day)).reduce((n, x) => n + credit(x), 0) + more.reduce((n, [, m]) => n + Math.min(1, m / usual), 0)) * 10) / 10
  const now = inOrder(all).filter((x) => x.day === today), done = now.filter(enough).at(-1) ?? (now.reduce((n, x) => n + credit(x), 0) >= ENOUGH ? now.at(-1)! : null)
  const due = s.stage >= 3 && s.easySince >= EASY_BETWEEN && (s.lastHard === null || daysApart(s.lastHard, today) >= HARD_GAP)
  const mode: Mode = due && !legs && !done ? 'intervals' : 'easy', check = mode === 'easy' && !done && !home ? checkDue(all, today, s.notch.easy) : null
  const turn = home ? (mode === 'easy' ? HOME_EASY : HOME_HARD) : mode === 'easy' ? EASY_TURN : HARD_TURN[s.stage], next = check?.activity ?? turn[s.counts[mode] % turn.length]
  // the rope and the stairs are legs' work too
  const activity = home && legs ? 'room' : next
  return {
    ...s, mode, activity, minutes: Math.round(secondsOf(blocksFor(mode, s.stage, activity, s.notch[mode], check ? 'check' : 'full')) / 60), waits: due && legs && !done, doneToday: done,
    cut: done ? 0 : now.reduce((n, x) => n + x.minutes, 0), week, rest: Boolean(done) || week >= WEEK || other.today >= usual * ENOUGH, other, check,
  }
}

/** Minutes in each of the last `n` calendar weeks (Monday first), oldest first, easy and interval days apart. */
export function weekMinutes(all: readonly CardioSession[], today: string, n = 8): { from: string; easy: number; hard: number }[] {
  const plus = (day: string, d: number) => new Date(Date.parse(day + 'T12:00:00Z') + d * 86_400_000).toISOString().slice(0, 10), monday = plus(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7))
  return Array.from({ length: n }, (_, i) => {
    const from = plus(monday, (i - n + 1) * 7), to = plus(from, 7), own = inOrder(all).filter((s) => s.day >= from && s.day < to), sum = (m: Mode) => own.filter((s) => s.mode === m).reduce((k, s) => k + s.minutes, 0)
    return { from, easy: sum('easy'), hard: sum('intervals') }
  })
}

// ── in words ──
export const MODE_NAME: Record<Mode, string> = { easy: 'Easy', intervals: 'Intervals' }
export const PHASE_NAME: Record<Phase, string> = { warm: 'Warm up', steady: 'Steady', hard: 'Hard', rest: 'Easy off', cool: 'Cool down' }
/** How it should feel: the only gauge that is always right. */
export const PHASE_FEEL: Record<Phase, string> = {
  warm: 'Gentle. You should hardly notice it.',
  steady: 'You can talk in full sentences. If not, go down a notch.',
  hard: 'Only a few words at a time. Not a full sprint.',
  rest: 'Slow right down and get your breath back.',
  cool: 'Slower and slower, until your breathing is calm.',
}
/** One line for how far the next stage is, or null at the last. */
export function nextStageLine(s: Pick<Standing, 'stage' | 'have'>): string | null {
  const to = TO_NEXT[s.stage - 1]
  if (!to) return null
  const n = to.n - s.have, what = to.of === 'easy' ? (n === 1 ? 'good session' : 'good sessions') : n === 1 ? 'good interval day' : 'good interval days'
  return `${n} more ${what} to stage ${s.stage + 1}`
}
