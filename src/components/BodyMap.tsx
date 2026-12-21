import { memo, useState } from 'react'
import { MUSCLE_LABEL } from '../data/exercises'
import { BACK, FRONT } from '../lib/anatomy'
import type { Muscle } from '../lib/types'

const FIGURES = [
  { side: 'Front', x: -188, diagram: FRONT },
  { side: 'Back', x: 530, diagram: BACK },
] as const

const VIEW_WIDTH = 1366
const VIEW_HEIGHT = 1424
const CAPTION_HEIGHT = 18

export const BodyMap = memo(function BodyMap({
  color,
  selected = null,
  onSelect,
  height = 360,
  label,
}: {
  color: (m: Muscle) => string
  selected?: Muscle | null
  onSelect?: (m: Muscle) => void
  height?: number
  label: string
}) {
  const [hovered, setHovered] = useState<Muscle | null>(null)
  const [focused, setFocused] = useState<Muscle | null>(null)
  const highlighted = hovered ?? focused
  const figureHeight = height - CAPTION_HEIGHT

  return (
    <div className="bodymap">
      <svg
        viewBox={`0 42 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        width={(figureHeight * VIEW_WIDTH) / VIEW_HEIGHT}
        height={figureHeight}
        role={onSelect ? 'group' : 'img'}
        aria-label={label}
      >
        {FIGURES.map(({ side, x, diagram }) => (
          <g key={side} transform={`translate(${x},0)`}>
            <path className="bm-outline" d={diagram.outline} />
            {diagram.regions.map(({ muscle, paths }) => {
              if (muscle === null) {
                return paths.map((d, i) => <path key={i} className="bm-untracked" d={d} />)
              }
              const pressed = selected === muscle
              return (
                <g
                  key={muscle}
                  className="bm-region"
                  data-muscle={muscle}
                  data-highlighted={highlighted === muscle}
                  data-selected={pressed}
                  role={onSelect ? 'button' : undefined}
                  tabIndex={onSelect ? 0 : undefined}
                  aria-label={onSelect ? `${MUSCLE_LABEL[muscle]} (${side.toLowerCase()})` : undefined}
                  aria-pressed={onSelect ? pressed : undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== 'touch') setHovered(muscle)
                  }}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={onSelect ? (event) => {
                    if (event.currentTarget.matches(':focus-visible')) {
                      setHovered(null)
                      setFocused(muscle)
                    }
                  } : undefined}
                  onBlur={onSelect ? () => setFocused(null) : undefined}
                  onClick={onSelect ? () => onSelect(muscle) : undefined}
                  onKeyDown={onSelect ? (event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    if (!event.repeat) onSelect(muscle)
                  } : undefined}
                >
                  {paths.map((d, i) => <path key={i} d={d} fill={color(muscle)} />)}
                </g>
              )
            })}
          </g>
        ))}
      </svg>
      <div className="bm-captions" aria-hidden="true">
        {FIGURES.map(({ side }) => <span key={side}>{side}</span>)}
      </div>
      {highlighted && <span className="bm-label" aria-hidden="true">{MUSCLE_LABEL[highlighted]}</span>}
    </div>
  )
})
