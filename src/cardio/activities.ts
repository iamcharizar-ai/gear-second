// The ways to do cardio. To add one (swimming, a rower), add an entry here and, when the coach may pick it by itself, its id to a
// rotation in coach.ts. Nothing else needs to change: the screens, the timer and the ledger row read this list.
//
// The numbers are starting guesses for somebody new to the machine. `n` is how many notches the coach has gone up (or down) from there,
// from how the sessions before felt; the talk test on the screen always wins over a number.
export type Mode = 'easy' | 'intervals'
/** What a stretch of a session asks: a gentle start, steady work, a hard effort, the breather after it, or a slow end. */
export type Phase = 'warm' | 'steady' | 'hard' | 'rest' | 'cool'
export interface Setting { label: string; value: string }
/** Something on the machine with a number, remembered from one session to the next. The first is the one that makes it harder or easier. */
export interface Dial { id: string; label: string; unit: string; min: number; max: number; step: number; /** the starting guess, when there is one */ from?: (mode: Mode, n: number) => number; /** set to you, not to the day */ fixed?: true }
export interface Activity {
  id: string
  name: string
  /** what kind of exercise this is in Google Health, so the band's copy of a session is recognised (Life OS bridge/cardio.ts) */
  google: string
  /** the word the game and Life OS show for it: run, cycle, machine, swim, row, aerobic */
  kind: string
  modes: Mode[]
  /** the first stage it is offered at */
  from: number
  /** it can be done in a hostel room or its building, with no gym */
  home?: true
  /** what it needs, when that is more than turning up */
  needs?: string
  /** getting set up, in order */
  setup: string[]
  /** what to set for a stretch */
  settings: (phase: Phase, n: number) => Setting[]
  /** what is worth remembering about how it was set */
  dials?: Dial[]
  /** intervals of its own shape, in place of the stage's: how many, how long hard, how long between */
  own?: (n: number) => { reps: number; hard: number; rest: number }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** A machine with levels: gentle, steady, hard, and easing off. */
const level = (phase: Phase, n: number, steady: number, hard: number): string =>
  String(phase === 'steady' ? clamp(steady + n, 1, 15) : phase === 'hard' ? clamp(hard + n, 3, 18) : clamp(3 + Math.min(0, n), 1, 3))
const LEVEL: Dial = { id: 'level', label: 'Level', unit: '', min: 1, max: 25, step: 1, from: (m, n) => (m === 'intervals' ? clamp(8 + n, 3, 18) : clamp(5 + n, 1, 15)) }

export const ACTIVITIES: Activity[] = [
  {
    id: 'cycle', name: 'Cycle', google: 'STATIONARY_BIKE', kind: 'cycle', modes: ['easy', 'intervals'], from: 1,
    setup: ['Stand beside it: the seat goes level with your hip bone.', 'Sit and push one pedal to the bottom. The knee stays slightly bent.', 'Press Start or just pedal, then set the level with + and −.'],
    settings: (p, n) => [{ label: 'Level', value: level(p, n, 5, 8) }, { label: 'Pedal turns / min', value: p === 'hard' ? '80–90' : p === 'steady' ? '70–80' : '60–70' }],
    dials: [LEVEL, { id: 'seat', label: 'Seat', unit: '', min: 1, max: 30, step: 1, fixed: true }],
  },
  {
    id: 'treadmill', name: 'Treadmill, uphill walk', google: 'INCLINE_WALK', kind: 'run', modes: ['easy'], from: 1,
    setup: ['Stand on the side rails and clip the safety cord to your shirt.', 'Press Start. Step on when the belt is moving slowly.', 'Raise the speed first, then the incline. Do not hold the rails: slow down instead.'],
    settings: (p, n) => [{ label: 'Incline', value: `${p === 'steady' ? clamp(8 + n, 3, 14) : 2}%` }, { label: 'Speed', value: `${p === 'steady' ? (5 + clamp(n, -2, 0) * 0.3).toFixed(1) : '4.0'} km/h` }],
    dials: [{ id: 'incline', label: 'Incline', unit: '%', min: 0, max: 15, step: 1, from: (_m, n) => clamp(8 + n, 3, 14) }, { id: 'speed', label: 'Speed', unit: ' km/h', min: 2, max: 8, step: 0.1, from: (_m, n) => Math.round((5 + clamp(n, -2, 0) * 0.3) * 10) / 10 }],
  },
  {
    id: 'cross', name: 'Cross trainer', google: 'ELLIPTICAL', kind: 'machine', modes: ['easy', 'intervals'], from: 1,
    setup: ['Hold the still handles and step on, one foot at a time. The pedals move.', 'Start striding forward, then take the moving handles.', 'Whole foot down, back straight. Set the level with + and −.'],
    settings: (p, n) => [{ label: 'Level', value: level(p, n, 5, 8) }, { label: 'Pace', value: p === 'hard' ? 'Quick' : p === 'steady' ? 'Smooth and steady' : 'Slow' }],
    dials: [LEVEL],
  },
  {
    id: 'stairs', name: 'Stairs', google: 'STAIRCLIMBER', kind: 'machine', modes: ['easy', 'intervals'], from: 1, home: true,
    setup: ['Pick a dry, lit staircase with a rail.', 'Whole foot on each step. Up is the work, down is the breather.', 'Walk down slowly, a hand near the rail.'],
    settings: (p, n) => [{ label: 'Climb', value: p === 'hard' ? (n > 1 ? 'Fast, every step' : 'Brisk, every step') : p === 'steady' ? (n < 0 ? 'Slow and even' : 'Steady and even') : p === 'rest' ? 'Walk down' : 'Slow' }],
  },
  {
    id: 'sprint', name: 'Ground sprints', google: 'TRACK_RUN', kind: 'run', modes: ['intervals'], from: 5, needs: 'Open, even ground and running shoes',
    setup: ['Walk, then jog, for the whole warm-up. Cold sprints pull muscles.', 'Mark a stretch you can run without turning or dodging.', 'Build up over a few steps. Go fast, not flat out.'],
    settings: (p) => [{ label: 'Go', value: p === 'hard' ? 'Fast, about 8 out of 10' : p === 'rest' ? 'Walk back' : p === 'warm' ? 'Walk, then jog' : 'Walk' }],
    own: (n) => ({ reps: clamp(6 + n, 5, 8), hard: 20, rest: 90 }),
  },
  {
    id: 'bag', name: 'Boxing bag', google: 'CARDIO_KICKBOXING', kind: 'aerobic', modes: ['intervals'], from: 3, needs: 'Hand wraps and gloves',
    setup: ['Wrap your hands, then gloves on.', 'Stand an arm’s length away, one foot forward, hands up.', 'Straight punches, straight wrists. Light and quick beats hard.'],
    settings: (p) => [{ label: 'Hands', value: p === 'hard' ? 'Keep punching, stay light' : p === 'rest' ? 'Down, walk around it' : p === 'warm' ? 'Shadow box, no bag' : 'Walk and shake out' }],
    own: (n) => ({ reps: clamp(4 + n, 3, 8), hard: 180, rest: 60 }),
  },
  {
    id: 'rope', name: 'Skipping rope', google: 'JUMPING_ROPE', kind: 'skip', modes: ['easy', 'intervals'], from: 1, home: true, needs: 'Your rope, shoes on and some headroom',
    setup: ['Stand on the middle of the rope: the handles reach your armpits.', 'Shoes on, on a floor with some give. Not on bare concrete.', 'Small hops on the front of the feet, wrists turning the rope. Stop for shin or calf pain.'],
    settings: (p, n) => [{ label: 'Rope', value: p === 'steady' ? `Skip ${n < 0 ? '20 s, march 40 s' : n === 0 ? '30 s, march 30 s' : n === 1 ? '45 s, march 30 s' : n === 2 ? '60 s, march 30 s' : '90 s, march 30 s'}, again and again` : p === 'hard' ? 'Skip quickly' : p === 'rest' ? 'March on the spot' : p === 'warm' ? 'March, then a few easy hops' : 'March slowly' }],
    own: (n) => ({ reps: clamp(8 + n, 6, 12), hard: 30, rest: 45 }),
  },
  {
    id: 'room', name: 'In your room, no kit', google: 'CARDIO_WORKOUT', kind: 'aerobic', modes: ['easy', 'intervals'], from: 1, home: true,
    setup: ['Clear about two steps of floor.', 'A low step or the bottom stair for step-ups.', 'No jumping needed, so it stays quiet.'],
    settings: (p) => [{ label: 'Moves', value: p === 'steady' ? 'A minute each, round and round: march high, step-ups, punch the air, step jacks' : p === 'hard' ? 'Fast step-ups or fast punches' : p === 'rest' ? 'March slowly' : p === 'warm' ? 'March, arm circles' : 'Walk and breathe out' }],
    own: (n) => ({ reps: clamp(6 + n, 5, 10), hard: 40, rest: 40 }),
  },
]
const BY_ID = new Map(ACTIVITIES.map((a) => [a.id, a]))
/** The activity of a session, also one logged by a newer version of this app that knows more of them. */
export const activityOf = (id: string): Activity => BY_ID.get(id) ?? { id, name: id, google: 'CARDIO_WORKOUT', kind: 'aerobic', modes: [], from: 99, setup: [], settings: () => [] }
/** What it can be swapped for today. */
export const choicesFor = (mode: Mode, stage: number, home = false): Activity[] => ACTIVITIES.filter((a) => a.modes.includes(mode) && a.from <= stage && (!home || a.home))
