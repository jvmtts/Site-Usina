import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import '../expeditions/cinema.css'
import './ExpeditionDestination.css'
import { getDestination, PROVISIONAL, type Destination, type ExpeditionDay } from '../config/expeditions'
import { NEXT_EDITION_ID, signupPath } from '../config/routes'
import { playCurtain, releaseOpen } from '../expeditions/openTransition'
import { settleWithin } from '../expeditions/settleWithin'
import NotFound from './NotFound'

const DustEffect = lazy(() => import('../expeditions/DustEffect'))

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
    // Prazo: com a foto travada na rede, o título aparece mesmo assim.
    settleWithin(img.decode(), 1500).then(show)
    return () => { alive = false }
  }, [destination.cover])

  return (
    <section ref={sectionRef} className={`dest-open${ready ? ' is-ready' : ''}`} aria-labelledby="dest-title">
      <div className="dest-open-sticky">
        <motion.div className="dest-open-media" style={reduceMotion ? undefined : { scale, y }}>
          <img
            ref={imgRef}
            className="dest-open-img"
            src={destination.cover}
            alt=""
            fetchPriority="high"
            style={{ objectPosition: destination.coverPosition ?? 'center' }}
          />
          {destination.effect === 'poeira' && (
            <Suspense fallback={null}><DustEffect src={destination.cover} /></Suspense>
          )}
        </motion.div>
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

const DAY_MS = 5200

/** Linha do tempo: os dias avançam sozinhos como uma sequência de cenas; clicar, arrastar ou usar as setas troca o dia. */
function Timeline({ days, fallbackPhoto, heading, lead }: {
  days: ExpeditionDay[]
  fallbackPhoto: string
  heading: string
  lead: string
}) {
  const [active, setActive] = useState(0)
  const [hold, setHold] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const inView = useInView(stage, { amount: .35 })
  const reduceMotion = useReducedMotion()
  const playing = inView && !hold && !reduceMotion && days.length > 1
  const photoOf = (d: ExpeditionDay) => d.photos[0] ?? fallbackPhoto
  const go = (i: number) => setActive((i + days.length) % days.length)
  const text = days[active].text

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (active + step + days.length) % days.length
    setActive(next)
    tabs.current[next]?.focus()
  }

  return (
    <div className="dest-tl" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <div className="dest-tl-head">
        <h2 className="cinema-display">{heading}</h2>
        <p className="dest-lead">{lead}</p>
      </div>

      <motion.div
        ref={stage}
        className="dest-tl-stage"
        drag={days.length > 1 ? 'x' : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={.12}
        onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 60) go(active + (info.offset.x < 0 ? 1 : -1)) }}
      >
        {/* Todas as fotos ficam montadas para a troca ser uma fusão, não um piscar. */}
        {[...new Set(days.map(photoOf))].map(src => (
          <img key={src} src={src} alt="" loading="lazy" draggable={false} className={src === photoOf(days[active]) ? 'is-on' : undefined} />
        ))}
        <span className="dest-tl-day cinema-display" key={active} aria-hidden="true">{days[active].label}</span>
      </motion.div>

      <div className="dest-tl-track" role="tablist" aria-label="Linha do tempo da expedição" onKeyDown={onKey}>
        {days.map((d, i) => (
          <button
            key={d.label}
            ref={el => { tabs.current[i] = el }}
            type="button"
            role="tab"
            id={`dest-day-${i}`}
            aria-controls="dest-day-panel"
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            className={i < active ? 'is-past' : i === active ? 'is-active' : undefined}
            onClick={() => setActive(i)}
            onFocus={() => setHold(true)}
            onBlur={() => setHold(false)}
          >
            <span className="dest-tl-bar">
              <span
                className="dest-tl-fill"
                style={{ animationDuration: `${DAY_MS}ms`, animationPlayState: playing ? 'running' : 'paused' }}
                onAnimationEnd={() => go(active + 1)}
              />
            </span>
            <span className="dest-tl-label">{d.label}</span>
          </button>
        ))}
      </div>

      <p id="dest-day-panel" role="tabpanel" aria-labelledby={`dest-day-${active}`} className="dest-daytext">
        {text.includes(PROVISIONAL) ? <em>{text}</em> : text}
      </p>
    </div>
  )
}

