// The home of the cardio side, Second Wind: what today is, and how far it has come. Nothing here is about muscles.
import { useMemo, useState } from 'react'
import { ArrowLeft, ChartNoAxesColumn, Check, Play, Trash2, Wind } from 'lucide-react'
import { cardioToday, deleteCardio, useStore } from '../lib/store'
import { aimOf, dayName, weeksText } from '../arbor-core/horizon.ts'
import { AimCard, RouteCard } from '../screens/Targets'
import { windRoutes } from './route'
import { practiceDate } from '../arbor-core/day.ts'
import { confirmDialog } from '../lib/confirm'
import { activityOf } from './activities'
import { MODE_NAME, STAGES, TO_NEXT, WEEK, blocksFor, enough, nextStageLine, weekMinutes, type CardioSession } from './coach'
import { Scene, WindMark } from './Scene'
import { Strip } from './Strip'

const shortDay = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const FELT = { easy: 'Too easy', right: 'About right', hard: 'Too hard' }

function Today({ onOpen, onProgress }: { onOpen: () => void; onProgress: () => void }) {
  const s = useStore(), t = cardioToday(s), day = practiceDate(), aim = aimOf(s.arbor.aims, 'wind'), route = useMemo(() => windRoutes(s.cardio, day, aim), [s.cardio, day, aim]), live = s.cardioActive, a = activityOf(live?.activity ?? t.doneToday?.activity ?? t.activity), next = t.doneToday || (t.rest && !live)
  return (
    <>
      <section className="sw-hero">
        <Scene stage={t.stage} storm={!next && (live?.mode ?? t.mode) === 'intervals'} />
        <div className="sw-hero-in">
          <small>{live ? (live.ended !== undefined ? 'Almost there' : live.pausedAt ? 'Paused' : 'Under way') : t.doneToday ? 'Done today' : t.rest ? 'Rest today' : t.check ? 'Monthly check' : MODE_NAME[t.mode]}</small>
          <h2>{!live && !t.doneToday && t.rest ? (t.other.today >= 10 ? 'Already done today' : 'Enough this week') : a.name}</h2>
          {!live && <p>{t.doneToday ? <><b>{t.doneToday.minutes}</b> minutes</> : t.rest ? (t.other.today >= 10 ? `Your band recorded ${t.other.today} minutes of cardio today.` : 'Your body builds on the days off.') : <><b>{t.minutes}</b> minutes</>}</p>}
          {!live && t.cut > 0 && <p>{t.cut} minutes so far today. They count, and the session is still here.</p>}
          {!live && !t.doneToday && t.waits && <p>Leg day, so today is easy. Intervals wait.</p>}
          {!live && !next && <Strip blocks={blocksFor(t.mode, t.stage, t.activity, t.notch[t.mode], t.check ? 'check' : 'full')} />}
          {t.doneToday && !live ? <span className="sw-done"><Check size={20} strokeWidth={3} aria-hidden="true" /> Logged</span>
            : <button type="button" className={`btn wide ${t.rest && !live ? '' : 'go'}`} onClick={onOpen}><Play size={18} strokeWidth={2.75} fill="currentColor" aria-hidden="true" /> {live ? (live.ended !== undefined ? 'Say how it felt' : 'Go on') : t.rest ? 'Go anyway' : 'Get ready'}</button>}
        </div>
      </section>
      <section className="sw-week" aria-label={`${Math.min(t.week, WEEK)} of ${WEEK} sessions in the last seven days`}>
        <span>Last 7 days</span><i aria-hidden="true">{Array.from({ length: WEEK }, (_, i) => <u key={i}><s style={{ width: `${Math.max(0, Math.min(1, t.week - i)) * 100}%` }} /></u>)}</i><b>{t.week} of {WEEK}</b>
      </section>
      {t.other.week > 0 && <p className="sw-note">{t.other.week} minutes of that came from your band.</p>}
      <button type="button" className="sw-may" onClick={onProgress}><span>By {dayName(aim.by)}</span><b>{route.stage.expected}</b></button>
    </>
  )
}

/** The five stages as one climb, filled as far as it has come. */
function Climb({ stage, have }: { stage: number; have: number }) {
  const to = TO_NEXT[stage - 1], part = (stage - 1 + (to ? have / to.n : 0)) / (STAGES - 1), P: [number, number][] = [[24, 118], [94, 96], [168, 88], [238, 54], [314, 26]]
  const d = 'M24 118 C50 112 66 100 94 96 S142 98 168 88 S212 62 238 54 S290 40 314 26'
  return (
    <svg className="sw-climb" viewBox="0 0 338 144" role="img" aria-label={`Stage ${stage} of ${STAGES}`}>
      <path d={d} pathLength={1} className="c-road" /><path d={d} pathLength={1} className="c-done" style={{ strokeDasharray: `${part} 1` }} />
      {P.map(([x, y], i) => <g key={i} className={i + 1 < stage ? 'past' : i + 1 === stage ? 'now' : ''}><circle cx={x} cy={y} r={i + 1 === stage ? 16 : 12} /><text x={x} y={y + 5}>{i + 1}</text></g>)}
    </svg>
  )
}

