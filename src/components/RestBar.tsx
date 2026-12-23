import { useEffect, useRef, useState } from 'react'
import { SkipForward } from 'lucide-react'
import { exerciseById, updateActive, useStore } from '../lib/store'
import { nextSet } from '../lib/rest'
import { buzz, chime, wake } from '../lib/chime'

const patch = (sec: number | null) => updateActive((w) => ({ ...w, rest: w.rest && sec !== null ? { ...w.rest, sec } : undefined }))

/** The rest after a set. It counts to a moment, not down by ticks, so a locked phone or a reload changes nothing; and it never blocks the next set. */
export function RestBar({ low }: { low: boolean }) {
  const s = useStore(), rest = s.active?.rest, [now, setNow] = useState(() => Date.now()), rung = useRef(''), end = rest ? rest.at + rest.sec * 1000 : 0, key = rest ? `${rest.at}` : ''
  useEffect(() => { if (!key) return; const tick = () => setNow(Date.now()); tick(); const id = setInterval(tick, 250); return () => clearInterval(id) }, [key])
  useEffect(() => {
    if (!end) return
    let stop = () => {}
    const set = () => { stop(); const left = (end - Date.now()) / 1000; stop = left > 0 ? chime([660, 660, 990], left) : () => {} }
    const seen = () => { if (document.visibilityState === 'visible') set() }
    set(); document.addEventListener('visibilitychange', seen)
    return () => { document.removeEventListener('visibilitychange', seen); if (Date.now() < end) stop() }
  }, [end])
  const left = Math.ceil((end - now) / 1000), over = Boolean(rest) && left <= 0
  // the buzz once, and not for a rest that ended long before the app was opened again
  useEffect(() => { if (over && rung.current !== key) { rung.current = key; if (Date.now() - end < 5000) buzz([250, 100, 250]) } }, [over, key, end])
  if (!s.active || !rest) return null
  const next = nextSet(s.active.exercises, rest.uid)
  if (!next) return null
  const name = exerciseById(next.ex.exerciseId, s).name
  return (
    <div className={`rest ${over ? 'over' : ''} ${low ? '' : 'above'}`} role="timer" aria-label={over ? `Rest over. Next: ${name}, set ${next.set + 1}` : `Resting. Next: ${name}, set ${next.set + 1}`}>
      <i style={{ width: `${over ? 100 : Math.min(100, (1 - left / rest.sec) * 100)}%` }} aria-hidden="true" />
      <b>{over ? 'Go' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</b>
      <span><strong>{name}</strong><small>Set {next.set + 1} of {next.ex.sets.length}{rest.more && !over ? ' · 1 min longer, your reps fell' : ''}</small></span>
      {!over && <button type="button" onClick={() => { wake(); patch(rest.sec + 30) }} aria-label="30 seconds more">+30</button>}
      <button type="button" onClick={() => patch(null)} aria-label={over ? 'Close' : 'Skip the rest'}><SkipForward size={18} strokeWidth={2.5} aria-hidden="true" /></button>
    </div>
  )
}
