import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Heart, ShoppingBag } from 'lucide-react'
import { company } from '../config/company'
import type { Produto } from '../data/produtos'
import { catalogPriceCents, lineKey } from './cart'
import { productData, track } from '../meta/pixel'
import { checkoutHref, loginHref } from './CartContents'
import { useShop } from './ShopProvider'

// Why the buy buttons can't be used yet. 'unpriced' (price on request) hides them, as before.
export type PurchaseBlock = null | 'size' | 'checking' | 'offline' | 'unpriced'

export default function ProductShopActions({ product, optionId, blocked, onNeedSize }: {
  product: Produto
  optionId: string | null
  blocked: PurchaseBlock
  onNeedSize?: () => void
}) {
  const { user, ready, favorites, toggleFavorite, addLine, lines, openCart } = useShop()
  const navigate = useNavigate()
  const location = useLocation()
  const id = String(product.id)
  const favoriteId = [id, ...(product.aliases ?? [])].find(candidate => favorites.includes(candidate))
  const [pending, setPending] = useState<'cart' | 'buy' | 'favorite' | null>(null)
  const [added, setAdded] = useState(false)
  const [error, setError] = useState('')
  const [askLogin, setAskLogin] = useState(false)
  const favoriteArea = useRef<HTMLDivElement>(null)
  const unusable = blocked !== null || !ready || pending !== null

  useEffect(() => {
    if (!askLogin) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !favoriteArea.current?.contains(event.target)) setAskLogin(false)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setAskLogin(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [askLogin])

  const trackAdd = () => {
    const option = product.opcoesEstoque?.find(item => item.id === optionId)
    track('AddToCart', productData([id], catalogPriceCents(option ? option.price : product.preco)))
  }

  // A blocked button still answers the click: without a size, it points at the size picker.
  function guard() {
    if (blocked === 'size') onNeedSize?.()
    return unusable
  }

  async function add() {
    if (guard()) return
    setAdded(false)
    setError('')
    setPending('cart')
    try {
      await addLine(id, optionId)
      trackAdd()
      setAdded(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível adicionar o produto.')
    } finally {
      setPending(null)
    }
  }

  // Goes straight to the checkout with only this product; a line already in the cart keeps its quantity.
  async function buyNow() {
    if (guard()) return
    setAdded(false)
    setError('')
    setPending('buy')
    const key = lineKey({ productId: id, optionId })
    try {
      if (!lines.some(line => lineKey(line) === key)) {
        await addLine(id, optionId)
        trackAdd()
      }
      navigate(user ? checkoutHref(key) : loginHref(key))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível iniciar a compra.')
      setPending(null)
    }
  }

  async function favorite() {
    if (!user) {
      setAskLogin(open => !open)
      return
    }
    setError('')
    setPending('favorite')
    try {
      await toggleFavorite(favoriteId ?? id)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível atualizar os favoritos.')
    } finally {
      setPending(null)
    }
  }

  const hintId = 'shop-buy-hint-' + id
  return (
    <div className="shop-product-actions">
      <div className="shop-product-buttons">
        {blocked !== 'unpriced' && (
          <>
            <button className="shop-button shop-button-primary" type="button" onClick={() => void buyNow()}
              aria-disabled={unusable || undefined} aria-describedby={blocked ? hintId : undefined}>
              {pending === 'buy' ? 'Abrindo…' : 'Comprar agora'}
              <ArrowRight size={19} aria-hidden="true" />
            </button>
            <button className="shop-button shop-button-outline" type="button" onClick={() => void add()}
              aria-disabled={unusable || undefined} aria-describedby={blocked ? hintId : undefined}>
              <ShoppingBag size={19} aria-hidden="true" />
              {pending === 'cart' ? 'Adicionando…' : 'Adicionar ao carrinho'}
            </button>
          </>
        )}
        <div className="shop-favorite-area" ref={favoriteArea}>
          <button className="shop-favorite-button" type="button" onClick={() => void favorite()} disabled={!ready || pending !== null}
            aria-pressed={Boolean(favoriteId)} aria-label={favoriteId ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
            aria-expanded={user ? undefined : askLogin} aria-controls={askLogin ? 'shop-favorite-login' : undefined}>
            <Heart size={20} fill={favoriteId ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
          {askLogin && (
            <div id="shop-favorite-login" className="shop-favorite-pop" role="status">
              <p>Entre na sua conta para salvar favoritos.</p>
              <Link to={'/conta/entrar?voltar=' + encodeURIComponent(location.pathname)}>Entrar</Link>
            </div>
          )}
        </div>
      </div>
      {blocked && blocked !== 'unpriced' && (
        <p id={hintId} className="shop-buy-hint" role="status">
          {blocked === 'size' ? 'Escolha o tamanho para continuar'
            : blocked === 'checking' ? 'Conferindo o estoque…'
            : <>Não deu para conferir o estoque agora. Tente de novo em instantes. <a href={company.whatsappUrl} target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a></>}
        </p>
      )}
      <div className="shop-product-notice" role="status">
        {added && (
          <>
            <span><Check size={16} aria-hidden="true" />Adicionado ao carrinho.</span>
            <button type="button" className="shop-notice-primary" onClick={() => { setAdded(false); openCart() }}>Ver carrinho</button>
            <button type="button" onClick={() => setAdded(false)}>Continuar comprando</button>
          </>
        )}
      </div>
      {error && <p className="shop-error" role="alert">{error}</p>}
    </div>
  )
}
