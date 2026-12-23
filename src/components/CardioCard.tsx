import { cardioToday, useStore } from '../lib/store'
import { activityOf } from '../cardio/activities'
import { WindMark } from '../cardio/Scene'

/** The door to the cardio side, in that side's own look. It needs no gym session. */
export function CardioCard({ onOpen }: { onOpen: () => void }) {
  const s = useStore(), a = s.cardioActive, t = cardioToday(s)
  const line = a ? (a.ended !== undefined ? 'Say how it felt to save it' : a.pausedAt ? 'Paused' : 'Under way') : t.doneToday ? `Done · ${t.doneToday.minutes} min` : t.rest ? 'Rest today' : `${activityOf(t.activity).name} · ${t.minutes} min`
  return <button type="button" className="sw-door" onClick={onOpen}><WindMark size={34} /><span><b>Second Wind</b><small>{line}</small></span><em>{a ? 'Go on' : 'Open'}</em></button>
}
