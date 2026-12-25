import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, CircleHelp, Pause, Play, Shuffle, Square, X } from 'lucide-react'
import { CARDIO_MIN_SEC, cardioBlocks, cardioDials, cardioElapsed, cardioToday, discardCardio, endCardio, logCardio, pauseCardio, setCardioDial, setCardioHome, startCardio, useStore } from '../lib/store'
import { dayName } from '../arbor-core/horizon.ts'
import { confirmDialog } from '../lib/confirm'
import { activityOf, choicesFor, type Activity, type Dial, type Phase } from '../cardio/activities'
import { PHASE_FEEL, PHASE_NAME, SHORT_MIN, blockAt, blocksFor, dialText, enough, nextStageLine, secondsOf, settingsFor, type CardioSession, type Dials, type Feel } from '../cardio/coach'
import type { ActiveCardio } from '../lib/types'
import { Scene } from '../cardio/Scene'
import { Strip } from '../cardio/Strip'
import { buzz, chime, wake } from '../lib/chime'

const clock = (sec: number) => { const s = Math.max(0, Math.ceil(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const long = (sec: number) => (sec % 60 ? `${sec} s` : `${sec / 60} min`)

// the sound and buzz at each change, so the phone can lie on the machine
function signal(phase: Phase | null) {
  buzz(phase === 'hard' ? [250, 100, 250] : 250)
  chime(phase === 'hard' ? [660, 880, 1175] : phase === null ? [660, 660, 990] : [660, 495])
}

/** What to set for a stretch. With `onDial`, what has a number can be put right where the machine is really at something else: that is what is remembered. */
function Settings({ a, phase, n, dials, onDial, seat }: { a: Activity; phase: Phase; n: number; dials?: Dials; onDial?: (id: string, v: number) => void; seat?: boolean }) {
  const by = new Map((a.dials ?? []).map((d) => [d.label, d])), move = (d: Dial, by: number) => onDial?.(d.id, Math.round(Math.max(d.min, Math.min(d.max, (dials?.[d.id] ?? Math.round((d.min + d.max) / 3)) + by * d.step)) * 100) / 100)
  const rows = [...settingsFor(a, phase, n, dials).map((s) => ({ ...s, d: by.get(s.label) })), ...(seat ? (a.dials ?? []).filter((d) => d.fixed).map((d) => ({ label: d.label, value: dials?.[d.id] === undefined ? '?' : dialText(d, dials[d.id]), d })) : [])]
  return <dl className="cd-set">{rows.map((s) => <div key={s.label} className={onDial && s.d ? 'has-dial' : ''}><dt>{s.label}</dt><dd className={s.value.length > 24 ? 'long' : undefined}>{onDial && s.d && <button type="button" aria-label={`${s.label} down`} onClick={() => move(s.d!, -1)}>−</button>}<span>{s.value}</span>{onDial && s.d && <button type="button" aria-label={`${s.label} up`} onClick={() => move(s.d!, 1)}>+</button>}</dd></div>)}</dl>
}

function Ready({ onBack }: { onBack: () => void }) {
  const s = useStore(), t = cardioToday(s), [pick, setPick] = useState<string | null>(null), [swap, setSwap] = useState(false), [help, setHelp] = useState(false), [short, setShort] = useState(false), [set_, setDials] = useState<Record<string, Dials>>({})
  const mode = short ? 'easy' : t.mode, can = choicesFor(mode, t.stage, s.cardioHome), a = can.find((x) => x.id === pick) ?? can.find((x) => x.id === t.activity) ?? can[0], check = t.check && !short && a.id === t.check.activity ? t.check : null, length = short ? 'short' : check ? 'check' : 'full'
  const n = t.notch[mode], blocks = blocksFor(mode, t.stage, a.id, n, length), work: Phase = mode === 'easy' ? 'steady' : 'hard', dials = { ...cardioDials(a.id, { ...t, mode }, s), ...check?.dials, ...set_[a.id] }, hard = blocks.filter((b) => b.phase === 'hard'), rest = blocks.find((b) => b.phase === 'rest')
  const others = can.filter((x) => x.id !== a.id), to = nextStageLine(t)
  return (
    <div className="screen cd">
      <header className="pagebar"><button type="button" className="icon-btn" onClick={onBack} aria-label="Back"><ArrowLeft size={20} strokeWidth={2.75} /></button><h1>{check ? 'Monthly check' : short ? 'Short and easy' : mode === 'easy' ? 'Easy cardio' : 'Intervals'}</h1><button type="button" className="icon-btn cd-help" onClick={() => setHelp(true)} aria-label="How this is decided"><CircleHelp size={20} strokeWidth={2.5} /></button></header>
      {t.back > 0 && <p className="hint up">You were away a while, so this starts a little easier.</p>}
      <div className="cd-where" role="group" aria-label="Where you are">{([[false, 'Gym'], [true, 'No gym']] as const).map(([home, name]) => <button type="button" key={name} className="btn sm" aria-pressed={s.cardioHome === home} onClick={() => { setCardioHome(home); setPick(null); setDials({}) }}>{name}</button>)}</div>
      <section className="card cd-hero">
        <Scene stage={t.stage} storm={mode === 'intervals'} />
        <h2>{a.name}</h2>
        <p className="cd-min"><b>{Math.round(secondsOf(blocks) / 60)}</b> minutes</p>
        {hard.length > 0 && rest && <p>{hard.length} × {long(hard[0].sec)} hard, {long(rest.sec)} easy between</p>}
        <Strip blocks={blocks} />
        {a.needs && <p className="cd-needs">Needs: {a.needs.toLowerCase()}</p>}
        {check && <p>{check.first ? `Set like the first one, on ${dayName(check.first.day)}, so the two compare. ` : 'The first one: later ones are set the same, so they compare. '}Note the distance at the end.</p>}
        <div className="cd-alts">{others.length > 0 && <button type="button" className="btn sm" onClick={() => setSwap(true)}><Shuffle size={16} strokeWidth={2.5} aria-hidden="true" /> Not free? Swap</button>}<button type="button" className="btn sm" aria-pressed={short} onClick={() => { setShort(!short); setDials({}) }}>{short ? 'Back to the full one' : `Only ${SHORT_MIN} minutes`}</button></div>
      </section>
      <section className="card">
        <h2>Set it up</h2>
        <ol className="cd-steps">{a.setup.map((x) => <li key={x}>{x}</li>)}</ol>
        <small className="eyebrow">{mode === 'easy' ? 'Once you are warm' : 'For the hard parts'}</small>
        <Settings a={a} phase={work} n={n} dials={dials} seat onDial={(id, v) => { if (!check || a.dials?.find((d) => d.id === id)?.fixed) setDials((x) => ({ ...x, [a.id]: { ...x[a.id], [id]: v } })) }} />
        {(a.dials?.length ?? 0) > 0 && <p className="muted">{check ? 'Leave these as they are today.' : 'Change them to what suits you. It is remembered for this machine.'}</p>}
        <p>{PHASE_FEEL[work]}</p>
      </section>
      <p className="muted cd-stop">Stop if you get chest pain, feel faint, or cannot catch your breath, and see a doctor.</p>
      <button type="button" className="btn wide go cd-go" onClick={() => { wake(); startCardio(t, a.id, dials, length) }}><Play size={18} strokeWidth={2.75} fill="currentColor" aria-hidden="true" /> Start</button>
      {swap && <div className="veil" onClick={() => setSwap(false)}><div className="dialog cd-swap" role="dialog" aria-modal="true" aria-label="Swap" onClick={(e) => e.stopPropagation()}><h2>Do this instead</h2>{others.map((x) => <button type="button" key={x.id} className="btn wide" onClick={() => { setPick(x.id); setSwap(false) }}><span>{x.name}{x.needs && <small>{x.needs}</small>}</span></button>)}<button type="button" className="btn ghost wide" onClick={() => setSwap(false)}>Keep {a.name.toLowerCase()}</button></div></div>}
      {help && <div className="veil" onClick={() => setHelp(false)}><div className="dialog cd-how" role="dialog" aria-modal="true" aria-label="How this is decided" onClick={(e) => e.stopPropagation()}><header className="preview-head"><h2>Stage {t.stage} of 5</h2><button type="button" className="icon-btn" onClick={() => setHelp(false)} aria-label="Close"><X size={18} strokeWidth={2.75} /></button></header>{to && <p><b>{to}.</b></p>}<p>Four sessions a week is plenty. Most are easy: that builds the base. From stage 3, one a week is intervals, never on leg day.</p><p>After each one you say how it felt, and the next of its kind moves a notch. A missed day skips nothing. After more than two weeks off, it steps back a stage. A session cut short counts for the part you did, and the day stays open.</p><p>The settings are starting guesses. How you can talk is the real gauge.</p></div></div>}
    </div>
  )
}

function Live({ a, onBack }: { a: ActiveCardio; onBack: () => void }) {
  const [, tick] = useState(0), act = activityOf(a.activity), blocks = cardioBlocks(a), total = secondsOf(blocks), sec = cardioElapsed(a), now = blockAt(blocks, sec), was = useRef(now?.i ?? blocks.length), over = !now
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  useEffect(() => { const i = now?.i ?? blocks.length; if (i !== was.current) { was.current = i; signal(now?.block.phase ?? null) } })
  useEffect(() => { if (over) endCardio() }, [over])
  // keep the screen on, and ask again when the tab comes back
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null, gone = false
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { if (gone) void l.release(); else lock = l }).catch(() => {}) }
    ask(); document.addEventListener('visibilitychange', ask)
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}) }
  }, [])
  if (!now) return null
  const next = blocks[now.i + 1], hards = blocks.filter((b) => b.phase === 'hard').length, nth = blocks.slice(0, now.i + 1).filter((b) => b.phase === 'hard').length
  const finish = async () => {
    if (sec < CARDIO_MIN_SEC) { if (await confirmDialog('Under five minutes is not kept. Stop anyway?', 'Stop', true)) { discardCardio(); onBack() } return }
    if (await confirmDialog(`Finish now, with ${Math.floor(sec / 60)} of ${Math.round(total / 60)} minutes done?`, 'Finish')) endCardio()
  }
  return (
    <div className={`screen cd cd-live p-${now.block.phase}`}>
      <header className="pagebar"><button type="button" className="icon-btn" onClick={onBack} aria-label="Back, keep it running"><ArrowLeft size={20} strokeWidth={2.75} /></button><h1>{act.name}</h1></header>
      <section className="card cd-now">
        <h2 aria-live="polite">{PHASE_NAME[now.block.phase]}{now.block.phase === 'hard' ? ` ${nth} of ${hards}` : ''}</h2>
        <p className="cd-clock" role="timer">{clock(now.left)}</p>
        <Settings a={act} phase={now.block.phase} n={a.notch} dials={a.dials} onDial={a.length === 'check' || (now.block.phase !== 'steady' && now.block.phase !== 'hard') ? undefined : setCardioDial} />
        <p className="cd-feel">{PHASE_FEEL[now.block.phase]}</p>
      </section>
      <Strip blocks={blocks} at={sec} />
      <p className="cd-next"><span>{next ? `Next: ${PHASE_NAME[next.phase].toLowerCase()}, ${long(next.sec)}` : 'Last stretch'}</span><span>{clock(total - sec)} left</span></p>
      <div className="cd-buttons">
        <button type="button" className="btn wide go" onClick={() => { wake(); pauseCardio(a.pausedAt === null) }}>{a.pausedAt === null ? <><Pause size={18} strokeWidth={2.75} fill="currentColor" aria-hidden="true" /> Pause</> : <><Play size={18} strokeWidth={2.75} fill="currentColor" aria-hidden="true" /> Go on</>}</button>
        <button type="button" className="btn wide" onClick={() => void finish()}><Square size={16} strokeWidth={2.75} aria-hidden="true" /> Finish early</button>
      </div>
    </div>
  )
}

