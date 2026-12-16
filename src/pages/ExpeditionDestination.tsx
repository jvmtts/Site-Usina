import { BedDouble, Route, Truck, UtensilsCrossed, Wrench } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import '../expeditions/cinema.css'
import './ExpeditionDestination.css'
import { getDestination, PROVISIONAL, type Destination, type ExpeditionDay } from '../config/expeditions'
import { NEXT_EDITION_ID, signupPath } from '../config/routes'
import { leaveTo, releaseOpen } from '../expeditions/openTransition'
import { settleWithin } from '../expeditions/settleWithin'
import NotFound from './NotFound'
import WakeLine from '../expeditions/WakeLine'
import SeaBand from '../expeditions/SeaBand'
import CanyonBand from '../expeditions/CanyonBand'
import TopoLines from '../expeditions/TopoLines'
import ChartGrid from '../expeditions/ChartGrid'
import ChartBand from '../expeditions/ChartBand'
import DashGauges from '../expeditions/DashGauges'
import MudBand from '../expeditions/MudBand'
import ValleyFog from '../expeditions/ValleyFog'
import RoadbookBand from '../expeditions/RoadbookBand'
import ClimbBand from '../expeditions/ClimbBand'
import Lightbox from '../components/LightBox'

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
          {destination.effect && (
            <Suspense fallback={null}><DustEffect src={destination.cover} kind={destination.effect} /></Suspense>
          )}
        </motion.div>
        {destination.theme.signature === 'canion' && <TopoLines />}
        {destination.theme.signature === 'nautica' && <ChartGrid />}
        {destination.theme.signature === 'trilha' && <ValleyFog progress={scrollYProgress} />}
        <div className="dest-open-shade" aria-hidden="true" />
        {destination.theme.signature === 'serra' && <DashGauges progress={scrollYProgress} />}
        <motion.div className="dest-open-dark" aria-hidden="true" style={reduceMotion ? undefined : { opacity: dark }} />
        <motion.div className="dest-open-credit" style={reduceMotion ? undefined : { y: creditY, opacity: creditOpacity }}>
          <h1 id="dest-title" className="cinema-display">
            {destination.titleLines.map(line => (
              <span className="dest-line" key={line}><i>{line.split('×').map((part, i) => i ? <span key={i}><b className="dest-x">×</b>{part}</span> : part)}</i></span>
            ))}
          </h1>
          <dl className="dest-facts">
            {destination.facts.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
          </dl>
        </motion.div>
      </div>
    </section>
  )
}

type OpenPhotos = (photos: string[], index: number) => void

function TimelineDay({ day, index, photo, onOpen }: {
  day: ExpeditionDay
  index: number
  photo: string
  onOpen: OpenPhotos
}) {
  const ref = useRef<HTMLLIElement>(null)
  // Acende quando o dia chega perto do meio da tela, junto com a linha que desce.
  const inView = useInView(ref, { once: true, margin: '0px 0px -35% 0px' })
  const provisional = day.text === PROVISIONAL
  return (
    <li ref={ref} className={`dest-vt-day ${index % 2 ? 'is-right' : 'is-left'}${inView ? ' is-in' : ''}`}>
      <button type="button" className="dest-vt-photo" onClick={() => onOpen(day.photos.length ? day.photos : [photo], 0)} aria-label={`Abrir fotos do ${day.label}`}>
        <img src={photo} alt="" loading="lazy" draggable={false} />
      </button>
      <span className="dest-vt-dot" aria-hidden="true" />
      <div className="dest-vt-copy">
        <p className="dest-vt-label cinema-display">{day.label}</p>
        <p className="dest-vt-text">{provisional ? <em>Roteiro {PROVISIONAL}</em> : day.text}</p>
      </div>
    </li>
  )
}

/** Linha do tempo de cima para baixo: a linha desce com a rolagem e cada dia entra pelo seu lado. */
function Timeline({ days, fallbackPhoto, heading, lead, onOpen, signature }: {
  signature?: Destination['theme']['signature']
  days: ExpeditionDay[]
  fallbackPhoto: string
  heading: string
  lead: string
  onOpen: OpenPhotos
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: wrap, offset: ['start 65%', 'end 65%'] })
  return (
    <>
      <div className="dest-tl-head">
        <h2 className="cinema-display">{heading}</h2>
        <p className="dest-lead">{lead}</p>
      </div>
      <div ref={wrap} className={`dest-vt${signature ? ` has-wake is-${signature}` : ''}`}>
        <div className="dest-vt-line" aria-hidden="true"><motion.span style={{ scaleY: scrollYProgress }} /></div>
        {signature && <WakeLine progress={scrollYProgress} variant={signature} />}
        <ol>
          {days.map((day, i) => (
            <TimelineDay key={day.label} day={day} index={i} photo={day.photos[0] ?? fallbackPhoto} onOpen={onOpen} />
          ))}
        </ol>
      </div>
    </>
  )
}

