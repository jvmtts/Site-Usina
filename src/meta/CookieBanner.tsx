import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CONSENT_EVENT, consent, setConsent } from './pixel'
import './cookie-banner.css'

/** Aviso de cookies (LGPD): o pixel da Meta só liga depois do "Aceitar". Recusar é tão fácil quanto aceitar. */
export default function CookieBanner() {
  const [open, setOpen] = useState(() => consent() === null)

  // "Cookies" no rodapé apaga a escolha e reabre o aviso.
  useEffect(() => {
    const sync = () => setOpen(consent() === null)
    window.addEventListener(CONSENT_EVENT, sync)
    return () => window.removeEventListener(CONSENT_EVENT, sync)
  }, [])

  if (!open) return null
  return (
    <section className="cookie-banner" aria-label="Aviso de cookies">
      <p>
        Usamos cookies para medir nossos anúncios no Facebook e no Instagram. Você pode recusar sem perder nada do site.{' '}
        <Link to="/privacidade">Saiba mais</Link>
      </p>
      <div className="cookie-banner-actions">
        <button type="button" onClick={() => setConsent('recusado')}>Recusar</button>
        <button type="button" onClick={() => setConsent('aceito')}>Aceitar</button>
      </div>
    </section>
  )
}
