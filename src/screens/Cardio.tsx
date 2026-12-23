import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, CircleHelp, Pause, Play, Shuffle, Square, X } from 'lucide-react'
import { CARDIO_MIN_SEC, cardioBlocks, cardioElapsed, cardioToday, discardCardio, endCardio, logCardio, pauseCardio, startCardio, useStore } from '../lib/store'
import { confirmDialog } from '../lib/confirm'
import { activityOf, choicesFor, type Activity, type Phase } from '../cardio/activities'
import { PHASE_FEEL, PHASE_NAME, blockAt, blocksFor, nextStageLine, secondsOf, type Block, type CardioSession, type Feel } from '../cardio/coach'
import type { ActiveCardio } from '../lib/types'
import '../cardio/cardio.css'

const clock = (sec: number) => { const s = Math.max(0, Math.ceil(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const long = (sec: number) => (sec % 60 ? `${sec} s` : `${sec / 60} min`)

// ── the sound and buzz at each change, so the phone can lie on the machine ──
let ctx: AudioContext | null = null
/** Browsers only allow sound after a tap, so this is called from one. */
const wake = () => { try { ctx ??= new AudioContext(); void ctx.resume() } catch { /* no sound here */ } }
function signal(phase: Phase | null) {
  try { navigator.vibrate?.(phase === 'hard' ? [250, 100, 250] : 250) } catch { /* no buzz here */ }
  if (!ctx || ctx.state !== 'running') return
  for (const [i, f] of (phase === 'hard' ? [660, 880, 1175] : phase === null ? [660, 660, 990] : [660, 495]).entries()) {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.18
    o.frequency.value = f; g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.16); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.17)
  }
}

/** The whole session as one strip, each stretch as wide as it is long. */
function Strip({ blocks, at }: { blocks: Block[]; at?: number }) {
  let from = 0
  return <div className="cd-strip" aria-hidden="true">{blocks.map((b, i) => { const start = from; from += b.sec; const done = at === undefined ? 0 : Math.max(0, Math.min(1, (at - start) / b.sec)); return <i key={i} className={`p-${b.phase}`} style={{ flexGrow: b.sec }}><u style={{ width: `${done * 100}%` }} /></i> })}</div>
}
const Settings = ({ a, phase, n }: { a: Activity; phase: Phase; n: number }) => <dl className="cd-set">{a.settings(phase, n).map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>

function Ready({ onBack }: { onBack: () => void }) {
  const s = useStore(), t = cardioToday(s), [pick, setPick] = useState<string | null>(null), [swap, setSwap] = useState(false), [help, setHelp] = useState(false)
  const a = activityOf(pick ?? t.activity), n = t.notch[t.mode], blocks = blocksFor(t.mode, t.stage, a.id, n), work: Phase = t.mode === 'easy' ? 'steady' : 'hard', hard = blocks.filter((b) => b.phase === 'hard'), rest = blocks.find((b) => b.phase === 'rest')
  const others = choicesFor(t.mode, t.stage).filter((x) => x.id !== a.id), to = nextStageLine(t)
  return (
    <div className="screen cd">
      <header className="pagebar"><button type="button" className="icon-btn" onClick={onBack} aria-label="Back"><ArrowLeft size={20} strokeWidth={2.75} /></button><h1>{t.mode === 'easy' ? 'Easy cardio' : 'Intervals'}</h1><button type="button" className="icon-btn cd-help" onClick={() => setHelp(true)} aria-label="How this is decided"><CircleHelp size={20} strokeWidth={2.5} /></button></header>
      {t.back > 0 && <p className="hint up">You were away a while, so this starts a little easier.</p>}
      <section className="card cd-hero">
        <h2>{a.name}</h2>
        <p className="cd-min"><b>{Math.round(secondsOf(blocks) / 60)}</b> minutes</p>
        {hard.length > 0 && rest && <p>{hard.length} × {long(hard[0].sec)} hard, {long(rest.sec)} easy between</p>}
        <Strip blocks={blocks} />
        {a.needs && <p className="cd-needs">Needs: {a.needs.toLowerCase()}</p>}
        {others.length > 0 && <button type="button" className="btn sm" onClick={() => setSwap(true)}><Shuffle size={16} strokeWidth={2.5} aria-hidden="true" /> Not free? Swap</button>}
      </section>
      <section className="card">
        <h2>Set it up</h2>
        <ol className="cd-steps">{a.setup.map((x) => <li key={x}>{x}</li>)}</ol>
        <small className="eyebrow">{t.mode === 'easy' ? 'Once you are warm' : 'For the hard parts'}</small>
        <Settings a={a} phase={work} n={n} />
        <p>{PHASE_FEEL[work]}</p>
      </section>
      <p className="muted cd-stop">Stop if you get chest pain, feel faint, or cannot catch your breath, and see a doctor.</p>
      <button type="button" className="btn wide go cd-go" onClick={() => { wake(); startCardio(t, a.id) }}><Play size={18} strokeWidth={2.75} fill="currentColor" aria-hidden="true" /> Start</button>
      {swap && <div className="veil" onClick={() => setSwap(false)}><div className="dialog cd-swap" role="dialog" aria-modal="true" aria-label="Swap" onClick={(e) => e.stopPropagation()}><h2>Do this instead</h2>{others.map((x) => <button type="button" key={x.id} className="btn wide" onClick={() => { setPick(x.id); setSwap(false) }}><span>{x.name}{x.needs && <small>{x.needs}</small>}</span></button>)}<button type="button" className="btn ghost wide" onClick={() => setSwap(false)}>Keep {a.name.toLowerCase()}</button></div></div>}
      {help && <div className="veil" onClick={() => setHelp(false)}><div className="dialog cd-how" role="dialog" aria-modal="true" aria-label="How this is decided" onClick={(e) => e.stopPropagation()}><header className="preview-head"><h2>Stage {t.stage} of 5</h2><button type="button" className="icon-btn" onClick={() => setHelp(false)} aria-label="Close"><X size={18} strokeWidth={2.75} /></button></header>{to && <p><b>{to}.</b></p>}<p>Four sessions a week is plenty. Most are easy: that builds the base. From stage 3, one a week is intervals, never on leg day.</p><p>After each one you say how it felt, and the next of its kind moves a notch. A missed day skips nothing. After more than two weeks off, it steps back a stage.</p><p>The settings are starting guesses. How you can talk is the real gauge.</p></div></div>}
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
        <Settings a={act} phase={now.block.phase} n={a.notch} />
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
  return (
    <div className="screen cd">
      <header className="pagebar"><h1>How did it feel?</h1></header>
      <p className="muted">{activityOf(a.activity).name}, {Math.round(cardioElapsed(a) / 60)} minutes</p>
      {FEELS.map(([f, name, line]) => <button type="button" key={f} className={`card cd-felt f-${f}`} onClick={() => { const c = logCardio(f); if (c) onLogged(c) }}><b>{name}</b><small>{line}</small></button>)}
      <button type="button" className="btn ghost" onClick={async () => { if (await confirmDialog('Throw this session away?', 'Throw away', true)) { discardCardio() } }}>Don’t save it</button>
    </div>
  )
}

function Logged({ c, onBack }: { c: CardioSession; onBack: () => void }) {
  const s = useStore(), t = cardioToday(s), up = t.stage > c.stage, to = nextStageLine(t)
  return (
    <div className="screen cd">
      <div className="celebrate"><span className="celebrate-badge"><Check size={38} strokeWidth={3.5} aria-hidden="true" /></span><h2>{up ? `Stage ${t.stage}` : 'Cardio done'}</h2><p>{c.minutes} min</p></div>
      <section className="card"><ul className="cd-out"><li>Ticked in Life OS, if it is on your list there.</li>{c.minutes >= 15 && <li>Counts as your Pokédex cardio today.</li>}{to && <li>{to}.</li>}</ul></section>
      <button type="button" className="btn wide go" onClick={onBack}>Done</button>
    </div>
  )
}

export function Cardio({ onBack }: { onBack: () => void }) {
  const a = useStore().cardioActive, [logged, setLogged] = useState<CardioSession | null>(null)
  if (logged) return <Logged c={logged} onBack={onBack} />
  return !a ? <Ready onBack={onBack} /> : a.ended !== undefined ? <Felt a={a} onLogged={setLogged} /> : <Live key={a.id} a={a} onBack={onBack} />
}
