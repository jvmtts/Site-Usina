import { MapPin } from 'lucide-react'
import { cheapestOption, formatPostalCode } from '../checkout'
import { useShop } from '../ShopProvider'
import { Field } from './CheckoutSteps'
import { arrivalLabel } from './dates'
import { formatMoney } from './progress'
import type { useCheckout } from './useCheckout'

type Checkout = ReturnType<typeof useCheckout>

// Entrega: the CEP (or the saved addresses) and the Correios options, cheapest marked first.
export function DeliveryStep({ checkout, fresh, onNewAddress }: { checkout: Checkout; fresh?: string; onNewAddress(): void }) {
  const { addresses } = useShop()
  const { address, shipping, postalCode } = checkout
  const options = shipping.quote?.options ?? []
  const cheapest = cheapestOption(options)?.service

  return (
    <>
      {address ? (
        <fieldset className="finalizar-addresses">
          <legend className="finalizar-hidden">Endereço de entrega</legend>
          {addresses.map(item => (
            <label key={item.id} className={'finalizar-addr' + (item.id === fresh ? ' fresh' : '')}>
              <input type="radio" name="finalizar-address" checked={item.id === address.id} onChange={() => checkout.chooseAddress(item.id)} />
              <MapPin size={22} aria-hidden="true" />
              <span>
                <strong>{item.label}</strong>
                <span>{item.recipient}</span>
                <span>{item.street}, {item.number}{item.complement ? ', ' + item.complement : ''}</span>
                <span>{item.district}, {item.city} – {item.state} · CEP {formatPostalCode(item.postalCode)}</span>
              </span>
            </label>
          ))}
          <button type="button" className="finalizar-textlink" onClick={onNewAddress}>Cadastrar outro endereço</button>
        </fieldset>
      ) : (
        <Field id="finalizar-cep" className="finalizar-cep" label="CEP" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000"
          maxLength={9} value={formatPostalCode(postalCode)} onChange={event => checkout.setTypedCep(event.target.value.replace(/\D/g, '').slice(0, 8))}
          tone={shipping.error ? 'bad' : shipping.selected ? 'ok' : undefined}
          hint={shipping.pending ? 'Consultando os Correios…' : shipping.error ? shipping.error
            : postalCode.length === 8 ? 'Frete calculado para este CEP.' : 'Digite o CEP para ver o frete e o prazo.'} />
      )}
      {address && shipping.error && <p className="finalizar-ship-error" role="alert">{shipping.error}</p>}
      {shipping.error && shipping.retry && <button type="button" className="finalizar-ghost" onClick={shipping.retry}>Consultar o frete de novo</button>}
      {(shipping.pending || options.length > 0) && (
        <fieldset className="finalizar-freight">
          <legend>Como prefere receber?</legend>
          {shipping.pending ? <><div className="finalizar-skel" /><div className="finalizar-skel" /></> : (
            <div className="finalizar-stagger">
              {options.map(option => (
                <label key={option.service} className="finalizar-ship">
                  <input type="radio" name="finalizar-shipping" checked={shipping.selected?.service === option.service}
                    onChange={() => shipping.select(option.service)} />
                  <span className="finalizar-radio" aria-hidden="true" />
                  <span>
                    <strong>{option.service}{option.service === cheapest && options.length > 1 && <span className="finalizar-tag">mais barato</span>}</strong>
                    <small>Chega até <b>{arrivalLabel(option.businessDays)}</b></small>
                  </span>
                  <span className="finalizar-price">{formatMoney(option.amountCents)}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}
    </>
  )
}
