# Compra clara — desenho

Data: 15/12/2026. Projeto: `Site-Usina` (loja). Branch: `feat/compra-clara`, criada a partir da `main`.
Protótipo aprovado na conversa: `docs/superpowers/specs/2026-12-15-compra-clara-prototipo.html` (abre direto no
navegador; botões no topo trocam "Sem endereço / Com endereço salvo" e "Computador / Celular").

## Por quê

O cliente entra, monta o carrinho e trava no fim sem entender o motivo. Dois exemplos:

- A revisão não anda sem endereço cadastrado, e a tela não deixa isso claro.
- O cupom aparece antes do CPF, mas depende dele.

A revisão do código achou 15 pontos assim (lista no fim). O fechamento da compra é onde o cliente precisa se sentir
seguro para pagar. Por isso ele vira uma tela própria, "cinematográfica": efeitos fluidos, cuidado nos detalhes e
um caminho claro do que falta e de onde a pessoa parou. Referências: skill `frontend-design`, profitize.com.br/build,
spell.sh e 21st.dev. O visual é da Usina, não copiado.

Esta branch sobe para a `main` antes da branch `feat/expedicoes-cinema`, que fica para depois.

## Metas

- O carrinho lateral continua. O botão dele leva direto ao fechamento, numa transição em que o painel cresce e
  vira o resumo escuro do pedido.
- No fechamento, a pessoa sempre sabe três coisas: o que falta, onde parou e quanto vai pagar.
- Ordem fixa das etapas: **Entrega → Seus dados → Cupom → Pagamento**. Cupom e pagamento só aparecem quando entrega
  e dados estão completos.
- Sem endereço cadastrado, o endereço é cadastrado ali mesmo, numa janela. Ninguém é mandado para "Meus endereços".
- Os outros pontos da revisão (produto, conta e pedidos) ficam claros, com o mesmo cuidado visual.

## Fora do escopo

- Desempenho: o tempo para adicionar ao carrinho fica como está. *(Decidido: "não vamos tirar nada".)*
- Regras de cupom, frete, análise acima de R$ 3.000 e Mercado Pago: nada muda no servidor nem no banco.
- Expedições: nada desta branch toca `src/expeditions` ou as páginas de expedição.

## O que seria um fracasso mesmo funcionando

- O cliente digitar o CPF e só depois descobrir que falta o endereço.
- Mais de um botão dizendo a mesma coisa ao mesmo tempo (o protótipo teve três "Cadastrar endereço" e foi corrigido).
- O total mudar sem a pessoa ver o motivo (frete trocado, cupom aplicado ou removido).
- A animação atrasar quem só quer pagar, ou não respeitar "reduzir movimento".
- Quebrar o "Comprar agora", o pedido em análise, o pedido de R$ 0 ou o fechamento pelo WhatsApp (`canPay` falso).

## Como funciona hoje (o que esta mudança toca)

- `src/shop/CartDrawer.tsx`: painel lateral (`<dialog>`) com `CartContents onClose`. O botão leva a `/carrinho`.
- `src/shop/CartPage.tsx` mais `CartContents.tsx`: `/carrinho` é o carrinho, com CEP para estimar o frete, e
  `/carrinho?etapa=revisao` é a revisão. `&item=<linha>` é o "Comprar agora" (pedido de uma linha só).
- `CartContents.tsx` faz tudo numa coluna lateral:
  - escolha do endereço (link para `/conta/enderecos?voltar=…`);
  - frete (`useShipping`, sem nada marcado);
  - cupom acima do CPF;
  - CPF e celular;
  - botão de pagar, com um aviso que mostra só o primeiro problema.
  O `checkout()` dele (chave da simulação, `orderId`, `review`, `paid`, `redirectTo`) está certo e deve ser
  reaproveitado sem mudar.
