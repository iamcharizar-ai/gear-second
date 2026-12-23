// How long to rest after a set, and what comes after it. Pure: the exercises and the sets already ticked decide, nothing is asked.
// Longer than about 60-90 s helps growth a little and nothing clear is gained far past that (Singer et al. 2024), so the heavy ones get the
// time it takes to do the next set as well, not the longest rest there is.
import type { Exercise, LiveExercise } from './types'

export const HEAVY = 240, COMPOUND = 180, ISOLATION = 120, PAIR = 120, MORE = 60, MOST = 300
/** Reps lost at the same load, from one set to the next, that say the last rest was too short. */
export const DROP = 3

const LEGS = /squat|leg[ -]press|deadlift|\brdl\b|lunge|hip[ -]thrust|hack|good[ -]morning/i
const NOT = /straight[ -]arm|upright[ -]row|calf/i
const BIG = /press|bench|\brow\b|pull[ -]?up|chin[ -]?up|pull[ -]?down|\bdip\b|push[ -]?up|muscle[ -]?up/i
export function restFor(def: Pick<Exercise, 'id' | 'name'>): number {
  const is = (r: RegExp) => r.test(def.name) || r.test(def.id)
  return is(NOT) ? ISOLATION : is(LEGS) ? HEAVY : is(BIG) ? COMPOUND : ISOLATION
}

/** The next set to do after `set` of the exercise `uid`: round a superset first, then the same exercise, then on down the list, then anything skipped. */
export function nextSet(list: readonly LiveExercise[], uid: string): { ex: LiveExercise; set: number } | null {
  const i = list.findIndex((e) => e.uid === uid), me = list[i]; if (!me) return null
  const group = me.superset ? list.filter((e) => e.superset === me.superset) : [me], at = group.indexOf(me)
  const round = [...group.slice(at + 1), ...group.slice(0, at + 1)], rest = [...list.slice(i + 1), ...list.slice(0, i)].filter((e) => !group.includes(e))
  for (const ex of [...round, ...rest]) { const set = ex.sets.findIndex((s) => !s.done); if (set >= 0) return { ex, set } }
  return null
}

/** Seconds of rest after ticking `set`, and whether some of it is there because the reps fell. null when nothing is left to rest for. */
export function restAfter(list: readonly LiveExercise[], uid: string, set: number, defOf: (id: string) => Pick<Exercise, 'id' | 'name'>): { sec: number; more: boolean } | null {
  const me = list.find((e) => e.uid === uid), next = nextSet(list, uid); if (!me || !next) return null
  const pair = me.superset !== null && next.ex !== me && next.ex.superset === me.superset
  const now = me.sets[set], was = me.sets.slice(0, set).reverse().find((s) => s.done), more = Boolean(was && now && was.kg === now.kg && Number(was.reps) - Number(now.reps) >= DROP)
  return { sec: Math.min(MOST, (pair ? PAIR : restFor(defOf(me.exerciseId))) + (more ? MORE : 0)), more }
}
