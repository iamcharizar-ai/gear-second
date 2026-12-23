import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from './lib/store'
import { ConfirmHost } from './components/Confirm'
import { History as HistoryIcon, House, Play } from 'lucide-react'
import { Home } from './screens/Home'
import { History } from './screens/History'
import { WorkoutScreen } from './screens/Workout'
import { Session } from './screens/Session'
import { CardioSessionScreen } from './screens/Cardio'
import { RestBar } from './components/RestBar'
import { WindHome } from './cardio/WindHome'
import './cardio/wind.css'
import { ExerciseDetail } from './screens/ExerciseDetail'
import { Targets } from './screens/Targets'
import { RoutineEditor } from './screens/RoutineEditor'

type View =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'targets' }
  | { name: 'workout' }
  // the cardio side, Second Wind: its home, and a session
  | { name: 'cardio'; tab?: 'today' | 'progress' }
  | { name: 'cardio-session' }
  | { name: 'session'; id: string; celebrate?: boolean }
  | { name: 'exercise'; id: string }
  | { name: 'routine'; id: string | null }

const keyOf = (v: View) => JSON.stringify(v)

/**
 * Screens are entries in the browser history, so the phone's back gesture and
 * the in-app back arrows behave the same. Scroll position is remembered per
 * screen (coming back from an exercise's history drops you where you were in
 * the workout).
 */
export default function App() {
  const s = useStore()
  const [view, setView] = useState<View>(() => {
    // A reload keeps history.state; the "workout complete" moment should only show once.
    // Life OS's cardio row opens it here
    if (!history.state?.view && new URLSearchParams(location.search).get('open') === 'cardio') return { name: 'cardio' }
    const v = (history.state?.view as View) ?? { name: 'home' }
    // the Stats screen moved to Vitals: an old history entry for it lands on Home
    if ((v.name as string) === 'stats') return { name: 'home' }
    return v.name === 'session' && v.celebrate ? { name: 'home' } : v
  })
  const scrolls = useRef(new Map<string, number>())
  const restore = useRef<number | null>(0)
  const viewRef = useRef(view)
  viewRef.current = view

  useEffect(() => {
    // opened straight on cardio from Life OS: Home stands behind it, so back leads there
    if (viewRef.current.name === 'cardio' && !history.state?.view) { history.replaceState({ view: { name: 'home' } }, ''); history.pushState({ view: viewRef.current }, ''); return }
    history.replaceState({ view: viewRef.current }, '')
  }, [])

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      scrolls.current.set(keyOf(view), window.scrollY)
      let next = (e.state?.view as View) ?? { name: 'home' }
      if ((next.name as string) === 'stats') next = { name: 'home' }
      restore.current = scrolls.current.get(keyOf(next)) ?? 0
      setView(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [view])

  useLayoutEffect(() => {
    if (restore.current != null) {
      window.scrollTo(0, restore.current)
      restore.current = null
    }
  }, [view])

  const go = useCallback((next: View, replace = false) => {
    scrolls.current.set(keyOf(view), window.scrollY)
    restore.current = 0
    if (replace) history.replaceState({ view: next }, '')
    else history.pushState({ view: next }, '')
    setView(next)
  }, [view])
  const back = useCallback(() => {
    if (history.state?.view && history.length > 1 && view.name !== 'home') history.back()
    else go({ name: 'home' }, true)
  }, [go, view.name])

  // A workout screen with no workout (finished in another tab) falls back home.
  const shown: View = view.name === 'workout' && !s.active ? { name: 'home' } : view

  const openExercise = (id: string) => go({ name: 'exercise', id })
  const openSession = (id: string) => go({ name: 'session', id })
  const editRoutine = (id: string | null) => go({ name: 'routine', id })

  // the cardio side has a look of its own, down to the colour of the phone's own bar
  const wind = shown.name === 'cardio' || shown.name === 'cardio-session'
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('wind-on', wind)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', wind ? '#d3ecff' : '#f4efe6')
    document.title = wind ? 'Second Wind' : 'STRONG'
  }, [wind])

  const tabs = shown.name === 'home' || shown.name === 'history'

  return (
    <div className={`app ${tabs ? 'has-tabs' : ''} ${wind ? 'wind' : ''}`}>
      {shown.name === 'home' && <Home onOpenWorkout={() => go({ name: 'workout' })} onOpenCardio={() => go({ name: 'cardio' })} onEditRoutine={editRoutine} onOpenSession={openSession} onOpenTargets={() => go({ name: 'targets' })} />}
      {shown.name === 'targets' && <Targets onBack={back} onOpenExercise={openExercise} />}
      {shown.name === 'history' && <History onOpenSession={openSession} />}
      {shown.name === 'workout' && (
        <WorkoutScreen
          onMinimize={back}
          onFinished={(id) => go({ name: 'session', id, celebrate: true }, true)}
          onOpenExercise={openExercise}
        />
      )}
      {shown.name === 'cardio' && <WindHome tab={shown.tab ?? 'today'} onTab={(tab) => go({ name: 'cardio', tab }, true)} onOpen={() => go({ name: 'cardio-session' })} onBack={back} />}
      {shown.name === 'cardio-session' && <CardioSessionScreen onBack={back} />}
      {shown.name === 'session' && (
        <Session
          key={shown.id}
          id={shown.id}
          celebrate={Boolean(shown.celebrate)}
          onBack={shown.celebrate ? () => go({ name: 'home' }, true) : back}
          onOpenExercise={openExercise}
          onEditRoutine={(id) => go({ name: 'routine', id })}
        />
      )}
      {shown.name === 'exercise' && <ExerciseDetail key={shown.id} id={shown.id} onBack={back} onOpenSession={openSession} />}
      {shown.name === 'routine' && <RoutineEditor key={shown.id ?? 'new'} id={shown.id} onDone={back} />}

      {!wind && shown.name !== 'session' && shown.name !== 'routine' && <RestBar low={!tabs} />}

      {tabs && (
        <nav className="tabbar" aria-label="Main">
          {s.active && (
            <button type="button" className="tab live" onClick={() => go({ name: 'workout' })}>
              <Play size={18} strokeWidth={2.5} aria-hidden="true" /><span>Workout</span>
            </button>
          )}
          <button type="button" className={`tab ${shown.name === 'home' ? 'on' : ''}`} onClick={() => shown.name !== 'home' && go({ name: 'home' }, true)} aria-current={shown.name === 'home' ? 'page' : undefined}>
            <House size={18} strokeWidth={2.5} aria-hidden="true" /><span>Home</span>
          </button>
          <button type="button" className={`tab ${shown.name === 'history' ? 'on' : ''}`} onClick={() => shown.name !== 'history' && go({ name: 'history' }, true)} aria-current={shown.name === 'history' ? 'page' : undefined}>
            <HistoryIcon size={18} strokeWidth={2.5} aria-hidden="true" /><span>History</span>
          </button>
        </nav>
      )}
      <ConfirmHost />
    </div>
  )
}