const FEELS: [Feel, string, string][] = [['easy', 'Too easy', 'The next one goes up a notch'], ['right', 'About right', 'The next one stays the same'], ['hard', 'Too hard', 'The next one comes down a notch']]
function Felt({ a, onLogged }: { a: ActiveCardio; onLogged: (c: CardioSession) => void }) {
  const [km, setKm] = useState('')
  return (
    <div className="screen cd">
      <header className="pagebar"><h1>How did it feel?</h1></header>
      <p className="muted">{activityOf(a.activity).name}, {Math.round(cardioElapsed(a) / 60)} minutes</p>
      {a.length === 'check' && <label className="card cd-km"><span><b>What does the machine say?</b><small>The distance for the whole session</small></span><input inputMode="decimal" placeholder="km" aria-label="Distance in kilometres" value={km} onChange={(e) => setKm(e.target.value.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 5))} /></label>}
      {FEELS.map(([f, name, line]) => <button type="button" key={f} className={`card cd-felt f-${f}`} onClick={() => { const c = logCardio(f, Number(km) || undefined); if (c) onLogged(c) }}><b>{name}</b>{a.length !== 'check' && <small>{line}</small>}</button>)}
      <button type="button" className="btn ghost" onClick={async () => { if (await confirmDialog('Throw this session away?', 'Throw away', true)) { discardCardio() } }}>Don’t save it</button>
    </div>
  )
}

