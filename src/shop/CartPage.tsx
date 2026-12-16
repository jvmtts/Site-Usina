import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { CartContents } from './CartContents'
import { lineKey } from './cart'
import { checkoutFromReview } from './destinations'
import { useShop } from './ShopProvider'

export default function CartPage() {
  const { lines } = useShop()
  const { search } = useLocation()
  const [params] = useSearchParams()
  // The review moved to /finalizar; old links and emails still point here.
  const checkout = checkoutFromReview(search)
  // "Comprar agora" opens the cart with a single line; the rest of the cart stays saved for later.
  const only = params.get('item') ?? undefined
  const others = only ? lines.filter(line => lineKey(line) !== only).length : 0
  if (checkout) return <Navigate to={checkout} replace />

  return (
    <section className="shop-cart-page" aria-labelledby="shop-cart-title">
      <div className="wrap">
        <Link className="shop-return" to="/catalogo">
          <ArrowLeft size={16} aria-hidden="true" /> Voltar ao catálogo
        </Link>
        <h1 id="shop-cart-title" className="shop-cart-title">{only ? 'Comprar agora' : 'Carrinho'}</h1>
        {only && others > 0 && (
          <p className="shop-buy-now-note">
            Este pedido leva só este produto. {others === 1 ? 'O outro item continua' : 'Os outros ' + others + ' itens continuam'} no
            seu <Link to="/carrinho">carrinho</Link>.
          </p>
        )}
        <CartContents only={only} />
      </div>
    </section>
  )
}