function GalleryFigure({ src, index, onOpen }: { src: string; index: number; onOpen: () => void }) {
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref, { once: true, amount: .18 })
  return (
    <figure ref={ref} className={inView ? 'is-in' : undefined} style={{ transitionDelay: `${(index % 3) * 90}ms` }}>
      <button type="button" onClick={onOpen} aria-label={`Abrir foto ${index + 1}`}><img src={src} alt="" loading="lazy" /></button>
    </figure>
  )
}

function Gallery({ photos, onOpen }: { photos: string[]; onOpen: OpenPhotos }) {
  if (!photos.length) return null
  return (
    <div className="dest-gallery">
      {photos.map((src, i) => <GalleryFigure key={src} src={src} index={i} onOpen={() => onOpen(photos, i)} />)}
    </div>
  )
}

function Carousel({ photos, note, onOpen }: { photos: string[]; note?: string; onOpen: OpenPhotos }) {
  const dragged = useRef(false)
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
      {note && <p className="dest-carousel-note">{note}</p>}
      <div ref={viewport} className="dest-carousel-viewport">
        <motion.div
          ref={track}
          className="dest-carousel-track"
          drag="x"
          dragConstraints={{ left: -limit, right: 0 }}
          dragElastic={.08}
          animate={{ x }}
          transition={{ type: 'spring', stiffness: 260, damping: 34 }}
          onDragStart={() => { dragged.current = true }}
          onDragEnd={(_, info) => setX(v => Math.min(0, Math.max(-limit, v + info.offset.x)))}
        >
          {photos.map((src, i) => (
            // Um arraste não deve abrir a foto: o clique só vale se o dedo não andou.
            <button key={src} type="button" aria-label={`Abrir foto ${i + 1}`} onPointerDown={() => { dragged.current = false }} onClick={() => { if (!dragged.current) onOpen(photos, i) }}>
              <img src={src} alt="" loading="lazy" draggable={false} />
            </button>
          ))}
        </motion.div>
      </div>
      <div className="dest-carousel-nav">
        <button type="button" onClick={() => go(-1)} disabled={x >= 0} aria-label="Fotos anteriores">←</button>
        <button type="button" onClick={() => go(1)} disabled={x <= -limit} aria-label="Próximas fotos">→</button>
      </div>
    </div>
  )
}

const INCLUDED_ICONS = { hotel: BedDouble, comida: UtensilsCrossed, guia: Route, apoio: Truck, mecanico: Wrench }

/** O pacote: o card do preço, como um ingresso, e embaixo um card com ícone para cada item incluso. */
function Package({ destination }: { destination: Destination }) {
  const { price, included = [], signup, slug } = destination
  return (
    <div className="dest-included">
      <div className="dest-tl-head">
        <h2 className="cinema-display">O pacote</h2>
        <p className="dest-lead">Um valor só, com tudo isso incluso.</p>
      </div>
      {price && (
        <div className="dest-ticket">
          <div className="dest-ticket-who">
            <h3 className="cinema-display">{price.title}</h3>
            {signup?.couple && <p>Para você e mais uma pessoa</p>}
          </div>
          <div className="dest-ticket-price">
            <em>{price.pix}</em>
            <span><i>ou</i> <strong>{price.card}</strong> <i>{price.cardNote}</i></span>
          </div>
          {signup && <Link className="cinema-pop" to={signupPath(slug)}>Quero me inscrever</Link>}
        </div>
      )}
      {included.length > 0 && <h3 className="dest-included-title">Está incluso</h3>}
      <ul>
        {included.map(({ icon, text }) => {
          const Icon = INCLUDED_ICONS[icon]
          return <li key={text}><span><Icon size={26} strokeWidth={1.75} aria-hidden="true" /></span>{text}</li>
        })}
      </ul>
    </div>
  )
}

