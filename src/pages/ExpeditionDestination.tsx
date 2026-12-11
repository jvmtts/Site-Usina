import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import '../expeditions/cinema.css'
import './ExpeditionDestination.css'
import { getDestination, PROVISIONAL, type Destination } from '../config/expeditions'
import { NEXT_EDITION_ID } from '../config/routes'
import { playCurtain, releaseOpen } from '../expeditions/openTransition'
import NotFound from './NotFound'

function Opening({ destination }: { destination: Destination }) {
  const sectionRef = useRef<HTMLElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [ready, setReady] = useState(false)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] })
  const scale = useTransform(scrollYProgress, p => 1 + p * .12)
  const y = useTransform(scrollYProgress, p => `${p * -3}%`)
  const dark = useTransform(scrollYProgress, p => p * .85)
  const creditY = useTransform(scrollYProgress, p => p * -40)
  const creditOpacity = useTransform(scrollYProgress, p => 1 - p * 1.1)

  useEffect(() => {
    const img = imgRef.current
    if (!img) return
    let alive = true
    const show = () => { if (alive) { setReady(true); releaseOpen() } }
    img.decode().then(show, show)
    return () => { alive = false }
  }, [destination.cover])

  return (
    <section ref={sectionRef} className={`dest-open${ready ? ' is-ready' : ''}`} aria-labelledby="dest-title">
      <div className="dest-open-sticky">
        <motion.img
          ref={imgRef}
          className="dest-open-img"
          src={destination.cover}
          alt=""
          fetchPriority="high"
          style={{ objectPosition: destination.coverPosition ?? 'center', ...(reduceMotion ? {} : { scale, y }) }}
        />
        <div className="dest-open-shade" aria-hidden="true" />
        <motion.div className="dest-open-dark" aria-hidden="true" style={reduceMotion ? undefined : { opacity: dark }} />
        <motion.div className="dest-open-credit" style={reduceMotion ? undefined : { y: creditY, opacity: creditOpacity }}>
          <h1 id="dest-title" className="cinema-display">
            {destination.titleLines.map(line => <span className="dest-line" key={line}><i>{line}</i></span>)}
          </h1>
          <dl className="dest-facts">
            {destination.facts.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
          </dl>
        </motion.div>
      </div>
    </section>
  )
}

// Preenchido pelas seções "Como foi" / "O que esperar".
function DestinationStory(_props: { destination: Destination }) {
  return null
}

function NextEditionBlock({ destination }: { destination: Destination }) {
  const { nextEdition, status, name, cover } = destination
  const provisional = nextEdition.dateLabel.includes(PROVISIONAL)
  return (
    <section id={NEXT_EDITION_ID} className="dest-next" aria-labelledby="dest-next-title">
      <img className="dest-next-bg" src={cover} alt="" loading="lazy" />
      <div className="dest-next-inner">
        <p>{status === 'proxima' ? 'Primeira edição' : `Próxima edição de ${name}`}</p>
        <h2 id="dest-next-title" className={`cinema-display${provisional ? ' is-provisional' : ''}`}>{nextEdition.dateLabel}</h2>
        <div className="dest-next-actions">
          <a className="cinema-pop" href={nextEdition.signupUrl} target="_blank" rel="noopener noreferrer">Quero me inscrever</a>
          <span>{nextEdition.spotsLabel}</span>
        </div>
      </div>
    </section>
  )
}

export default function ExpeditionDestination() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const destination = getDestination(slug)
  const [leaving, setLeaving] = useState(false)

  if (!destination) return <NotFound />

  const goBack = async () => {
    if (leaving) return
    setLeaving(true)
    await playCurtain()
    navigate('/expedicoes')
  }

  return (
    <div className="cinema dest-page">
      <div className="cinema-grain" aria-hidden="true" />
      <button type="button" className="dest-back" onClick={goBack}>← Expedições</button>
      <Opening destination={destination} />
      <DestinationStory destination={destination} />
      <NextEditionBlock destination={destination} />
    </div>
  )
}