- Cupom: a ação `coupon` chama `shop_find_coupon(code, cpf)`. O CPF é obrigatório porque cada CPF usa o cupom uma
  vez só. Como o cupom passa a aparecer depois do CPF, o servidor não muda.
- `src/shop/AddressForm.tsx`:
  - busca no ViaCEP;
  - seletor Casa / "Prédio ou condomínio" com a pílula que desliza (`layoutId="address-home-pill"`);
  - complemento obrigatório quando é prédio;
  - "Sem número" e `StatePicker`.
  Todos os campos já são obrigatórios: nome do endereço, quem recebe, CEP, rua, número, bairro, cidade e estado.
  Salva com `action({ action: 'saveAddress', address })`.
- `ShippingOption = { service, amountCents, businessDays }`. `dispatchCutoff.ts` sabe se o pedido sai hoje.
- `AccountPage.tsx`: `reviewPath` fixo (linha 19) faz o "Voltar à revisão" sumir para quem veio do "Comprar agora".
- Pedido aprovado sem pagamento: cancelado depois de 2 dias. Pedido em análise sem resposta: cancelado depois de
  7 dias (`shop_checkout_housekeeping`). O e-mail "aprovado: já pode pagar" já existe (`server/shop/email.mjs`).

## O desenho

### 1. Do carrinho lateral ao fechamento

- Nova rota **`/finalizar`**. Com `?item=<linha>`, é o "Comprar agora".
  - `/carrinho?etapa=revisao` (e com `&item=`) redireciona para `/finalizar` com o mesmo `item`, porque e-mails,
    favoritos e o `voltar=` antigo usam esse endereço.
- Carrinho lateral:
  - O botão principal vira **"Finalizar compra"**.
  - Logado, ele leva a `/finalizar`.
  - Sem login, uma linha acima do botão avisa: "Para finalizar, entre na sua conta. Seu carrinho fica guardado."
    O botão vira "Entrar para finalizar" e leva a `/conta/entrar?voltar=/finalizar`.
- Transição:
  - Ao clicar, o painel cresce até a largura da coluna do resumo (cerca de 41% no computador) e escurece
    (`#171a15`). O catálogo atrás some. Então a rota muda.
  - A página `/finalizar` começa com a coluna escura no mesmo lugar, então nada pisca.
  - Quem chega a `/finalizar` direto (recarregar, link) vê só a entrada da página.
  - Como fazer a passagem entre o `<dialog>` e a página fica com quem constrói. O resultado precisa parecer um
    movimento só.
- `/carrinho` continua para quem quer a página inteira:
  - o botão dela vira "Finalizar compra";
  - o frete estimado marca sozinho a opção mais barata (ponto 7);
  - o cupom sai de lá (ponto 6).

### 2. A tela de fechamento

- `/finalizar` ocupa a tela inteira, sem o menu e o rodapé do site, para a pessoa não se distrair. No topo da coluna
  escura ficam a marca "Usina do Jet", com link para a página inicial, e "Editar carrinho".
- Sem login, `/finalizar` leva a `/conta/entrar?voltar=/finalizar` (mantendo `item`).
- Carrinho vazio, ou nenhum item disponível: estado vazio com "Explorar o catálogo".

Duas colunas no computador:

- **Esquerda, escura: "Seu pedido".**
  - Itens com foto grande, variação e quantidade.
  - Produtos, frete ("Informe o CEP" ou "Calculando…") e linha do cupom quando houver.
  - Total grande, que conta até o novo valor quando muda (cerca de 0,7 s, com desaceleração).
  - "ou 3x de R$ X sem juros".
  - Faixa laranja de chegada: "Chega até qua, 23/12 pelo PAC, se pagar hoje". A data vem de `businessDays` mais a
    regra de despacho.
  - Link "Editar carrinho", que reabre o carrinho lateral.
  - Itens indisponíveis: o mesmo aviso de hoje ("ficam salvos no carrinho e não entram no pedido").
