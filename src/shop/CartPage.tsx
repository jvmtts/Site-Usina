import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { CartContents } from './CartContents'
import { lineKey } from './cart'
import { useShop } from './ShopProvider'

export default function CartPage() {
  const { user, lines } = useShop()
  const [params] = useSearchParams()
  const review = Boolean(user && params.get('etapa') === 'revisao')
  // "Comprar agora" opens the cart with a single line; the rest of the cart stays saved for later.
  const only = params.get('item') ?? undefined
  const others = only ? lines.filter(line => lineKey(line) !== only).length : 0
  const cartPath = only ? '/carrinho?item=' + encodeURIComponent(only) : '/carrinho'

  return (
    <section className="shop-cart-page" aria-labelledby="shop-cart-title">
      <div className="wrap">
        <Link className="shop-return" to={review ? cartPath : '/catalogo'}>
          <ArrowLeft size={16} aria-hidden="true" /> {review ? 'Voltar ao carrinho' : 'Voltar ao catálogo'}
        </Link>
        <h1 id="shop-cart-title" className="shop-cart-title">{review ? 'Revisão do pedido' : only ? 'Comprar agora' : 'Carrinho'}</h1>
        {only && others > 0 && (
          <p className="shop-buy-now-note">
            Este pedido leva só este produto. {others === 1 ? 'O outro item continua' : 'Os outros ' + others + ' itens continuam'} no
            seu <Link to="/carrinho">carrinho</Link>.
          </p>
        )}
        <CartContents review={review} only={only} />
      </div>
    </section>
  )
}
