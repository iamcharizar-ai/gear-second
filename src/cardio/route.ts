// Where Second Wind is likely to be by the review date: the coach's own plan run forward, the monthly check, and how often. Pure.
import { baseFrom, checkpoints, daysTo, gapNote, gapOf, plusDays, weeksLeft, type Aim, type Route } from '../arbor-core/horizon.ts'
import { activityOf } from './activities.ts'
import { EASY_MIN, WEEK, comparable, credit, daysApart, decide, dialText, type CardioSession } from './coach.ts'

/** Sessions a week over the last four, counted for what they were; `usual` until there are two weeks to go by. */
export function often(all: readonly CardioSession[], day: string, usual = 3): number {
  const first = all.map((x) => x.day).sort()[0]
  if (!first || daysApart(first, day) < 14) return usual
  const span = Math.min(28, daysApart(first, day) + 1)
  return all.filter((x) => { const d = daysApart(x.day, day); return d >= 0 && d < span }).reduce((n, x) => n + credit(x), 0) / (span / 7)
}
/** The stage the plan itself would be at on `by`, keeping to so many a week and each of them feeling about right. */
export function stageBy(all: readonly CardioSession[], from: string, by: string, perWeek: number): number {
  const run = [...all]; let owed = 0
  for (let d = plusDays(from, 1), i = 0; d <= by; d = plusDays(d, 1), i++) {
    owed += perWeek / 7; if (owed < 1) continue
    owed -= 1; const t = decide(run, d); run.push({ id: `~${i}`, activity: t.activity, mode: t.mode, stage: t.stage, planned: t.minutes, minutes: t.minutes, startedAt: `${d}T12:00:00Z`, finishedAt: `${d}T12:30:00Z`, day: d, feel: 'right' })
  }
  return decide(run, by).stage
}
const stageText = (n: number): string => `Stage ${n}: ${EASY_MIN[n - 1]} easy minutes${n >= 3 ? ', and an interval day a week' : ''}`
/** Distance in a month at the same setting: expected, and stretch. Ours, and small on purpose: the setting is easy and stays so. */
const RATE: [number, number] = [0.003, 0.006], SLOWS = 20
const km = (n: number): string => `${n.toFixed(1)} km`

export function windRoutes(all: readonly CardioSession[], day: string, aim: Aim): { stage: Route; check: Route; week: { now: number; from: number; to: number } } {
  const n = often(all, day), steady = Math.max(2, Math.min(WEEK, n)), more = Math.min(WEEK, steady + 1), marks = checkpoints(aim), here = decide(all, day), days = all.map((x) => x.day)
  const first = marks[0].day, early = all.filter((x) => x.day <= (first < day ? first : day)), base = all.length ? stageText(decide(early, first < day ? first : day).stage) : null
  const stage: Route = {
    id: 'stage', title: 'How far', base, now: all.length ? stageText(here.stage) : null, expected: stageText(stageBy(all, day, aim.by, steady)), stretch: stageText(stageBy(all, day, aim.by, more)),
    standard: 'Sessions done nearly in full that did not feel too hard.', marks: marks.map((m) => ({ ...m, text: m.day < day ? `Stage ${decide(all.filter((x) => x.day <= m.day), m.day).stage}` : `Stage ${stageBy(all, day, m.day, steady)}` })),
    note: gapNote(gapOf(days, day)) ?? (n < 2 ? 'Under two a week lately. Two short ones are worth more than one long one.' : null),
  }
  const like = comparable(all).filter((x) => x.km !== undefined && x.day >= baseFrom(aim)), a = like[0], b = like.at(-1), w = weeksLeft(aim, day), after = (r: number, weeks: number) => km(b!.km! * (1 + r * SLOWS * (1 - Math.exp(-weeks / SLOWS))))
  const act = b && activityOf(b.activity), set = b && (act!.dials ?? []).filter((d) => !d.fixed && b.dials?.[d.id] !== undefined).map((d) => `${d.label.toLowerCase()} ${dialText(d, b.dials![d.id])}`).join(', ')
  const none = 'Set by your first check'
  const check: Route = {
    id: 'check', title: 'Same machine, same setting', base: a ? km(a.km!) : null, now: b ? km(b.km!) : null, expected: b ? after(RATE[0], w) : none, stretch: b ? after(RATE[1], w) : none,
    standard: b ? `${b.planned} minutes on the ${act!.name.toLowerCase()} at ${set || 'the same setting'}, still able to talk in full sentences.` : 'Twenty easy minutes at one setting. It comes by itself after three sessions, then once a month.',
    marks: marks.map((m) => ({ ...m, text: m.day < day ? (() => { const x = like.filter((q) => q.day <= m.day).at(-1); return x ? km(x.km!) : '' })() : b ? after(RATE[0], daysTo(day, m.day) / 7) : m.kind === 'baseline' ? 'First check' : 'Check' })), note: null,
  }
  return { stage, check, week: { now: Math.round(n * 10) / 10, from: 3, to: WEEK } }
}
