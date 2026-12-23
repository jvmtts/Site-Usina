# Cupons de desconto — desenho

Data: 10/12/2026. Projetos: `Site-Usina` (loja, banco Supabase da loja) e `Portal-Usina` (tela da equipe).

## Por quê

A equipe quer criar promoções sozinha, pelo Portal, sem depender de alguém mexer no código: dar 5 ou 10% para um
cliente que comprou bastante, frete grátis quando o frete saiu caro, ou o prêmio de um sorteio (um produto
específico de graça, frete incluso). A primeira venda do site já mostrou que o cliente olha o total com atenção;
o cupom precisa ser fácil de usar no carrinho e impossível de abusar.

## Metas

- A equipe cria, acompanha e desativa cupons numa tela "Cupons" do Portal, bonita e organizada (efeitos e
  acabamento no nível do resto do Portal; referência visual: skill `frontend-design` e os efeitos do projeto
  `Área de Trabalho/Fiap`).
- Três tipos de cupom:
  1. **Carrinho:** desconto sobre o valor dos produtos do pedido. O frete continua cobrado.
  2. **Produtos:** desconto em **uma unidade** de um dos produtos escolhidos (um ou vários), até 100%, com a opção
     "inclui o frete". As demais unidades são cobradas normalmente.
  3. **Frete grátis.**
- Desconto em porcentagem ou valor fixo (R$) nos tipos Carrinho e Produtos.
- Cada cupom tem um código que a equipe escolhe (`SORTEIO-NATAL`), um nome interno e um limite total de usos.
- Cupom **preso ao ganhador**: a equipe informa o e-mail e o CPF do ganhador. O cupom só funciona na conta logada
  com esse e-mail **e** quando o CPF digitado na compra é o do ganhador. *(Decidido com a equipe: os dois juntos.
  Só CPF seria fraco, porque a conta não guarda CPF e qualquer conta poderia digitá-lo; o e-mail exige a senha do
  ganhador.)* Mensagem de recusa única para os dois casos: "Este cupom é de outra pessoa".
- Cupom sem ganhador: cada cliente (conta e CPF) usa no máximo uma vez, além do limite total.
- Validade opcional (início e fim).
- O cliente aplica o cupom no carrinho e na revisão do pedido; o total é recalculado na hora e o cupom pode ser
  trocado ou removido até pagar.
- O limite de análise de R$ 3.000 vale para o total **depois** do desconto.
- Pedido que fica em R$ 0 (sorteio com frete incluso) é concluído sem passar pelo Mercado Pago.
- O desconto aparece igual em todos os lugares: carrinho, revisão, Mercado Pago, e-mails, Meus pedidos, Portal e
  venda do Conta Azul.

## Fora do escopo

- Somar cupons: **um cupom por pedido**, sempre.
- Promoção automática sem código (preço promocional no catálogo, "leve 3 pague 2").
- Valor mínimo de compra para o cupom valer.
- Cupom para quem não entrou na conta (o campo pede login; ver "Site").

## O que seria um fracasso mesmo funcionando

- Desconto calculado ou confiado ao navegador: o servidor sempre recalcula.
- Cupom de uso único gasto por um carrinho abandonado.
- Cliente passando o código do sorteio adiante e outra pessoa usando.
- Venda no Conta Azul com valor diferente do que entrou no Mercado Pago.
- Tela do Portal confusa, com cara de formulário cru.

## Como funciona hoje (o que o cupom toca)

- `server/shop/simulation.mjs` `prepareOrder`: relê carrinho, endereço, catálogo e frete no servidor e confere
  subtotal e frete enviados pelo navegador (`command.subtotal`, `command.freight`); diferença = 409
  "valores mudaram".
- `server/shop/checkout.mjs` `startCheckout`: `total > reviewAboveCents` manda o pedido para análise; senão abre o
  Checkout Pro (Orders API) com itens (`unit_price`) e uma linha "Frete". O Mercado Pago exige preço positivo por
  item e `total_amount` igual à soma.
- `shop_create_order` (Supabase) grava o pedido e reserva estoque (35 min, ou 3 dias em análise).
  `shop_settle_order` confere `p_amount_cents = total_cents` ao marcar pago.
- `server/shop/erp.mjs` `registerSale` cria a venda no Conta Azul com itens (`valor`) e
  `composicao_de_valor.frete`.
- Portal: `Portal-Usina/server/shop-orders.mjs` chama funções `shop_portal_*` do Supabase com o token do Portal;
  `src/components/ShopOrdersPage.tsx` é a tela de pedidos (Express + React).

## Caminho escolhido

