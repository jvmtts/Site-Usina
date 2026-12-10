import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ImageOff, MapPin, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { useCatalog } from '../catalog/catalogContext'
import { formatCatalogPrice } from '../catalog/formatCatalogPrice'
import { describeCartLine, quantityLimit, stockQuantityLabel } from './cart'
import { cleanCpf, cleanPhone, formatCpf, formatPhone } from './cpf.mjs'
import { CartShipping, useShipping } from './CartShipping'
import { addressForDelivery, cartTotals, couponSettled, isCouponRefusal, formatPostalCode, postalDigits, readShippingDraft, saveShippingDraft } from './checkout'
import type { CouponCheck, CouponPreview, ShippingDraft } from './checkout'
import { CouponField } from './CouponField'
import DispatchNotice from './DispatchNotice'
import { company } from '../config/company'
import { useShop } from './ShopProvider'
import type { CartLine } from './types'

// only = one line key: the "Comprar agora" checkout of a single product, leaving the rest of the cart alone.
function checkoutPaths(only?: string) {
  const reviewPath = '/carrinho?etapa=revisao' + (only ? '&item=' + encodeURIComponent(only) : '')
  return {
    reviewPath,
    loginPath: '/conta/entrar?voltar=' + encodeURIComponent(reviewPath),
    addressesPath: '/conta/enderecos?voltar=' + encodeURIComponent(reviewPath),
  }
}