- **Direita, clara: "Finalizar compra".** As etapas em sequência, com a linha do jet (item 3). Embaixo, uma barra
  fixa com:
  - à esquerda, o que falta ("Falta: CPF e celular"), ou "Pagamento protegido" com cadeado quando está tudo pronto;
  - à direita, **um** botão que diz a próxima ação:
    - Informar CEP;
    - Cadastrar endereço;
    - Preencher seus dados;
    - Pagar R$ X, com um brilho que passa;
    - Enviar pedido para análise, acima de R$ 3.000;
    - Confirmar pedido, quando o total é zero.
  - Ao clicar num passo pendente, a coluna rola até a etapa e foca o campo.

No celular, a coluna escura vira uma barra de 76 px no topo: fotos empilhadas, "Seu pedido · 2 itens", total e uma
seta. Tocar abre o resumo inteiro por cima. A janela de endereço vira uma gaveta que sobe de baixo.

### 3. A linha do jet (identidade da Usina)

- Cada etapa é uma **boia** numerada à esquerda.
- Entre as boias, um caminho faz zigue-zague, como a linha "mar" das expedições.
- Um **jet visto de cima** anda pelo caminho e para logo antes da boia da etapa que falta:
  - casco branco, faixa laranja, banco escuro e piloto de capacete laranja;
  - gira conforme a curva e balança parado;
  - solta borrifo enquanto anda.
- Atrás do jet fica o rastro: laranja, com brilho e duas linhas de espuma correndo. À frente, um pontilhado mostra
  o que ainda falta.
- A boia atual pulsa em ondas. Etapa feita vira boia laranja com um visto desenhado e um pequeno salto.
- Quando cupom e pagamento aparecem, o caminho cresce até as novas boias e o jet desce até "Pagamento".
- Com endereço salvo, o jet já entra parado em "Seus dados".
- O código fica num componente próprio da loja (por exemplo `src/shop/finalizar/WakeRoute.tsx`). Ele **não
  importa** `src/expeditions/*`, que não existe na `main`. O cálculo do zigue-zague (meia onda de seno alternando
  o lado entre as boias) pode ser copiado.
- Com "reduzir movimento": o jet pula direto para o ponto, sem borrifo, balanço nem espuma.

### 4. As etapas

Embaixo do título de cada etapa, uma linha curta diz o que falta ("Falta: cadastrar o endereço") ou resume o que
já foi feito. Exemplos:

- "Rua Itabira, 657, Apto 42 · PAC, chega até qua, 23/12"
- "CPF 529.\*\*\*.\*\*\*-25 · (11) 96446-7000"

**Entrega**

- Conta sem endereço:
  - Aparece um campo de CEP grande, que usa o CEP do frete estimado se houver um salvo (`readShippingDraft`).
  - Com o CEP, o frete aparece. A opção mais barata já vem marcada, com a etiqueta "mais barato" e a data de
    chegada de cada uma.
  - Depois, a **janela de endereço abre sozinha, uma vez**:
    - `AddressForm` dentro de um diálogo, com o CEP já preenchido e a rua achada;
    - título "Para onde enviamos?";
    - todos os campos obrigatórios (bairro, cidade, estado, quem recebe e nome do endereço) e o seletor Casa /
      Prédio que já existe.
  - Ao salvar (`saveAddress`), a janela fecha. O endereço novo aparece marcado, com um brilho laranja que assenta.
  - Se o CEP salvo for diferente do digitado, o frete é recalculado e a faixa de chegada pisca. Sem aviso escondido
    (ponto 3).
- Conta com endereço:
  - Os endereços aparecem como cartões para escolher, com o principal marcado.
  - O frete já vem calculado, com o mais barato marcado.
  - O link "Cadastrar outro endereço" abre a mesma janela vazia.
- Fechar a janela sem salvar não trava nada em silêncio. A linha da etapa diz "Falta: cadastrar o endereço" e o
  botão aparece no lugar do CPF (próxima etapa).

