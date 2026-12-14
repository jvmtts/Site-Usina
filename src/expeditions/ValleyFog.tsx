import { motion, useReducedMotion, useTransform, type MotionValue } from 'framer-motion'

// Do fundo (rala, lenta) para a frente (densa, mais rápida): neblina de vale.
const LAYERS = [
  { seed: 3, freq: '.0024 .009', cls: 'is-far' },
  { seed: 9, freq: '.0032 .011', cls: 'is-mid' },
  { seed: 17, freq: '.0028 .01', cls: 'is-near' },
]

/** Um ladrilho de neblina; `stitchTiles` deixa as bordas casarem, então dois lado a lado formam um laço sem emenda. */
function FogTile({ seed, freq, id }: { seed: number; freq: string; id: string }) {
  return (
    <svg className="dest-fog-tile" viewBox="0 0 1000 500" preserveAspectRatio="none">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves="4" seed={seed} stitchTiles="stitch" />
        {/* Cor branco-azulada fria; a densidade vem do ruído. */}
        <feColorMatrix values="0 0 0 0 .9  0 0 0 0 .93  0 0 0 0 .95  2.6 0 0 0 -.7" />
      </filter>
      <rect width="1000" height="500" filter={`url(#${id})`} />
    </svg>
  )
}

/** Monte Verde: a capa abre tomada pela neblina, que sobe e se desfaz conforme a rolagem. */
export default function ValleyFog({ progress }: { progress: MotionValue<number> }) {
  const reduce = useReducedMotion()
  const opacity = useTransform(progress, [0, .4], [1, 0])
  const y = useTransform(progress, [0, .4], ['0%', '-14%'])

  return (
    <motion.div className={`dest-fog${reduce ? ' is-still' : ''}`} aria-hidden="true" style={reduce ? undefined : { opacity, y }}>
      <div className="dest-fog-veil" />
      {LAYERS.map(l => (
        <div key={l.seed} className={`dest-fog-layer ${l.cls}`}>
          <FogTile seed={l.seed} freq={l.freq} id={`fog-${l.seed}-a`} />
          <FogTile seed={l.seed} freq={l.freq} id={`fog-${l.seed}-b`} />
        </div>
      ))}
    </motion.div>
  )
}
