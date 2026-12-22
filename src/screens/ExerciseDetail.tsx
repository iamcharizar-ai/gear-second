import { ChevronLeft, Trophy } from 'lucide-react'
import { MUSCLE_LABEL, TYPE_LABEL } from '../data/exercises'
import { exerciseById, useStore } from '../lib/store'
import { stallAdvice } from '../lib/records'
import { stepFor } from '../lib/steps'
import { dateLabel, exerciseSessions, fmtSet, prsIn } from '../lib/stats'
import { RAMP, UNFILLED } from '../lib/theme'
import { BodyMap } from '../components/BodyMap'

export function ExerciseDetail({ id, onBack, onOpenSession }: { id: string; onBack: () => void; onOpenSession: (id: string) => void }) {
  const s = useStore()
  const ex = exerciseById(id, s)
  const sessions = exerciseSessions(id, s)
  const stalled = stallAdvice(ex.type, sessions.map((x) => x.e.sets), stepFor(id))
  const best = sessions.flatMap(({ w }) => prsIn(w, s).filter((p) => p.exerciseId === id).map((p) => ({ ...p, w })))

  return (
    <div className="screen">
      <header className="pagebar">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back"><ChevronLeft size={20} strokeWidth={2.75} /></button>
        <h1 className="clip">{ex.name}</h1>
      </header>

      <div className="card ex-info">
        <BodyMap
          color={(m) => (ex.primary.includes(m) ? RAMP[3] : ex.secondary.includes(m) ? RAMP[0] : UNFILLED)}
          height={230}
          label={`Muscles worked by ${ex.name}`}
        />
        <dl>
          <dt>Primary</dt><dd>{ex.primary.map((m) => MUSCLE_LABEL[m]).join(', ') || '-'}</dd>
          <dt>Secondary</dt><dd>{ex.secondary.map((m) => MUSCLE_LABEL[m]).join(', ') || '-'}</dd>
          <dt>Logged as</dt><dd>{TYPE_LABEL[ex.type]}</dd>
          <dt>Equipment</dt><dd className="cap">{ex.equipment}</dd>
        </dl>
      </div>

      {stalled && <p className="card">{stalled}</p>}

      {best.length > 0 && (
        <section>
          <div className="section-head"><h2>Records</h2></div>
          <ul className="card pr-list">
            {best.slice(0, 5).map((p) => <li key={p.w.id}><Trophy size={18} strokeWidth={2.5} className="ic-pr" aria-hidden="true" /><span className="pr-text">{p.label}<small>{dateLabel(p.w.finishedAt)}</small></span><b>{p.value}</b></li>)}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>History</h2>
        </div>
        {sessions.length === 0 && <p className="card empty">No sets logged for this exercise yet.</p>}
        {sessions.map(({ w, e }) => (
          <button key={w.id} type="button" className="card ex-summary" onClick={() => onOpenSession(w.id)}>
            <span className="ex-title">{w.name}<small>{dateLabel(w.finishedAt)}</small></span>
            <ol className="done-sets">
              {e.sets.map((set, k) => <li key={k}><span>{k + 1}</span>{fmtSet(ex.type, set)}</li>)}
            </ol>
          </button>
        ))}
      </section>
    </div>
  )
}
