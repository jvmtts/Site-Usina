import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section className="route-not-found" aria-labelledby="not-found-title">
      <div className="wrap">
        <span className="eyebrow">Erro 404</span>
        <h1 id="not-found-title" className="display">Este caminho não existe.</h1>
        <p>O endereço pode ter mudado ou a página não está mais disponível.</p>
        <Link to="/" className="btn-dark">Voltar para a Home</Link>
      </div>
    </section>
  )
}
