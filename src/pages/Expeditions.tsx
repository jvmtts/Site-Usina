import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import '../expeditions/cinema.css'
import './Expeditions.css'
import { DESTINATIONS, INDEX_HERO, NEXT_UP, PROVISIONAL, type Destination } from '../config/expeditions'
import { expeditionPath } from '../config/routes'
import { rectInset } from '../expeditions/reelBand'
import { finishClose, pendingClose, playOpen, releaseOpen } from '../expeditions/openTransition'

function Hero() {
  const ref = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, p => `${p * 18}%`)
  const dark = useTransform(scrollYProgress, p => p * .7)
  const { video, slides } = INDEX_HERO

  return (
    <section ref={ref} className="exp-hero" aria-labelledby="exp-title">
      <motion.div className="exp-hero-media" style={reduceMotion ? undefined : { y }}>
        {video ? (
          <video src={video} poster={slides[0]} autoPlay muted loop playsInline preload="metadata" />
        ) : slides.map((src, i) => (
          <img key={src} src={src} alt="" fetchPriority={i ? 'low' : 'high'} className="exp-slide" style={{ animationDelay: `${i * 7 - 2}s` }} />
        ))}
      </motion.div>
      <div className="exp-hero-shade" aria-hidden="true" />
      <motion.div className="exp-hero-dark" aria-hidden="true" style={reduceMotion ? undefined : { opacity: dark }} />
      <div className="exp-hero-credit">
        <h1 id="exp-title" className="cinema-display"><span><i>Expedições</i></span></h1>
        <p>Seis destinos, cada um com sua história e sua próxima data. Escolha um.</p>
      </div>
    </section>
  )
}

function Card({ destination, index, instant, landing, onOpen }: {
  destination: Destination
  index: number
  /** Volta de um destino: card já pronto, sem entrada. */
  instant: boolean
  /** O card de onde se voltou: assenta com um brilho. */
  landing: boolean
  onOpen: (d: Destination, media: HTMLElement) => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const media = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -8% 0px' })
  const d = destination
  const soon = NEXT_UP.includes(d.slug)
  const date = d.nextEdition.dateLabel.includes(PROVISIONAL) ? 'Próxima expedição' : d.nextEdition.dateLabel

  return (
    <button
      ref={ref}
      type="button"
      data-slug={d.slug}
      className={`exp-card${soon ? ' is-soon' : ''}${inView || instant ? ' is-in' : ''}${landing ? ' is-landing' : ''}`}
      style={{ transitionDelay: `${(index % 2) * 70}ms` }}
      onClick={() => media.current && onOpen(d, media.current)}
    >
      <div ref={media} className="exp-card-media">
        <img src={d.card.src} alt="" loading={index < 3 || instant ? 'eager' : 'lazy'} />
        {!d.card.hasTitle && (
          <span className="exp-card-title cinema-display" aria-hidden="true">{d.name}</span>
        )}
      </div>
      <span className="exp-card-info">
        <span className="exp-card-ord">{d.ord}</span>
        <span className="exp-card-name">{d.name}</span>
        <span className="exp-card-meta">
          <b>{soon ? date : `Próxima data ${PROVISIONAL}`}</b>
          {d.state}, {d.mode}
        </span>
      </span>
    </button>
  )
}

export default function Expeditions() {
  const navigate = useNavigate()
  const opening = useRef(false)

  const [returning] = useState(pendingClose)

  // Antes da primeira pintura: o índice já aparece parado no card de onde se voltou.
  useLayoutEffect(() => {
    if (!returning) { releaseOpen(); return }
    document.querySelector(`[data-slug="${returning}"]`)?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [returning])
  // Só depois: o ScrollToTop do App (que roda após este layout) ainda precisa ver a volta pendente.
  useEffect(() => { if (returning) finishClose() }, [returning])

  const open = async (d: Destination, media: HTMLElement) => {
    if (opening.current) return
    opening.current = true
    const from = rectInset(media.getBoundingClientRect(), window.innerWidth, window.innerHeight)
    await playOpen(from, d.card.src)
    navigate(expeditionPath(d.slug))
  }

  const next = NEXT_UP.map(slug => DESTINATIONS.find(d => d.slug === slug)!)
  const past = DESTINATIONS.filter(d => !NEXT_UP.includes(d.slug))

  return (
    <div className={`cinema exp-index${returning ? ' is-return' : ''}`}>
      <div className="cinema-grain" aria-hidden="true" />
      <Hero />
      <section className="exp-section" aria-label="Próximas expedições">
        <div className="exp-grid">
          {next.map((d, i) => <Card key={d.slug} destination={d} index={i} instant={!!returning} landing={d.slug === returning} onOpen={open} />)}
        </div>
      </section>
      <section className="exp-section" aria-labelledby="exp-past-title">
        <h2 id="exp-past-title" className="exp-section-title cinema-display">Por onde já passamos</h2>
        <div className="exp-grid">
          {past.map((d, i) => <Card key={d.slug} destination={d} index={i} instant={!!returning} landing={d.slug === returning} onOpen={open} />)}
        </div>
      </section>
    </div>
  )
}
