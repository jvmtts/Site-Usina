import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import '../expeditions/cinema.css'
import './Expeditions.css'
import { DESTINATIONS, INDEX_HERO, PROVISIONAL, type Destination } from '../config/expeditions'
import { expeditionPath } from '../config/routes'
import { rectInset } from '../expeditions/reelBand'
import { playOpen, releaseOpen } from '../expeditions/openTransition'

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

function Card({ destination, index, onOpen }: {
  destination: Destination
  index: number
  onOpen: (d: Destination, media: HTMLElement) => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const media = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: .2 })
  const d = destination
  const soon = d.status === 'proxima'

  return (
    <button
      ref={ref}
      type="button"
      className={`exp-card${soon ? ' is-soon' : ''}${inView ? ' is-in' : ''}`}
      style={{ transitionDelay: `${(index % 2) * 110}ms` }}
      onClick={() => media.current && onOpen(d, media.current)}
    >
      <div ref={media} className="exp-card-media">
        <img src={d.card.src} alt="" loading={index < 3 ? 'eager' : 'lazy'} />
        {!d.card.hasTitle && (
          <span className="exp-card-title cinema-display" aria-hidden="true">{d.name}</span>
        )}
      </div>
      <span className="exp-card-info">
        <span className="exp-card-ord">{d.ord}</span>
        <span className="exp-card-name">{d.name}</span>
        <span className="exp-card-meta">
          <b>{soon ? 'Próxima expedição' : `Próxima data ${PROVISIONAL}`}</b>
          {d.state}, {d.mode}
        </span>
      </span>
    </button>
  )
}

export default function Expeditions() {
  const navigate = useNavigate()
  const opening = useRef(false)

  // Fecha a cortina do "← Expedições" e qualquer camada que tenha sobrado.
  useEffect(() => { releaseOpen() }, [])

  const open = async (d: Destination, media: HTMLElement) => {
    if (opening.current) return
    opening.current = true
    const from = rectInset(media.getBoundingClientRect(), window.innerWidth, window.innerHeight)
    await playOpen(from, d.card.src)
    navigate(expeditionPath(d.slug))
  }

  const next = DESTINATIONS.filter(d => d.status === 'proxima')
  const past = DESTINATIONS.filter(d => d.status === 'realizada')

  return (
    <div className="cinema exp-index">
      <div className="cinema-grain" aria-hidden="true" />
      <Hero />
      <section className="exp-section" aria-label="Próxima expedição">
        {next.map((d, i) => <Card key={d.slug} destination={d} index={i} onOpen={open} />)}
      </section>
      <section className="exp-section" aria-labelledby="exp-past-title">
        <h2 id="exp-past-title" className="exp-section-title cinema-display">Por onde já passamos</h2>
        <div className="exp-grid">
          {past.map((d, i) => <Card key={d.slug} destination={d} index={i} onOpen={open} />)}
        </div>
      </section>
    </div>
  )
}