Cupons no banco da loja (Supabase), administrados pelo Portal por funções protegidas pelo token do Portal (mesmo
padrão de `shop_portal_orders`), e validados pelo servidor do site em cada etapa.

Descartados: cupons do Mercado Pago (não conhecem os produtos da Usina, não prendem a um CPF, não controlam o
frete) e Conta Azul (não tem cupom).

## Dados

Tabela `shop_private.coupons`:
- `id`, `code` (único, guardado em maiúsculas; o cliente pode digitar de qualquer jeito), `name` (nome interno),
- `kind`: `cart` | `products` | `shipping`,
- `value_type`: `percent` | `fixed` e `value` (porcentagem 1–100 ou centavos); nulos em `shipping`,
- `product_ids` (ids do catálogo público; vale para todas as variações do produto) — só em `products`,
- `includes_shipping` — em `cart` e `products`,
- `max_uses` (nulo = sem limite), `bound_email` e `bound_cpf` (ganhador; os dois juntos, ou os dois nulos = cupom aberto),
- `starts_at`, `ends_at` (nulos = sem data), `active`, `created_at`, `created_by` (usuário do Portal).

Tabela `shop_private.coupon_uses`: `coupon_id`, `order_id`, `user_id`, `cpf`, `state` (`held` | `used`).
- O uso é **reservado** quando o pedido é criado (`shop_create_order`), vira `used` quando o pedido é pago, e é
  **apagado** quando o pedido é cancelado ou expira sem pagamento (mesmos pontos que hoje liberam a reserva de
  estoque). Pedido estornado mantém o uso (a equipe cria outro cupom se quiser).
- Limite total e "uma vez por cliente" contam `held` + `used`, conferidos dentro de `shop_create_order` com trava,
  para dois pedidos simultâneos não passarem do limite.
- **Pagamento atrasado** *(decisão minha)*: `shop_settle_order` já aceita que o Mercado Pago aprove um pedido que
  tinha sido cancelado. Nesse caso o pedido vale com o desconto e o uso volta como `used`, mesmo que passe do
  limite; o pedido ganha um aviso no Portal ("cupom usado acima do limite") para a equipe saber. É raro e não
  prejudica o cliente.

Pedido (`shop_orders`): novas colunas `coupon_code` e `discount_cents`; nos `items`, cada linha guarda
`unitCents` (preço cheio) e `discountCents` (desconto total da linha); `freight_cents` guarda o frete cheio e
`freight_discount_cents` o desconto no frete. `total_cents` = produtos − desconto + frete − desconto do frete.

## Regras de cálculo (uma função só, usada no carrinho, na revisão e no pedido)

- **Carrinho:** porcentagem sobre a soma dos produtos; valor fixo limitado à soma dos produtos.
- **Produtos:** porcentagem ou valor fixo sobre **uma unidade**: a mais cara entre as dos produtos escolhidos
  que estão no carrinho *(decisão minha: favorece o cliente e é previsível)*; valor fixo limitado ao preço dessa
  unidade. Se a linha tem várias unidades, só uma recebe o desconto (no Mercado Pago a linha é partida em duas).
  Se nenhum produto escolhido estiver no carrinho, o cupom é recusado com a mensagem "Este cupom vale para:
  Colete Hydro Citrus".
- **Inclui o frete** (tipo Produtos) e **Frete grátis:** o frete do pedido inteiro fica zero. *(Decisão minha:
  ratear o frete por produto não corresponde à caixa única que o frete usa agora.)*
- O desconto é distribuído pelas linhas proporcionalmente ao valor de cada uma, em centavos, e a sobra de
  arredondamento vai para a linha mais cara. Nunca deixa linha negativa.
- Mensagens de recusa claras: código inexistente, expirado, ainda não começou, esgotado, já usado por você,
  "este cupom é de outra pessoa", não vale para os itens do carrinho.

## Site

- **Carrinho e revisão** (`CartContents`, `CartShipping`, página `/carrinho?etapa=revisao`): campo "Cupom" com
  botão Aplicar. Aplicado, mostra o código, o desconto em verde como linha do resumo ("Cupom SORTEIO-NATAL −R$ 389,00",
  "Frete grátis") e um "remover". Trocar de cupom substitui o anterior.
