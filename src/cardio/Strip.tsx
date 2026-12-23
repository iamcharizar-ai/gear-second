import type { Block } from './coach'
/** The whole session as one strip, each stretch as wide as it is long. */
export function Strip({ blocks, at }: { blocks: Block[]; at?: number }) {
  let from = 0
  return <div className="cd-strip" aria-hidden="true">{blocks.map((b, i) => { const start = from; from += b.sec; const done = at === undefined ? 0 : Math.max(0, Math.min(1, (at - start) / b.sec)); return <i key={i} className={`p-${b.phase}`} style={{ flexGrow: b.sec }}><u style={{ width: `${done * 100}%` }} /></i> })}</div>
}