**Seus dados**

- Sem endereço cadastrado, CPF e celular **ficam travados**. No lugar deles, um cartão tracejado com cadeado diz
  "Libera assim que o endereço de entrega estiver cadastrado." e tem o botão **"Cadastrar endereço"**, que abre a
  janela. Esse é o único botão com esse nome na tela, além da barra de baixo.
- Com endereço, os campos se abrem. Eles vêm preenchidos com o CPF e o celular salvos na conta.
- O CPF é conferido pelos dígitos verificadores (`cpf.mjs`), com "CPF confirmado." ou "Esse CPF não confere. Revise
  os números.".
- Celular: "Use o DDD e o número.".

**Cupom** (aparece quando entrega e dados estão completos; opcional)

- A seção cresce de altura zero. Logo depois aparece "Pagamento" e o jet desce.
- O cupom salvo na conta (`couponCode`) é conferido sozinho, como hoje.
- Aplicado: um cartão verde surge com "Cupom USINA10 aplicado: −R$ 74,90" e o link "remover". O total do resumo
  conta até o novo valor.
- Erro: texto vermelho com o motivo do servidor.
- Enquanto o cupom está sendo conferido, o pagamento espera, como hoje (`couponSettled`).

**Pagamento**

- Três garantias, com ícone:
  - Mercado Pago protege o pagamento;
  - Pix ou até 3x sem juros;
  - 7 dias para trocar.
- Linha de termos.
- Os textos de análise e de pedido zerado de hoje continuam e entram nesta etapa.
- `canPay` falso: o botão vira "Finalizar pelo WhatsApp", com a mesma mensagem de hoje.

### 5. Os outros pontos

- **Produto, botões que somem (9, 10).**
  - Antes de escolher o tamanho, "Comprar agora" e "Adicionar" aparecem desativados, com o aviso colado neles:
    "Escolha o tamanho para continuar".
  - Ao tocar num botão desativado, o seletor de tamanho dá um pulso laranja.
  - Catálogo carregando: os botões ficam desativados com "Conferindo o estoque…".
  - Catálogo fora do ar: "Não deu para conferir o estoque agora. Tente de novo em instantes." e link para o
    WhatsApp.
- **Depois de adicionar (11).** O aviso "Adicionado ao carrinho" ganha dois atalhos:
  - "Ver carrinho", que abre o carrinho lateral;
  - "Continuar comprando", que fecha o aviso.
- **Favoritos sem login (12).** O coração não leva direto ao login. Abre um balão: "Entre na sua conta para salvar
  favoritos." com o botão "Entrar", que leva a `/conta/entrar?voltar=<produto>`.
- **Em análise (13).** No cartão do pedido em "Meus pedidos":
  - Diz o que acontece: a equipe confere o pedido, a pessoa recebe um e-mail quando for aprovado e o botão de
    pagar aparece ali.
  - Diz que o pedido é cancelado se não for conferido em 7 dias.
  - Mostra uma linha de etapas: Enviado → Em análise → Aprovado → Pago.
- **Aprovado, aguardando pagamento (14).** O pedido sobe para o topo de "Meus pedidos", com destaque laranja e o
  botão "Pagar R$ X". O prazo aparece: "Pague até sex, 18/12, às 14h". São 2 dias depois de `approvedAt`.
- **Confirmação da conta (15).** Depois do cadastro:
  - "Enviamos um link para <e-mail>. Não chegou? Olhe a caixa de spam."
  - Botão "Reenviar e-mail", que libera depois de 60 s, usando `auth.resend` do Supabase numa ação nova do
    `handler.mjs` com o mesmo limite de tentativas do login.
- **"Voltar à revisão" (2).**
  - O retorno de "Meus endereços" passa a aceitar qualquer `voltar` que comece com `/finalizar`, com ou sem
    `item`.
  - O link vira "Voltar ao fechamento".
  - Com a janela de endereço, esse caminho fica raro, mas não pode quebrar.

