import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ImageOff, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { formatCatalogPrice, installmentText } from '../catalog/formatCatalogPrice'
import { quantityLimit, stockQuantityLabel } from './cart'
import { CartShipping } from './CartShipping'
import DispatchNotice from './DispatchNotice'
import { checkoutPath } from './destinations'
import { useCheckout } from './finalizar/useCheckout'
import { useShop } from './ShopProvider'
import type { CartLine } from './types'

// only = one line key: the "Comprar agora" checkout of a single product, leaving the rest of the cart alone.
export function checkoutHref(only?: string) {
  return checkoutPath + (only ? '?item=' + encodeURIComponent(only) : '')
}

export function loginHref(only?: string) {
  return '/conta/entrar?voltar=' + encodeURIComponent(checkoutHref(only))
}

export function CartImage({ image, soldOut }: { image?: string; soldOut: boolean }) {
  const [unavailableImage, setUnavailableImage] = useState<string>()
  return (
    <div className="shop-cart-image">
      {image && image !== unavailableImage
        ? <img src={image} alt="" loading="lazy" onError={() => setUnavailableImage(image)} />
        : <ImageOff size={21} aria-hidden="true" />}
      {soldOut && <span className="shop-soldout-band" aria-hidden="true">Esgotado</span>}
    </div>
  )
}

