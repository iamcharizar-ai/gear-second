# STRONG // Gear Second

A neo-brutalist hypertrophy workout log. Named for Luffy's Gear Second: pump the blood, get stronger.

Built as a lean, one-person replacement for the core loop of big workout apps: **start a routine → log sets against last time → superset to save time → finish → see your records.** No social feed, no paywall, no rest timer, no set types (every set is a working set, taken to failure).

## What it does

- **Routines** with sets and a rep range per exercise, and supersets (link any exercise with the one below it; groups of 2+ run back to back).
- **Live workout** that survives closing the tab: every tap is saved on the device. The screen stays awake while you train.
- **PREVIOUS column** shows what you did last time for each set.
- **Double progression built in**: inside a rep range, if every set last time hit the top of the range the app suggests **+2.5 kg** and drops you back to the bottom of the range; otherwise it asks you to beat last time's reps. Suggestions sit in the inputs as placeholders, so ticking an empty set logs the suggestion.
- **Superset flow**: ticking a set jumps you to the same set of the partner exercise.
- **Records** on finish: heaviest weight, best estimated 1RM, best set volume, most reps, longest hold.
- **Muscle heatmap**: front/back anatomy (upper vs mid chest, all three delt heads, traps / mid back / lats / lower back, inner thigh, ...) coloured by weekly working sets, with a bar per muscle underneath against the 10-20 set target. Tap a muscle for its 12-week trend.
- **Stats tab**: week streak, 12-week duration / volume / reps / sets chart, workout calendar, and for 7 days / 30 days / 3 months / year: the muscle heatmap, a spider chart of muscle-group split vs the previous period, and your main exercises.
- **Exercise pages**: charts for heaviest weight, one rep max, best set volume, session volume and total reps; personal records; a set-records table (best weight per rep count); full history.
- **Workout detail**: muscles worked (heatmap + bars), records broken, every set.
- Exercise types: weight × reps, bodyweight reps, weighted bodyweight (log the added kg), assisted bodyweight, and timed holds. Custom exercises supported.
- Installable PWA, works offline. Changes queue and sync when you are back online; **History → Backup → Export** gives an offline copy.

## Run it

    npm install
    npm run dev      # http://localhost:5173
    npm run build

## Code map

