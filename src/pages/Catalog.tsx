import { useState, useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, Routes, Route, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, BadgePercent, ChevronLeft, ChevronRight, ExternalLink, ImageOff, Search, X, ZoomIn } from 'lucide-react'
import { useCatalog } from '@/catalog/catalogContext'
import { formatCatalogPrice } from '@/catalog/formatCatalogPrice'
import { colorListings, resolveStockGallery, resolveStockSelection, sameColor, type CatalogListing, type StockChoice } from '@/catalog/stockSelection'
import { catalogPriceCents } from '@/shop/cart'
import ProductShopActions, { type PurchaseBlock } from '@/shop/ProductShopActions'
import DispatchNotice from '@/shop/DispatchNotice'
import { productData, track } from '@/meta/pixel'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import './Catalog.css'

const CATALOG_BATCH_SIZE = 8
const CATALOG_SCROLL_KEY = 'catalogScrollY'
const CATALOG_RESTORE_KEY = 'catalogRestorePending'

const getInitialCatalogLimit = () => {
  if (sessionStorage.getItem(CATALOG_RESTORE_KEY) !== 'true') return CATALOG_BATCH_SIZE

  const storedLimit = Number.parseInt(sessionStorage.getItem('catalogLimite') || '', 10)
  if (!Number.isFinite(storedLimit)) return CATALOG_BATCH_SIZE

  return Math.max(
    CATALOG_BATCH_SIZE,
    Math.ceil(storedLimit / CATALOG_BATCH_SIZE) * CATALOG_BATCH_SIZE,
  )
}

/* ─── WhatsApp Icon ──────────────────────────────────────────────── */
const WhatsappIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    style={{ width: '1.25rem', height: '1.25rem', flexShrink: 0 }}
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.885-.653-1.482-1.46-1.656-1.758-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
)

const catalogEase = [0.16, 1, 0.3, 1] as const

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim()
}

function ScrollToTopButton() {
  const [visible, setVisible] = useState(false)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const update = () => setVisible(window.scrollY > 400)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <button
      type="button"
      className="catalog-scroll-top"
      data-visible={visible}
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })}
      aria-label="Voltar ao topo"
    >
      <ArrowUp size={18} aria-hidden="true" />
    </button>
  )
}

function CardProduto({ listing, priority }: { listing: CatalogListing; priority: boolean }) {
  const produto = listing.product
  const [primaryFailed, setPrimaryFailed] = useState(false)
  const [showAlternative, setShowAlternative] = useState(false)
  const [alternativeReady, setAlternativeReady] = useState(false)
  const category = Array.isArray(produto.categoria) ? produto.categoria[0] : produto.categoria
  const [primary, alternative] = listing.images
  const price = formatCatalogPrice(listing.price)
  const domId = listing.key.replace(/[^a-zA-Z0-9_-]+/g, '-')
  const href = '/catalogo/produto/' + produto.id + (listing.color ? '?cor=' + encodeURIComponent(listing.color) : '')

  const rememberScroll = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
    sessionStorage.setItem(CATALOG_SCROLL_KEY, window.scrollY.toString())
    sessionStorage.setItem(CATALOG_RESTORE_KEY, 'true')
  }

  return (
    <Link
      className="catalog-product-card"
      to={href}
      onClick={rememberScroll}
      onPointerEnter={event => {
        if (event.pointerType === 'mouse' && alternative) setShowAlternative(true)
      }}
      aria-labelledby={'catalog-product-title-' + domId +
        (listing.colorCount > 1 ? ' catalog-product-colors-' + domId : '') + ' catalog-product-price-' + domId}
    >
      <div className="catalog-product-media">
        {primary && !primaryFailed ? (
          <img className="catalog-product-image" src={primary} alt=""
            loading={priority ? 'eager' : 'lazy'} decoding="async"
            onError={() => setPrimaryFailed(true)} />
        ) : (
          <span className="catalog-product-placeholder">
            <ImageOff size={23} strokeWidth={1.4} aria-hidden="true" />
            Foto indisponível
          </span>
        )}
        {primary && !primaryFailed && alternative && showAlternative && (
          <img className="catalog-product-image catalog-product-image--alternative"
            data-ready={alternativeReady} src={alternative} alt="" decoding="async"
            onLoad={() => setAlternativeReady(true)} onError={() => setAlternativeReady(false)} />
        )}
        <span className="catalog-product-category">{category}</span>
      </div>
      <div className="catalog-product-info">
        <h3 id={'catalog-product-title-' + domId}>{produto.nome}</h3>
        {listing.colorCount > 1 && (
          <p id={'catalog-product-colors-' + domId} className="catalog-product-colors">
            {listing.color && <><strong>{listing.color}</strong> · </>}
            {listing.colorCount} cores
          </p>
        )}
        <div className="catalog-product-footer">
          <p id={'catalog-product-price-' + domId} className="catalog-product-price">{price}</p>
          <span className="catalog-card-cta" aria-hidden="true">Ver detalhes</span>
        </div>
      </div>
    </Link>
  )
}

