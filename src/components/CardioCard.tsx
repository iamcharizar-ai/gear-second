import { Check, HeartPulse, Play } from 'lucide-react'
import { cardioToday, useStore } from '../lib/store'
import { activityOf } from '../cardio/activities'
import { MODE_NAME } from '../cardio/coach'

/** The second card on Home. Today's cardio is already decided; it needs no gym session. */
export function CardioCard({ onOpen }: { onOpen: () => void }) {
  const s = useStore(), a = s.cardioActive, t = cardioToday(s)
  if (a) return (
    <button type="button" className="resume cardio-resume" onClick={onOpen}>
      <HeartPulse size={20} strokeWidth={2.75} aria-hidden="true" />
      <span><b>{activityOf(a.activity).name}</b><small>{a.ended !== undefined ? 'Say how it felt to save it' : a.pausedAt ? 'Paused' : 'In progress'}</small></span>
      <span className="resume-go">{a.ended !== undefined ? 'Finish' : 'Resume'}</span>
    </button>
  )
  return (
    <section className={`card today cardio ${t.doneToday ? 'done' : ''}`}>
      <small className="eyebrow">{t.doneToday ? 'Cardio done today' : t.rest ? 'Cardio · rest today' : `Cardio · ${MODE_NAME[t.mode]}`}</small>
      <div className="today-head">
        <span className="cardio-mark" aria-hidden="true"><HeartPulse size={28} strokeWidth={2.5} /></span>
        <span>
          <h3>{t.doneToday ? activityOf(t.doneToday.activity).name : t.rest ? `${t.week} done this week` : activityOf(t.activity).name}</h3>
          <small className="muted">{t.doneToday ? `${t.doneToday.minutes} minutes` : t.rest ? 'That is enough. Go again tomorrow or after.' : t.waits ? `${t.minutes} minutes · intervals wait, it is leg day` : `${t.minutes} minutes`}</small>
        </span>
      </div>
      {t.doneToday
        ? <span className="today-done"><Check size={18} strokeWidth={3} aria-hidden="true" /> Logged</span>
        : <button type="button" className={`btn wide ${t.rest ? '' : 'go'}`} onClick={onOpen}><Play size={18} strokeWidth={2.75} fill="currentColor" aria-hidden="true" /> {t.rest ? 'Go anyway' : 'Start cardio'}</button>}
    </section>
  )
}
