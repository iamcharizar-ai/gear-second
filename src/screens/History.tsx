import { useMemo, useRef, useState } from 'react'
import { cleanName } from '../data/rewards'
import { deleteCardio, exerciseById, exportData, importData, useStore } from '../lib/store'
import { confirmDialog } from '../lib/confirm'
import { activityOf } from '../cardio/activities'
import { MODE_NAME, type CardioSession } from '../cardio/coach'
import { dateLabel, fmtDuration, prsIn, setCount, workoutVolume } from '../lib/stats'
import { monthName, trainingStory, type Lift } from '../lib/trend'
import { Dumbbell, HeartPulse, History as HistoryIcon, Trash2, Trophy } from 'lucide-react'

/** The months behind the list: how steady it has been, what has grown, and what has been left. */
function OverTime() {
  const s = useStore()
  const t = useMemo(() => {
    const by = new Map<string, Lift & { sessions: { at: string; sets: { kg: number | null; reps: number }[] }[] }>()
    for (const w of s.workouts) for (const e of w.exercises) { const l = by.get(e.exerciseId) ?? { id: e.exerciseId, type: exerciseById(e.exerciseId, s).type, sessions: [] }; l.sessions.push({ at: w.finishedAt, sets: e.sets }); by.set(e.exerciseId, l) }
    return trainingStory(s.workouts.map((w) => ({ at: w.finishedAt, sets: setCount(w) })), [...by.values()], new Date())
  }, [s])
  if (!t || s.workouts.length < 4) return null
  const name = (id: string) => exerciseById(id, s).name
  return (
    <section>
      <div className="section-head"><h2>Over time</h2></div>
      <ul className="card pr-list">
        <li><span className="pr-text">Weeks trained, of the last twelve<small>{t.weeks.before > 0 ? `${t.weeks.before} of the twelve before. ` : ''}Longest run ever: {t.run}</small></span><b>{t.weeks.now}</b></li>
        {t.months.map((m) => <li key={m.month}><span className="pr-text">{monthName(m.month)}<small>{m.sets} sets</small></span><b>{m.workouts} {m.workouts === 1 ? 'workout' : 'workouts'}</b></li>)}
        {t.up.length > 0 && <li><span className="pr-text">Grown most in eight weeks<small>{t.up.map((x) => `${name(x.id)} +${x.pct}%`).join(', ')}</small></span></li>}
        {t.left.length > 0 && <li><span className="pr-text">Not done for a while<small>{t.left.map((x) => `${name(x.id)}, ${Math.round(x.days / 7)} weeks`).join('; ')}</small></span></li>}
      </ul>
    </section>
  )
}

function CardioRow({ c }: { c: CardioSession }) {
  const name = activityOf(c.activity).name
  return (
    <div className="card session cardio-row">
      <div className="session-top">
        <b>{name}</b>
        <button type="button" className="icon-btn" aria-label={`Delete ${name}, ${dateLabel(c.finishedAt)}`} onClick={async () => { if (await confirmDialog('Delete this cardio session? Life OS and the Pokédex forget it too.', 'Delete', true)) deleteCardio(c.id) }}><Trash2 size={17} strokeWidth={2.5} /></button>
      </div>
      <small>{dateLabel(c.finishedAt)}</small>
      <div className="stats-row"><span><HeartPulse size={18} strokeWidth={2.5} aria-hidden="true" /> {MODE_NAME[c.mode]}</span><span>{c.minutes} min</span><span>{c.feel === 'easy' ? 'Too easy' : c.feel === 'hard' ? 'Too hard' : 'About right'}</span></div>
    </div>
  )
}

export function History({ onOpenSession }: { onOpenSession: (id: string) => void }) {
  const s = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `gear-second-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    // not in the same task: some browsers start the download asynchronously and would find the URL gone
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="screen">
      <header className="pagebar"><h1>History</h1></header>
      {s.workouts.length + s.cardio.length === 0 && <p className="empty">Finished workouts show up here.</p>}
      <OverTime />
      {[...s.workouts, ...s.cardio].sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : -1)).map((w) => {
        if ('activity' in w) return <CardioRow key={w.id} c={w} />
        const prs = prsIn(w, s).length
        return (
          <button key={w.id} type="button" className="card session" onClick={() => onOpenSession(w.id)}>
            <div className="session-top">
              <b>{cleanName(w.name)}</b>
              {prs > 0 && <span className="pr-badge"><Trophy size={18} strokeWidth={2.5} aria-hidden="true" /> {prs}</span>}
            </div>
            <small>{dateLabel(w.finishedAt)}</small>
            <div className="stats-row">
              <span><HistoryIcon size={18} strokeWidth={2.5} aria-hidden="true" /> {fmtDuration(new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime())}</span>
              <span><Dumbbell size={15} strokeWidth={2.5} aria-hidden="true" /> {workoutVolume(w, s).toLocaleString('en-IN')} kg</span>
              <span>{setCount(w)} sets</span>
            </div>
            <ul className="session-lines">
              {w.exercises.map((e, i) => (
                <li key={i}>{e.sets.length} × {exerciseById(e.exerciseId, s).name}</li>
              ))}
            </ul>
          </button>
        )
      })}

      <section className="backup">
        <h2>Backup</h2>
        <p className="muted">Workouts sync through the shared ledger. An export is still a good offline copy.</p>
        <div className="row">
          <button type="button" className="btn sm" onClick={download} disabled={!s.workouts.length && !s.custom.length && !s.cardio.length}>Export</button>
          <button type="button" className="btn sm" onClick={() => file.current?.click()}>Import</button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const err = importData(await f.text())
              setMsg(err ?? 'Backup imported.')
            }}
          />
        </div>
        {msg && <p className="muted">{msg}</p>}
      </section>
    </div>
  )
}