function Vitrine() {
  const { products, status } = useCatalog()
  const [busca, setBusca] = useState(() => sessionStorage.getItem('catalogBusca') || '')
  const [categoria, setCategoria] = useState(() => sessionStorage.getItem('catalogCategoria') || 'Todos')
  const [limite, setLimite] = useState(getInitialCatalogLimit)
  const [loadingMore, setLoadingMore] = useState(false)
  const [searchActive, setSearchActive] = useState(() => Boolean(busca))
  const inputRef = useRef<HTMLInputElement>(null)
  const searchToggleRef = useRef<HTMLButtonElement>(null)
  const catalogEnd = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => { sessionStorage.setItem('catalogBusca', busca) }, [busca])
  useEffect(() => { sessionStorage.setItem('catalogCategoria', categoria) }, [categoria])
  useEffect(() => { sessionStorage.setItem('catalogLimite', limite.toString()) }, [limite])

  useEffect(() => {
    const shouldRestore = sessionStorage.getItem(CATALOG_RESTORE_KEY) === 'true'
    const savedScrollY = Number.parseInt(sessionStorage.getItem(CATALOG_SCROLL_KEY) || '', 10)

    if (!shouldRestore || !Number.isFinite(savedScrollY)) {
      sessionStorage.removeItem(CATALOG_SCROLL_KEY)
      sessionStorage.removeItem(CATALOG_RESTORE_KEY)
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      return
    }

    let cancelled = false
    let frameId = 0
    let timeoutId = 0
    let attempts = 0

    const restoreScrollPosition = () => {
      if (cancelled) return

      const maximumScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
      const targetScroll = Math.min(savedScrollY, maximumScroll)
      window.scrollTo({ top: targetScroll, left: 0, behavior: 'instant' })
      attempts += 1

      const pageCanReachSavedPosition = maximumScroll >= savedScrollY - 2
      const positionWasRestored = Math.abs(window.scrollY - savedScrollY) <= 2

      if ((pageCanReachSavedPosition && positionWasRestored) || attempts >= 12) {
        sessionStorage.removeItem(CATALOG_SCROLL_KEY)
        sessionStorage.removeItem(CATALOG_RESTORE_KEY)
        return
      }

      timeoutId = window.setTimeout(restoreScrollPosition, 60)
    }

    frameId = window.requestAnimationFrame(() => {
      frameId = window.requestAnimationFrame(restoreScrollPosition)
    })

    return () => {
      cancelled = true
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(timeoutId)
    }
  }, [])

  const categorias = useMemo(() => {
    const options = products.filter(product => product.disponivel !== false).flatMap(product => product.categoria)
    return ['Todos', ...new Set(options)]
  }, [products])
  const activeCategory = categorias.includes(categoria) ? categoria : 'Todos'
  const filtrados = useMemo(() => {
    const terms = normalizeSearch(busca).split(/\s+/).filter(Boolean)
    return products.filter(product => product.disponivel !== false).flatMap(colorListings).filter(listing => {
      const { product } = listing
      const categories = [product.categoria].flat()
      // A color card only answers to its own color, so "colete ice" finds the Ice card.
      const variations = listing.color ? [listing.color]
        : product.opcoesEstoque?.map(option => option.label) ?? []
      const searchable = normalizeSearch([product.nome, product.fichaTecnica?.Marca, ...categories, ...variations].join(' '))
      return (activeCategory === 'Todos' || categories.includes(activeCategory)) &&
        terms.every(term => searchable.includes(term))
    })
  }, [activeCategory, busca, products])
  const mostrar = filtrados.slice(0, limite)
  const hasMore = limite < filtrados.length

  useEffect(() => {
    setLoadingMore(false)
    const end = catalogEnd.current
    if (!end || !hasMore) return

    if (typeof IntersectionObserver === 'undefined') {
      setLimite(filtrados.length)
      return
    }

    let loadTimer: number | undefined
    const observer = new IntersectionObserver(entries => {
      if (loadTimer !== undefined || !entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      setLoadingMore(true)
      loadTimer = window.setTimeout(() => {
        setLimite(current => Math.min(current + CATALOG_BATCH_SIZE, filtrados.length))
        setLoadingMore(false)
      }, 500)
    }, { rootMargin: '0px 0px -64px' })

    observer.observe(end)
    return () => {
      observer.disconnect()
      window.clearTimeout(loadTimer)
    }
  }, [activeCategory, busca, filtrados.length, hasMore, limite])

  const changeSearch = (value: string) => {
    setBusca(value)
    setLimite(CATALOG_BATCH_SIZE)
  }

  const openSearch = () => {
    flushSync(() => setSearchActive(true))
    inputRef.current?.focus({ preventScroll: true })
  }

  const closeSearch = () => {
    changeSearch('')
    setSearchActive(false)
    searchToggleRef.current?.focus({ preventScroll: true })
  }

  return (
    <div className="catalog-list-page">
      <div className="wrap">
        <section className="catalog-hero" aria-labelledby="catalog-title">
          <div className="catalog-hero-media" aria-hidden="true">
            <img src="/images/Capitolio/FOTO%202.webp" alt="" fetchPriority="high" decoding="async" />
          </div>
          <motion.div
            className="catalog-hero-content"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.38, ease: catalogEase }}
          >
            <h1 id="catalog-title">Catálogo<br />de Produtos</h1>
            <p>Acessórios para Jets e Pilotos</p>
            <a className="catalog-hero-link" href="#catalogo-produtos">
              Explorar produtos <ArrowDown size={15} aria-hidden="true" />
            </a>
          </motion.div>
        </section>
      </div>

      <section id="catalogo-produtos" className="wrap catalog-results" aria-labelledby="catalog-results-title" tabIndex={-1}>
        <div className="catalog-toolbar">
          <div
            className="catalog-search"
            role="search"
            data-active={searchActive}
            onKeyDown={event => {
              if (event.key === 'Escape' && searchActive) {
                event.preventDefault()
                closeSearch()
              }
            }}
          >
            <button
              ref={searchToggleRef}
              type="button"
              className="catalog-search-toggle"
              aria-label={searchActive ? 'Limpar e fechar busca' : 'Abrir busca'}
              aria-controls="catalog-search-fields"
              aria-expanded={searchActive}
              onClick={searchActive ? closeSearch : openSearch}
            >
              <Search className="catalog-search-lens" size={19} strokeWidth={1.75} aria-hidden="true" />
              <X className="catalog-search-cross" size={21} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <div id="catalog-search-fields" className="catalog-search-fields" inert={!searchActive}>
              <label htmlFor="catalog-search-input" className="sr-only">Buscar produtos</label>
              <input
                ref={inputRef}
                id="catalog-search-input"
                type="search"
                value={busca}
                onChange={event => changeSearch(event.target.value)}
                placeholder="Buscar por nome ou marca"
                autoComplete="off"
              />
              {busca && (
                <button
                  type="button"
                  className="catalog-search-clear"
                  onClick={() => { changeSearch(''); inputRef.current?.focus() }}
                  aria-label="Limpar busca"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>
          <div className="catalog-filters" role="group" aria-label="Filtrar por categoria">
            {categorias.map(category => (
              <button type="button" key={category} className="catalog-filter-chip"
                aria-pressed={activeCategory === category}
                onClick={() => { setCategoria(category); setLimite(CATALOG_BATCH_SIZE) }}
              >
                {activeCategory === category && (
                  <motion.span className="catalog-filter-indicator"
                    layoutId={reduceMotion ? undefined : 'catalog-filter-indicator'}
                    transition={{ duration: reduceMotion ? 0 : 0.24, ease: catalogEase }}
                    aria-hidden="true" />
                )}
                <span>{category}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="catalog-results-header">
          <h2 id="catalog-results-title">{activeCategory === 'Todos' ? 'Todos os produtos' : activeCategory}</h2>
          {status === 'ready' && <span role="status">{filtrados.length} {filtrados.length === 1 ? 'produto' : 'produtos'}</span>}
        </div>

        {mostrar.length ? (
          <div className="catalog-grid">
            <AnimatePresence initial={false} mode="popLayout">
              {mostrar.map((listing, index) => (
                <motion.article key={listing.key} layout={reduceMotion ? false : 'position'}
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.22, ease: catalogEase }}
                >
                  <CardProduto listing={listing} priority={index < 3} />
                </motion.article>
              ))}
            </AnimatePresence>
          </div>
        ) : status !== 'ready' || products.length === 0 ? (
          <div className="catalog-empty" role="status">
            <h3>{status === 'loading' ? 'Consultando estoque…' :
              status === 'unavailable' ? 'Estoque em atualização' : 'Nenhum produto disponível no momento'}</h3>
            {status === 'unavailable' && <p>Volte em alguns instantes para conferir os produtos disponíveis.</p>}
          </div>
        ) : (
          <div className="catalog-empty">
            <h3>Nenhum produto encontrado</h3>
            <p>Experimente outro termo ou veja todas as categorias.</p>
            <button type="button" onClick={() => { changeSearch(''); setCategoria('Todos'); openSearch() }}>
              Limpar filtros
            </button>
          </div>
        )}

        {hasMore && (
          <div ref={catalogEnd} className="catalog-end" role="status">
            {loadingMore && (
              <>
                <span className="catalog-loading-ring" aria-hidden="true" />
                <span className="sr-only">Carregando mais produtos…</span>
              </>
            )}
          </div>
        )}
      </section>

      <ScrollToTopButton />
    </div>
  )
}

/* ─── Detalhe Produto ────────────────────────────────────────────── */
function DetalheProduto() {
  const { id }                        = useParams()
  const navigate                      = useNavigate()

  const voltarParaVitrine = () => {
    const veioDaVitrine = sessionStorage.getItem(CATALOG_RESTORE_KEY) === 'true'
    if (veioDaVitrine) {
      navigate(-1)
      return
    }

    navigate('/catalogo')
  }

  useEffect(() => { window.scrollTo(0, 0) }, [id])

  const { products, status } = useCatalog()
  const produto = products.find(product => String(product.id) === id) ??
    (id ? products.find(product => Array.isArray(product.aliases) && product.aliases.includes(id)) : undefined)
  const viewedId = produto ? String(produto.id) : undefined
  useEffect(() => {
    if (!produto) return
    const cents = catalogPriceCents(produto.preco) ?? catalogPriceCents(produto.opcoesEstoque?.find(option => option.price !== null)?.price ?? null)
    track('ViewContent', productData([String(produto.id)], cents))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez por produto aberto, não a cada atualização do estoque
  }, [viewedId])
  const navigationSlot = useRef<HTMLDivElement>(null)
  const [backPinned, setBackPinned] = useState(false)

  useEffect(() => {
    const slot = navigationSlot.current
    if (!slot) return

    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
    const headerInset = 4.7 * rem + 1
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.rootBounds) setBackPinned(entry.boundingClientRect.top < entry.rootBounds.top)
    }, { rootMargin: '-' + headerInset + 'px 0px 0px', threshold: 1 })

    observer.observe(slot)
    return () => observer.disconnect()
  }, [produto])

  const [optionId, setOptionId] = useState('')
  const [stockChoice, setStockChoice] = useState<(StockChoice & { productId?: string })>()
  const currentStockChoice = stockChoice?.productId === id ? stockChoice : undefined
  const stockOptions = produto?.opcoesEstoque ?? []
  // ?cor= comes from a color card in the catalog (or a shared link) and opens the page on that color.
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedColor = searchParams.get('cor')
  const requestedStockColor = currentStockChoice ? undefined
    : stockOptions.find(option => option.availableQuantity !== 0 && sameColor(option.color, requestedColor))?.color
  const stock = resolveStockSelection(stockOptions, produto?.preco ?? null,
    currentStockChoice ?? (requestedStockColor ? { color: requestedStockColor, size: '' } : undefined))
  const chosenOption = stock ? stock.option : (
    stockOptions.find(option => option.id === optionId) ??
    (optionId ? undefined : stockOptions.find(option => sameColor(option.color, requestedColor))) ??
    stockOptions.find(option => option.price === produto?.preco) ?? stockOptions[0]
  )
  const selectedColor = stock?.color ?? chosenOption?.color
  useEffect(() => {
    // Keep the address on the color being viewed, so copying the link shares that color.
    if (!selectedColor || sameColor(selectedColor, searchParams.get('cor'))) return
    setSearchParams(params => { params.set('cor', selectedColor); return params }, { replace: true })
  }, [searchParams, selectedColor, setSearchParams])
  const shippingPackage = chosenOption ? chosenOption.embalagem : produto?.embalagem
  const chooseStock = (choice: StockChoice) => setStockChoice({ ...choice, productId: id })
  const [imgAtiva, setImgAtiva]       = useState(0)
  const [direction, setDirection]     = useState(0)
  const [selecoes, setSelecoes]       = useState<Record<string, string>>({})
  const [zoomAberto, setZoomAberto]   = useState(false)
  const [zoomIn, setZoomIn]           = useState(false)
  const [mouse, setMouse]             = useState({ x: 50, y: 50 })
  // A click on a blocked buy button makes the size picker pulse; a new key restarts the pulse on every click.
  const [nudge, setNudge] = useState(0)
  const nudgeTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(nudgeTimer.current), [])
  function nudgeSize() {
    setNudge(count => count + 1)
    window.clearTimeout(nudgeTimer.current)
    nudgeTimer.current = window.setTimeout(() => setNudge(0), 700)
  }

  const variacoes = useMemo(() => {
    if (!produto?.variacoes) return []
    return Object.entries(produto.variacoes).map(([nome, opcoes]) => ({
      nome,
      opcoes: Array.isArray(opcoes) ? opcoes : [String(opcoes)],
    }))
  }, [produto])

  const nomeCor     = variacoes.find(v => v.nome.toLowerCase().includes('cor'))?.nome
  const nomeTamanho = variacoes.find(v => v.nome.toLowerCase().includes('tamanho'))?.nome
  const nomeLente   = variacoes.find(v => v.nome.toLowerCase().includes('lente'))?.nome

  const corAtual = nomeCor
    ? (selecoes[nomeCor] || variacoes.find(v => v.nome === nomeCor)?.opcoes[0] || null)
    : null

  const variacoesExibidas = useMemo(() =>
    variacoes.map(v => {
      if (v.nome === nomeTamanho && corAtual && produto?.tamanhosPorCor?.[corAtual])
        return { ...v, opcoes: produto.tamanhosPorCor[corAtual] }
      if (v.nome === nomeLente && corAtual && produto?.lentesPorCor?.[corAtual])
        return { ...v, opcoes: produto.lentesPorCor[corAtual] }
      return v
    }), [variacoes, corAtual, nomeTamanho, nomeLente, produto])

  useEffect(() => {
    if (nomeTamanho && corAtual && produto?.tamanhosPorCor?.[corAtual]) {
      const validos  = produto.tamanhosPorCor[corAtual]
      const atual    = selecoes[nomeTamanho] || variacoes.find(v => v.nome === nomeTamanho)?.opcoes[0]
      if (atual && !validos.includes(atual))
        setSelecoes(p => ({ ...p, [nomeTamanho]: validos[0] }))
    }
    if (nomeLente && corAtual && produto?.lentesPorCor?.[corAtual]) {
      const validos  = produto.lentesPorCor[corAtual]
      const atual    = selecoes[nomeLente] || variacoes.find(v => v.nome === nomeLente)?.opcoes[0]
      if (atual && !validos.includes(atual))
        setSelecoes(p => ({ ...p, [nomeLente]: validos[0] }))
    }
  }, [corAtual, id]) // eslint-disable-line

  // Color-only Conta Azul options keep their photos in imagensPorCor, under the option's own color.
  const variantColor = corAtual || chosenOption?.color
  const variantImages = variantColor ? produto?.imagensPorCor?.[variantColor] : undefined
  const optionPhotographs = new Set(stockOptions.flatMap(option => option.images ?? []))
  const genericImages = (produto?.imagens ?? []).filter(src => !optionPhotographs.has(src))
  const fallbackImages = stock && produto ? resolveStockGallery({ ...produto, imagens: genericImages }, stock.color) :
    variantImages ?? genericImages
  const imagens = (chosenOption?.images ?? fallbackImages)
    .filter(src => src && !src.includes('via.placeholder.com'))
  const activeImageIndex = imgAtiva < imagens.length ? imgAtiva : 0
  const activeImage = imagens[activeImageIndex]

  useEffect(() => { setImgAtiva(0) }, [corAtual, stock?.color, chosenOption?.id])

  if (stock && (currentStockChoice?.color !== stock.color || currentStockChoice?.size !== stock.size)) {
    chooseStock({ color: stock.color, size: stock.size })
  }

  if (!produto && status === 'loading') {
    return <div className="catalog-detail-status" role="status">Carregando produto…</div>
  }

  if (status === 'unavailable') {
    return <div className="catalog-detail-status" role="status">Estoque em atualização. Volte em alguns instantes.</div>
  }

  if (!produto || produto.disponivel === false) {
    return (
      <main style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1.5rem', background: '#F7F7F5' }}>
        <h2 className="display" style={{ fontSize: '2.5rem', color: '#0A0A0A' }}>PRODUTO INDISPONÍVEL</h2>
        <p style={{ color: '#777' }}>Este produto foi removido ou está fora de estoque.</p>
        <button onClick={voltarParaVitrine} className="btn-outline">Voltar para o catálogo</button>
      </main>
    )
  }

  const mudarImagem = (acao: 'next' | 'prev' | number) => {
    setZoomIn(false)
    if (acao === 'next')      { setDirection(1);  setImgAtiva((activeImageIndex + 1) % imagens.length) }
    else if (acao === 'prev') { setDirection(-1); setImgAtiva((activeImageIndex - 1 + imagens.length) % imagens.length) }
    else { setDirection(acao > activeImageIndex ? 1 : -1); setImgAtiva(acao) }
  }

  const waBase = produto.linkwhatsapp || produto.linkWhatsapp || 'https://wa.me/5511964467000'
  let variaveisTexto = ''
  if (corAtual) variaveisTexto += ` na cor ${corAtual}`
  const tamSel   = selecoes[nomeTamanho || ''] || variacoesExibidas.find(v => v.nome === nomeTamanho)?.opcoes[0] || ''
  const lenteSel = selecoes[nomeLente   || ''] || variacoesExibidas.find(v => v.nome === nomeLente)?.opcoes[0]   || ''
  if (tamSel && tamSel !== 'Único') variaveisTexto += `, tamanho ${tamSel}`
  if (lenteSel) variaveisTexto += `, lente ${lenteSel}`
  if (chosenOption) variaveisTexto = ' — ' + chosenOption.label
  const selectedPrice = chosenOption ? chosenOption.price : produto.preco
  const needsSize = Boolean(stock && !stock.option)
  // A catalog that could not be checked already shows its own notice above (status 'unavailable').
  const purchaseBlock: PurchaseBlock = status === 'loading' ? 'checking'
    : needsSize && selectedPrice !== null ? 'size' : catalogPriceCents(selectedPrice) === null ? 'unpriced' : null
  // Before a size is picked, still show what this color costs (the lowest size price).
  const colorPrices = stock ? stockOptions.filter(option => option.color === stock.color)
    .map(option => option.price).filter((price): price is number => typeof price === 'number') : []
  const colorPrice = colorPrices.length ? Math.min(...colorPrices) : null
  const consultPrice = selectedPrice === null
  const purchaseTitle = consultPrice ? 'Consulte o preço pelo WhatsApp' :
    stock ? 'Compre pelo WhatsApp.' : 'Escolha onde comprar.'
  const intent = consultPrice ? 'Gostaria de consultar o preço de' : 'Tenho uma dúvida sobre o produto:'
  const waLink = `${waBase}${waBase.includes('?') ? '&' : '?'}text=${encodeURIComponent(`Olá! ${intent} ${produto.nome}${variaveisTexto}`)}`
  const mlLink = consultPrice || stock ? undefined : produto.linkMercadoLivre
  const formattedPrice = formatCatalogPrice(selectedPrice)
  const namedOptions = (values: string[]) => values.map(value => ({ value, label: value }))
  const variationGroups = stock
    ? [
      { nome: 'Cor', opcoes: namedOptions(stock.colors), selected: stock.color,
        onSelect: (color: string) => chooseStock({ color, size: stock.size }) },
      { nome: 'Tamanho', opcoes: namedOptions(stock.sizes), selected: stock.size,
        onSelect: (size: string) => chooseStock({ color: stock.color, size }) },
    ]
    : chosenOption ? [{
      nome: stockOptions.every(option => !option.color && (option.size
        || /^(?:PP|P|M|G{1,3}|XG{1,2}|EG[1-3]?|G[1-4]|XS|S|L|X{1,3}L|\d{1,2}|Único)$/i.test(option.label.trim())))
        ? 'Tamanho' : stockOptions.every(option => option.color && !option.size) ? 'Cor' : 'Variação',
      opcoes: stockOptions.map(option => ({ value: option.id, label: option.label })),
      selected: chosenOption.id,
      onSelect: setOptionId,
    }] : variacoesExibidas.map(({ nome, opcoes }) => ({
      nome, opcoes: namedOptions(opcoes), selected: selecoes[nome] || opcoes[0],
      onSelect: (value: string) => setSelecoes(previous => ({ ...previous, [nome]: value })),
    }))

  const slideVariants = {
    enter:  (d: number) => ({ x: d > 0 ? 36 : -36, opacity: 0 }),
    center: { x: 0, opacity: 1, zIndex: 1 },
    exit:   (d: number) => ({ x: d < 0 ? 36 : -36, opacity: 0, zIndex: 0 }),
  }

  return (
    <>
      <main className="catalog-detail-page">
        <div className="wrap">
          <div ref={navigationSlot} className="catalog-detail-navigation-slot">
            <nav className="catalog-detail-navigation" data-pinned={backPinned} aria-label="Navegação do produto">
              <button type="button" className="catalog-back-button" onClick={voltarParaVitrine}>
                <ArrowLeft size={17} aria-hidden="true" />
                <span>Voltar à vitrine</span>
              </button>
              <div className="catalog-breadcrumb" aria-label="Localização atual">
                <span>Catálogo</span>
                <span aria-hidden="true">/</span>
                <span>{Array.isArray(produto.categoria) ? produto.categoria[0] : produto.categoria}</span>
              </div>
            </nav>
          </div>

          <div className="catalog-detail-grid">

            {/* Galeria */}
            <motion.div
              className="catalog-detail-gallery"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="catalog-thumbnail-list" aria-label="Imagens do produto">
                {imagens.map((src, i) => (
                  <button
                    className={`catalog-thumbnail${i === activeImageIndex ? ' is-active' : ''}`}
                    key={i}
                    onMouseEnter={() => mudarImagem(i)}
                    onClick={() => mudarImagem(i)}
                    aria-label={`Ver imagem ${i + 1} de ${imagens.length}`}
                    aria-pressed={i === activeImageIndex}
                  >
                    <img src={src} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center' }} />
                  </button>
                ))}
              </div>

              <div
                className="catalog-detail-media"
              >
                {activeImage ? (
                  <>
                    <AnimatePresence initial={false} custom={direction}>
                      <motion.img
                        className="catalog-detail-main-image"
                        key={activeImage}
                        src={activeImage}
                        alt={produto.nome}
                        custom={direction}
                        variants={slideVariants}
                        initial="enter" animate="center" exit="exit"
                        transition={{ x: { type: 'spring', stiffness: 300, damping: 30 }, opacity: { duration: 0.2 } }}
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center', padding: 0 }}
                        draggable={false}
                      />
                    </AnimatePresence>

                    <button
                      type="button"
                      className="catalog-media-zoom-target"
                      onClick={() => setZoomAberto(true)}
                      aria-label={`Ampliar imagem de ${produto.nome}`}
                    />
                  </>
                ) : (
                  <div className="catalog-detail-photo-missing">
                    <ImageOff size={30} strokeWidth={1.4} aria-hidden="true" />
                    Foto indisponível
                  </div>
                )}

                {imagens.length > 1 && (
                  <div className="catalog-gallery-controls" aria-label="Navegação da galeria">
                    <button
                      type="button"
                      aria-label="Imagem anterior"
                      onClick={event => {
                        event.stopPropagation()
                        mudarImagem('prev')
                      }}
                    >
                      <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                    <span>{activeImageIndex + 1} / {imagens.length}</span>
                    <button
                      type="button"
                      aria-label="Próxima imagem"
                      onClick={event => {
                        event.stopPropagation()
                        mudarImagem('next')
                      }}
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {activeImage && (
                  <span className="catalog-zoom-hint" aria-hidden="true">
                    <ZoomIn size={15} />
                    Ampliar
                  </span>
                )}
              </div>
            </motion.div>

            {/* Info produto */}
            <motion.div
              className="catalog-detail-info"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="catalog-detail-category">
                {Array.isArray(produto.categoria) ? produto.categoria[0] : produto.categoria}
              </span>

              <h1 className="catalog-detail-title">
                {produto.nome}
              </h1>

              {(chosenOption?.sku ?? produto.sku) && (
                <p className="catalog-detail-sku" aria-live="polite">SKU {chosenOption?.sku ?? produto.sku}</p>
              )}

              <p className="catalog-detail-price" aria-live="polite" aria-atomic="true">
                {!needsSize ? (
                  <span key={formattedPrice} className={consultPrice ? 'catalog-price-value is-consultation' : 'catalog-price-value'}>
                    {formattedPrice}
                  </span>
                ) : colorPrice !== null && (
                  <span className="catalog-price-value">{formatCatalogPrice(colorPrice)}</span>
                )}
              </p>

              {variationGroups.length > 0 && (
                <div className="catalog-variations">
                  {variationGroups.map(({ nome, opcoes, selected, onSelect }) => (
                    <div className={'catalog-variation-group' + (nudge && !selected ? ' is-nudged' : '')} key={nome} role="group" aria-label={nome}>
                      <p className="catalog-variation-label">
                        <span>{nome}</span>
                        {selected && <strong>{opcoes.find(option => option.value === selected)?.label}</strong>}
                      </p>
                      <div className="catalog-variation-options" key={selected ? 0 : nudge}>
                        {opcoes.map(({ value, label }) => {
                          const ativo = selected === value
                          return (
                            <button
                              type="button"
                              className={`catalog-variation-option${ativo ? ' is-active' : ''}`}
                              key={value}
                              onClick={() => onSelect(value)}
                              aria-pressed={ativo}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <ProductShopActions
                key={String(produto.id) + '/' + (chosenOption?.id ?? '')}
                product={produto}
                optionId={chosenOption?.id ?? null}
                blocked={purchaseBlock}
                onNeedSize={nudgeSize}
              />

              {!consultPrice && <DispatchNotice />}

              {/* Products with a price are bought on the site; WhatsApp stays for questions and for price on request. */}
              {consultPrice ? (
              <section className="catalog-purchase-panel" aria-labelledby="catalog-purchase-title">
                <div className="catalog-purchase-heading">
                  {!needsSize && <span className="catalog-purchase-kicker">{consultPrice ? 'Atendimento' : 'Comprar agora'}</span>}
                  <h2 id="catalog-purchase-title" aria-live={stock ? 'polite' : undefined}>
                    {needsSize ? 'Escolha um tamanho para comprar.' : purchaseTitle}
                  </h2>
                </div>

                {!needsSize && <div className="catalog-purchase-options">
                  <a
                    href={waLink} target="_blank" rel="noopener noreferrer"
                    className="catalog-purchase-card catalog-purchase-card-whatsapp"
                    aria-label={consultPrice ? 'Consultar preço pelo WhatsApp' :
                      mlLink ? 'Comprar pelo WhatsApp com até 8% OFF no PIX' : 'Consultar e comprar pelo WhatsApp'}
                  >
                    <span className="catalog-purchase-brand catalog-purchase-brand-whatsapp" aria-hidden="true">
                      <WhatsappIcon />
                    </span>
                    <strong>WhatsApp</strong>
                    {mlLink && (
                      <span className="catalog-purchase-offer">
                        <BadgePercent size={13} aria-hidden="true" />
                        <span>Até 8% OFF no PIX</span>
                      </span>
                    )}
                    <span className="catalog-purchase-arrow" aria-hidden="true">
                      <ExternalLink size={17} />
                    </span>
                  </a>

                  {mlLink && (
                    <a
                      href={mlLink} target="_blank" rel="noopener noreferrer"
                      className="catalog-purchase-card catalog-purchase-card-marketplace"
                      aria-label="Comprar pelo Mercado Livre"
                    >
                      <span className="catalog-purchase-brand catalog-purchase-brand-marketplace" aria-hidden="true">
                        <img
                          src="https://http2.mlstatic.com/frontend-assets/ml-web-navigation/ui-navigation/5.21.22/mercadolibre/logo__small@2x.png"
                          alt=""
                        />
                      </span>
                      <strong>Mercado Livre</strong>
                      <span className="catalog-purchase-arrow" aria-hidden="true">
                        <ExternalLink size={17} />
                      </span>
                    </a>
                  )}
                </div>}
              </section>
              ) : (
                <a className="catalog-help-link" href={waLink} target="_blank" rel="noopener noreferrer">
                  <span className="catalog-help-icon" aria-hidden="true"><WhatsappIcon /></span>
                  <span><strong>Dúvida ou problema?</strong> Fale com a gente no WhatsApp</span>
                </a>
              )}
            </motion.div>
          </div>

          <motion.section
            className="catalog-product-description"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="catalog-product-content-grid">
              <article className="catalog-content-block">
                <span className="catalog-content-index">01</span>
                <h2>Sobre o produto</h2>
                <p className="catalog-description-copy">
                  {produto.descricao || 'Nenhuma descrição disponível.'}
                </p>
              </article>

              {(shippingPackage || (produto.fichaTecnica && Object.keys(produto.fichaTecnica).length > 0)) && (
                <article className="catalog-content-block catalog-specifications">
                  <span className="catalog-content-index">02</span>
                  <h2>Especificações técnicas</h2>
                  <dl className="catalog-spec-list">
                    {Object.entries(produto.fichaTecnica ?? {}).map(([key, value]) => (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>{value as React.ReactNode}</dd>
                      </div>
                    ))}
                    {shippingPackage && (
                      <>
                        <div>
                          <dt>Peso para envio</dt>
                          <dd>{shippingPackage.weightKg.toLocaleString('pt-BR')} kg</dd>
                        </div>
                        <div>
                          <dt>Dimensões para envio</dt>
                          <dd>{[shippingPackage.lengthCm, shippingPackage.widthCm, shippingPackage.heightCm].map(value => value.toLocaleString('pt-BR')).join(' × ')} cm</dd>
                        </div>
                        {shippingPackage.reference && (
                          <div><dt>Medidas de referência</dt><dd><a href={shippingPackage.reference} target="_blank" rel="noreferrer">Consultar ficha</a></dd></div>
                        )}
                      </>
                    )}
                  </dl>
                </article>
              )}
            </div>
          </motion.section>
        </div>
      </main>

      {/* Modal zoom */}
      {zoomAberto && activeImage && (
        <div
          onClick={() => { setZoomAberto(false); setZoomIn(false) }}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(0,0,0,0.95)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <button
            onClick={e => { e.stopPropagation(); setZoomAberto(false); setZoomIn(false) }}
            style={{
              position: 'absolute', top: '1.5rem', right: '1.5rem',
              width: '2.5rem', height: '2.5rem',
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
              color: '#fff', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'background 0.2s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#FF7B00' }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.08)' }}
          >
            <X size={16} />
          </button>

          {(['prev', 'next'] as const).map(acao => (
            <button key={acao}
              onClick={e => { e.stopPropagation(); mudarImagem(acao) }}
              style={{
                position: 'absolute', top: '50%',
                [acao === 'prev' ? 'left' : 'right']: '1.5rem',
                transform: 'translateY(-50%)',
                background: 'none', border: 'none',
                color: 'rgba(255,255,255,0.4)', cursor: 'pointer', padding: '0.5rem',
                transition: 'color 0.2s',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#fff' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.4)' }}
            >
              {acao === 'prev' ? <ChevronLeft size={32} /> : <ChevronRight size={32} />}
            </button>
          ))}

          <div
            onClick={e => { e.stopPropagation(); setZoomIn(p => !p) }}
            onMouseMove={e => {
              if (!zoomIn) return
              const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
              setMouse({ x: ((e.pageX - left) / width) * 100, y: ((e.pageY - top) / height) * 100 })
            }}
            style={{
              width: '90vw', maxWidth: '900px', height: '85vh',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              overflow: 'hidden', cursor: zoomIn ? 'zoom-out' : 'zoom-in',
              position: 'relative',
            }}
          >
            <AnimatePresence initial={false} custom={direction}>
              <motion.img
                key={activeImage}
                src={activeImage}
                alt={produto.nome}
                custom={direction}
                variants={slideVariants}
                initial="enter" animate="center" exit="exit"
                transition={{ x: { type: 'spring', stiffness: 300, damping: 30 }, opacity: { duration: 0.2 } }}
                style={{
                  maxWidth: '100%', maxHeight: '100%', objectFit: 'contain',
                  position: 'absolute',
                  transform: zoomIn ? 'scale(2.5)' : 'scale(1)',
                  transformOrigin: `${mouse.x}% ${mouse.y}%`,
                  transition: 'transform 0.3s ease-out',
                }}
                draggable={false}
              />
            </AnimatePresence>
          </div>
        </div>
      )}

      <ScrollToTopButton />
    </>
  )
}

/* ─── Export ─────────────────────────────────────────────────────── */
export default function Catalog() {
  return (
    <Routes>
      <Route index element={<Vitrine />} />
      <Route path="produto/:id" element={<DetalheProduto />} />
    </Routes>
  )
}