- Para quem não entrou na conta, o campo mostra "Entre para usar um cupom" (cupons presos ao ganhador e "uma vez
  por cliente" precisam da conta).
- O cupom escolhido fica guardado com o carrinho da conta, para sobreviver à ida para a revisão e a um recarregamento.
- API `/api/loja`: nova ação `coupon` que valida e devolve o desconto calculado sobre o carrinho atual (prévia).
  Limite de tentativas por conta (ex.: 10 códigos errados em 10 minutos) contra quem tenta adivinhar códigos.
- `prepareOrder` recebe `couponCode` e `discount` do navegador e recalcula; diferença = 409, como subtotal e frete.
- `startCheckout`: análise se `total` (já com desconto) > R$ 3.000. Um pedido de R$ 4.000 que cai para R$ 2.000
  com o cupom vai direto para o pagamento.
- **Pedido de R$ 0:** não abre o Mercado Pago. Uma função nova marca o pedido como pago (`payment_id` = `CUPOM`),
  converte o uso do cupom em `used`, limpa o carrinho, envia o e-mail de pedido confirmado e registra a venda no
  Conta Azul. O cliente vai direto para Meus pedidos com "Pedido confirmado".
- **Mercado Pago:** itens com `unit_price` já descontado. Quando o desconto não divide igual entre as unidades de
  uma linha, a linha é partida em duas (ex.: 1 unidade a R$ 89,67 e 2 a R$ 89,66) para a soma bater no centavo.
  Linhas que ficam em R$ 0 saem da lista do Mercado Pago (continuam no pedido). Frete zero não manda a linha
  "Frete". `total_amount` = total do pedido.
- **E-mails** (`email.mjs`) e **Meus pedidos**: linha do cupom no resumo.

## Conta Azul

A venda leva os itens com o preço cheio e o desconto na composição de valor, e a observação ganha
"Cupom SORTEIO-NATAL". **A confirmar na API do Conta Azul** se `composicao_de_valor` aceita desconto em reais; se
não aceitar, os itens vão com o preço já descontado (mesmo rateio do Mercado Pago). Em qualquer caso o total da
venda = total pago. Pedido de R$ 0: condição de pagamento a definir pelo construtor com o que a API aceitar
(ex.: "À vista", valor 0, descrição "Cupom").

## Portal — tela "Cupons"

Nova página no menu do Portal, ao lado de Pedidos da loja, só para administradores (mesmo `admin` de
`shop-orders.mjs`). Rotas `/api/cupons-loja` → funções `shop_portal_coupons`, `shop_portal_save_coupon`,
`shop_portal_toggle_coupon` no Supabase.

- **Lista em cards**, um por cupom: código grande, nome, tipo com ícone (carrinho, etiqueta, caminhão), valor
  ("10% no carrinho", "100% + frete em Colete Hydro Citrus", "Frete grátis"), selo de situação (Ativo, Agendado,
  Expirado, Esgotado, Desativado), barra de usos "3 de 10", ganhador (e-mail e CPF mascarados) e validade.
  Filtros por situação e busca por código ou nome.
- **Criar cupom:** painel em etapas curtas: (1) tipo, com três cartões grandes para escolher; (2) desconto
  (porcentagem ou R$) e, no tipo Produtos, seletor de produtos com busca e foto, vindo do catálogo publicado,
  e a opção "inclui o frete"; (3) quem usa: aberto (limite total) ou preso ao ganhador (e-mail e CPF, ambos obrigatórios);
  (4) validade. Pré-visualização ao vivo do card enquanto preenche. Botão "Gerar código" sugere um código
  aleatório legível (ex.: `SORTEIO-7KX2`).
- **Desativar/reativar** em vez de excluir quando já houve uso (o histórico do pedido continua apontando para o
  cupom). Cupom nunca usado pode ser excluído.
- **Editar:** só nome, validade, limite e ativo depois de criado; tipo, valor e produtos ficam fixos para não mudar
  pedidos em andamento (a equipe cria outro cupom).
- **Pedidos da loja:** o detalhe do pedido mostra o cupom e o desconto.
- Visual: seguir o padrão do Portal (Manrope, `motion`, `lucide-react`) com animações de entrada dos cards,
  transições entre etapas e estados vazios cuidados; usar o skill `frontend-design` e os efeitos do projeto Fiap
  como referência.

## Ficou para o construtor

- Nomes exatos de colunas, funções e migrações (seguir o estilo das migrações `loja_*`).
- Como guardar o cupom escolhido junto do carrinho (coluna nova ou tabela pequena).
- Ordem das entregas. Sugestão: (1) banco + cálculo + testes; (2) site: carrinho, revisão, checkout,
  Mercado Pago, pedido R$ 0; (3) Conta Azul e e-mails; (4) Portal.
- Testes: cálculo (porcentagem, fixo, produtos, frete, arredondamento), limites concorrentes, ganhador, pedido
  R$ 0, rateio do Mercado Pago somando no centavo, análise depois do desconto.