### 6. Movimento e acabamento

- Uma curva só para quase tudo: `cubic-bezier(.16, 1, .3, 1)`. Uma com mola para a pílula e as boias. Durações
  entre 0,3 e 0,8 s.
- O que se mexe sozinho é só o jet, a boia atual e o brilho do botão de pagar. O resto responde a uma ação da
  pessoa.
- Fontes e cores do site: Montserrat 800/900 nos títulos, Inter no texto, laranja `#ff8e23`/`#ff7b00`, papel
  `#f6f6f3`, resumo `#171a15`.
- Foco visível, diálogo com foco preso e `Esc` para fechar, `aria-live` na barra de baixo, alvo de toque de pelo
  menos 44 px.

## Abordagens consideradas

1. **Passos em acordeão** (um passo aberto por vez). Prototipado em `revisao-passos.html`. Descartado: ficou "meio
   estranho" e frio, e escondia o resumo.
2. **Uma página com tudo visível e etapas apagadas.** Prototipado em `fechamento.html`. Melhor, mas mostrava cupom
   e pagamento cedo demais.
3. **Uma página que se revela em ordem, com a linha do jet** (escolhida). Entrega e dados primeiro; o resto aparece
   quando é a vez. Mostra o caminho e onde a pessoa parou.

## Testes

- `npm run test:shop` (60 hoje) continua passando.
- Testes novos para as regras puras:
  - próxima ação da barra de baixo e o texto "Falta: …";
  - qual etapa está atual, feita ou travada;
  - prazo de pagamento do pedido aprovado (`approvedAt` mais 2 dias);
  - redirecionamento de `/carrinho?etapa=revisao`;
  - retorno de "Meus endereços".
- Conferência no navegador, no computador e no celular, com conta de teste:
  - sem endereço, com um endereço e com dois;
  - "Comprar agora";
  - cupom válido e inválido;
  - pedido acima de R$ 3.000;
  - pedido zerado.

## O que fica com quem constrói

- Como passar do `<dialog>` do carrinho para a página sem piscar.
- Como dividir `CartContents.tsx`: a lógica de checkout e cupom pode virar um hook usado pela página nova e pelo
  `/carrinho`.
- Nomes de arquivos e de classes CSS.
- **Chamada minha:** a revisão vira `/finalizar`, em vez de continuar como `/carrinho?etapa=revisao`. Um endereço
  próprio deixa a transição e o "voltar" mais simples, e o antigo redireciona.
- **Chamada minha:** a página `/carrinho` continua, sem cupom, com o frete mais barato marcado.

## Os 15 pontos da revisão (referência)

| Ponto | Problema | Onde é resolvido |
|-------|----------|------------------|
| 1 | Revisão travada sem endereço | etapa Entrega e janela de endereço |
| 2 | Volta de "Meus endereços" e erro do "Comprar agora" | janela de endereço e retorno corrigido |
| 3 | Frete muda com outro CEP sem aviso | recálculo visível |
| 4 | Cupom antes do CPF | ordem fixa |
| 5 | Um aviso por vez | linha por etapa e "Falta: …" |
| 6 | Cupom em dois lugares | só no fechamento |
| 7 | Frete sem opção marcada | mais barato marcado |
| 8 | Login só no fim | aviso no carrinho lateral |
| 9 | Botões somem sem tamanho | botões desativados com aviso |
| 10 | Botões somem com catálogo carregando | "Conferindo o estoque…" |
| 11 | "Adicionado" sem atalhos | "Ver carrinho" e "Continuar comprando" |
| 12 | Favorito manda ao login sem explicar | balão "Entre para salvar" |
| 13 | "Em análise" sem explicação | o que acontece e o prazo de 7 dias |
| 14 | Aprovado sem destaque | topo, botão e prazo de 2 dias |
| 15 | Confirmação sem reenviar | reenviar e aviso de spam |
