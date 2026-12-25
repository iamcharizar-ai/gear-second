// Local-first store. Everything persists to localStorage on every change, so a
// closed tab or a dead battery mid-set loses nothing. When the shared ledger is
// configured (VITE_SUPABASE_*), finished workouts, routines and Arbor skill
// practice also travel through it: that is how the phone and the desktop share
// one history, how Life OS learns the gym session is done, and how the coach's
// add-on skills get here.
import { useSyncExternalStore } from 'react'
import { LIBRARY } from '../data/exercises'
import { RETIRED_SEEDS, SEED_ROUTINES, SEED_VERSION } from '../data/templates'
import { createLedger, type LedgerStatus } from '../arbor-core/ledger.ts'
import { practiceDate } from '../arbor-core/day.ts'
import { asArbor, dayISO, type LedgerEvent } from '../arbor-core/model.ts'
import { TRAINING_EVENTS, foldTraining, type Training } from '../arbor-core/flex.ts'
import { AIM_EVENT, aimRow, type Aim, type AimApp } from '../arbor-core/horizon.ts'
import { planFor } from '../arbor-core/coach.ts'
import { cleanName } from '../data/rewards'
import { GYM_WEEK } from '../arbor-core/schedule.ts'
import { SKILLS, SKILL_BY_ID } from '../arbor-core/skills.ts'
import { activityOf } from '../cardio/activities.ts'
import { blocksFor, decide, dialsFor, enough, secondsOf, type Band, type CardioSession, type Dials, type Feel, type Length, type Today } from '../cardio/coach.ts'
import { easier, type Effort } from './easier.ts'
import { TAPE_EVENT, foldTape, type Part, type TapeState } from './targets.ts'
import type { ActiveCardio, ActiveWorkout, Exercise, LiveExercise, Routine, Workout } from './types'

const K = {
  routines: 'gear2.routines.v1',
  workouts: 'gear2.workouts.v1',
  active: 'gear2.active.v1',
  custom: 'gear2.custom.v1',
  arbor: 'gear2.arbor.v1',
  seed: 'gear2.seed.v',
  published: 'gear2.published.v1',
  deleted: 'gear2.deleted.v1',
  cardio: 'gear2.cardio.v1',
  cardioActive: 'gear2.cardioactive.v1',
  band: 'gear2.band.v1',
  place: 'gear2.cardioPlace.v1',
  tape: 'gear2.tape.v1',
} as const

export interface State {
  routines: Routine[]
  workouts: Workout[] // newest first
  active: ActiveWorkout | null
  custom: Exercise[]
  cardio: CardioSession[] // newest first
  cardioActive: ActiveCardio | null
  /** whether there is no gym for cardio just now; kept on this device */
  cardioHome: boolean
  /** Arbor skill progress + today's plan, folded from the ledger */
  arbor: Training
  /** a day's cardio as Google Health has it, for the last few weeks: context, never a session of ours */
  band: Record<string, Band[string] & { at: string }>
  /** body measurements, if any were wanted */
  tape: TapeState
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* quota / private mode — state still lives in memory */
  }
}

/**
 * Bring the routine list up to the current seed version without touching
 * anything you made or edited: new seeds are added if their id is missing,
 * retired seeds are removed only if still exactly as shipped.
 */
function seeded(routines: Routine[] | null): Routine[] {
  if (!routines) return SEED_ROUTINES
  if (read<number>(K.seed, 1) >= SEED_VERSION) return routines
  const kept = routines.filter((r) => RETIRED_SEEDS[r.id] !== r.updatedAt)
  const have = new Set(kept.map((r) => r.id))
  return [...SEED_ROUTINES.filter((r) => !have.has(r.id)), ...kept]
}