function DestinationStory({ destination }: { destination: Destination }) {
  const { status, days, gallery, description, cover } = destination
  const [viewer, setViewer] = useState<{ photos: string[]; index: number } | null>(null)
  const open: OpenPhotos = (photos, index) => setViewer({ photos, index })
  const heading = status === 'realizada' ? 'Como foi' : 'O que esperar'
  return (
    <section className="dest-block" aria-label={heading}>
      {days.length ? (
        <Timeline days={days} fallbackPhoto={cover} heading={heading} lead={description} onOpen={open} signature={destination.theme.signature} />
      ) : (
        <div className="dest-story">
          <div>
            <h2 className="cinema-display">{heading}</h2>
            <p className="dest-lead">{description}</p>
            <p className="dest-daytext"><em>Roteiro {PROVISIONAL}</em></p>
          </div>
        </div>
      )}
      {destination.theme.signature === 'mar' && <SeaBand />}
      {destination.theme.signature === 'canion' && <CanyonBand />}
      {destination.theme.signature === 'nautica' && <ChartBand />}
      {destination.theme.signature === 'serra' && <MudBand />}
      {destination.theme.signature === 'trilha' && <RoadbookBand />}
      {destination.theme.signature === 'poeira' && <ClimbBand />}
      {(destination.price || destination.included) && <Package destination={destination} />}
      {status === 'realizada' ? <Gallery photos={gallery} onOpen={open} /> : <Carousel photos={gallery} note={destination.galleryNote} onOpen={open} />}
      <Lightbox
        images={(viewer?.photos ?? []).map(src => ({ src, alt: '' }))}
        index={viewer ? viewer.index : null}
        onClose={() => setViewer(null)}
        onNavigate={index => setViewer(v => v && { ...v, index })}
      />
    </section>
  )
}

function NextEditionBlock({ destination }: { destination: Destination }) {
  const { nextEdition, status, name, cover, rentalUrl } = destination
  const provisional = nextEdition.dateLabel.includes(PROVISIONAL)
  return (
    <section id={NEXT_EDITION_ID} className="dest-next" aria-labelledby="dest-next-title">
      <img className="dest-next-bg" src={cover} alt="" loading="lazy" />
      <div className="dest-next-inner">
        <p>{status === 'proxima' ? 'Primeira edição' : `Próxima edição de ${name}`}</p>
        <h2 id="dest-next-title" className={`cinema-display${provisional ? ' is-provisional' : ''}`}>{nextEdition.dateLabel}</h2>
        <div className="dest-next-actions">
          {destination.signup ? (
            <Link className="cinema-pop" to={signupPath(destination.slug)}>Quero me inscrever</Link>
          ) : (
            <a className="cinema-pop" href={nextEdition.signupUrl} target="_blank" rel="noopener noreferrer">Quero me inscrever</a>
          )}
          <span>{nextEdition.spotsLabel}</span>
        </div>
        {rentalUrl && (
          <p className="dest-next-rental">Não tem quadriciclo ou UTV? <a href={rentalUrl} target="_blank" rel="noopener noreferrer">Alugue com a Usina pelo WhatsApp</a></p>
        )}
      </div>
    </section>
  )
}

export default function ExpeditionDestination() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const destination = getDestination(slug)
  const [leaving, setLeaving] = useState(false)
  const pageRef = useRef<HTMLDivElement>(null)
  // Índice carregado de antemão: o '← Expedições' troca de página sem esperar a rede.
  useEffect(() => { void import('./Expeditions').catch(() => undefined) }, [])

  if (!destination) return <NotFound />

  const goBack = async () => {
    if (leaving) return
    setLeaving(true)
    // O índice carrega enquanto a página some: chega pronto, já no card.
    await Promise.all([leaveTo(destination.slug, pageRef.current), import('./Expeditions')])
    navigate('/expedicoes')
  }

  return (
    <div ref={pageRef} className={`cinema dest-page is-${destination.slug}`} style={{ '--accent': destination.theme.accent, '--accent2': destination.theme.accent2 } as CSSProperties}>
      <div className="cinema-grain" aria-hidden="true" />
      <button type="button" className="dest-back" onClick={goBack}>← Expedições</button>
      <Opening destination={destination} />
      <DestinationStory destination={destination} />
      <NextEditionBlock destination={destination} />
    </div>
  )
}
