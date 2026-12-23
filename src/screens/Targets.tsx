import { useMemo, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { practiceDate } from '../arbor-core/day.ts'
import { dayISO } from '../arbor-core/model.ts'
import { aimOf, byRange, dayName, weeksText, type Aim, type AimApp, type Route } from '../arbor-core/horizon.ts'
import { cycleRoutines, exerciseById, logTape, setAim, useStore } from '../lib/store'
import { normal } from '../lib/easier'
import { PARTS, STAND_FOR, liftRoute, pickLifts, tapeOf, type Part } from '../lib/targets'
import { stepFor } from '../lib/steps'

/** One route, folded to where it stands and where it is going. Second Wind shows its own with it. */
export function RouteCard({ r, day, open, onFlip, children }: { r: Route; day: string; open: boolean; onFlip: () => void; children?: React.ReactNode }) {
  return (
    <article className="route">
      <button type="button" className="route-top" onClick={onFlip} aria-expanded={open}><span><b>{r.title}</b><small>{r.now ? `Now ${r.now}` : 'Nothing on record yet'}</small></span><em>{r.expected.split(':')[0]}</em></button>
      {open && <div className="route-in">
        <dl>{r.base && <><dt>Baseline</dt><dd>{r.base}</dd></>}<dt>Expected</dt><dd>{r.expected}</dd><dt>Stretch</dt><dd>{r.stretch}</dd></dl>
        <p className="muted">{r.standard}</p>
        {r.note && <p className="hint">{r.note}</p>}
        <ol>{r.marks.map((m) => <li key={m.day} className={m.day < day ? 'past' : ''}><b>{m.name}</b><span>{m.text || (m.day < day ? 'Nothing that month' : '')}</span></li>)}</ol>
        {children}
      </div>}
    </article>
  )
}
export function AimCard({ app, aim, day }: { app: AimApp; aim: Aim; day: string }) {
  const [sure, setSure] = useState(false), range = byRange(aim, day)
  return (
    <section className="card aim-card">
      <label><b>Look back on</b><input type="date" key={aim.by} defaultValue={aim.by} {...range} onChange={(e) => { const v = e.target.value; if (v >= range.min && v <= range.max) setAim(app, { ...aim, by: v }) }} onBlur={(e) => { e.target.value = aim.by }} /></label>
      <p className="muted">A day to look back on, not a deadline. Behind only ever means a later milestone.</p>
      {sure ? <div className="row-end"><button type="button" className="btn sm" onClick={() => setSure(false)}>Leave it</button><button type="button" className="btn sm primary" onClick={() => { setAim(app, { ...aim, from: day }); setSure(false) }}>Count from today</button></div>
        : <button type="button" className="btn ghost sm" onClick={() => setSure(true)}>Start a new baseline</button>}
    </section>
  )
}

function Body() {
  const s = useStore(), [on, setOn] = useState(() => Object.keys(s.tape).length > 0), [draft, setDraft] = useState<Partial<Record<Part, string>>>({}), day = practiceDate()
  if (!on) return <button type="button" className="btn ghost" onClick={() => setOn(true)}>Add body measurements</button>
  const save = (part: Part) => { const n = Number(draft[part]); if (n > 0) logTape(part, n); setDraft((d) => ({ ...d, [part]: '' })) }
  return (
    <section>
      <div className="section-head"><h2>Body</h2><span className="muted">if you want it, once a month</span></div>
      <ul className="card body-list">{PARTS.map(([part, name]) => { const l = tapeOf(s.tape, part), a = l[0], b = l.at(-1); return (
        <li key={part}><span><b>{name}</b><small>{b ? `${b.cm} cm${l.length > 1 ? `, ${a.cm} at the start` : ''}` : 'Not measured'}</small></span>
          {b?.day === day && <button type="button" className="link" onClick={() => logTape(part, null)}>Undo</button>}
          <input inputMode="decimal" placeholder="cm" aria-label={`${name} in centimetres`} value={draft[part] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [part]: e.target.value.replace(/[^\d.]/g, '').slice(0, 5) }))} onKeyDown={(e) => { if (e.key === 'Enter') save(part) }} onBlur={() => save(part)} /></li>) })}</ul>
      <p className="muted">Relaxed, in the morning, the tape in the same place. It says nothing about strength, and strength says nothing about it.</p>
    </section>
  )
}

/** Where a few lifts are going. The gym session itself never changes because of it. */
export function Targets({ onBack, onOpenExercise }: { onBack: () => void; onOpenExercise: (id: string) => void }) {
  const s = useStore(), day = practiceDate(), aim = aimOf(s.arbor.aims, 'strong'), [open, setOpen] = useState<string | null>(null)
  const { routes, inSplit, picked } = useMemo(() => {
    const items = cycleRoutines(s).flatMap((r) => r.items), inSplit = [...new Map(items.map((i) => [i.exerciseId, exerciseById(i.exerciseId, s)])).values()], real = normal(s.workouts)
    const sessions = (id: string) => real.flatMap((w) => w.exercises.filter((e) => e.exerciseId === id && e.sets.length).map((e) => ({ at: w.finishedAt, day: w.practiceDay ?? dayISO(new Date(w.finishedAt)), sets: e.sets })))
    const picked = pickLifts(inSplit, (id) => sessions(id).length, aim.pick)
    return { inSplit, picked, routes: picked.flatMap((id, slot) => { if (!id) return []; const ex = exerciseById(id, s), it = items.find((i) => i.exerciseId === id)!; return [{ slot, r: liftRoute({ id, name: ex.name, type: ex.type, repMin: it.repMin, repMax: it.repMax, step: stepFor(id), sessions: sessions(id) }, day, aim) }] }) }
  }, [s, day, aim])
  return (
    <div className="screen">
      <header className="pagebar"><button type="button" className="icon-btn" onClick={onBack} aria-label="Back"><ChevronLeft size={20} strokeWidth={2.75} /></button><h1>By {dayName(aim.by)}</h1></header>
      <p className="muted">{weeksText(aim, day)}</p>
      <section className="card routes">{routes.map(({ r, slot: i }) => <RouteCard key={r.id} r={r} day={day} open={(open ?? routes[0].r.id) === r.id} onFlip={() => setOpen((open ?? routes[0].r.id) === r.id ? '' : r.id)}>
        <div className="route-foot"><label>Judge {STAND_FOR[i].name.toLowerCase()} by <select value={r.id} onChange={(e) => { const next = picked.map((x) => x ?? ''); next[i] = e.target.value; setAim('strong', { ...aim, pick: next }); setOpen(e.target.value) }}>{inSplit.filter((x) => x.id === r.id || (!picked.includes(x.id) && STAND_FOR[i].muscles.includes(x.primary[0]))).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button type="button" className="link" onClick={() => onOpenExercise(r.id)}>Every session</button></div>
      </RouteCard>)}</section>
      <Body />
      <AimCard app="strong" aim={aim} day={day} />
    </div>
  )
}
