// Core data model. Everything is plain JSON so it can move to the shared
// Supabase ledger later without reshaping.

export type Muscle =
  | 'chest-upper'
  | 'chest'
  | 'front-delts'
  | 'side-delts'
  | 'rear-delts'
  | 'traps'
  | 'upper-back'
  | 'lats'
  | 'lower-back'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'adductors'
  | 'hamstrings'
  | 'glutes'
  | 'calves'

/**
 * How a set is logged.
 *  weight     kg × reps
 *  bodyweight reps only
 *  weighted   added kg × reps (bodyweight not counted)
 *  assisted   assistance kg × reps (less is harder)
 *  duration   seconds
 */
export type ExType = 'weight' | 'bodyweight' | 'weighted' | 'assisted' | 'duration'

export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight' | 'smith' | 'ez-bar' | 'other'

export interface Exercise {
  id: string
  name: string
  type: ExType
  equipment: Equipment
  primary: Muscle[]
  secondary: Muscle[]
  custom?: boolean
}

/** One exercise slot in a routine. */
export interface RoutineItem {
  uid: string
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  /** exercises sharing a superset id are done back to back */
  superset: string | null
  note: string
}

export interface Routine {
  id: string
  name: string
  /** weekday this routine is scheduled on (0 = Sunday), if it is part of the weekly split */
  day?: number
  items: RoutineItem[]
  updatedAt: string
}

/** kg/reps are kept as typed text while a workout is live. */
export interface LiveSet {
  kg: string
  reps: string
  done: boolean
}

export interface LiveExercise {
  uid: string
  exerciseId: string
  repMin: number | null
  repMax: number | null
  superset: string | null
  note: string
  sets: LiveSet[]
}

export interface ActiveWorkout {
  /** a lighter day or a short one (lib/easier.ts); absent is a normal one */
  effort?: 'light' | 'short'
  id: string
  name: string
  routineId: string | null
  startedAt: string
  note: string
  exercises: LiveExercise[]
  /** the rest under way: after which exercise, since when (ms) and how long; `more` when it is longer because the reps fell */
  rest?: { uid: string; set: number; at: number; sec: number; more: boolean }
}

/** A logged set. `kg` is null for bodyweight/duration; `reps` holds seconds for duration. */
export interface DoneSet {
  kg: number | null
  reps: number
}

export interface DoneExercise {
  exerciseId: string
  superset: string | null
  note: string
  sets: DoneSet[]
}

/** A cardio session under way: what was decided when it began, and the clock. */
export interface ActiveCardio {
  id: string
  activity: string
  mode: 'easy' | 'intervals'
  stage: number
  notch: number
  /** absent is the full session */
  length?: 'short' | 'check'
  /** what the machine is set to for the work */
  dials?: Record<string, number>
  startedAt: string
  /** ms, set while paused */
  pausedAt: number | null
  /** ms spent paused so far */
  pausedMs: number
  /** seconds done, once it was ended: only how it felt is left to say */
  ended?: number
}

export interface Workout {
  effort?: 'light' | 'short'
  practiceDay?: string
  id: string
  name: string
  routineId: string | null
  startedAt: string
  finishedAt: string
  note: string
  exercises: DoneExercise[]
}
