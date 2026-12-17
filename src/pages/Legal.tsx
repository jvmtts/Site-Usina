import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { company } from '../config/company'
import './Legal.css'

type Doc = { path: string; title: string; summary: string; body: ReactNode }

const whatsapp = <a href={company.whatsappUrl} target="_blank" rel="noreferrer">WhatsApp {company.whatsapp}</a>

const legalDocs: Doc[] = [
  {
    path: '/termos-de-compra',
    title: 'Termos de compra',
    summary: 'Como funcionam pedido, pagamento, envio e entrega na loja da Usina do Jet.',
    body: (
      <>
        <h2>Quem vende</h2>
        <p>
          A loja on-line da Usina do Jet é operada por {company.legalName}, CNPJ {company.cnpj}, com sede em{' '}
          {company.address}. Atendimento pelo {whatsapp}.
        </p>

        <h2>Conta e dados do pedido</h2>
        <p>
          Para comprar é preciso entrar com uma conta (Google ou e-mail). No pedido informamos nome, CPF e endereço de
          entrega, usados para emitir a nota fiscal e enviar o produto.
        </p>

        <h2>Preços e estoque</h2>
        <p>
          Os preços e o estoque vêm do nosso sistema de gestão e podem mudar sem aviso. Vale o preço mostrado na revisão
          do pedido. Quando você clica em pagar, conferimos o estoque e reservamos as unidades por 35 minutos. Se um item
          acabar antes disso, o site avisa e ele não entra no pedido.
        </p>

        <h2>Pagamento</h2>
        <p>
          O pagamento é feito no ambiente do Mercado Pago, por Pix ou cartão de crédito. A Usina não recebe nem guarda dados
          do seu cartão. O Pix vence em 30 minutos. O pedido só é confirmado depois que o Mercado Pago aprova o pagamento;
          se o pagamento for recusado ou vencer, o pedido é cancelado e nada é cobrado.
        </p>

        <h2>Envio e prazo</h2>
        <p>
          Pedidos com pagamento aprovado até 12h (horário de Brasília) em dias úteis são despachados no mesmo dia. Em
          qualquer caso, postamos o pedido nos Correios em até {company.dispatchDays} dias úteis depois da aprovação do pagamento. O prazo
          de entrega do PAC ou SEDEX, mostrado no carrinho, começa a contar a partir da postagem. O código de rastreio
          aparece em Meus pedidos assim que o pacote é postado.
        </p>

        <h2>Recebimento</h2>
        <p>
          Confira o pacote na entrega. Se ele chegar violado ou danificado, recuse o recebimento ou registre a ocorrência e
          fale com a gente pelo {whatsapp} com fotos da embalagem.
        </p>

        <h2>Trocas, devoluções e garantia</h2>
        <p>
          Seguem a <Link to="/trocas-e-devolucoes">Política de trocas e devoluções</Link>. Os dados pessoais são tratados
          conforme a <Link to="/privacidade">Política de privacidade</Link>.
        </p>
      </>
    ),
  },
  {
    path: '/trocas-e-devolucoes',
    title: 'Trocas e devoluções',
    summary: 'Desistência em até 7 dias e garantia legal contra defeitos, conforme o Código de Defesa do Consumidor.',
    body: (
      <>
        <h2>Desistência da compra: até 7 dias</h2>
        <p>
          Você pode desistir da compra, por qualquer motivo, em até 7 dias corridos contados do recebimento do produto
          (art. 49 do Código de Defesa do Consumidor). Isso vale também para trocar por outro tamanho ou cor: devolvemos o
          valor e você faz um novo pedido.
        </p>
        <ul>
          <li>O produto deve voltar com a embalagem, etiquetas e acessórios, sem sinais de uso além do necessário para conferir.</li>
          <li>O frete de devolução é por conta da Usina: enviamos as instruções de postagem pelo WhatsApp.</li>
          <li>Devolvemos o valor total pago, incluindo o frete de entrega, pelo mesmo meio de pagamento, assim que recebermos o produto. No cartão, o estorno aparece na fatura conforme o prazo do banco.</li>
        </ul>

        <h2>Produto com defeito: até 90 dias</h2>
        <p>
          Produtos com defeito de fabricação têm garantia legal de 90 dias para itens duráveis (coletes, capacetes, óculos,
          âncoras e peças) e de 30 dias para itens não duráveis, contados da entrega (art. 26 do CDC). Avaliamos o produto e,
          em até 30 dias, consertamos, trocamos por um igual ou devolvemos o valor. O frete fica por conta da Usina.
        </p>
        <p>A garantia não cobre desgaste natural, mau uso, acidentes ou alterações feitas no produto.</p>

        <h2>Depois dos 7 dias</h2>
        <p>Passado o prazo de desistência, não fazemos troca por tamanho, cor ou gosto. Defeitos seguem cobertos pela garantia legal acima.</p>

        <h2>Como pedir</h2>
        <ol>
          <li>Chame no {whatsapp} com o número do pedido (aparece em Meus pedidos) e o motivo.</li>
          <li>Enviamos as instruções de postagem sem custo para você.</li>
          <li>Endereço de devolução: {company.returnAddress}.</li>
        </ol>
      </>
    ),
  },
  {
    path: '/privacidade',
    title: 'Política de privacidade',
    summary: 'Quais dados a loja usa, para quê, com quem compartilha e como pedir acesso ou exclusão (LGPD).',
    body: (
      <>
        <h2>Quem cuida dos seus dados</h2>
        <p>
          {company.legalName}, CNPJ {company.cnpj}, é a controladora dos dados tratados nesta loja. Pedidos sobre seus dados
          são atendidos pelo {whatsapp}.
        </p>

        <h2>Dados que usamos</h2>
        <ul>
          <li><strong>Conta:</strong> nome e e-mail, recebidos do Google ou informados no cadastro.</li>
          <li><strong>Pedido:</strong> CPF, endereço de entrega, itens comprados, valores, frete e status do pagamento.</li>
          <li><strong>Uso da loja:</strong> carrinho, favoritos e endereços salvos, para você encontrá-los em qualquer aparelho.</li>
        </ul>
        <p>Não recebemos nem guardamos dados do seu cartão: o pagamento acontece no Mercado Pago.</p>

        <h2>Para que usamos</h2>
        <ul>
          <li>Processar o pagamento, separar, emitir a nota fiscal e enviar o pedido.</li>
          <li>Mostrar o andamento e o rastreio em Meus pedidos e atender você no pós-venda.</li>
          <li>Cumprir obrigações fiscais e legais.</li>
        </ul>
        <p>Não vendemos seus dados e não usamos seu CPF para outras finalidades.</p>

        <h2>Com quem compartilhamos</h2>
        <ul>
          <li><strong>Mercado Pago:</strong> nome, e-mail, CPF e valor do pedido, para processar o pagamento.</li>
          <li><strong>Conta Azul:</strong> dados do cliente e do pedido, para a gestão da venda e a nota fiscal.</li>
          <li><strong>Correios:</strong> nome e endereço de entrega, para o envio.</li>
          <li><strong>Google:</strong> quando você entra com a conta Google.</li>
          <li><strong>Supabase e Vercel:</strong> serviços que hospedam o site e o banco de dados da loja.</li>
          <li>
            <strong>Meta (Facebook e Instagram):</strong> só se você aceitar os cookies, as páginas e produtos vistos e as compras
            (valor e itens). Na compra vão também e-mail, telefone, nome e cidade em formato embaralhado (hash), para a Meta
            saber qual anúncio trouxe a venda.
          </li>
        </ul>

        <h2>Cookies e armazenamento</h2>
        <p>
          Sempre usamos o necessário para a loja funcionar: o cookie que mantém você conectado e o armazenamento do
          navegador que guarda o carrinho de quem ainda não entrou na conta.
        </p>
        <p>
          O pixel da Meta, que mede nossos anúncios no Facebook e no Instagram, só é ligado se você clicar em Aceitar no
          aviso de cookies. Para mudar a escolha, clique em Cookies no rodapé do site.
        </p>

        <h2>Por quanto tempo guardamos</h2>
        <p>
          Os dados da conta ficam enquanto ela existir. Os dados de pedidos e notas fiscais são guardados pelo prazo exigido
          pela legislação fiscal, de 5 anos.
        </p>

        <h2>Seus direitos</h2>
        <p>
          Pela Lei Geral de Proteção de Dados, você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e
          saber com quem foram compartilhados. Peça pelo {whatsapp}; respondemos em até 15 dias. Dados que a lei obriga a
          manter, como os de notas fiscais, são guardados apenas pelo prazo legal.
        </p>
      </>
    ),
  },
]

export default function Legal() {
  const { pathname } = useLocation()
  const doc = legalDocs.find(item => item.path === pathname) ?? legalDocs[0]
  return (
    <main className="legal-page">
      <div className="wrap legal-layout">
        <nav className="legal-nav" aria-label="Políticas da loja">
          {legalDocs.map(item => (
            <Link key={item.path} to={item.path} aria-current={item.path === doc.path ? 'page' : undefined}>
              {item.title}
            </Link>
          ))}
        </nav>
        <article className="legal-doc">
          <h1 className="display">{doc.title}</h1>
          <p className="legal-summary">{doc.summary}</p>
          <p className="legal-updated">Atualizado em {company.policiesUpdated}</p>
          {doc.body}
        </article>
      </div>
    </main>
  )
}
