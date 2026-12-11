import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { upcomingExpedition } from '../config/upcomingExpedition'
import { isDestinationPath } from '../config/expeditions'
import HeaderActions from '../shop/HeaderActions'

const links = [
  { label: 'Início', path: '/' },
  { label: 'Expedições', path: '/expedicoes' },
  { label: 'Catálogo', path: '/catalogo' },
  { label: 'Contato', path: '/contato' },
]

interface NavCtaProps {
  transparent?: boolean
  compact?: boolean
  mobile?: boolean
}

function NavCta({ transparent = false, compact = false, mobile = false }: NavCtaProps) {
  const [active, setActive] = useState(false)

  return (
    <a
      href={upcomingExpedition.whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      className={mobile ? undefined : 'hidden lg:inline-flex'}
      aria-label="Garantir vaga na Expedição Serra Negra pelo WhatsApp"
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      style={{
        position: 'relative',
        display: mobile ? 'inline-flex' : undefined,
        width: mobile ? '100%' : 'auto',
        minWidth: mobile ? undefined : compact ? '9.2rem' : '9.8rem',
        height: mobile ? '3.25rem' : compact ? '2.7rem' : '2.9rem',
        padding: mobile ? '0 1.35rem' : '0 1.15rem',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.9rem',
        overflow: 'hidden',
        border: transparent
          ? '1px solid rgba(255,255,255,0.3)'
          : '1px solid #0A0A0A',
        background: transparent ? 'rgba(10,10,10,0.2)' : '#0A0A0A',
        color: '#fff',
        textDecoration: 'none',
        backdropFilter: transparent ? 'blur(14px)' : 'none',
        WebkitBackdropFilter: transparent ? 'blur(14px)' : 'none',
        boxShadow: transparent ? '0 8px 28px rgba(0,0,0,0.08)' : 'none',
        transition:
          'height 0.35s ease, min-width 0.35s ease, border-color 0.25s ease, background 0.25s ease',
      }}
    >
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ scaleX: active ? 1 : 0 }}
        transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 0,
          background: '#FF7B00',
          transformOrigin: 'left center',
        }}
      />

      <span
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.65rem',
        }}
      >
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{
            scale: active ? 1.12 : 1,
            backgroundColor: active ? '#0A0A0A' : '#FF7B00',
            boxShadow: active
              ? '0 0 0 0 rgba(255,123,0,0)'
              : '0 0 0 4px rgba(255,123,0,0.13)',
          }}
          transition={{ duration: 0.25 }}
          style={{
            width: '0.42rem',
            height: '0.42rem',
            flexShrink: 0,
            borderRadius: '50%',
          }}
        />

        <motion.span
          className="mono"
          initial={false}
          animate={{ color: active ? '#0A0A0A' : '#FFFFFF' }}
          transition={{ duration: 0.2 }}
          style={{
            fontSize: mobile ? '0.7rem' : '0.63rem',
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: '0.13em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          Garantir vaga
        </motion.span>
      </span>

      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ x: active ? 3 : 0, color: active ? '#0A0A0A' : '#FFFFFF' }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'inline-flex',
          flexShrink: 0,
        }}
      >
        <ArrowUpRight size={mobile ? 18 : 16} strokeWidth={1.8} />
      </motion.span>
    </a>
  )
}

interface NavbarProps {
  revealed?: boolean
}

