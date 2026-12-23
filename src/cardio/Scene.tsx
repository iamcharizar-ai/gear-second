// The picture of the cardio side: hills, a road, and the wind over them. The road is the plan, and the sun stands higher at each stage.
export function Scene({ stage = 1, storm = false }: { stage?: number; storm?: boolean }) {
  const sun = 74 - (stage - 1) * 11
  return (
    <svg className={`sw-scene ${storm ? 'is-storm' : ''}`} viewBox="0 0 360 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="s-sun" cx="282" cy={sun} r="24" />
      <path className="s-far" d="M0 118 C50 78 88 84 130 108 C170 66 226 60 268 98 C300 78 332 82 360 100 V170 H0Z" />
      <path className="s-mid" d="M0 136 C60 108 118 112 176 132 C232 104 300 108 360 128 V170 H0Z" />
      <path className="s-near" d="M0 152 C90 132 210 138 360 146 V170 H0Z" />
      <path className="s-road" d="M150 170 C176 160 208 157 200 150 C192 144 166 143 176 137 L181 137 C176 143 210 143 220 150 C230 158 214 163 206 170Z" />
      <g className="s-wind"><path d="M-10 40 H92 c16 0 16 -20 3 -20 c-9 0 -10 10 -3 12" /><path d="M40 58 H176 c20 0 20 24 4 24 c-10 0 -12 -11 -3 -13" /><path d="M-20 80 H64" /></g>
    </svg>
  )
}
/** Its mark: two gusts. */
export const WindMark = ({ size = 24 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M2 9h11.5a3 3 0 1 0-2.8-4" /><path d="M2 14h16a3 3 0 1 1-2.8 4" /></svg>