function CartImage({ image, soldOut }: { image?: string; soldOut: boolean }) {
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

export function CartContents({ review = false, onClose, only }: { review?: boolean; onClose?: () => void; only?: string }) {
  const { reviewPath, loginPath, addressesPath } = checkoutPaths(only)
  const { products, status } = useCatalog()
  const { lines, ready, user, syncingCart, accountError, retryAccount, setLine, addresses, action, canPay, cpf: savedCpf, phone: savedPhone,
    couponCode = null } = useShop()
  const [cpf, setCpf] = useState<string>()
  const cpfValue = cpf ?? formatCpf(savedCpf)
  const cpfDigits = cleanCpf(cpfValue)
  const [phone, setPhone] = useState<string>()
  const phoneValue = phone ?? formatPhone(savedPhone)
  const phoneDigits = cleanPhone(phoneValue)
  const navigate = useNavigate()
  const [simulating, setSimulating] = useState(false)
  const simulationInFlight = useRef(false)
  const simulation = useRef<{ key: string; orderId: string; at: number } | null>(null)
  const [addressId, setAddressId] = useState('')
  const [estimateCep, setEstimateCep] = useState<string>()
  const [draft, setDraft] = useState(readShippingDraft)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const rows = lines.map(line => describeCartLine(products, line, status)).filter(line => !only || line.key === only)
  const buyable = rows.filter(line => line.availability === 'ready')
  const buyableLines = buyable.map(({ productId, optionId, quantity }) => ({ productId, optionId, quantity }))
  const skipped = status === 'ready' ? rows.length - buyable.length : 0
  const subtotal = buyable.reduce((total, line) => total + (line.cents ?? 0) * line.quantity, 0)
  const eligible = status === 'ready' && !syncingCart && buyable.length > 0
  const cartKey = JSON.stringify([...buyable].sort((left, right) => left.key.localeCompare(right.key)).map(line =>
    [line.key, line.quantity, line.option ? line.option.embalagem : line.product?.embalagem]))
  const quotedCep = draft?.cartKey === cartKey ? draft.quote.postalCode : undefined
  const address = addressForDelivery(addresses, addressId, quotedCep)
  const savedAddressCep = address && postalDigits(address.postalCode)
  const postalCode = (review ? savedAddressCep : estimateCep ?? quotedCep ?? savedAddressCep) ?? ''
  const rememberShipping = useCallback((next: ShippingDraft) => {
    saveShippingDraft(next)
    setDraft(next)
  }, [])
  const shipping = useShipping(postalCode, buyableLines, eligible && !onClose && ready, cartKey, draft, rememberShipping)
  const freight = shipping.selected?.amountCents

  // The coupon preview belongs to one cart, CPF and chosen shipping; any change asks the server again.
  const [couponCheck, setCouponCheck] = useState<CouponCheck>()
  const [couponBusy, setCouponBusy] = useState(false)
  const [couponError, setCouponError] = useState('')
  const couponOn = Boolean(user && eligible && !onClose && (!review || address))
  const couponKey = (code: string) => JSON.stringify([code, cartKey, cpfDigits, shipping.selected ? [postalCode, shipping.selected.service, freight] : null])
  const couponRequest = (code: string | null) => ({
    action: 'coupon', accountId: user?.id, code, cpf: cpfDigits, lines: buyableLines,
    postalCode: shipping.selected ? postalCode : null, service: shipping.selected?.service ?? null,
  })
  const coupon = couponOn && couponCode && couponCheck?.key === couponKey(couponCode) ? couponCheck : undefined
  // Winner coupons are bound to a CPF, so the preview waits for a valid one.
  const pendingCoupon = couponOn && couponCode && cpfDigits && !coupon ?JSON.stringify([couponKey(couponCode), couponRequest(couponCode)]) : ''
  useEffect(() => {
    if (!pendingCoupon) return
    const [key, request] = JSON.parse(pendingCoupon)
    let live = true
    const timer = window.setTimeout(() => {
      action(request).then(
        result => { if (live) setCouponCheck({ key, result: result as CouponPreview }) },
        failure => { if (live) setCouponCheck({ key, refused: isCouponRefusal(failure),
          error: failure instanceof Error ? failure.message : 'Não foi possível conferir o cupom.' }) },
      )
    }, 300)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [pendingCoupon, action])

  async function changeCoupon(code: string | null) {
    setCouponBusy(true)
    setCouponError('')
    try {
      const result = await action(couponRequest(code))
      if (result.code) setCouponCheck({ key: couponKey(result.code), result: result as CouponPreview })
    } catch (failure) {
      setCouponError(failure instanceof Error ? failure.message : 'Não foi possível aplicar o cupom.')
    } finally {
      setCouponBusy(false)
    }
  }

  const applied = coupon?.result
  const { discount, total, needsReview } = cartTotals({ subtotal, freight, coupon: applied })
  const free = freight !== undefined && total === 0

  const canCheckout = eligible && user && address && shipping.selected && cpfDigits && phoneDigits && couponSettled(couponCode, coupon) && !couponBusy

  async function checkout() {
    if (!canCheckout || simulationInFlight.current) return
    const { service, amountCents } = shipping.selected!
    const key = JSON.stringify([user!.id, address!.id, postalCode, cartKey, subtotal, service, amountCents, cpfDigits, phoneDigits, applied?.code, discount])
    simulationInFlight.current = true
    setSimulating(true)
    setError('')
    try {
      // Same order on a double click or a quick retry; a fresh one once the Mercado Pago checkout (30 min) may have expired.
      if (simulation.current?.key !== key || Date.now() - simulation.current.at > 25 * 60_000) {
        simulation.current = { key, orderId: crypto.randomUUID(), at: Date.now() }
      }
      const result = await action({
        action: 'checkout', accountId: user!.id, addressId: address!.id, orderId: simulation.current.orderId,
        lines: buyableLines, postalCode, subtotal, service, freight: amountCents, cpf: cpfDigits, phone: phoneDigits,
        discount, couponCode: applied?.code ?? null,
      })
      if (!result.reference) throw new Error('Não foi possível confirmar o pedido. Tente novamente.')
      if (result.review) {
        navigate('/conta/pedidos', { state: { reviewReference: result.reference } })
        return
      }
      if (result.paid) {
        navigate('/conta/pedidos', { state: { confirmedReference: result.reference } })
        return
      }
      if (!result.redirectTo?.startsWith('https://')) throw new Error('Não foi possível abrir o pagamento. Tente novamente.')
      window.location.assign(result.redirectTo)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível concluir o pedido.')
      // The coupon ran out (or changed) since the preview: check it again instead of resending the same discount.
      if (applied && isCouponRefusal(failure)) setCouponCheck(undefined)
    } finally {
      simulationInFlight.current = false
      setSimulating(false)
    }
  }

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
              {review && (
                <section className="shop-review-address" aria-labelledby="shop-review-address-title">
                  <h2 id="shop-review-address-title"><MapPin size={21} aria-hidden="true" /> Endereço de entrega</h2>
                  {addresses.length > 0 ? (
                    <div className="shop-review-addresses">
                      {addresses.map(item => (
                        <label key={item.id}>
                          <input type="radio" name="delivery-address" checked={address?.id === item.id} disabled={simulating} onChange={() => setAddressId(item.id)} />
                          <span><strong>{item.label}</strong>
                            <span>{item.recipient}</span>
                            <span>{item.street}, {item.number}{item.complement ? ' · ' + item.complement : ''}</span>
                            <span>{item.district} · {item.city}, {item.state} · CEP {formatPostalCode(postalDigits(item.postalCode))}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : <p>Cadastre um endereço para a entrega.</p>}
                  <Link to={addressesPath}>{addresses.length ? 'Gerenciar endereços' : 'Cadastrar endereço'}</Link>
                </section>
              )}
              <ul className="shop-cart-items" aria-label={review ? 'Itens do pedido' : 'Itens do carrinho'}>
                {(review ? buyable : rows).map(line => {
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
                        {review ? <span className="shop-review-item-quantity">Quantidade {line.quantity}</span> : (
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
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
            <aside className="shop-cart-summary" aria-labelledby="shop-summary-title">
              <h2 id="shop-summary-title">{review ? 'Resumo do pedido' : 'Resumo'}</h2>
              {skipped > 0 && (
                <p className="shop-summary-note" role="status">
                  {skipped === 1 ? '1 item indisponível fica salvo no carrinho e não entra no pedido.'
                    : skipped + ' itens indisponíveis ficam salvos no carrinho e não entram no pedido.'}
                </p>
              )}
              {!onClose && eligible && (!review || address) && (
                <CartShipping postalCode={postalCode} editable={!review} onPostalCode={setEstimateCep} shipping={shipping} />
              )}
              {couponOn && !review && !cpfDigits ? (
                <p className="shop-coupon">Tem cupom? Aplique na revisão do pedido.</p>
              ) : couponOn ? (
                <CouponField key={couponCode} code={couponCode} result={applied} busy={couponBusy} error={couponError || coupon?.error || ''}
                  onApply={code => void changeCoupon(code)} onRemove={() => void changeCoupon(null)}
                  onRetry={coupon?.error && !coupon.refused ? () => setCouponCheck(undefined) : undefined}
                  hint={cpfDigits ? undefined : 'Informe o CPF abaixo para aplicar o cupom.'} />
              ) : !user && !onClose && eligible && (
                <p className="shop-coupon"><Link className="shop-coupon-login" to={loginPath}>Entre para usar um cupom</Link></p>
              )}
              <dl>
                <div><dt>Subtotal</dt><dd>{eligible ? formatCatalogPrice(subtotal / 100) : '—'}</dd></div>
                {!onClose && <div><dt>Frete</dt><dd>{freight === undefined ? 'A calcular' : formatCatalogPrice(freight / 100)}</dd></div>}
                {applied && (applied.productsDiscountCents > 0 || !applied.freightDiscountCents) && (
                  <div className="shop-cart-discount"><dt>Cupom {applied.code}</dt>
                    <dd>{applied.productsDiscountCents > 0 ? '−' + formatCatalogPrice(applied.productsDiscountCents / 100) : 'Frete grátis'}</dd></div>
                )}
                {applied && applied.freightDiscountCents > 0 && (
                  <div className="shop-cart-discount"><dt>Frete grátis</dt><dd>−{formatCatalogPrice(applied.freightDiscountCents / 100)}</dd></div>
                )}
                {freight !== undefined && <div className="shop-cart-total"><dt>Total estimado</dt><dd>{formatCatalogPrice(total / 100)}</dd></div>}
              </dl>
              {eligible && <DispatchNotice />}
              {review ? (
                canPay ? (
                  <>
                    <label className="shop-cpf">
                      <span>CPF de quem está comprando</span>
                      <input inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" maxLength={14} required
                        value={cpfValue} disabled={simulating} aria-invalid={cpfValue.length === 14 && !cpfDigits}
                        aria-describedby="shop-simulation-note" onChange={event => setCpf(formatCpf(event.target.value))} />
                    </label>
                    <label className="shop-cpf">
                      <span>Celular com WhatsApp</span>
                      <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 90000-0000" maxLength={15} required
                        value={phoneValue} disabled={simulating} aria-invalid={phoneValue.length >= 14 && !phoneDigits}
                        aria-describedby="shop-simulation-note" onChange={event => setPhone(formatPhone(event.target.value))} />
                    </label>
                    <button className="shop-button shop-button-primary" type="button" aria-describedby="shop-simulation-note"
                      disabled={!canCheckout || simulating} onClick={() => void checkout()}>
                      {simulating ? (needsReview ? 'Enviando pedido…' : free ? 'Confirmando pedido…' : 'Abrindo pagamento…')
                        : needsReview ? 'Enviar pedido para análise' : free ? 'Confirmar pedido' : 'Pagar com Mercado Pago'}
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <p id="shop-simulation-note" className="shop-summary-note" role="status">
                      {!address ? 'Escolha um endereço de entrega.' : !shipping.selected ? 'Selecione o frete para continuar.'
                        : !cpfDigits ? (cpfValue.length === 14 ? 'Confira o CPF: os números não conferem.' : 'Informe o CPF para emitir a nota fiscal.')
                          : !phoneDigits ? (phoneValue.length >= 14 ? 'Confira o celular: use o DDD e o número.' : 'Informe um celular para falarmos sobre a entrega.')
                          : !couponSettled(couponCode, coupon) ? (coupon?.error ? 'Confira o cupom para continuar.' : 'Conferindo o cupom…')
                          : needsReview ? 'Pedidos acima de R$ 3.000 passam por uma conferência da nossa equipe. Entramos em contato e, depois da aprovação, você paga em Meus pedidos.'
                            : free ? 'O cupom cobre o valor total: o pedido é confirmado sem pagamento.'
                            : 'Pix ou cartão em até 3x sem juros, no ambiente seguro do Mercado Pago.'}
                    </p>
                    <p className="shop-summary-note shop-summary-terms">
                      Ao {needsReview ? 'enviar o pedido' : free ? 'confirmar o pedido' : 'pagar'}, você concorda com os <Link to="/termos-de-compra">Termos de compra</Link> e
                      a <Link to="/trocas-e-devolucoes">Política de trocas</Link>.
                    </p>
                  </>
                ) : (
                  // Without online payment the order still closes: the team gets the review on WhatsApp.
                  <>
                    <a className="shop-button shop-button-primary" target="_blank" rel="noopener noreferrer"
                      href={company.whatsappUrl + '?text=' + encodeURIComponent(['Olá! Quero fechar este pedido pelo site:',
                        ...buyable.map(line => `- ${line.quantity}x ${line.snapshot?.name ?? 'Produto'}` +
                          (line.snapshot?.variant ? ` (${line.snapshot.variant})` : '')),
                        `Subtotal: ${formatCatalogPrice(subtotal / 100)}`,
                        ...(shipping.selected ? [`Frete ${shipping.selected.service}: ${formatCatalogPrice(shipping.selected.amountCents / 100)}`] : []),
                        ...(applied ? [`Cupom ${applied.code}: −${formatCatalogPrice(discount / 100)}`] : []),
                        ...(address ? [`Entrega: CEP ${formatPostalCode(address.postalCode)}`] : []),
                      ].join('\n'))}>
                      Finalizar pelo WhatsApp
                      <ArrowRight size={18} aria-hidden="true" />
                    </a>
                    <p className="shop-summary-note">Nossa equipe confirma o pedido e envia o pagamento por lá.</p>
                  </>
                )
              ) : eligible ? (
                <Link className="shop-button shop-button-primary" to={onClose ? '/carrinho' : user ? reviewPath : loginPath} onClick={onClose}>
                  {onClose ? 'Ver carrinho e frete' : user ? 'Revisar pedido' : 'Entrar para finalizar'}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              ) : <p className="shop-summary-note">{status === 'loading' ? 'Conferindo os produtos…' : 'Confira os itens disponíveis para continuar.'}</p>}
            </aside>
          </div>
        )}
      </>
    )}
    </>
  )
}