function load(): State {
  const routines = seeded(read<Routine[] | null>(K.routines, null))
  write(K.routines, routines)
  write(K.seed, SEED_VERSION)
  return {
    routines,
    workouts: read<Workout[]>(K.workouts, []),
    active: read<ActiveWorkout | null>(K.active, null),
    custom: read<Exercise[]>(K.custom, []),
    cardio: read<unknown[]>(K.cardio, []).filter(validCardio),
    cardioActive: read<ActiveCardio | null>(K.cardioActive, null),
    arbor: asArbor(read<unknown>(K.arbor, null)),
    band: read<State['band']>(K.band, {}),
    cardioHome: read<boolean>(K.place, false) === true,
    tape: read<TapeState>(K.tape, {}),
  }
}

// what another device or a backup file says a session was: read, not trusted
function validCardio(c: unknown): c is CardioSession {
  const o = c as Partial<CardioSession> | null
  return !!o && typeof o === 'object' && typeof o.id === 'string' && o.id !== '' && typeof o.activity === 'string' && (o.mode === 'easy' || o.mode === 'intervals') &&
    [o.stage, o.planned, o.minutes].every((n) => typeof n === 'number' && Number.isFinite(n)) && [o.startedAt, o.finishedAt].every((t) => typeof t === 'string' && Number.isFinite(Date.parse(t))) &&
    typeof o.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.day) && (o.feel === 'easy' || o.feel === 'right' || o.feel === 'hard')
}
const newestCardio = (list: CardioSession[]) => list.slice().sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))

let state: State = load()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const getState = () => state
export const useStore = () => useSyncExternalStore(subscribe, getState)

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  if ('routines' in patch) write(K.routines, state.routines)
  if ('workouts' in patch) write(K.workouts, state.workouts)
  if ('active' in patch) write(K.active, state.active)
  if ('custom' in patch) write(K.custom, state.custom)
  if ('cardio' in patch) write(K.cardio, state.cardio)
  if ('cardioActive' in patch) write(K.cardioActive, state.cardioActive)
  if ('arbor' in patch) write(K.arbor, state.arbor)
  if ('band' in patch) write(K.band, state.band)
  if ('cardioHome' in patch) write(K.place, state.cardioHome)
  if ('tape' in patch) write(K.tape, state.tape)
  emit()
}

// Another tab (or the installed PWA next to a browser tab) changed something.
window.addEventListener('storage', (e) => {
  if (e.key && (Object.values(K) as string[]).includes(e.key)) {
    state = load()
    emit()
  }
})

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))
    .replace(/-/g, '')
    .slice(0, 10)

// ── exercises ───────────────────────────────────────────────────────────────
const LIB_BY_ID = new Map(LIBRARY.map((e) => [e.id, e]))
const UNKNOWN: Exercise = { id: 'unknown', name: 'Unknown exercise', type: 'weight', equipment: 'other', primary: [], secondary: [] }

export function exerciseById(id: string, s: State = state): Exercise {
  return LIB_BY_ID.get(id) ?? s.custom.find((e) => e.id === id) ?? { ...UNKNOWN, id }
}
export const allExercises = (s: State = state) => [...LIBRARY, ...s.custom]

export function addCustomExercise(ex: Omit<Exercise, 'id' | 'custom'>): Exercise {
  const made: Exercise = { ...ex, id: 'custom-' + uid(), custom: true }
  set({ custom: [...state.custom, made] })
  return made
}

// ── shared ledger ───────────────────────────────────────────────────────────
let sync: { status: LedgerStatus; pending: number } = { status: 'off', pending: 0 }
const syncListeners = new Set<() => void>()
export const useSync = () =>
  useSyncExternalStore((l) => { syncListeners.add(l); return () => { syncListeners.delete(l) } }, () => sync)

const sortNewest = (list: Workout[]) => list.slice().sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : -1))

