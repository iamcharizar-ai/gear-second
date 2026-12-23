// Sound and buzz for the timers. Browsers only allow sound after a tap, so wake() is called from one.
let ctx: AudioContext | null = null
export const wake = () => { try { ctx ??= new AudioContext(); void ctx.resume() } catch { /* no sound here */ } }
export const buzz = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern) } catch { /* no buzz here */ } }
/** Play these notes `inSec` from now; the returned function takes them back. They sit on the sound card's own clock, so a page whose timers
 *  are slowed down in the background still plays them on time, as long as the phone keeps the page alive. */
export function chime(notes: number[], inSec = 0): () => void {
  const c = ctx; let off = false; const made: OscillatorNode[] = []
  if (!c) return () => {}
  const until = Date.now() + inSec * 1000
  void c.resume().then(() => {
    if (off) return
    const start = c.currentTime + Math.max(0, (until - Date.now()) / 1000)
    for (const [i, f] of notes.entries()) {
      const o = c.createOscillator(), g = c.createGain(), at = start + i * 0.18
      o.frequency.value = f; g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.16); o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.17); made.push(o)
    }
  }).catch(() => {})
  return () => { off = true; for (const o of made) { try { o.stop(); o.disconnect() } catch { /* already over */ } } }
}
