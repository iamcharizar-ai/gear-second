// What a session beat, and whether a lift has stopped moving. Pure: no store, no clock, so it can be tested on its own.
// The Pokedex reads records by this same file (core/lifts.ts there, copied by `npm run core` here), so the two count alike: no imports.
type ExType = 'weight' | 'bodyweight' | 'weighted' | 'assisted' | 'duration'
interface DoneSet { kg: number | null; reps: number }

/** Bigger is a bigger thing to have done; one session of one exercise is told once, by the biggest. */
export type RecordKind = 'load' | 'help' | 'strength' | 'reps' | 'hold'
const RANK: RecordKind[] = ['load', 'help', 'hold', 'strength', 'reps']
export const RECORD_NAME: Record<RecordKind, string> = { load: 'Heaviest yet', help: 'Least help yet', strength: 'Strongest set yet', reps: 'Most reps at this load', hold: 'Longest hold yet' }
export interface Beaten { kind: RecordKind; kg: number | null; reps: number; also: RecordKind[] }

const est = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30))
const done = (sets: readonly DoneSet[]) => sets.filter((s) => s.reps > 0)
const top = <T,>(l: readonly T[], of: (x: T) => number): T | undefined => l.reduce<T | undefined>((a, b) => (a === undefined || of(b) > of(a) ? b : a), undefined)

/** The records `now` set against everything before it. Nothing to beat is not a record: a first session is a baseline. */
export function beaten(type: ExType, before: readonly DoneSet[], now: readonly DoneSet[]): Beaten | null {
  const was = done(before), is = done(now), hit = new Map<RecordKind, DoneSet>()
  if (!was.length || !is.length) return null
  const kg = (s: DoneSet) => s.kg ?? 0, eps = 1e-9
  if (type === 'duration') { const s = top(is, (x) => x.reps)!; if (s.reps > top(was, (x) => x.reps)!.reps) hit.set('hold', s) }
  else {
    if (type === 'weight' || type === 'weighted') {
      const s = top(is, kg)!, e = top(is, (x) => est(kg(x), x.reps))!, old = top(was, (x) => est(kg(x), x.reps))!
      if (kg(s) > kg(top(was, kg)!) + eps) hit.set('load', s)
      if (est(kg(e), e.reps) > est(kg(old), old.reps) + eps) hit.set('strength', e)
    }
    // assistance is the other way round: less of it is the harder set
    if (type === 'assisted') { const s = top(is, (x) => -kg(x))!; if (kg(s) < kg(top(was, (x) => -kg(x))!) - eps) hit.set('help', s) }
    // more reps count only against sets at least as hard as this one, and only where there is one to compare with
    const hard = (a: DoneSet, b: DoneSet) => (type === 'bodyweight' ? true : type === 'assisted' ? kg(a) <= kg(b) + eps : kg(a) >= kg(b) - eps)
    const same = (a: DoneSet, b: DoneSet) => type === 'bodyweight' || Math.abs(kg(a) - kg(b)) < 1e-6
    const s = top(is.filter((x) => was.some((o) => same(o, x)) && was.every((o) => !hard(o, x) || o.reps < x.reps)), (x) => x.reps * 1000 + (type === 'assisted' ? -kg(x) : kg(x)))
    if (s) hit.set('reps', s)
  }
  const kinds = RANK.filter((k) => hit.has(k)); if (!kinds.length) return null
  const s = hit.get(kinds[0])!
  return { kind: kinds[0], kg: type === 'bodyweight' || type === 'duration' ? null : kg(s), reps: s.reps, also: kinds.slice(1) }
}

/** Sessions in a row, newest first, since this exercise last beat anything. */
export function sinceBetter(type: ExType, sessions: readonly (readonly DoneSet[])[]): number {
  let n = 0
  for (let i = 0; i < sessions.length - 1; i++, n++) if (beaten(type, sessions.slice(i + 1).flat(), sessions[i])) return n
  return n
}
/** So many sessions with nothing beaten is a lift that has stopped. */
export const STALL = 4
/** The lighter load worth trying once a lift has stopped, or null when it has not, or when load is not what it is measured by. */
export function lighter(type: ExType, sessions: readonly (readonly DoneSet[])[], step = 2.5): number | null {
  if (sessions.length <= STALL || sinceBetter(type, sessions) < STALL || (type !== 'weight' && type !== 'weighted')) return null
  const last = done(sessions[0]), kg = last.length ? Math.max(...last.map((s) => s.kg ?? 0)) : 0, unit = step > 0 ? step : 2.5
  const light = Math.round(Math.round((kg * 0.9) / unit) * unit * 100) / 100
  return light > 0 && light < kg ? light : null
}
/** What to try when it has. A suggestion: nothing changes until you type another number. */
export function stallAdvice(type: ExType, sessions: readonly (readonly DoneSet[])[], step = 2.5): string | null {
  if (sessions.length <= STALL || sinceBetter(type, sessions) < STALL) return null
  const lead = `Nothing beaten in ${STALL} sessions.`, light = lighter(type, sessions, step)
  if (light !== null) return `${lead} Try one lighter session at ${light} kg, then build back.`
  if (type === 'weight') return `${lead} Try a lighter session, then build back.`
  if (type === 'duration') return `${lead} Try shorter holds with one more set.`
  return `${lead} Try one set fewer today, then build back.`
}
