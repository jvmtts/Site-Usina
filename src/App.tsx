import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
  type Location,
} from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import WhatsFloat from './expeditions/WhatsFloat'
import { CatalogProvider } from './catalog/CatalogProvider'
import { ShopProvider, useShop } from './shop/ShopProvider'
import { checkoutPath, returnKey } from './shop/destinations'
import CartDrawer from './shop/CartDrawer'
import RouteSweep, { ROUTE_SWEEP_LOGO } from './components/RouteSweep'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import { EXPEDITION_PATH, LEGACY_REDIRECTS } from './config/routes'
import { scrollToSection } from './utils/scrollToSection'
import { pendingClose } from './expeditions/openTransition'
import { track } from './meta/pixel'
import CookieBanner from './meta/CookieBanner'

const pageImports = {
  '/expedicoes': () => import('./pages/Expeditions'),
  '/catalogo': () => import('./pages/Catalog'),
  '/contato': () => import('./pages/Contact'),
  [EXPEDITION_PATH]: () => import('./pages/ExpeditionDestination'),
}

const Expeditions = lazy(pageImports['/expedicoes'])
const Catalog = lazy(pageImports['/catalogo'])
const Contact = lazy(pageImports['/contato'])
const AccountPage = lazy(() => import('./shop/AccountPage'))
const CartPage = lazy(() => import('./shop/CartPage'))
const FinalizarPage = lazy(() => import('./shop/finalizar/FinalizarPage'))
const Legal = lazy(() => import('./pages/Legal'))
const ExpeditionDestination = lazy(pageImports[EXPEDITION_PATH])
const ExpeditionSignup = lazy(() => import('./pages/ExpeditionSignup'))
const MAIN_ROUTES = new Set(['/', '/expedicoes', '/catalogo', '/contato', EXPEDITION_PATH])

type RoutePhase = 'idle' | 'covering' | 'revealing'

function routeSection(pathname: string) {
  return pathname.split('/')[1]
}
const CATALOG_SCROLL_KEY = 'catalogScrollY'
const CATALOG_RESTORE_KEY = 'catalogRestorePending'

