// A lighter day and a short one, from the same routine. Pure. Neither changes the routine, and a light day is never what the next load is judged by.
import type { ExType, RoutineItem, Workout } from './types'
import type { Plan } from './stats'

export type Effort = 'light' | 'short'
export const EFFORT: Record<Effort, { name: string; line: string }> = {
  light: { name: 'Lighter', line: 'A set less of each, a tenth off the load, two or three reps left in every set.' },
  short: { name: 'Short', line: 'About half an hour: the big ones first, at your normal load.' },
}
/** Sets in a short day. */
const SHORT_SETS = 10
export function easier(items: readonly RoutineItem[], effort: Effort, big: (exerciseId: string) => boolean): RoutineItem[] {
  if (effort === 'light') return items.map((it) => ({ ...it, sets: Math.max(1, it.sets - 1) }))
  // the big ones in their order, then the rest, until the sets run out; then back into the order they stand in
  const keep = new Map<string, number>(); let left = SHORT_SETS
  for (const it of [...items.filter((x) => big(x.exerciseId)), ...items.filter((x) => !big(x.exerciseId))]) { const n = Math.min(it.sets, big(it.exerciseId) ? 3 : 2, left); if (n > 0) { keep.set(it.uid, n); left -= n } }
  const out = items.filter((it) => keep.has(it.uid)).map((it) => ({ ...it, sets: keep.get(it.uid)! }))
  return out.map((it) => (it.superset && out.filter((x) => x.superset === it.superset).length < 2 ? { ...it, superset: null } : it))
}
/** What to lift on a light day, out of what a normal one would ask. */
export function lightPlan(plan: Plan, step: number, type: ExType): Plan {
  const unit = step > 0 ? step : 2.5
  // a tenth off, to the nearest load there is and never down to nothing
  const off = (kg: string) => { const n = Number(kg); return kg === '' || !Number.isFinite(n) || n <= 0 ? kg : String(Math.round(Math.max(1, Math.round((n * (type === 'assisted' ? 1.1 : 0.9)) / unit)) * unit * 100) / 100) }
  // where the load cannot come down by so little, or there is none, the reps do
  const fewer = (reps: string) => { const n = Number(reps); return reps === '' || !Number.isFinite(n) ? reps : String(Math.max(1, type === 'duration' ? Math.round(n * 0.75) : n - 3)) }
  return { targets: plan.targets.map((t) => { const kg = off(t.kg), same = kg === '' || Number(kg) === Number(t.kg) || (type === 'assisted' ? Number(kg) < Number(t.kg) : Number(kg) > Number(t.kg)); return same ? { kg: t.kg, reps: fewer(t.reps) } : { kg, reps: t.reps } }), hint: 'Light day: stop with two or three reps left', up: false }
}
/** Sessions the next load and the records are judged by. */
export const normal = (l: readonly Workout[]): Workout[] => l.filter((w) => w.effort !== 'light')
