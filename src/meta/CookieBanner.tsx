import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'framer-motion'
import { CONSENT_EVENT, consent, setConsent } from './pixel'
import './cookie-banner.css'

const EASE = [0.16, 1, 0.3, 1] as const

/** Aviso de cookies (LGPD): o pixel da Meta só liga depois do "Aceitar". Recusar é tão fácil quanto aceitar. */
export default function CookieBanner({ introActive }: { introActive: boolean }) {
  const [open, setOpen] = useState(() => consent() === null)
  const reduceMotion = useReducedMotion()

  // "Cookies" no rodapé apaga a escolha e reabre o aviso.
  useEffect(() => {
    const sync = () => setOpen(consent() === null)
    window.addEventListener(CONSENT_EVENT, sync)
    return () => window.removeEventListener(CONSENT_EVENT, sync)
  }, [])

  // Entra só depois da intro da página inicial: sobe como um barco chegando, a esteira laranja corre
  // pela borda e o texto aparece em seguida. Ao escolher, desce e some.
  const card: Variants = reduceMotion
    ? { hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 0.3 } }, gone: { opacity: 0 } }
    : {
        hidden: { opacity: 0, y: 56, scale: 0.94, filter: 'blur(10px)' },
        shown: {
          opacity: 1, y: 0, scale: 1, filter: 'blur(0px)',
          transition: { delay: 0.7, duration: 0.9, ease: EASE, delayChildren: 1.1, staggerChildren: 0.1 },
        },
        gone: { opacity: 0, y: 40, scale: 0.97, filter: 'blur(6px)', transition: { duration: 0.42, ease: [0.4, 0, 1, 1] as const } },
      }
  const item: Variants = reduceMotion
    ? {}
    : { hidden: { opacity: 0, y: 10 }, shown: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } } }

  return (
    <AnimatePresence>
      {open && !introActive && (
        <motion.section
          key="cookies"
          className="cookie-banner"
          aria-label="Aviso de cookies"
          variants={card}
          initial="hidden"
          animate="shown"
          exit="gone"
        >
          {!reduceMotion && (
            <motion.span
              className="cookie-banner-wake"
              aria-hidden="true"
              initial={{ scaleX: 0, opacity: 1 }}
              animate={{ scaleX: 1, opacity: [1, 1, 0.55] }}
              transition={{ delay: 1.15, duration: 1.1, ease: EASE }}
            />
          )}
          <motion.p variants={item}>
            Usamos cookies para medir nossos anúncios no Facebook e no Instagram. Você pode recusar sem perder nada do site.{' '}
            <Link to="/privacidade">Saiba mais</Link>
          </motion.p>
          <motion.div className="cookie-banner-actions" variants={item}>
            <button type="button" onClick={() => setConsent('recusado')}>Recusar</button>
            <button type="button" onClick={() => setConsent('aceito')}>Aceitar</button>
          </motion.div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