function Row({ c }: { c: CardioSession }) {
  const name = activityOf(c.activity).name
  return <li className={`m-${c.mode}`}><span><b>{name}</b><small>{shortDay(c.day)} · {c.check ? `Check${c.km ? `, ${c.km} km` : ''}` : c.short ? 'Short' : enough(c) ? FELT[c.feel] : 'Cut short'}</small></span><em>{c.minutes} min</em><button type="button" className="icon-btn" aria-label={`Delete ${name}, ${shortDay(c.day)}`} onClick={async () => { if (await confirmDialog('Delete this session? Life OS and the Pokédex forget it too.', 'Delete', true)) deleteCardio(c.id) }}><Trash2 size={17} strokeWidth={2.4} /></button></li>
}

function Progress() {
  const s = useStore(), t = cardioToday(s), [all, setAll] = useState(false), day = practiceDate(), aim = aimOf(s.arbor.aims, 'wind'), route = useMemo(() => windRoutes(s.cardio, day, aim), [s.cardio, day, aim]), [open, setOpen] = useState('stage')
  if (!s.cardio.length) return <section className="sw-panel sw-none"><WindMark size={40} /><p>Your climb starts with the first session.</p></section>
  const weeks = weekMinutes(s.cardio, practiceDate()), top = Math.max(...weeks.map((w) => w.easy + w.hard), 60), total = s.cardio.reduce((n, c) => n + c.minutes, 0), longest = Math.max(...s.cardio.map((c) => c.minutes)), to = nextStageLine(t), list = all ? s.cardio : s.cardio.slice(0, 10)
  return (
    <>
      <section className="sw-panel"><h2>Stage {t.stage}</h2><Climb stage={t.stage} have={t.have} /><p>{to ? `${to}.` : 'The top. Now it is about staying here.'}</p></section>
      <section className="sw-panel"><h2>By {dayName(aim.by)}</h2><p className="muted">{weeksText(aim, day)}</p><div className="routes">{[route.stage, route.check].map((r) => <RouteCard key={r.id} r={r} day={day} open={open === r.id} onFlip={() => setOpen(open === r.id ? '' : r.id)} />)}</div><p><b>{route.week.now}</b> sessions a week lately. {route.week.from} to {route.week.to} is the aim.</p></section>
      <section className="sw-panel">
        <h2>Minutes a week</h2>
        <div className="sw-bars">{weeks.map((w, i) => <div key={w.from}><b>{w.easy + w.hard || ''}</b><i style={{ height: `${((w.easy + w.hard) / top) * 100}%` }}>{w.hard > 0 && <u style={{ flexGrow: w.hard }} />}{w.easy > 0 && <s style={{ flexGrow: w.easy }} />}</i><small>{i === weeks.length - 1 ? 'Now' : new Date(w.from + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></div>)}</div>
        {weeks.some((w) => w.hard > 0) && <p className="sw-key"><span className="k-easy">Easy</span><span className="k-hard">Intervals</span></p>}
      </section>
      <section className="sw-facts"><div><b>{s.cardio.length}</b><small>{s.cardio.length === 1 ? 'session' : 'sessions'}</small></div><div><b>{total < 600 ? total : (total / 60).toFixed(0)}</b><small>{total < 600 ? 'minutes' : 'hours'} in all</small></div><div><b>{longest}</b><small>min, longest</small></div></section>
      <section className="sw-panel"><h2>Sessions</h2><ul className="sw-list">{list.map((c) => <Row key={c.id} c={c} />)}</ul>{s.cardio.length > list.length && <button type="button" className="btn wide" onClick={() => setAll(true)}>Show all {s.cardio.length}</button>}</section>
      <AimCard app="wind" aim={aim} day={day} />
      <p className="sw-note">Your weekly cardio load and its target are in Google Health. This side keeps the machine, the clock and what comes next.</p>
    </>
  )
}

export function WindHome({ tab, onTab, onOpen, onBack }: { tab: 'today' | 'progress'; onTab: (t: 'today' | 'progress') => void; onOpen: () => void; onBack: () => void }) {
  return (
    <div className="screen">
      <header className="sw-brand"><span><WindMark size={30} /></span><h1>Second Wind</h1><button type="button" className="icon-btn" onClick={onBack} aria-label="Leave Second Wind"><ArrowLeft size={20} strokeWidth={2.5} /></button></header>
      {tab === 'today' ? <Today onOpen={onOpen} onProgress={() => onTab('progress')} /> : <Progress />}
      <nav className="sw-tabs" aria-label="Second Wind">{([['today', 'Today', Wind], ['progress', 'Progress', ChartNoAxesColumn]] as const).map(([id, name, Icon]) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => onTab(id)}><Icon size={20} strokeWidth={2.4} aria-hidden="true" />{name}</button>)}</nav>
    </div>
  )
}
