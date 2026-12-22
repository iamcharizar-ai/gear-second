// Training over months: how one lift has gone, what a break asks for, and the shape of the whole. Pure: no store and no clock of its own, so it can be
// tested, and it only ever reads finished workouts. Nothing here is a score, and a quiet month is a fact, not a fault.
type ExType = 'weight' | 'bodyweight' | 'weighted' | 'assisted' | 'duration'
interface DoneSet { kg: number | null; reps: number }
export interface Session { at: string; sets: readonly DoneSet[] }

const DAY = 86_400_000
const est = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30))
const days = (a: string | number, b: string | number) => Math.floor((new Date(b).getTime() - new Date(a).getTime()) / DAY)
/** How big a set is, for telling two of the same exercise apart. Less help is bigger. */
const size = (type: ExType, s: DoneSet): number => (type === 'weight' || type === 'weighted' ? est(s.kg ?? 0, s.reps) : type === 'assisted' ? -(s.kg ?? 0) + s.reps / 1000 : s.reps)
export function bestSet(type: ExType, sets: readonly DoneSet[]): DoneSet | null {
  return sets.filter((s) => s.reps > 0).reduce<DoneSet | null>((a, b) => (a === null || size(type, b) > size(type, a) ? b : a), null)
}
export const monthOf = (at: string): string => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
/** The last `n` calendar months, newest first, the one `now` is in among them. */
const months = (now: Date, n: number): string[] => Array.from({ length: n }, (_, i) => monthOf(new Date(now.getFullYear(), now.getMonth() - i, 1).toISOString()))

/** Weeks without a lift, and how much of the last load to come back at. Under three weeks nothing is lost worth planning for. */
const BACK: [number, number][] = [[90, 0.7], [42, 0.8], [21, 0.9]]
export interface Comeback { days: number; /** the load to begin with, when it has one */ kg: number | null }
export function comeback(type: ExType, sessions: readonly Session[], now: Date, step = 2.5): Comeback | null {
  if (!sessions.length) return null
  const away = days(sessions[0].at, now.getTime()), share = BACK.find(([d]) => away >= d)?.[1]
  if (share === undefined) return null
  if (type !== 'weight' && type !== 'weighted') return { days: away, kg: null }
  const top = Math.max(0, ...sessions[0].sets.filter((s) => s.reps > 0).map((s) => s.kg ?? 0)), unit = step > 0 ? step : 2.5, kg = Math.round(Math.round((top * share) / unit) * unit * 100) / 100
  return { days: away, kg: kg > 0 && kg < top ? kg : null }
}
export const comebackText = (c: Comeback, type: ExType): string => {
  const weeks = Math.round(c.days / 7), lead = `${weeks} weeks since the last time.`
  return c.kg !== null ? `${lead} Start at ${c.kg} kg and build back over a few sessions.` : type === 'duration' ? `${lead} Start with shorter holds.` : type === 'assisted' ? `${lead} Start with a little more help.` : `${lead} Start a few reps short of your best.`
}

export interface LiftMonth { month: string; sessions: number; best: DoneSet | null }
export interface LiftStory { first: string; sessions: number; best: { set: DoneSet; at: string }; /** the best of the last eight weeks, and of the eight before them */ now: DoneSet | null; before: DoneSet | null; /** in percent, where both are there and it can be said in one */ change: number | null; months: LiftMonth[] }
/** One lift, from all its sessions (newest first). null with fewer than two: there is nothing to compare yet. */
export function liftStory(type: ExType, sessions: readonly Session[], now: Date, span = 12): LiftStory | null {
  const real = sessions.filter((s) => bestSet(type, s.sets))
  if (real.length < 2) return null
  const top = real.reduce((a, b) => (size(type, bestSet(type, b.sets)!) >= size(type, bestSet(type, a.sets)!) ? b : a))
  const in_ = (from: number, to: number) => bestSet(type, real.filter((s) => { const d = days(s.at, now.getTime()); return d >= from && d < to }).flatMap((s) => s.sets))
  const cur = in_(0, 56), was = in_(56, 112), a = cur && size(type, cur), b = was && size(type, was)
  return {
    first: real[real.length - 1].at, sessions: real.length, best: { set: bestSet(type, top.sets)!, at: top.at }, now: cur, before: was,
    // help is counted down, so a percentage of it would say the opposite of what happened
    change: a !== null && b !== null && b > 0 && type !== 'assisted' ? Math.round((a / b - 1) * 100) : null,
    months: months(now, span).map((month) => { const of = real.filter((s) => monthOf(s.at) === month); return { month, sessions: of.length, best: bestSet(type, of.flatMap((s) => s.sets)) } }).filter((m) => m.sessions > 0),
  }
}

export interface Lift { id: string; type: ExType; sessions: readonly Session[] }
export interface TrainingStory {
  /** weeks with a workout in them, of the last twelve and of the twelve before */ weeks: { now: number; before: number }
  /** most weeks in a row there has ever been */ run: number
  months: { month: string; workouts: number; sets: number }[]
  /** what has grown most in the last eight weeks */ up: { id: string; pct: number }[]
  /** what used to be done and has not been for six weeks, longest first */ left: { id: string; days: number }[]
}
const week = (at: string | number): number => { const d = new Date(at); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY + 3) / 7) } // Monday to Sunday, by the calendar where you are
export function trainingStory(workouts: readonly { at: string; sets: number }[], lifts: readonly Lift[], now: Date): TrainingStory | null {
  if (!workouts.length) return null
  const on = [...new Set(workouts.map((w) => week(w.at)))].sort((a, b) => a - b), here = week(now.getTime()), count = (from: number, to: number) => on.filter((w) => here - w >= from && here - w < to).length
  let run = 0, cur = 0
  on.forEach((w, i) => { cur = i && w === on[i - 1] + 1 ? cur + 1 : 1; run = Math.max(run, cur) })
  const up = lifts.flatMap((l) => { const s = liftStory(l.type, l.sessions, now); return s?.change != null && s.change > 0 ? [{ id: l.id, pct: s.change }] : [] }).sort((a, b) => b.pct - a.pct).slice(0, 3)
  const left = lifts.flatMap((l) => { const d = l.sessions.length >= 4 ? days(l.sessions[0].at, now.getTime()) : 0; return d >= 42 && d < 365 ? [{ id: l.id, days: d }] : [] }).sort((a, b) => b.days - a.days).slice(0, 4)
  return { weeks: { now: count(0, 12), before: count(12, 24) }, run, months: months(now, 6).map((month) => { const of = workouts.filter((w) => monthOf(w.at) === month); return { month, workouts: of.length, sets: of.reduce((n, w) => n + w.sets, 0) } }).filter((m) => m.workouts > 0), up, left }
}
export const monthName = (m: string): string => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
