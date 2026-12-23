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
import { activityOf, type Mode, type Phase } from './activities.ts'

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
}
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
const ENOUGH = 0.8
const NOTCH: [number, number] = [-3, 6]
/** the machines take turns, and the first sessions stay on one so it can be learnt */
const EASY_TURN = ['cycle', 'cycle', 'treadmill', 'cycle', 'treadmill', 'cross']
const HARD_TURN: Record<number, string[]> = { 3: ['cycle'], 4: ['cycle', 'cross'], 5: ['cycle', 'cross', 'cycle', 'sprint'] }

export const daysApart = (a: string, b: string): number => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86_400_000)
const inOrder = (all: readonly CardioSession[]) => [...new Map(all.map((s) => [s.id, s])).values()].sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : a.id < b.id ? -1 : 1))
const stagesLost = (away: number): number => (away <= BREAK ? 0 : 1 + Math.floor((away - BREAK - 1) / BREAK_MORE))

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
    const mode: Mode = x.mode === 'intervals' ? 'intervals' : 'easy'
    s.counts[mode]++
    if (mode === 'intervals') { s.lastHard = x.day; s.easySince = 0 } else s.easySince++
    if (x.feel !== 'right') s.notch[mode] = Math.max(NOTCH[0], Math.min(NOTCH[1], s.notch[mode] + (x.feel === 'easy' ? 1 : -1)))
    const next = TO_NEXT[s.stage - 1]
    if (next && next.of === mode && x.feel !== 'hard' && x.minutes >= x.planned * ENOUGH && ++s.have >= next.n) { s.stage++; s.have = 0 }
    s.last = x
  }
  s.back = rested(today)
  return s
}

/** A session, stretch by stretch. */
export function blocksFor(mode: Mode, stage: number, activity: string, notch = 0): Block[] {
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

export interface Today extends Standing {
  mode: Mode
  activity: string
  minutes: number
  /** intervals were next, and wait for a day that is not leg day */
  waits: boolean
  doneToday: CardioSession | null
  /** sessions in the last seven days, today included */
  week: number
  /** enough for now */
  rest: boolean
}
/** The decision for `today`. `legs`: the gym session of the day trains legs. */
export function decide(all: readonly CardioSession[], today: string, legs = false): Today {
  const s = standing(all, today), week = all.filter((x) => { const d = daysApart(x.day, today); return d >= 0 && d < 7 }).length
  const doneToday = inOrder(all).filter((x) => x.day === today).at(-1) ?? null
  const due = s.stage >= 3 && s.easySince >= EASY_BETWEEN && (s.lastHard === null || daysApart(s.lastHard, today) >= HARD_GAP)
  const mode: Mode = due && !legs && !doneToday ? 'intervals' : 'easy'
  const turn = mode === 'easy' ? EASY_TURN : HARD_TURN[s.stage], activity = turn[s.counts[mode] % turn.length]
  return { ...s, mode, activity, minutes: Math.round(secondsOf(blocksFor(mode, s.stage, activity, s.notch[mode])) / 60), waits: due && legs && !doneToday, doneToday, week, rest: Boolean(doneToday) || week >= WEEK }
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
