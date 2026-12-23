// Where a few lifts are likely to be by the review date. Pure: finished sessions in, a route out. Lighter days are left out, so like is set against like.
import { baseFrom, checkpoints, daysTo, gapNote, gapOf, pace, weeksLeft, type Aim, type Route } from '../arbor-core/horizon.ts'
import { bestSet, type Session } from './trend.ts'
import { STALL, sinceBetter, stallAdvice } from './records.ts'

type ExType = 'weight' | 'bodyweight' | 'weighted' | 'assisted' | 'duration'
interface DoneSet { kg: number | null; reps: number }
/** `sessions` newest first, normal ones only; `day` of each is the local day */
export interface LiftIn { id: string; name: string; type: ExType; repMin: number; repMax: number; step: number; sessions: readonly (Session & { day: string })[] }

/** Strength a week at the start, expected and stretch, and how it slows. Ours, on the cautious side, for somebody past the first months. */
const RATE: [number, number] = [0.006, 0.011], SLOWS = 30
const grown = (perWeek: number, weeks: number): number => perWeek * SLOWS * (1 - Math.exp(-weeks / SLOWS))
/** One number for a set of any kind, where bigger is stronger; bodyweight counts as one. */
const size = (t: ExType, s: DoneSet): number => (t === 'weight' ? (s.kg ?? 0) * (1 + s.reps / 30) : t === 'duration' ? s.reps : 1 + s.reps / 30)
const text = (t: ExType, s: DoneSet): string => (t === 'duration' ? `${s.reps} seconds` : t === 'bodyweight' ? `${s.reps} reps` : `${t === 'weighted' ? '+' : ''}${s.kg ?? 0} kg${t === 'assisted' ? ' of help' : ''} × ${s.reps}`)

/** The set to expect after growing by `by` (0.1 is a tenth), in loads this exercise has and reps inside its range. */
export function setAfter(l: Pick<LiftIn, 'type' | 'repMin' | 'repMax' | 'step'>, now: DoneSet, by: number): DoneSet {
  const unit = l.step > 0 ? l.step : 2.5, kg = now.kg ?? 0
  if (l.type === 'duration') return { kg: null, reps: Math.round(now.reps * (1 + by * 3)) }
  if (l.type === 'bodyweight') return { kg: null, reps: Math.max(now.reps, Math.floor((1 + by) * (30 + now.reps) - 30)) }
  if (l.type === 'weight' && kg <= 0) return { kg: now.kg, reps: Math.max(now.reps, Math.floor((1 + by) * (30 + now.reps) - 30)) }
  // help comes off a notch at a time; there is no bodyweight here to work it out from
  if (l.type === 'assisted') return { kg: Math.max(0, kg - Math.floor(by / RATE[0] / 5) * unit), reps: now.reps }
  // an added load is a small part of what is lifted, so it is counted with a body of ordinary weight under it
  const own = l.type === 'weighted' ? 70 : 0, want = (own + kg) * (1 + now.reps / 30) * (1 + by)
  let best: DoneSet = now
  for (let w = kg; w <= kg * 2 + 40; w += unit) { const reps = Math.max(w === kg ? now.reps : 0, Math.min(l.repMax, Math.floor((want / (own + w) - 1) * 30 + 1e-6))); if (reps < Math.min(l.repMin, now.reps)) break; best = { kg: Math.round(w * 100) / 100, reps } }
  return best
}

