import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import '../expeditions/cinema.css'
import './Expeditions.css'
import { DESTINATIONS, PROVISIONAL, type Destination } from '../config/expeditions'
import { expeditionPath } from '../config/routes'
import { bandInset, HIDDEN_BAND } from '../expeditions/reelBand'
import { playOpen, releaseOpen } from '../expeditions/openTransition'

const canHover = () => window.matchMedia('(hover: hover)').matches

export default function Expeditions() {
  const navigate = useNavigate()
  const rows = useRef<(HTMLButtonElement | null)[]>([])
  const opening = useRef(false)
  const [hot, setHot] = useState<number | null>(null)
  const [band, setBand] = useState(HIDDEN_BAND)

  // Fecha a cortina do "← Expedições" e qualquer camada que tenha sobrado.
  useEffect(() => { releaseOpen() }, [])

  useEffect(() => {
    if (hot === null) { setBand(HIDDEN_BAND); return }
    const update = () => {
      const row = rows.current[hot]
      if (row) setBand(bandInset(row.getBoundingClientRect(), window.innerHeight))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [hot])

  const open = async (d: Destination, i: number) => {
    if (opening.current) return
    opening.current = true
    const row = rows.current[i]
    const from = row ? bandInset(row.getBoundingClientRect(), window.innerHeight) : HIDDEN_BAND
    await playOpen(from, d.cover, d.coverPosition)
    navigate(expeditionPath(d.slug))
  }

  return (
    <div className="cinema exp-index">
      <div className="cinema-grain" aria-hidden="true" />
      <div className="exp-reel" style={{ clipPath: band }} aria-hidden="true">
        {DESTINATIONS.map((d, i) => (
          <img
            key={d.slug}
            src={d.cover}
            alt=""
            loading={i < 2 ? 'eager' : 'lazy'}
            className={i === hot ? 'is-on' : undefined}
            style={{ objectPosition: d.coverPosition ?? 'center' }}
          />
        ))}
      </div>

      <header className="exp-head">
        <h1 className="cinema-display">Expedições</h1>
        <p>Seis destinos, cada um com sua história e sua próxima data. Escolha um.</p>
      </header>

      <ol className={`exp-list${hot !== null ? ' is-hovering' : ''}`} onMouseLeave={() => setHot(null)}>
        {DESTINATIONS.map((d, i) => (
          <li key={d.slug}>
            <button
              ref={el => { rows.current[i] = el }}
              type="button"
              className={`exp-row${i === hot ? ' is-hot' : ''}${d.status === 'proxima' ? ' is-soon' : ''}`}
              onMouseEnter={() => { if (canHover()) setHot(i) }}
              onFocus={() => setHot(i)}
              onBlur={() => setHot(null)}
              onClick={() => open(d, i)}
            >
              <span className="exp-ord">{d.ord}</span>
              <span className="exp-name cinema-display">{d.name}</span>
              <span className="exp-meta">
                <b>{d.status === 'proxima' ? 'Próxima expedição' : `Próxima data ${PROVISIONAL}`}</b>
                {d.state}, {d.mode}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