- `src/lib/store.ts` — routines, history, the live workout; localStorage persistence and ledger sync
- `src/lib/stats.ts` — previous sets, progression targets, records
- `src/lib/supersets.ts` — superset grouping and list moves (shared by workout + routine editor)
- `src/lib/insights.ts` — periods, muscle/group distributions, weekly series, streaks, exercise metrics, set records
- `src/lib/anatomy.ts` — front/back anatomy adapted from [MuscleMap](https://github.com/Jsplice/MuscleMap) under the [MIT license](public/muscle-map-license.txt)
- `src/lib/theme.ts` — chart and heatmap colours (validated for colour-blind separation)
- `src/components/Charts.tsx` — bar, line, spider, calendar, muscle bars
- `src/data/exercises.ts` — the exercise library (ids are permanent: logs reference them)
- `src/data/templates.ts` — seeded routines
- `src/screens/` — Home, Stats, Workout, Session (finish summary), History, ExerciseDetail, RoutineEditor

## Cardio

**Second Wind**, the cardio side: a whole look, home, progress and history of its own inside this app (`?open=cardio` opens it, which is where Life OS's cardio row leads). Nothing about muscles shows in it, and its sessions are not in the workout history. It needs no gym session, and it decides everything: what to do, for how long, and what to set the machine to.

- `src/cardio/activities.ts`: the ways to do it (cycle, treadmill, cross trainer, stairs, ground sprints, boxing bag), each with how to set it up and what to set. **To add one, add an entry here**, and its id to a rotation in `coach.ts` if the coach may pick it by itself.
- `src/cardio/coach.ts`: the plan. Pure, and nothing about it is stored: the sessions done so far decide the next one. Mostly easy, one interval day a week from stage 3 (six days apart, never on leg day), five stages, a notch up or down from how each one felt, a stage back after two weeks away. `tools/cardio.test.mjs`.
- `src/cardio/WindHome.tsx`, `Scene.tsx`, `wind.css`: its home, progress and look. The wind button on Strong's home and Life OS's cardio row are the ways in; neither side shows the other's work.
- `src/screens/Cardio.tsx`: set-up, the timer (it survives a closed tab), how it felt.
- `src/cardio/route.ts`: the way to the review date: the stage, and the same session on the same machine once a month.

**With no gym**, the set-up screen has a Gym / No gym choice, remembered on the device: skipping rope, a no-kit room session and stairs, taking turns, with the room on leg days. The monthly check needs a machine that shows distance, so it waits for the gym.

**A session cut short** (under 80% of the plan and under 15 minutes) is kept as `cardio_part`: it counts towards the week for the share that was done, does not move the stage, leaves the day open, and does not tick Life OS. When the rest is done later that day, the parts together are the day's cardio. A **short session** (12 minutes) is there for a tight day. The **monthly check** is an easy 20 minutes on the same machine at the same settings; the distance is the result. Each machine remembers what it was last set to. Minutes the band saw elsewhere are read as context, are never added to the plan twice, and never move a stage.

The numbers are starting guesses for a beginner, not measurements: the talk test on the screen is the gauge.

A session is a `cardio` event; deleting one writes `cardio_delete`. The band usually records the same session, and it counts once (Pokedex `core/cardio.ts`, Life OS `bridge/cardio.ts`).

## Rest between sets

Ticking a set starts the rest by itself: 4 min after heavy leg and hinge work, 3 after other compounds, 2 after isolation and between the two moves of a superset. Three or more reps lost at the same load make it a minute longer, up to 5. `src/lib/rest.ts` decides (`tools/rest.test.mjs`), `src/components/RestBar.tsx` shows it with what is next, +30 s and skip; the next set can always be ticked early. It counts to a moment, so a locked phone or a reload changes nothing. The workout screen keeps the screen on; the sound is scheduled ahead on the audio clock, but whether a phone plays it with the screen off is up to the phone, and has not been tried on one.

## Lighter days and the review date

Home can start today's workout **lighter** (the same exercises, fewer sets, less load) or **short** (about ten sets, the big lifts first). The saved routine is not touched, and a lighter day never pulls the next suggestion down (`src/lib/easier.ts`). `src/lib/targets.ts` follows a few lifts that stand for the split, under normal sessions only, with an expected and a stretch set for the review date (an estimate, worked out again each time). Body measurements are optional, sit apart from strength and are `body_tape` events.

## The routine

The seeded weekly split (seven short sessions, specialised for side delts, upper chest, lats and mid/upper back) is explained exercise by exercise in [ROUTINE.md](ROUTINE.md). Home shows today's session; edit any routine freely, your edits are never overwritten by a later seed.

## Linked apps

Strong shares one append-only event ledger (a Supabase table) with **Life OS** (habits) and **Arbor** (calisthenics skill tree):

- Finishing a workout writes a `workout` event. Life OS ticks its Gym habit from it (and locks Gym from being ticked by hand).
- Finishing cardio writes a `cardio` event. It ticks the item with the id `cardio` in Life OS's plan, if there is one, and is the day's cardio in the Pokedex.
- Workouts, cardio and routines sync between your devices through the same ledger.
- The Arbor coach picks one or two calisthenics skills that need the gym each day; they appear as **Skill work** at the top of the workout, and ticking them logs the practice for Arbor.
- **Google Health (off):** Strong can send finished workouts to Google Health as Strength training sessions, but it is switched off because the Fitbit Air already logs each workout there. To use it: `VITE_HEALTH_PUSH=1` here, `WORKOUT_PUSH=on` in Life OS, and the daily cron back in its `vercel.json`. How it works: finished workouts go as Strength training sessions (sets in the notes). Strong only nudges Life OS (`/api/workout-push`, override the host with `VITE_LIFEOS_URL`); Life OS holds the Google sign-in, reads the workout from the ledger and sends it once. A daily Life OS run catches any nudge that never arrived. Setup is in Life OS's `server/workout-push.ts`.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (in `.env.local` and in the host's environment) to turn the link on. Without them the app is fully local.

`src/arbor-core/` is copied from the Arbor repo (`npm run core` there). Do not edit it here.