function GalleryFigure({ src, index }: { src: string; index: number }) {
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref, { once: true, amount: .18 })
  return (
    <figure ref={ref} className={inView ? 'is-in' : undefined} style={{ transitionDelay: `${(index % 3) * 90}ms` }}>
      <img src={src} alt="" loading="lazy" />
    </figure>
  )
}

function Gallery({ photos }: { photos: string[] }) {
  if (!photos.length) return null
  return (
    <div className="dest-gallery">
      {photos.map((src, i) => <GalleryFigure key={src} src={src} index={i} />)}
    </div>
  )
}

function Carousel({ photos }: { photos: string[] }) {
  const viewport = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [limit, setLimit] = useState(0)
  const [x, setX] = useState(0)

  useEffect(() => {
    const measure = () => {
      if (viewport.current && track.current) setLimit(Math.max(0, track.current.scrollWidth - viewport.current.clientWidth))
    }
    // As fotos são lazy: o trilho cresce conforme carregam, então mede de novo a cada mudança de tamanho.
    const observer = new ResizeObserver(measure)
    if (viewport.current) observer.observe(viewport.current)
    if (track.current) observer.observe(track.current)
    return () => observer.disconnect()
  }, [photos])

  if (photos.length < 2) return null

  const page = () => (viewport.current?.clientWidth ?? 0) * .8
  const go = (dir: 1 | -1) => setX(v => Math.min(0, Math.max(-limit, v - dir * page())))

  return (
    <div className="dest-carousel">
      <div ref={viewport} className="dest-carousel-viewport">
        <motion.div
          ref={track}
          className="dest-carousel-track"
          drag="x"
          dragConstraints={{ left: -limit, right: 0 }}
          dragElastic={.08}
          animate={{ x }}
          transition={{ type: 'spring', stiffness: 260, damping: 34 }}
          onDragEnd={(_, info) => setX(v => Math.min(0, Math.max(-limit, v + info.offset.x)))}
        >
          {photos.map(src => <img key={src} src={src} alt="" loading="lazy" draggable={false} />)}
        </motion.div>
      </div>
      <div className="dest-carousel-nav">
        <button type="button" onClick={() => go(-1)} disabled={x >= 0} aria-label="Fotos anteriores">←</button>
        <button type="button" onClick={() => go(1)} disabled={x <= -limit} aria-label="Próximas fotos">→</button>
      </div>
    </div>
  )
}

function DestinationStory({ destination }: { destination: Destination }) {
  const { status, days, gallery, description, cover } = destination
  if (status === 'realizada') {
    return (
      <section className="dest-block" aria-label="Como foi">
        <Timeline days={days} fallbackPhoto={cover} heading="Como foi" lead={description} />
        <Gallery photos={gallery} />
      </section>
    )
  }
  return (
    <section className="dest-block" aria-label="O que esperar">
      {days.length ? (
        <Timeline days={days} fallbackPhoto={cover} heading="O que esperar" lead={description} />
      ) : (
        <div className="dest-story is-single">
          <div>
            <h2 className="cinema-display">O que esperar</h2>
            <p className="dest-lead">{description}</p>
            <p className="dest-daytext"><em>Roteiro {PROVISIONAL}</em></p>
          </div>
        </div>
      )}
      <Carousel photos={gallery} />
    </section>
  )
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
          {status === 'proxima' ? (
            <Link className="cinema-pop" to={signupPath(destination.slug)}>Quero me inscrever</Link>
          ) : (
            <a className="cinema-pop" href={nextEdition.signupUrl} target="_blank" rel="noopener noreferrer">Quero me inscrever</a>
          )}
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