// The cart itself: lines, quantities and a freight estimate. Paying happens on /finalizar.
export function CartContents({ onClose, onCheckout, only }: { onClose?: () => void; onCheckout?: () => void; only?: string }) {
  const { ready, user, syncingCart, accountError, retryAccount, setLine } = useShop()
  const cart = useCheckout(only, { mode: 'cart', shipping: !onClose })
  const { rows, skipped, subtotal, eligible, status, shipping, freight } = cart
  const installment = eligible ? installmentText((subtotal + (freight ?? 0)) / 100) : null
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')

  async function change(line: CartLine, key: string, quantity: number) {
    setError('')
    setPending(key)
    try {
      await setLine({ productId: line.productId, optionId: line.optionId, quantity })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível atualizar o carrinho.')
    } finally {
      setPending('')
    }
  }

  return (
    <>
    {!ready ? <p role="status">Carregando seu carrinho…</p> : (
      <>
        {syncingCart && (
          <div className="shop-cart-alert" role="status">
            Estamos guardando os itens na sua conta. {accountError && <button type="button" onClick={() => void retryAccount()}>Tentar novamente</button>}
          </div>
        )}
        {error && <p role="alert" className="shop-cart-alert">{error}</p>}
        {!rows.length ? (
          <div className="shop-cart-empty">
            <ShoppingBag size={32} strokeWidth={1.4} aria-hidden="true" />
            <h2>Seu carrinho está vazio</h2>
            {onClose ? (
              <button className="shop-button shop-button-primary" type="button" onClick={onClose}>Continuar navegando</button>
            ) : (
              <Link className="shop-button shop-button-primary" to="/catalogo">Explorar o catálogo <ArrowRight size={18} aria-hidden="true" /></Link>
            )}
          </div>
        ) : (
          <div className="shop-cart-grid">
            <div className="shop-cart-lines">
              <ul className="shop-cart-items" aria-label="Itens do carrinho">
                {rows.map(line => {
                  const name = line.snapshot?.name ?? (status === 'loading' ? 'Carregando produto…' : 'Produto indisponível')
                  const locked = pending !== '' || syncingCart
                  const soldOut = line.availability === 'out-of-stock'
                  const available = line.availableQuantity
                  return (
                    <li className={'shop-cart-item' + (soldOut ? ' shop-cart-item-soldout' : '')} key={line.key}>
                      <CartImage image={line.snapshot?.image} soldOut={soldOut} />
                      <div className="shop-cart-item-info">
                        <h2>{line.product ? <Link to={'/catalogo/produto/' + line.product.id} onClick={onClose}>{name}</Link> : name}</h2>
                        {line.snapshot?.variant && <p>{line.snapshot.variant}</p>}
                        {soldOut && <p className="shop-soldout-note">Esgotado · fica salvo aqui e volta quando repormos.</p>}
                        {line.availability === 'unpriced' && <p className="shop-soldout-note">Preço sob consulta · fica salvo no carrinho.</p>}
                        {line.availability === 'catalog-unavailable' && <p className="shop-soldout-note">Estoque temporariamente indisponível.</p>}
                        {line.availability === 'over-stock' && available !== undefined && (
                          <div className="shop-cart-stock-adjust">
                            <p className="shop-soldout-note">{stockQuantityLabel(available)}</p>
                            <button className="shop-cart-adjust" type="button" disabled={locked}
                              onClick={() => void change(line, line.key, available)}>Ajustar quantidade</button>
                          </div>
                        )}
                      </div>
                      <div className="shop-cart-item-end">
                        <strong>{line.availability !== 'ready' || line.cents === null ? '—' : formatCatalogPrice(line.cents * line.quantity / 100)}</strong>
                        <div className="shop-cart-item-controls">
                          <div className="shop-quantity" role="group" aria-label={'Quantidade de ' + name}>
                            <button type="button" aria-label="Diminuir quantidade" disabled={locked || line.quantity === 1}
                              onClick={() => void change(line, line.key, line.quantity - 1)}><Minus size={16} aria-hidden="true" /></button>
                            <span>{line.quantity}</span>
                            <button type="button" aria-label="Aumentar quantidade" disabled={locked || line.availability !== 'ready' || line.quantity >= Math.min(quantityLimit, available ?? quantityLimit)}
                              onClick={() => void change(line, line.key, line.quantity + 1)}><Plus size={16} aria-hidden="true" /></button>
                          </div>
                          <button className="shop-remove" type="button" aria-label={'Remover ' + name} disabled={locked}
                            onClick={() => void change(line, line.key, 0)}><Trash2 size={17} aria-hidden="true" /></button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
            <aside className="shop-cart-summary" aria-labelledby="shop-summary-title">
              <h2 id="shop-summary-title">Resumo</h2>
              {skipped > 0 && (
                <p className="shop-summary-note" role="status">
                  {skipped === 1 ? '1 item indisponível fica salvo no carrinho e não entra no pedido.'
                    : skipped + ' itens indisponíveis ficam salvos no carrinho e não entram no pedido.'}
                </p>
              )}
              {!onClose && eligible && (
                <CartShipping postalCode={cart.postalCode} editable onPostalCode={cart.setTypedCep} shipping={shipping} />
              )}
              <dl>
                <div><dt>Subtotal</dt><dd>{eligible ? formatCatalogPrice(subtotal / 100) : '—'}</dd></div>
                {!onClose && <div><dt>Frete</dt><dd>{freight === undefined ? 'A calcular' : formatCatalogPrice(freight / 100)}</dd></div>}
                {freight !== undefined && <div className="shop-cart-total"><dt>Total estimado</dt><dd>{formatCatalogPrice((subtotal + freight) / 100)}</dd></div>}
              </dl>
              {installment && <p className="shop-cart-installment">{installment} no cartão{freight === undefined && ', mais o frete'}</p>}
              {eligible && <DispatchNotice />}
              {eligible ? (
                <>
                  {!user && <p className="shop-summary-note shop-login-note">Para finalizar, entre na sua conta. Seu carrinho fica guardado.</p>}
                  {user && onCheckout ? (
                    <button className="shop-button shop-button-primary" type="button" onClick={onCheckout}>
                      Finalizar compra <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  ) : (
                    <Link className="shop-button shop-button-primary" to={user ? checkoutHref(only) : loginHref(only)} onClick={onClose}>
                      {user ? 'Finalizar compra' : 'Entrar para finalizar'}
                      <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  )}
                </>
              ) : <p className="shop-summary-note">{status === 'loading' ? 'Conferindo os produtos…' : 'Confira os itens disponíveis para continuar.'}</p>}
            </aside>
          </div>
        )}
      </>
    )}
    </>
  )
}