function ScrollToTop({ pathname, hash }: Pick<Location, 'pathname' | 'hash'>) {
  useLayoutEffect(() => {
    const shouldRestoreCatalog =
      pathname === '/catalogo' &&
      sessionStorage.getItem(CATALOG_RESTORE_KEY) === 'true'

    if (shouldRestoreCatalog) return
    // Volta de um destino: o índice rola sozinho até o card de onde se saiu.
    if (pathname === '/expedicoes' && pendingClose()) return

    if (!pathname.startsWith('/catalogo')) {
      sessionStorage.removeItem(CATALOG_SCROLL_KEY)
      sessionStorage.removeItem(CATALOG_RESTORE_KEY)
    }

    if (hash && pathname !== '/conta/confirmar') {
      const targetId = decodeURIComponent(hash.slice(1))
      let observer: MutationObserver | null = null
      let frameId = 0
      let settleTimeoutId = 0

      const scrollToTarget = () => {
        if (scrollToSection(targetId, 'auto')) {
          frameId = window.requestAnimationFrame(() => {
            scrollToSection(targetId, 'auto')

            settleTimeoutId = window.setTimeout(() => {
              scrollToSection(targetId, 'auto')
            }, 400)
          })
          observer?.disconnect()
          return true
        }

        return false
      }

      if (!scrollToTarget()) {
        observer = new MutationObserver(scrollToTarget)
        observer.observe(document.body, { childList: true, subtree: true })
      }

      const timeoutId = window.setTimeout(() => observer?.disconnect(), 5000)

      return () => {
        observer?.disconnect()
        window.cancelAnimationFrame(frameId)
        window.clearTimeout(settleTimeoutId)
        window.clearTimeout(timeoutId)
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [hash, pathname])

  return null
}

function RouteLoading() {
  return (
    <div className="route-loading" role="status" aria-live="polite" aria-label="Carregando página">
      <span className="sr-only">Carregando página</span>
      <div className="route-loader-mark" aria-hidden="true">
        <span />
      </div>
    </div>
  )
}

interface AnimatedRoutesProps {
  location: Location
  insideSweep: boolean
  introActive: boolean
  heroContentVisible: boolean
  onIntroContentReveal: () => void
  onIntroComplete: () => void
}

function AnimatedRoutes({
  location,
  insideSweep,
  introActive,
  heroContentVisible,
  onIntroContentReveal,
  onIntroComplete,
}: AnimatedRoutesProps) {
  const reduceMotion = useReducedMotion()
  // Coming from the side cart, the drawer itself already became the page: no extra fade.
  const fromDrawer = Boolean((location.state as { fromDrawer?: boolean } | null)?.fromDrawer)

  return (
    <motion.div
      key={location.pathname}
      className="route-frame"
      initial={reduceMotion || insideSweep || fromDrawer ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
    >
      <Suspense fallback={<RouteLoading />}>
        <Routes location={location}>
          <Route
            path="/"
            element={(
              <Home
                introActive={introActive}
                heroContentVisible={heroContentVisible}
                onIntroContentReveal={onIntroContentReveal}
                onIntroComplete={onIntroComplete}
              />
            )}
          />
          <Route path="/expedicoes" element={<Expeditions />} />
          {Object.entries(LEGACY_REDIRECTS).map(([from, to]) => (
            <Route key={from} path={from} element={<Navigate to={to} replace />} />
          ))}
          <Route path="/expedicoes/:slug" element={<ExpeditionDestination />} />
          <Route path="/expedicoes/:slug/inscricao" element={<ExpeditionSignup />} />
          <Route path="/catalogo/*" element={<Catalog />} />
          <Route path="/conta/*" element={<AccountPage />} />
          <Route path="/carrinho" element={<CartPage />} />
          <Route path={checkoutPath} element={<FinalizarPage />} />
          <Route path="/contato" element={<Contact />} />
          {['/termos-de-compra', '/trocas-e-devolucoes', '/privacidade'].map(path => (
            <Route key={path} path={path} element={<Legal />} />
          ))}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </motion.div>
  )
}

function AppShell() {
  const location = useLocation()
  const { pathname, search } = location
  const reduceMotion = useReducedMotion()
  const { cartOpen, closeCart } = useShop()
  // The checkout fills the screen on its own, without the site menu and footer.
  const checkout = pathname === checkoutPath
  const fromDrawer = Boolean((location.state as { fromDrawer?: boolean } | null)?.fromDrawer)
  // Any other page change closes the side cart; /finalizar closes it itself once on screen.
  useEffect(() => { if (!fromDrawer) closeCart() }, [pathname, fromDrawer, closeCart])
  useEffect(() => { track('PageView') }, [pathname])
  // Remember the last shopping page for the checkout's "Voltar" (login and account pages don't count).
  useEffect(() => {
    if (checkout || pathname.startsWith('/conta')) return
    try { window.sessionStorage.setItem(returnKey, pathname + search) } catch { /* private mode: falls back to the catalog */ }
  }, [checkout, pathname, search])
  const [displayedLocation, setDisplayedLocation] = useState(location)
  const [routePhase, setRoutePhase] = useState<RoutePhase>('idle')
  const [introPhase, setIntroPhase] = useState<'intro' | 'content' | 'complete'>(() => {
    if (pathname !== '/') return 'complete'

    try {
      const forceReplay = new URLSearchParams(search).get('intro') === '1'
      const hasSeenIntro = window.sessionStorage.getItem('usina-home-intro-seen') === '1'
      return forceReplay || !hasSeenIntro ? 'intro' : 'complete'
    } catch {
      return 'intro'
    }
  })
  const revealHomeContent = useCallback(() => {
    setIntroPhase((current) => current === 'intro' ? 'content' : current)
  }, [])

  const completeHomeIntro = useCallback(() => {
    try {
      window.sessionStorage.setItem('usina-home-intro-seen', '1')
    } catch {
      // A introdução continua funcional mesmo com o armazenamento bloqueado.
    }

    setIntroPhase('complete')
  }, [])

  useEffect(() => {
    if (pathname !== '/' && introPhase !== 'complete') {
      completeHomeIntro()
    }
  }, [completeHomeIntro, introPhase, pathname])

  const homeIntroActive = pathname === '/' && introPhase !== 'complete'
  const homeContentVisible = pathname !== '/' || introPhase !== 'intro'

  useLayoutEffect(() => {
    if (reduceMotion) {
      setDisplayedLocation(location)
      setRoutePhase('idle')
      return
    }

    if (routePhase !== 'idle' || location === displayedLocation) return

    if (
      introPhase === 'complete' &&
      MAIN_ROUTES.has(location.pathname) &&
      routeSection(location.pathname) !== routeSection(displayedLocation.pathname)
    ) {
      setRoutePhase('covering')
      return
    }

    setDisplayedLocation(location)
  }, [displayedLocation, introPhase, location, reduceMotion, routePhase])

  useEffect(() => {
    if (reduceMotion) return
    const logo = new Image()
    logo.fetchPriority = 'low'
    logo.src = ROUTE_SWEEP_LOGO
  }, [reduceMotion])

  useEffect(() => {
    if (routePhase !== 'covering') return
    const preload = pageImports[pathname as keyof typeof pageImports]
    if (preload) void preload().catch(() => undefined)
  }, [pathname, routePhase])

  const commitDestination = () => {
    setDisplayedLocation(location)
    setRoutePhase('revealing')
  }

  const transitioning = routePhase !== 'idle' && !reduceMotion

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <ScrollToTop pathname={displayedLocation.pathname} hash={displayedLocation.hash} />
      {!checkout && <Navbar revealed={homeContentVisible} />}
      {transitioning && (
        <RouteSweep
          phase={routePhase === 'covering' ? 'covering' : 'revealing'}
          onCovered={commitDestination}
          onRevealed={() => setRoutePhase('idle')}
        />
      )}
      <main id="main-content" className="app-main" tabIndex={-1}>
        <AnimatedRoutes
          location={displayedLocation}
          insideSweep={transitioning}
          introActive={homeIntroActive}
          heroContentVisible={homeContentVisible}
          onIntroContentReveal={revealHomeContent}
          onIntroComplete={completeHomeIntro}
        />
      </main>
      {!checkout && <Footer />}
      <AnimatePresence>
        {cartOpen && <CartDrawer onClose={closeCart} />}
      </AnimatePresence>
      {displayedLocation.pathname.startsWith('/expedicoes') && <WhatsFloat />}
      <CookieBanner introActive={homeIntroActive} />
    </div>
  )
}

export default function App() {
  return (
    <Router>
      <CatalogProvider>
        <ShopProvider>
          <AppShell />
        </ShopProvider>
      </CatalogProvider>
    </Router>
  )
}