function Logged({ c, onBack }: { c: CardioSession; onBack: () => void }) {
  const s = useStore(), t = cardioToday(s), up = t.stage > c.stage, to = nextStageLine(t)
  return (
    <div className="screen cd">
      <div className="cd-won"><Scene stage={t.stage} /><span><Check size={34} strokeWidth={3.5} aria-hidden="true" /></span><h2>{up ? `Stage ${t.stage}` : enough(c) ? 'Well done' : 'Some is something'}</h2><p><b>{c.minutes}</b> minutes</p></div>
      <section className="card"><ul className="cd-out">{enough(c) || c.minutes >= 15 || t.doneToday ? <li>Ticked in Life OS, if it is on your list there.</li> : <li>Kept for what it was. The day is still open if you want the rest later.</li>}{c.km !== undefined && <li>{c.km} km, kept for next month.</li>}{c.minutes >= 15 && <li>A second wind for the Pokédex, up to three a week.</li>}{to && <li>{to}.</li>}</ul></section>
      <button type="button" className="btn wide go" onClick={onBack}>Done</button>
    </div>
  )
}

export function CardioSessionScreen({ onBack }: { onBack: () => void }) {
  const a = useStore().cardioActive, [logged, setLogged] = useState<CardioSession | null>(null)
  if (logged) return <Logged c={logged} onBack={onBack} />
  return !a ? <Ready onBack={onBack} /> : a.ended !== undefined ? <Felt a={a} onLogged={setLogged} /> : <Live key={a.id} a={a} onBack={onBack} />
}
