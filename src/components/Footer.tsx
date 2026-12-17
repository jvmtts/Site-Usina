import { Link } from 'react-router-dom'
import { company } from '../config/company'
import { setConsent } from '../meta/pixel'

const navLinks = [
  { label: 'Início', path: '/' },
  { label: 'Expedições', path: '/expedicoes' },
  { label: 'Catálogo', path: '/catalogo' },
  { label: 'Contato', path: '/contato' },
]

const socials = [
  {
    label: 'Instagram',
    href: 'https://instagram.com/usinadojet',
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="20" x="2" y="2" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>,
  },
  {
    label: 'WhatsApp',
    href: company.whatsappUrl,
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>,
  },
]

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap site-footer-grid">
        <div className="site-footer-brand">
          <img src="/images/Usina-Logo-Marca.png" alt="Usina do Jet" />
          <p>Desde 2018 levamos quem ama velocidade para onde a água manda.</p>
          <div className="site-footer-socials">
            {socials.map((social) => (
              <a key={social.label} href={social.href} target="_blank" rel="noreferrer" aria-label={social.label}>
                {social.icon}
              </a>
            ))}
          </div>
        </div>

        <nav aria-label="Navegação do rodapé">
          <p className="mono site-footer-title">Navegação</p>
          <ul className="site-footer-list">
            {navLinks.map((link) => (
              <li key={link.path}><Link to={link.path}>{link.label}</Link></li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="mono site-footer-title">Contato</p>
          <ul className="site-footer-list">
            <li><a href={company.whatsappUrl} target="_blank" rel="noreferrer">(11) 96446-7000</a></li>
            <li><a href="https://instagram.com/usinadojet" target="_blank" rel="noreferrer">@usinadojet</a></li>
            <li><span>Brasil</span></li>
          </ul>
        </div>
      </div>

      <div className="wrap site-footer-bottom">
        <nav aria-label="Políticas da loja" className="footer-policies">
          {[['Termos de compra', '/termos-de-compra'], ['Trocas e devoluções', '/trocas-e-devolucoes'], ['Privacidade', '/privacidade']].map(([label, path]) => (
            <Link key={path} to={path}>{label}</Link>
          ))}
          <button type="button" onClick={() => setConsent(null)}>Cookies</button>
        </nav>
        <p className="footer-company">
          © {new Date().getFullYear()} {company.legalName} · CNPJ {company.cnpj} · {company.address}
        </p>
      </div>
    </footer>
  )
}