/** The summary shape Life OS already understands for a `workout` event. */
function lifeOsSummary(w: Workout) {
  const sets = w.exercises.flatMap((e) => e.sets)
  const muscles = [...new Set(w.exercises.flatMap((e) => exerciseById(e.exerciseId).primary))]
  return {
    id: w.id,
    name: w.name,
    startedAt: w.startedAt,
    finishedAt: w.finishedAt,
    durationMin: Math.round((new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 60000),
    totalSets: sets.length,
    totalReps: sets.reduce((n, x) => n + x.reps, 0),
    volumeKg: Math.round(sets.reduce((n, x) => n + (x.kg ?? 0) * x.reps, 0)),
    muscles,
    exercises: w.exercises.map((e) => {
      const ex = exerciseById(e.exerciseId)
      return { name: ex.name, kind: ex.type, sets: e.sets.map((x) => ({ weight: x.kg ?? 0, reps: x.reps })) }
    }),
  }
}

/**
 * The exercises a workout used, as Vitals needs them for its training charts:
 * name, how sets are logged and which muscles they work. Sent with every
 * workout because custom exercises exist only on the device that made them.
 */
function libraryOf(w: Workout) {
  return Object.fromEntries(
    [...new Set(w.exercises.map((e) => e.exerciseId))].map((id) => {
      const ex = exerciseById(id)
      return [id, { name: ex.name, type: ex.type, primary: ex.primary, secondary: ex.secondary }]
    }),
  )
}

function publishWorkout(w: Workout) {
  ledger.emit(
    'workout',
    { type: w.name, at: w.finishedAt, session: JSON.stringify(lifeOsSummary(w)), gear: JSON.stringify(w), lib: JSON.stringify(libraryOf(w)) },
    w.practiceDay ?? dayISO(new Date(w.finishedAt)),
  )
  write(K.published, [...new Set([...read<string[]>(K.published, []), w.id])])
}

/** Cut shorter than this and short of its plan, a session is kept here and tells nobody else it was done: Life OS and the game take a `cardio` row for the day's cardio. */
const REAL_MIN = 15
const CARDIO_PART = 'cardio_part'
/** `whole`: it is part of a day that is done, though it is short by itself. `min`, `kind` and `google` are what Life OS and the game read (Pokedex core/cardio.ts, Life OS bridge/cardio.ts); `json` is the session itself, for Strong on another device. */
function publishCardio(c: CardioSession, whole = false) {
  const a = activityOf(c.activity)
  ledger.emit(whole || enough(c) || c.minutes >= REAL_MIN ? 'cardio' : CARDIO_PART, { id: c.id, min: c.minutes, kind: a.kind, google: a.google, at: c.finishedAt, json: JSON.stringify(c) }, c.day)
  write(K.published, [...new Set([...read<string[]>(K.published, []), c.id])])
}

function onLedgerEvents(events: LedgerEvent[], boot: boolean) {
  const patch: Partial<State> = {}
  const deleted = new Set(read<string[]>(K.deleted, []))
  const seen = new Set(read<string[]>(K.published, []))
  let workouts = state.workouts
  let routines = state.routines
  let cardio = state.cardio
  let band = state.band

  for (const ev of events) {
    const p = ev.payload ?? {}
    if (ev.type === 'workout' && typeof p.gear === 'string') {
      try {
        const w = JSON.parse(p.gear) as Workout
        seen.add(w.id)
        if (!deleted.has(w.id) && !workouts.some((x) => x.id === w.id)) workouts = [...workouts, w]
      } catch { /* malformed — skip */ }
    } else if (ev.type === 'workout_delete') {
      const id = String(p.id ?? '')
      deleted.add(id)
      workouts = workouts.filter((w) => w.id !== id)
    } else if (ev.type === 'vitals') {
      // a row holds only what changed: one without cardio says nothing about it
      if (typeof p.cardioMin === 'number' && Number.isFinite(p.cardioMin) && !(band[ev.day] && band[ev.day].at >= ev.at)) band = { ...band, [ev.day]: { min: Math.min(600, Math.max(0, p.cardioMin)), ...(typeof p.cardioKinds === 'string' ? { kinds: p.cardioKinds } : {}), at: ev.at } }
    } else if ((ev.type === 'cardio' || ev.type === CARDIO_PART) && typeof p.json === 'string') {
      try {
        const c: unknown = JSON.parse(p.json)
        if (!validCardio(c)) continue
        seen.add(c.id)
        if (!deleted.has(c.id) && !cardio.some((x) => x.id === c.id)) cardio = [...cardio, c]
      } catch { /* malformed — skip */ }
    } else if (ev.type === 'cardio_delete') {
      const id = String(p.id ?? '')
      deleted.add(id)
      cardio = cardio.filter((c) => c.id !== id)
    } else if (ev.type === 'routine') {
      const id = String(p.id ?? '')
      const mine = routines.find((r) => r.id === id)
      if (mine && mine.updatedAt >= ev.at) continue // local copy is the same or newer
      if (p.deleted) routines = routines.filter((r) => r.id !== id)
      else if (typeof p.json === 'string') {
        try {
          const r = { ...(JSON.parse(p.json) as Routine), updatedAt: ev.at }
          routines = mine ? routines.map((x) => (x.id === id ? r : x)) : [...routines, r]
        } catch { /* malformed — skip */ }
      }
    }
  }
  if (workouts !== state.workouts) patch.workouts = sortNewest(workouts)
  if (cardio !== state.cardio) patch.cardio = newestCardio(cardio)
  if (routines !== state.routines) patch.routines = routines
  // only the last weeks decide anything
  if (band !== state.band) patch.band = Object.fromEntries(Object.entries(band).sort().slice(-60))
  const tape = foldTape(state.tape, events)
  if (tape !== state.tape) patch.tape = tape
  const arbor = foldTraining(state.arbor, events)
  if (arbor !== state.arbor) patch.arbor = arbor
  write(K.deleted, [...deleted])
  write(K.published, [...seen])
  if (Object.keys(patch).length) set(patch)

  // First sync: publish workouts logged on this device before sync existed.
  if (boot) for (const w of state.workouts) if (!seen.has(w.id)) publishWorkout(w)
  if (boot) for (const c of state.cardio) if (!seen.has(c.id)) publishCardio(c)
}

const LEDGER_OFF = import.meta.env.VITE_SUPABASE_DISABLE === '1'
const ledger = createLedger({
  // VITE_SUPABASE_DISABLE=1 forces local-only mode even when keys are present,
  // so dev / test runs can never write to the real ledger.
  url: LEDGER_OFF ? undefined : (import.meta.env.VITE_SUPABASE_URL as string | undefined),
  key: LEDGER_OFF ? undefined : (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined),
  app: 'strong',
  types: [...TRAINING_EVENTS, 'cardio', CARDIO_PART, 'cardio_delete', 'routine', 'vitals', TAPE_EVENT],
  onEvents: onLedgerEvents,
  onStatus: (status, pending) => {
    sync = { status, pending }
    syncListeners.forEach((l) => l())
  },
})
ledger.start()

// ── Google Health ───────────────────────────────────────────────────────────
// Life OS holds the Google sign-in and reads each finished workout from the ledger (api/workout-push there),
// so all Strong does is nudge it once the workout row has had time to land. The call changes nothing it
// has already sent, so extra nudges are harmless; a missed one is caught by Life OS's daily run.
const LIFEOS_URL = ((import.meta.env.VITE_LIFEOS_URL as string | undefined) ?? 'https://redesign-life-os-ui.vercel.app').replace(/\/$/, '')
// Off unless VITE_HEALTH_PUSH=1: the Fitbit Air already logs each workout in Google Health, so a second copy would be a duplicate.
const HEALTH_PUSH = import.meta.env.VITE_HEALTH_PUSH === '1' && !LEDGER_OFF && Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
let healthTimer: ReturnType<typeof setTimeout> | undefined
function pingHealth(delayMs: number) {
  if (!HEALTH_PUSH) return
  clearTimeout(healthTimer)
  healthTimer = setTimeout(() => { fetch(`${LIFEOS_URL}/api/workout-push`, { method: 'POST', keepalive: true }).catch(() => {}) }, delayMs)
}
pingHealth(8_000) // anything finished while offline or closed
window.addEventListener('online', () => pingHealth(3_000))

// ── routines ────────────────────────────────────────────────────────────────
export function saveRoutine(r: Routine) {
  const next = { ...r, updatedAt: new Date().toISOString() }
  const exists = state.routines.some((x) => x.id === r.id)
  set({ routines: exists ? state.routines.map((x) => (x.id === r.id ? next : x)) : [...state.routines, next] })
  ledger.emit('routine', { id: next.id, json: JSON.stringify(next) })
}
export function deleteRoutine(id: string) {
  set({ routines: state.routines.filter((r) => r.id !== id) })
  ledger.emit('routine', { id, deleted: true })
}

/** Weekly-split routines in cycle order (Monday first). */
export const cycleRoutines = (s: State = state): Routine[] =>
  s.routines.filter((r) => r.day != null).sort((a, b) => ((a.day as number) + 6) % 7 - ((b.day as number) + 6) % 7)

/**
 * The next routine in the split. It follows the last workout you finished, not the
 * calendar, so a missed day never skips a muscle group.
 */
export const todaysRoutine = (s: State = state): Routine | undefined => {
  const cycle = cycleRoutines(s)
  if (!cycle.length) return undefined
  const lastIdx = s.workouts.reduce((found, w) => {
    if (found !== -1) return found
    return cycle.findIndex((r) => r.id === w.routineId)
  }, -1)
  return cycle[(lastIdx + 1) % cycle.length]
}

const gymDayOf = (s: State) => {
  const r = todaysRoutine(s)
  return r ? GYM_WEEK.find((g) => g.routineId === r.id) : undefined
}

// ── live workout ────────────────────────────────────────────────────────────
export function blankExercise(exerciseId: string, sets = 3): LiveExercise {
  return {
    uid: uid(),
    exerciseId,
    repMin: null,
    repMax: null,
    superset: null,
    note: '',
    sets: Array.from({ length: sets }, () => ({ kg: '', reps: '', done: false })),
  }
}

/** The big lifts of a routine: more than one muscle works. */
export const isBig = (id: string): boolean => exerciseById(id).secondary.length > 0
export function startWorkout(routineId: string | null, effort?: Effort) {
  const routine = routineId ? state.routines.find((r) => r.id === routineId) : null, items = routine?.items ?? []
  const active: ActiveWorkout = {
    ...(routine && effort ? { effort } : {}),
    id: uid(),
    name: routine ? cleanName(routine.name) : 'Workout',
    routineId: routine?.id ?? null,
    startedAt: new Date().toISOString(),
    note: '',
    exercises: (effort ? easier(items, effort, isBig) : items).map((it) => ({
      uid: uid(),
      exerciseId: it.exerciseId,
      repMin: it.repMin,
      repMax: it.repMax,
      superset: it.superset,
      note: it.note,
      sets: Array.from({ length: Math.max(1, it.sets) }, () => ({ kg: '', reps: '', done: false })),
    })),
  }
  set({ active })
}

export function updateActive(fn: (w: ActiveWorkout) => ActiveWorkout) {
  if (state.active) set({ active: fn(state.active) })
}

export const discardWorkout = () => set({ active: null })

/** Keep only completed sets. Returns the saved workout, or null if nothing was done. */
export function finishWorkout(): Workout | null {
  const a = state.active
  if (!a) return null
  const exercises = a.exercises
    .map((e) => ({
      exerciseId: e.exerciseId,
      superset: e.superset,
      note: e.note.trim(),
      sets: e.sets
        .filter((s) => s.done && s.reps !== '')
        .map((s) => ({ kg: s.kg === '' ? null : Number(s.kg), reps: Number(s.reps) })),
    }))
    .filter((e) => e.sets.length > 0)
  if (!exercises.length) return null
  const w: Workout = {
    ...(a.effort ? { effort: a.effort } : {}),
    id: a.id,
    name: a.name.trim() || 'Workout',
    routineId: a.routineId,
    startedAt: a.startedAt,
    finishedAt: new Date().toISOString(),
    practiceDay: practiceDate(),
    note: a.note.trim(),
    exercises,
  }
  set({ workouts: [w, ...state.workouts], active: null })
  publishWorkout(w) // → history on other devices, and the Gym tick in Life OS
  pingHealth(6_000) // → Google Health, once the row above is in the ledger
  return w
}

export function deleteWorkout(id: string) {
  const w = state.workouts.find((x) => x.id === id)
  set({ workouts: state.workouts.filter((x) => x.id !== id) })
  write(K.deleted, [...new Set([...read<string[]>(K.deleted, []), id])])
  ledger.emit('workout_delete', { id })
  // If that was the only session of its day, un-tick the day in Life OS too.
  if (w) {
    const day = w.practiceDay ?? dayISO(new Date(w.finishedAt))
    if (!state.workouts.some((x) => (x.practiceDay ?? dayISO(new Date(x.finishedAt))) === day)) ledger.emit('workout_clear', {}, day)
  }
}

// ── cardio ──────────────────────────────────────────────────────────────────
const LEGS = new Set(['quads', 'hamstrings', 'glutes'])
const isLegs = (ids: string[], s: State) => ids.length > 0 && ids.filter((id) => exerciseById(id, s).primary.some((m) => LEGS.has(m))).length * 2 >= ids.length
/** Does today's gym session train legs: the one done, or else the one that is next. */
export function legDay(s: State = state): boolean {
  const done = s.workouts.filter((w) => (w.practiceDay ?? dayISO(new Date(w.finishedAt))) === practiceDate())
  if (done.length) return done.some((w) => isLegs(w.exercises.map((e) => e.exerciseId), s))
  return isLegs((todaysRoutine(s)?.items ?? []).map((i) => i.exerciseId), s)
}
export const cardioToday = (s: State = state): Today => decide(s.cardio, practiceDate(), legDay(s), s.band, s.cardioHome)
export const cardioBlocks = (a: ActiveCardio) => blocksFor(a.mode, a.stage, a.activity, a.notch, a.length)
/** What to set a machine to today, as it was left. */
export const cardioDials = (activity: string, t: Pick<Today, 'mode' | 'notch'>, s: State = state): Dials => dialsFor(s.cardio, activityOf(activity), t.mode, t.notch[t.mode], practiceDate())
/** Seconds done, the pauses left out, and never more than the plan. */
export const cardioElapsed = (a: ActiveCardio, now = Date.now()) => a.ended ?? Math.max(0, Math.min(secondsOf(cardioBlocks(a)), ((a.pausedAt ?? now) - Date.parse(a.startedAt) - a.pausedMs) / 1000))
/** Shorter than this is a false start: nothing is kept. */
export const CARDIO_MIN_SEC = 300

export function startCardio(t: Pick<Today, 'mode' | 'stage' | 'notch'>, activity: string, dials: Dials, length: Length = 'full') {
  set({ cardioActive: { id: uid(), activity, mode: length === 'full' ? t.mode : 'easy', stage: t.stage, notch: t.notch[length === 'full' ? t.mode : 'easy'], dials, ...(length === 'full' ? {} : { length }), startedAt: new Date().toISOString(), pausedAt: null, pausedMs: 0 } })
}
export function pauseCardio(on: boolean) {
  const a = state.cardioActive
  if (!a || a.ended !== undefined || on === (a.pausedAt !== null)) return
  set({ cardioActive: on ? { ...a, pausedAt: Date.now() } : { ...a, pausedMs: a.pausedMs + Date.now() - a.pausedAt!, pausedAt: null } })
}
/** The clock stops here; how it felt is asked next. */
export function endCardio() {
  const a = state.cardioActive
  if (a && a.ended === undefined) set({ cardioActive: { ...a, ended: cardioElapsed(a) } })
}
/** The machine was turned up or down on the way: what it is really at is what is remembered. */
export function setCardioDial(id: string, v: number) {
  if (state.cardioActive) set({ cardioActive: { ...state.cardioActive, dials: { ...state.cardioActive.dials, [id]: v } } })
}
export const discardCardio = () => set({ cardioActive: null })
export const setCardioHome = (on: boolean) => set({ cardioHome: on })
export function logCardio(feel: Feel, km?: number): CardioSession | null {
  const a = state.cardioActive
  if (!a) return null
  const sec = cardioElapsed(a), from = new Date(a.startedAt)
  const c: CardioSession = {
    id: a.id, activity: a.activity, mode: a.mode, stage: a.stage, planned: Math.round(secondsOf(cardioBlocks(a)) / 60), minutes: Math.round(sec / 60),
    // when it was really over, also when the phone was only picked up again hours later
    startedAt: a.startedAt, finishedAt: new Date(from.getTime() + a.pausedMs + sec * 1000).toISOString(), day: practiceDate(from), feel,
    ...(a.dials && Object.keys(a.dials).length ? { dials: a.dials } : {}), ...(a.length === 'short' ? { short: true as const } : {}), ...(a.length === 'check' ? { check: true as const } : {}), ...(km !== undefined && km > 0 && km < 100 ? { km } : {}),
  }
  set({ cardio: newestCardio([c, ...state.cardio]), cardioActive: null })
  publishCardio(c)
  // two halves make a day: the parts so far, told again under the same ids as the cardio they turned out to be
  if (!enough(c) && decide(state.cardio, c.day, false, {}, state.cardioHome).doneToday) for (const x of state.cardio) if (x.day === c.day && !enough(x) && x.minutes < REAL_MIN) publishCardio(x, true)
  return c
}
export function deleteCardio(id: string) {
  set({ cardio: state.cardio.filter((c) => c.id !== id) })
  write(K.deleted, [...new Set([...read<string[]>(K.deleted, []), id])])
  ledger.emit('cardio_delete', { id })
}

// ── the review date ─────────────────────────────────────────────────────────
export function setAim(app: AimApp, aim: Pick<Aim, 'from' | 'by' | 'pick'>) {
  set({ arbor: foldTraining(state.arbor, [ledger.emit(AIM_EVENT, aimRow(app, aim), practiceDate())]) })
}
/** A body measurement for today, or the day's taken back. */
export function logTape(part: Part, cm: number | null) {
  set({ tape: foldTape(state.tape, [ledger.emit(TAPE_EVENT, cm === null ? { part, gone: true } : { part, cm }, practiceDate())]) })
}

// ── Arbor add-ons ───────────────────────────────────────────────────────────
/** Skills the coach wants practised in the gym today. Publishes the plan if no device has yet. */
export function gymSkillsToday(s: State = state) {
  const day = practiceDate()
  const { plan } = planFor(SKILLS, s.arbor, day, gymDayOf(s))
  return plan.gym.map((id) => SKILL_BY_ID.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
}

export function ensurePlanPublished() {
  const day = practiceDate()
  const { plan, frozen } = planFor(SKILLS, state.arbor, day, gymDayOf(state))
  if (frozen || sync.status !== 'live') return // wait until we know nobody else already published one
  const ev = ledger.emit('plan', { morning: JSON.stringify(plan.morning), gym: JSON.stringify(plan.gym) }, day)
  set({ arbor: foldTraining(state.arbor, [ev]) })
}

/** Mark a skill practised today (optionally with a new best value), or undo it. */
export function logSkill(skillId: string, done: boolean, value?: number) {
  const skill = SKILL_BY_ID.get(skillId)
  if (!skill) return
  const payload: LedgerEvent['payload'] = { skillId, done }
  if (done && typeof value === 'number' && Number.isFinite(value)) {
    payload.value = value
    payload.kind = skill.unit ? 'cur' : 'lvl'
  }
  const ev = ledger.emit('skill', payload, practiceDate())
  set({ arbor: foldTraining(state.arbor, [ev]) })
}

// ── backup ──────────────────────────────────────────────────────────────────
export function exportData(): string {
  const { routines, workouts, custom, cardio } = state
  return JSON.stringify({ app: 'gear-second', version: 1, exportedAt: new Date().toISOString(), routines, workouts, custom, cardio }, null, 1)
}

// A backup is a file anyone can edit, and the stats, the Life OS summary and the ledger all trust
// what is stored. So every record is checked for the fields those read before anything is saved
// or published; records that fail are skipped, never half-applied.
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isTime = (v: unknown): v is string => isStr(v) && Number.isFinite(new Date(v).getTime())
const strs = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr)
const EX_TYPES: readonly string[] = ['weight', 'bodyweight', 'weighted', 'assisted', 'duration']
const EX_EQUIPMENT: readonly string[] = ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'smith', 'ez-bar', 'other']