export default function Navbar({ revealed = true }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const isHero =
    location.pathname === '/' ||
    location.pathname === '/expedicoes' ||
    isDestinationPath(location.pathname)
  // The open menu is dark, so the header switches to its light-on-dark look over it.
  const transparent = (isHero && !scrolled) || open
  const isLinkActive = (path: string) =>
    location.pathname === path ||
    (path !== '/' && location.pathname.startsWith(path + '/'))

  useEffect(() => {
    const updateNavbar = () => setScrolled(window.scrollY > 60)

    updateNavbar()
    window.addEventListener('scroll', updateNavbar, { passive: true })

    return () => window.removeEventListener('scroll', updateNavbar)
  }, [])

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!revealed) setOpen(false)
  }, [revealed])

  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <>
      <motion.header
        initial={false}
        animate={{
          opacity: revealed ? 1 : 0,
          y: revealed ? 0 : -18,
        }}
        transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden={!revealed}
        inert={!revealed}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 100,
          padding: scrolled ? '0.85rem 0' : '1.6rem 0',
          background: transparent ? 'transparent' : 'rgba(255,255,255,0.97)',
          backdropFilter: transparent ? 'none' : 'blur(20px)',
          WebkitBackdropFilter: transparent ? 'none' : 'blur(20px)',
          borderBottom: transparent ? '1px solid transparent' : '1px solid #EBEBEB',
          pointerEvents: revealed ? 'auto' : 'none',
          willChange: 'opacity, transform',
          transition: 'padding 0.35s ease, background 0.35s ease, border-color 0.35s ease',
        }}
      >
        <div
          className="wrap"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Link
            to="/"
            aria-label="Ir para o início"
            style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}
          >
            <img
              src="/images/Usina-Logo-Marca.png"
              alt="Usina do Jet"
              style={{
                // The mark alone: the wide logo file has transparent sides that pushed the buttons off small screens.
                // 3rem when scrolled keeps the header at 4.7rem + 1px, which the sticky catalog bars rely on.
                height: scrolled ? '3rem' : 'clamp(3.1rem, 2.2rem + 2.6vw, 4.5rem)',
                width: 'auto',
                objectFit: 'contain',
                filter: transparent ? 'brightness(0) invert(1)' : 'none',
                transition: 'all 0.35s ease',
              }}
            />
          </Link>

          <ul
            className="hidden lg:flex"
            style={{ alignItems: 'center', gap: 'clamp(1.15rem, 2.4vw, 2.5rem)', listStyle: 'none' }}
          >
            {links.map((link) => {
              const active = isLinkActive(link.path)

              return (
                <li key={link.path} style={{ position: 'relative' }}>
                  <Link
                    to={link.path}
                    aria-current={active ? "page" : undefined}
                    className="mono"
                    style={{
                      fontSize: '0.65rem',
                      letterSpacing: '0.18em',
                      textTransform: 'uppercase',
                      textDecoration: 'none',
                      transition: 'color 0.2s',
                      color: active
                        ? transparent
                          ? '#fff'
                          : '#0A0A0A'
                        : transparent
                          ? 'rgba(255,255,255,0.55)'
                          : '#888',
                    }}
                    onMouseEnter={(event) => {
                      event.currentTarget.style.color = transparent ? '#fff' : '#0A0A0A'
                    }}
                    onMouseLeave={(event) => {
                      if (!active) {
                        event.currentTarget.style.color = transparent
                          ? 'rgba(255,255,255,0.55)'
                          : '#888'
                      }
                    }}
                  >
                    {link.label}
                  </Link>

                  {active && (
                    <motion.span
                      layoutId={reduceMotion ? undefined : "nav-line"}
                      aria-hidden="true"
                      transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.16, 1, 0.3, 1] }}
                      style={{
                        position: 'absolute',
                        bottom: '-4px',
                        left: 0,
                        right: 0,
                        height: '2px',
                        display: 'block',
                        background: '#FF7B00',
                      }}
                    />
                  )}
                </li>
              )
            })}
          </ul>

          <div className="flex shrink-0 items-center gap-2">
            <NavCta transparent={transparent} compact={scrolled} />
            <HeaderActions transparent={transparent} />

          <button
            type="button"
            className="lg:hidden"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen((current) => !current)}
            style={{
              padding: '0.4rem',
              minWidth: '44px',
              minHeight: '44px',
              border: 'none',
              background: 'none',
              color: transparent ? '#fff' : '#0A0A0A',
              cursor: 'pointer',
            }}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
          </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-navigation"
            className="mobile-nav"
            initial={reduceMotion ? { opacity: 0 } : { clipPath: 'inset(0 0 100% 0)' }}
            animate={reduceMotion ? { opacity: 1 } : { clipPath: 'inset(0 0 0% 0)' }}
            exit={reduceMotion ? { opacity: 0 } : { clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: reduceMotion ? 0.15 : 0.5, ease: [0.76, 0, 0.24, 1] }}
          >
            <nav aria-label="Menu principal" className="wrap mobile-nav-inner">
              <ul className="mobile-nav-links">
                {links.map((link, index) => {
                  const active = isLinkActive(link.path)
                  return (
                    <li key={link.path} className="mobile-nav-mask">
                      <motion.div
                        initial={reduceMotion ? false : { y: '110%' }}
                        animate={{ y: 0 }}
                        transition={{ duration: 0.6, delay: reduceMotion ? 0 : 0.18 + index * 0.06, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <Link
                          to={link.path}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setOpen(false)}
                          className="display mobile-nav-link"
                        >
                          {link.label}
                          <ArrowUpRight aria-hidden="true" size={26} strokeWidth={1.6} />
                        </Link>
                      </motion.div>
                    </li>
                  )
                })}
              </ul>

              <motion.div
                className="mobile-nav-footer"
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: reduceMotion ? 0 : 0.45 }}
              >
                <NavCta mobile transparent />
                <div className="mobile-nav-contacts">
                  <a href="https://instagram.com/usinadojet" target="_blank" rel="noreferrer">Instagram</a>
                  <a href="https://wa.me/5511964467000" target="_blank" rel="noreferrer">WhatsApp</a>
                </div>
              </motion.div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