export function liftRoute(l: LiftIn, day: string, aim: Aim): Route {
  const on = l.sessions.filter((s) => s.day <= day), marks = checkpoints(aim), from = baseFrom(aim), first = marks[0].day
  const best = (list: readonly Session[]) => bestSet(l.type, list.flatMap((s) => s.sets)), early = on.filter((s) => s.day >= from && s.day <= first)
  const base = best(early) ?? best(on.filter((s) => s.day > first).slice(-1)), now = best(on.filter((s) => daysTo(s.day, day) < 28)) ?? best(on.slice(0, 1))
  const days = on.map((s) => s.day), standard = `Same exercise, ${l.repMin === l.repMax ? l.repMin : `${l.repMin} to ${l.repMax}`} ${l.type === 'duration' ? 'seconds' : 'clean reps'}, on a normal day. Lighter days are left out.`
  if (!now) return { id: l.id, title: l.name, base: null, now: null, expected: 'Set by your next session', stretch: 'Set by your next session', standard, marks: marks.map((m) => ({ ...m, text: '' })), note: 'Nothing to go by yet. The next time you do it is the baseline.' }
  // once there are six weeks of your own to look at, they count for half
  const was = best(on.filter((s) => { const d = daysTo(s.day, day); return d >= 42 && d < 84 })), own = was && on.length >= 5 && l.type !== 'assisted' ? Math.max(0, Math.min(0.02, (size(l.type, now) / size(l.type, was) - 1) / 7)) : null
  const often = Math.max(0.5, Math.min(1.2, pace(days, day, 1))), rate = RATE.map((r, i) => (own === null ? r * often : (r * often + own * (i ? 1.3 : 1)) / 2)) as [number, number], w = weeksLeft(aim, day)
  const at = (weeks: number, k: 0 | 1) => text(l.type, setAfter(l, now, grown(rate[k], weeks))), sets = on.map((s) => s.sets), stuck = sinceBetter(l.type, sets) >= STALL && on.length > STALL
  return {
    id: l.id, title: l.name, base: base && text(l.type, base), now: text(l.type, now), expected: at(w, 0), stretch: at(w, 1), standard,
    marks: marks.map((m) => { const had = m.day < day ? best(on.filter((s) => { const d = daysTo(s.day, m.day); return d >= 0 && d < 28 })) : null; return { ...m, text: m.day < day ? (had ? text(l.type, had) : '') : at(daysTo(day, m.day) / 7, 0) } }),
    note: gapNote(gapOf(days, day) !== null && gapOf(days, day)! >= 14 ? gapOf(days, day) : null) ?? (stuck ? stallAdvice(l.type, sets, l.step) : null),
  }
}

/** A few lifts that stand for the rest: a press, a pull, a row and the legs. From what is in the split, the one done most; the first in the split when it is even; null for what the split has not got. */
export const STAND_FOR: { name: string; muscles: readonly string[] }[] = [{ name: 'Press', muscles: ['chest-upper', 'chest', 'front-delts'] }, { name: 'Pull', muscles: ['lats'] }, { name: 'Row', muscles: ['upper-back'] }, { name: 'Legs', muscles: ['quads', 'hamstrings', 'glutes'] }]
export function pickLifts(inSplit: readonly { id: string; primary: readonly string[]; secondary: readonly string[] }[], count: (id: string) => number, chosen: readonly string[]): (string | null)[] {
  return STAND_FOR.map(({ muscles }, i) => {
    if (chosen[i] && inSplit.some((e) => e.id === chosen[i])) return chosen[i]
    const l = inSplit.filter((e) => muscles.includes(e.primary[0]) && e.secondary.length > 0)
    return l.length ? l.reduce((a, b) => (count(b.id) > count(a.id) ? b : a)).id : null
  })
}

// ── the body, only if wanted, and never mixed with strength ─────────────────
export const PARTS = [['shoulders', 'Shoulders'], ['chest', 'Chest'], ['arm', 'Upper arm'], ['waist', 'Waist'], ['thigh', 'Thigh']] as const
export type Part = (typeof PARTS)[number][0]
/** part → day → the reading */
export type TapeState = Partial<Record<Part, Record<string, { cm: number; at: string; gone?: true }>>>
export const TAPE_EVENT = 'body_tape'
export function foldTape(t: TapeState, rows: readonly { type: string; at: string; day: string; payload?: Record<string, unknown> | null }[]): TapeState {
  let out = t
  for (const r of rows) {
    const p = r.payload ?? {}, part = p.part as Part, ok = typeof p.cm === 'number' && p.cm > 0 && p.cm < 300, had = out[part]?.[r.day]
    if (r.type !== TAPE_EVENT || !PARTS.some(([id]) => id === part) || (!ok && p.gone !== true) || (had && had.at >= r.at)) continue
    out = { ...out, [part]: { ...out[part], [r.day]: ok ? { cm: Math.round((p.cm as number) * 10) / 10, at: r.at } : { cm: 0, at: r.at, gone: true } } }
  }
  return out
}
export const tapeOf = (t: TapeState, part: Part) => Object.entries(t[part] ?? {}).filter(([, r]) => !r.gone).map(([day, r]) => ({ day, cm: r.cm })).sort((a, b) => (a.day < b.day ? -1 : 1))