const validWorkout = (w: unknown): w is Workout =>
  isObj(w) && isStr(w.id) && w.id !== '' && isStr(w.name) && isStr(w.note) && isTime(w.startedAt) && isTime(w.finishedAt) &&
  (w.routineId == null || isStr(w.routineId)) &&
  Array.isArray(w.exercises) &&
  w.exercises.every(
    (e) => isObj(e) && isStr(e.exerciseId) && Array.isArray(e.sets) && e.sets.every((x) => isObj(x) && (x.kg === null || isNum(x.kg)) && isNum(x.reps)),
  )

const validRoutine = (r: unknown): r is Routine =>
  isObj(r) && isStr(r.id) && r.id !== '' && isStr(r.name) && isTime(r.updatedAt) && Array.isArray(r.items) &&
  r.items.every((i) => isObj(i) && isStr(i.exerciseId) && isNum(i.sets) && isNum(i.repMin) && isNum(i.repMax))

const validExercise = (c: unknown): c is Exercise =>
  isObj(c) && isStr(c.id) && c.id !== '' && isStr(c.name) && isStr(c.type) && EX_TYPES.includes(c.type) && isStr(c.equipment) && EX_EQUIPMENT.includes(c.equipment) && strs(c.primary) && strs(c.secondary)

/** Returns a message to show, or null for a clean import. */
export function importData(text: string): string | null {
  try {
    const d = JSON.parse(text)
    if (d?.app !== 'gear-second' || !Array.isArray(d.workouts) || !Array.isArray(d.routines)) return 'Not a Gear Second backup file.'
    const rawCustom: unknown[] = Array.isArray(d.custom) ? d.custom : []
    const workouts: Workout[] = d.workouts.filter(validWorkout)
    const routines: Routine[] = d.routines.filter(validRoutine)
    const custom: Exercise[] = rawCustom.filter(validExercise)
    const rawCardio: unknown[] = Array.isArray(d.cardio) ? d.cardio : []
    const cardio = rawCardio.filter(validCardio)
    const skipped = rawCardio.length - cardio.length + d.workouts.length - workouts.length + (d.routines.length - routines.length) + (rawCustom.length - custom.length)

    // an id already stored, or repeated within the file, is kept once
    const firstSeen = <T extends { id: string }>(items: T[], have: Iterable<string>): T[] => {
      const taken = new Set(have)
      return items.filter((x) => (taken.has(x.id) ? false : (taken.add(x.id), true)))
    }
    const fresh = firstSeen(workouts, state.workouts.map((w) => w.id))
    const freshCardio = firstSeen(cardio, state.cardio.map((c) => c.id))
    set({
      cardio: newestCardio([...state.cardio, ...freshCardio]),
      workouts: sortNewest([...state.workouts, ...fresh]),
      routines: [...state.routines, ...firstSeen(routines, state.routines.map((r) => r.id))],
      custom: [...state.custom, ...firstSeen(custom, state.custom.map((c) => c.id))],
    })
    for (const w of fresh) publishWorkout(w)
    for (const c of freshCardio) publishCardio(c)
    return skipped ? `Backup imported. Skipped ${skipped} record${skipped === 1 ? '' : 's'} that could not be read.` : null
  } catch {
    return 'Could not read that file.'
  }
}
