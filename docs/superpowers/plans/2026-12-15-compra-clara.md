# Compra clara: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** trocar a revisão do pedido por uma página `/finalizar` que se revela em ordem (Entrega → Seus dados →
Cupom → Pagamento), com janela de endereço e a linha do jet. Também deixa claros os pontos de produto, conta e
pedidos.

**Arquitetura:**
- As regras puras ficam em `src/shop/finalizar/*.ts` e são testadas com `node --test`, que já importa `.ts`.
- A lógica de checkout sai de `CartContents.tsx` e vai para o hook `useCheckout`.
- `/carrinho` fica só com o carrinho e o frete estimado.
- O carrinho lateral passa a ser aberto pelo `ShopProvider`, para funcionar em `/finalizar`, onde não há navbar.

**Tecnologias:** React 19, react-router 7, framer-motion, TypeScript, CSS puro (padrão de `src/shop/shop.css`),
`node --test`.

**Spec:** `docs/superpowers/specs/2026-12-15-compra-clara-design.md`. Protótipo:
`docs/superpowers/specs/2026-12-15-compra-clara-prototipo.html`, a referência visual e de movimento. Copiar valores
de cor, curva e duração dele.

## Restrições globais

- Branch `feat/compra-clara`. Nunca enviar para a `main` nem juntar sem o usuário pedir.
- Nada muda em `src/expeditions`, nas páginas de expedição, no Supabase ou nas regras de cupom, frete e Mercado Pago.
- Exceção no servidor: a ação nova `resend` (Tarefa 9).
- Desempenho: não mexer em `addLine`/`changeLine`/`refresh`. *("não vamos tirar nada")*
- Textos em português, voz do site, sem ponto de exclamação. Os textos exatos estão no spec.
- Curvas: `cubic-bezier(.16, 1, .3, 1)` para tudo e `cubic-bezier(.34, 1.4, .64, 1)` para mola. Durações entre
  0,3 e 0,8 s.
- `prefers-reduced-motion` desliga jet em movimento, borrifo, espuma, contagem do total e a transformação do
  carrinho lateral.
- Cores: laranja `#ff8e23`/`#ff7b00`, papel `#f6f6f3`, resumo `#171a15`, tinta `#141610`, link `#8c3c00`.
- Fontes: Montserrat 800/900 nos títulos, Inter no texto.
- Diálogos com foco preso e `Esc`. Alvo de toque de pelo menos 44 px. `aria-live` na barra de baixo.
- Ao fim de cada tarefa, `npm run test:shop`, `npm run lint` e `npx tsc -b` precisam passar.

## Foco da revisão

1. **Conta com dois endereços de CEPs diferentes.** Trocar o endereço recalcula o frete. O total e a faixa de chegada
   mudam na hora. Nunca se paga com o frete do CEP antigo. Ninguém guarda um CEP à parte: `useCheckout` sempre tira
   `postalCode` do endereço escolhido por `addressForDelivery`. Esse comportamento já é coberto em
   `tests/shop-checkout.test.mjs`. Na Tarefa 7, acrescentar a esse teste o caso "endereço trocado pelo id ignora o
   CEP cotado".
2. **CPF salvo inválido ou ausente, celular salvo.** Dados fica "atual" e pede só o que falta, com a linha
   "Falta: CPF". Teste na Tarefa 1.
3. **Cupom salvo na conta com o cupom ainda não revelado.** Nada é conferido antes de entrega e dados ficarem
   prontos. Depois disso, a conferência roda sozinha e o pagamento espera por ela. Teste na Tarefa 1
   (`nextAction` = `'coupon'`).
4. **"Comprar agora" de quem não entrou.** Login, depois volta para `/finalizar?item=…` com só aquele item. Teste na
   Tarefa 3 (`safeDestination`).
5. **Frete com erro dos Correios.** Mostra o erro e "Consultar novamente". A janela de endereço não abre sozinha. O
   botão de baixo não fica "Calculando o frete" para sempre. Teste na Tarefa 1 (`nextAction` com `shippingError`).

---

### Tarefa 1: Regras do fechamento (puras)

**Arquivos:**
- Criar: `src/shop/finalizar/progress.ts`
- Modificar: `src/shop/checkout.ts` (adicionar `cheapestOption`)
- Teste: `tests/finalizar.test.mjs` (novo). Incluir no script `test:shop` do `package.json`.

**Interfaces (produz):**
```ts
export type StepState = 'locked' | 'upcoming' | 'current' | 'done'
export type NextAction = 'cep' | 'quoting' | 'shipping-error' | 'address' | 'dados' | 'coupon' | 'pay'
export type ProgressInput = {
  hasAddress: boolean; postalCode: string; quoting: boolean; shippingError: boolean; hasShipping: boolean
  cpfDigits: string; cpfTyped: boolean; phoneDigits: string; phoneTyped: boolean
  couponCode: string | null; couponSettled: boolean; couponApplied: boolean
}
export type Progress = {
  entrega: StepState; dados: StepState; cupom: StepState; pagar: StepState
  ready: boolean        // entrega e dados completos: revela cupom e pagamento
  jetStop: 0 | 1 | 2 | 3 // índice da boia em que o jet para
  next: NextAction
  missing: string        // "CPF e celular", "cadastrar o endereço", "" quando nada falta
}
export function checkoutProgress(input: ProgressInput): Progress
export function actionLabel(next: NextAction, o: { totalCents: number; needsReview: boolean; free: boolean }): string
// checkout.ts
export function cheapestOption(options: ShippingOption[]): ShippingOption | undefined
```

- [ ] **Passo 1: escrever os testes que falham**, em `tests/finalizar.test.mjs`:
  - `sem endereço, Dados fica travado e o próximo passo é o CEP`:
    - `checkoutProgress({...base, hasAddress:false, postalCode:''})` → `dados==='locked'`, `next==='cep'`,
      `jetStop===0`, `ready===false`.
  - `CEP cotado sem endereço pede o cadastro`:
    - `postalCode:'02636000'`, `hasShipping:true`, `hasAddress:false` → `next==='address'`,
      `missing==='cadastrar o endereço'`, `dados==='locked'`.
  - `erro dos Correios não prende o botão em calculando`:
    - `shippingError:true`, `quoting:false` → `next==='shipping-error'`.
  - `com endereço e frete, Dados vira atual e lista o que falta`:
    - `cpfDigits:''`, `phoneDigits:'11964467000'` → `entrega==='done'`, `dados==='current'`, `next==='dados'`,
      `missing==='CPF'`, `jetStop===1`.
  - `tudo pronto revela cupom e pagamento e leva o jet ao pagamento`:
    - `ready===true`, `cupom==='upcoming'`, `pagar==='current'`, `jetStop===3`, `next==='pay'`.
  - `cupom salvo ainda em conferência segura o pagamento`:
    - `couponCode:'USINA10'`, `couponSettled:false` → `next==='coupon'`.
    - Com `couponApplied:true`, `couponSettled:true` → `cupom==='done'`.
  - `rótulo da ação`:
    - `actionLabel('pay',{totalCents:80390,needsReview:false,free:false})==='Pagar R$ 803,90'`;
    - `needsReview` → `'Enviar pedido para análise'`;
    - `free` → `'Confirmar pedido'`;
    - `'address'` → `'Cadastrar endereço'`, `'cep'` → `'Informar CEP'`, `'dados'` → `'Preencher seus dados'`,
      `'quoting'` → `'Calculando o frete'`, `'shipping-error'` → `'Consultar o frete de novo'`,
      `'coupon'` → `'Conferindo o cupom'`.
  - `frete mais barato`:
    - `cheapestOption([{service:'SEDEX',amountCents:6090,businessDays:2},{service:'PAC',amountCents:5490,businessDays:6}]).service==='PAC'`;
    - `cheapestOption([])===undefined`.
- [ ] **Passo 2:** `node --test tests/finalizar.test.mjs` → FALHA (módulo não existe).
- [ ] **Passo 3: implementar.**
  - `missing` junta os itens com " e " (`'CPF e celular'`).
  - `pagar` fica `'upcoming'` até `ready`.
  - Valores em reais com `Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})`. Trocar o espaço sem quebra
    por espaço normal, para o teste comparar.
- [ ] **Passo 4:** `npm run test:shop` → PASSA.
- [ ] **Passo 5: commit** `feat(loja): regras de progresso do fechamento`.

### Tarefa 2: Datas (chegada e prazo de pagamento)

**Arquivos:**
- Modificar: `src/shop/dispatchCutoff.ts`
- Criar: `src/shop/finalizar/dates.ts`
- Teste: `tests/finalizar.test.mjs`, `tests/dispatch-cutoff.test.mjs`

**Interfaces (produz):**
```ts
// dispatchCutoff.ts: reaproveita brasiliaToday/isBusinessDay que já existem
export function dispatchDay(now?: Date): number        // data UTC (ms) em que o pedido sai
export function addBusinessDays(date: number, days: number): number
// dates.ts
export function arrivalLabel(businessDays: number, now?: Date): string   // "qua, 23/12"
export function payDeadline(approvedAt: string): string                  // "sex, 18/12, às 14h"
```

- [ ] **Passo 1: testes que falham.**
  - `dispatchDay(new Date('2026-12-15T13:00:00Z'))` (10h em Brasília, terça) é o próprio dia 15/12.
  - `dispatchDay(new Date('2026-12-18T18:00:00Z'))` (sexta, 15h) é 21/12.
  - `addBusinessDays` pula 25/12.
  - `arrivalLabel(6, new Date('2026-12-15T13:00:00Z'))==='qua, 23/12'`.
  - `payDeadline('2026-12-16T17:00:00Z')==='sex, 18/12, às 14h'` (48 h depois, horário de Brasília).
- [ ] **Passo 2:** rodar → FALHA.
- [ ] **Passo 3: implementar.**
  - `dispatchMessage` passa a usar `dispatchDay` (mesma saída de hoje, o teste antigo continua valendo).
  - Dia da semana abreviado sem ponto, com `Intl` `pt-BR` e `timeZone:'America/Sao_Paulo'`.
- [ ] **Passo 4:** `npm run test:shop` → PASSA.
- [ ] **Passo 5: commit** `feat(loja): data de chegada e prazo do pedido aprovado`.

### Tarefa 3: Endereços de volta e redirecionamento

**Arquivos:**
- Criar: `src/shop/destinations.ts`. Mover `safeDestination` e o `reviewPath` de `AccountPage.tsx` para cá.
- Modificar: `src/shop/AccountPage.tsx:19-35,590,752-754`
- Teste: `tests/finalizar.test.mjs`

**Interfaces (produz):**
```ts
export const checkoutPath = '/finalizar'
export function safeDestination(value: string | null): string | null
export function checkoutFromReview(search: string): string | null  // '?etapa=revisao&item=a%2Fb' -> '/finalizar?item=a%2Fb'
export function isCheckoutReturn(value: string | null): boolean
```

- [ ] **Passo 1: testes que falham.**
  - `safeDestination` aceita `'/finalizar'` e `'/finalizar?item=ca-1%2Fca-2'`.
  - Ela recusa `'/finalizar?item=../x'` e `'https://x.com'`.
  - Ela continua aceitando tudo o que aceitava antes, inclusive `/carrinho?etapa=revisao…`.
  - `checkoutFromReview('?etapa=revisao')==='/finalizar'`.
  - `checkoutFromReview('?item=a%2Fb')===null`.
  - `isCheckoutReturn('/finalizar?item=a%2Fb')===true`.
- [ ] **Passo 2:** rodar → FALHA.
- [ ] **Passo 3: implementar e ligar no `AccountPage`.**
  - `review` vira `isCheckoutReturn(returnTo)`.
  - O link volta para `returnTo` e diz **"Voltar ao fechamento"**.
  - O redirecionamento de endereços sem login usa `isCheckoutReturn`.
- [ ] **Passo 4:** `npm run test:shop`, `npx tsc -b` → PASSAM.
- [ ] **Passo 5: commit** `fix(conta): volta ao fechamento também no Comprar agora`.

### Tarefa 4: `useCheckout`, `/carrinho` enxuto e frete mais barato

**Arquivos:**
- Criar: `src/shop/finalizar/useCheckout.ts`
- Modificar: `src/shop/CartShipping.tsx` (`selected`), `src/shop/CartContents.tsx`, `src/shop/CartPage.tsx`

**Interfaces:**
- Consome: `cheapestOption` (Tarefa 1) e `checkoutFromReview` (Tarefa 3).
- Produz:
  ```ts
  export function useCheckout(only?: string): {
    rows, buyable, skipped, subtotal, eligible, cartKey,
    address?: Address, chooseAddress(id: string): void,
    postalCode: string, setTypedCep(cep: string): void,     // CEP digitado, só usado sem endereço
    shipping: ReturnType<typeof useShipping>,
    cpf: { value: string; digits: string; set(v: string): void },
    phone: { value: string; digits: string; set(v: string): void },
    coupon: { code: string | null; applied?: CouponPreview; busy: boolean; error: string; settled: boolean;
              enabled: boolean; apply(code: string): void; remove(): void; retry?: () => void },
    totals: { discount: number; total: number; needsReview: boolean; free: boolean },
    canPay: boolean, whatsappHref: string,
    paying: boolean, error: string, pay(): Promise<void>,
  }
  ```
  `coupon.enabled` vem por parâmetro: `useCheckout(only, { couponEnabled })`. A página só liga quando
  `progress.ready`.

- [ ] **Passo 1: mover sem mudar comportamento.**
  - Mover para o hook: a lógica de cupom (`couponCheck`, `pendingCoupon`, `changeCoupon`), CPF, celular,
    `checkout()` com a chave da simulação, e a montagem da mensagem do WhatsApp.
  - Linhas de origem: `CartContents.tsx:39-163` e `336-344`.
  - Nenhuma regra muda. Só a de quando o cupom é conferido: agora é `coupon.enabled`.
- [ ] **Passo 2:** em `useShipping`, `selected` passa a ser a opção preferida ou, se não houver, `cheapestOption(options)`.
- [ ] **Passo 3: `CartContents` sem o modo revisão.**
  - Sai o ramo `review`, o cupom e CPF/celular.
  - O botão principal diz **"Finalizar compra"** e leva a `/finalizar`, com `?item=` quando `only`. Sem login, leva
    ao login com `voltar=` para lá.
  - No carrinho lateral (`onClose`), quem não entrou vê acima do botão: "Para finalizar, entre na sua conta. Seu
    carrinho fica guardado."
  - O texto do botão para quem não entrou fica "Entrar para finalizar".
- [ ] **Passo 4:** `CartPage` com `?etapa=revisao` retorna `<Navigate to={checkoutFromReview(search)} replace />`.
- [ ] **Passo 5:** `npm run test:shop`, `npm run lint`, `npx tsc -b` → PASSAM. No navegador (`npm run dev`), `/carrinho`
  mostra o PAC marcado sozinho e não tem cupom.
- [ ] **Passo 6: commit** `refactor(loja): checkout num hook e carrinho sem revisão`.

### Tarefa 5: Carrinho lateral global, rota `/finalizar` e a transição

**Arquivos:**
- Modificar: `src/shop/ShopProvider.tsx` (estado do carrinho lateral), `src/shop/HeaderActions.tsx`,
  `src/shop/CartDrawer.tsx`, `src/App.tsx`
- Criar: `src/shop/finalizar/FinalizarPage.tsx` (por enquanto só o esqueleto), `src/shop/finalizar/finalizar.css`

**Interfaces (produz):**
- No `ShopState`: `cartOpen: boolean; openCart(): void; closeCart(): void`.
- `CartDrawer` passa a ser renderizado uma vez no `AppShell`, fora da `Navbar`. Ele fecha quando a rota muda.
- `navigate('/finalizar' + search, { state: { fromDrawer: true } })` é o sinal da transição.

- [ ] **Passo 1:** subir o estado do carrinho lateral para o `ShopProvider`. O `HeaderActions` usa `openCart`. O
  `<CartDrawer>` sai do `HeaderActions` e vai para o `AppShell`, dentro de `AnimatePresence`.
- [ ] **Passo 2:** a rota `/finalizar` (lazy) entra no `App.tsx`.
  - Em `/finalizar`, o `AppShell` não renderiza `Navbar` nem `Footer`.
  - Com `location.state?.fromDrawer`, o fade de entrada do `AnimatedRoutes` fica desligado.
- [ ] **Passo 3: transição no `CartDrawer`.**
  - O botão "Finalizar compra" do carrinho lateral, com login, liga `morphing`.
  - O painel anima `width` para `41vw` (no celular, `100%`) e `backgroundColor` para `#171a15`, em 0,75 s com
    `cubic-bezier(.16, 1, .3, 1)`. O conteúdo some em 0,3 s.
  - Em `onAnimationComplete`, navega com `fromDrawer` e fecha sem animação de saída.
  - Com `reduce`, navega direto.
- [ ] **Passo 4: esqueleto do `FinalizarPage`.**
  - Sem login: `<Navigate to={'/conta/entrar?voltar=' + encodeURIComponent('/finalizar' + search)} replace />`.
  - Carrinho vazio: estado vazio com "Explorar o catálogo".
  - Senão, duas colunas: `.finalizar-stage` à esquerda, com 41% de largura, e `.finalizar-form` à direita.
  - Com `fromDrawer`, a coluna escura já começa no lugar final e só a da direita entra (`translateX(60px)` → 0,
    0,8 s).
- [ ] **Passo 5:** `npm run lint`, `npx tsc -b`, `npm run test:shop` → PASSAM.
  - No navegador: o carrinho lateral abre pela navbar.
  - Clicar em "Finalizar compra" faz o painel crescer, escurecer e chegar a `/finalizar` sem piscar, sem navbar.
  - Recarregar `/finalizar` funciona.
- [ ] **Passo 6: commit** `feat(loja): rota /finalizar e passagem a partir do carrinho lateral`.

### Tarefa 6: Coluna "Seu pedido", etapas e barra de baixo

**Arquivos:**
- Criar: `src/shop/finalizar/OrderStage.tsx`, `src/shop/finalizar/CheckoutSteps.tsx`
- Modificar: `src/shop/finalizar/FinalizarPage.tsx`, `src/shop/finalizar/finalizar.css`

**Interfaces:**
- Consome: `useCheckout` (Tarefa 4), `checkoutProgress`/`actionLabel` (Tarefa 1), `arrivalLabel` (Tarefa 2) e
  `openCart` (Tarefa 5).
- Produz: a prop `stepRefs` com os elementos das boias, para a Tarefa 8:
  `onStops(stops: HTMLElement[]): void`.

- [ ] **Passo 1: `OrderStage`.**
  - Itens com foto (o `CartImage` de `CartContents` é exportado e reaproveitado).
  - Produtos, frete e cupom.
  - Total com contagem por `requestAnimationFrame`: 0,7 s, `1-(1-p)^3`.
  - "ou 3x de R$ X sem juros", só quando não é análise nem pedido zerado.
  - Faixa de chegada: "Chega até **{arrivalLabel}** pelo {serviço}, se pagar hoje.". Ela pisca uma vez quando o
    frete muda.
  - Marca "Usina **do Jet**" com link para `/` e o botão "Editar carrinho", que chama `openCart`.
  - Itens indisponíveis com o aviso de hoje.
  - Fundo com as curvas de nível do protótipo (`.topo`, opacidade 0,13).
  - Abaixo de 760 px, vira a barra `.mini` de 76 px, que expande para 74% da altura. Usar o CSS do protótipo.
- [ ] **Passo 2: `CheckoutSteps`.**
  - Quatro `<section>`, cada uma com boia, título e a linha do que falta. Textos exatos do spec, seção "As etapas".
  - Dados travado mostra o cartão `.locked` com o botão "Cadastrar endereço", que abre a janela da Tarefa 7.
  - Cupom e Pagamento ficam montados com `grid-template-rows: 0fr` e abrem quando `progress.ready` vira `true`
    (`ready` "gruda": guardar em estado e nunca voltar a esconder). Cupom aos 0 ms, pagamento aos 260 ms, 0,8 s cada.
  - O cupom usa o `CouponField` atual, sem `hint`.
  - Pagamento: as três garantias, os termos e o texto de análise ou de pedido zerado de hoje.
- [ ] **Passo 3: barra de baixo.**
  - `actionLabel(progress.next, totals)`, com a troca de texto animada (`translateY(100%)` → 0).
  - Em `pay`, ganha a classe `.pay` com o brilho que passa.
  - "Falta: {missing}" à esquerda, ou "Pagamento protegido" com cadeado.
  - O clique leva ao passo pendente: rola só a coluna da direita até a seção e foca o campo. Em `address`, abre a
    janela. Em `shipping-error`, chama `shipping.retry`. Em `pay`, chama `pay()`.
  - Com `canPay` falso, o botão vira o link do WhatsApp.
- [ ] **Passo 4:** `npm run lint`, `npx tsc -b`, `npm run test:shop` → PASSAM.
  - No navegador, com conta de teste e endereço salvo: Dados fica atual. Preencher CPF e celular revela cupom e
    pagamento. O botão vira "Pagar R$ …".
- [ ] **Passo 5: commit** `feat(loja): fechamento com etapas, resumo e barra de ação`.

### Tarefa 7: Entrega e janela de endereço

**Arquivos:**
- Criar: `src/shop/finalizar/AddressSheet.tsx`, `src/shop/finalizar/DeliveryStep.tsx`
- Modificar: `src/shop/AddressForm.tsx`, `src/shop/finalizar/progress.ts` (`newAddressId`),
  `tests/finalizar.test.mjs`

**Interfaces (produz):**
```ts
export function newAddressId(before: string[], after: { id: string }[]): string | undefined
// AddressForm: novas props opcionais
title?: string               // padrão continua 'Novo endereço' / 'Editar endereço'
// a busca do CEP roda quando o rascunho chega com CEP e sem rua (hoje ela é pulada se o CEP é igual ao do rascunho)
```

- [ ] **Passo 1: teste que falha.** `newAddressId(['a'], [{id:'a'},{id:'b'}])==='b'` e
  `newAddressId(['a'], [{id:'a'}])===undefined`.
- [ ] **Passo 2:** rodar → FALHA. Implementar. → PASSA.
- [ ] **Passo 3: `AddressForm`.**
  - A condição da busca vira `digits.length !== 8 || (digits === postalDigits(draft.postalCode) && draft.street)`.
  - Aceitar `title`.
  - Nenhum outro comportamento muda. A pílula Casa/Prédio e a obrigatoriedade de todos os campos ficam como estão.
- [ ] **Passo 4: `AddressSheet`.**
  - `<dialog>` com `showModal()`. No computador, centralizado. Abaixo de 760 px, gaveta de baixo com alça.
  - Animação: `translate(-50%,-46%) scale(.97)` → `translate(-50%,-50%)` em 0,55 s. No celular, `translateY(100%)`
    → 0.
  - Dentro, o `AddressForm` com `title="Para onde enviamos?"`.
  - O rascunho vem com `postalCode` = CEP digitado, `label:'Casa'`, `recipient:''` e `isDefault: addresses.length===0`.
  - Ao salvar: `action({ action:'saveAddress', address })`, depois `newAddressId` sobre os ids anteriores, depois
    `chooseAddress(id)`, depois fecha.
- [ ] **Passo 5: `DeliveryStep`.**
  - Sem endereço: o campo de CEP grande, que usa o CEP do frete estimado salvo (`readShippingDraft`).
  - Com CEP válido e cotação pronta, a janela abre **uma vez** sozinha, 650 ms depois. Com erro de frete, ela não
    abre.
  - Com endereços: cartões para escolher (o principal marcado) e "Cadastrar outro endereço".
  - Endereço recém-salvo entra com a animação `settle` do protótipo, com o anel laranja assentando.
  - O frete aparece em cartões, com a etiqueta "mais barato" e "Chega até {arrivalLabel}". Os erros usam
    `shipping.error`/`retry`.
- [ ] **Passo 6:** `npm run lint`, `npx tsc -b`, `npm run test:shop` → PASSAM.
  - No navegador, com conta sem endereço: CEP, depois frete, depois a janela abre com a rua.
  - Com "Prédio", o complemento fica obrigatório.
  - Salvar fecha a janela, o endereço aparece marcado e CPF e celular se abrem.
  - Fechar sem salvar deixa CPF e celular travados, com o botão.
- [ ] **Passo 7: commit** `feat(loja): endereço cadastrado no próprio fechamento`.

### Tarefa 8: A linha do jet

**Arquivos:**
- Criar: `src/shop/finalizar/wake.ts`, `src/shop/finalizar/WakeRoute.tsx`
- Teste: `tests/finalizar.test.mjs`

**Interfaces (produz):**
```ts
export function wakeX(y: number, stops: number[], cx: number, amp: number): number
// meia onda de seno entre boias, lado alternando: cx + (i % 2 ? -1 : 1) * amp * sin(PI * t)
export function wakePath(stops: number[], cx: number, amp: number, top: number, dx?: number): string // "M x y L …" a cada 5 px
```
`<WakeRoute stops={HTMLElement[]} target={jetStop} entrance={boolean} />`, posicionado em absoluto dentro de `.route`.

- [ ] **Passo 1: testes que falham.**
  - `wakeX(0,[0,100,200],20,15)===20`.
  - `wakeX(50,[0,100,200],20,15)===35`.
  - `wakeX(150,[0,100,200],20,15)===5`.
  - `wakePath` começa com `'M'` e termina na última boia.
- [ ] **Passo 2:** rodar → FALHA. Implementar. → PASSA.
- [ ] **Passo 3: `WakeRoute`.** Copiar o SVG e o CSS do protótipo:
  - curso pontilhado;
  - brilho, núcleo e duas espumas com `clipPath` até onde o jet chegou;
  - jet visto de cima (casco, faixa, banco, guidão, piloto) e borrifo.
  - O jet para 44 px antes da boia-alvo.
  - Interpolação por rAF, com `ease-in-out cubic` e duração `1300 + |Δy| * 0.6` ms. Na entrada, 1100 ms a partir de
    60 px acima da primeira boia.
  - Gira pela tangente.
  - `ResizeObserver` em `.route` refaz o traçado enquanto as seções crescem.
  - Amplitude de 22 px e escala 1,45. Abaixo de 760 px, 11 px e 1,05.
  - Com `reduce`, o jet vai direto para o ponto, sem borrifo nem espuma.
  - Boias: pulso na atual, visto desenhado e salto ao concluir (CSS do protótipo).
- [ ] **Passo 4:** `npm run lint`, `npx tsc -b`, `npm run test:shop` → PASSAM.
  - No navegador: o jet entra, para em Entrega, desce até Dados ao salvar o endereço e até Pagamento ao completar
    os dados.
  - Com "reduzir movimento" ligado no sistema, sem animação.
- [ ] **Passo 5: commit** `feat(loja): linha do jet no fechamento`.

### Tarefa 9: Produto, conta e pedidos (pontos 9 a 15)

**Arquivos:**
- Modificar: `src/shop/ProductShopActions.tsx`, `src/pages/Catalog.tsx:774-790`, `src/shop/AccountPage.tsx`,
  `server/shop/validation.mjs`, `server/shop/handler.mjs:20,193-225`
- Teste: `server/shop/handler.test.mjs`

**Interfaces:**
- Consome: `payDeadline` (Tarefa 2) e `openCart` (Tarefa 5).
- Produz:
  - Em `ProductShopActions`, troca `canAdd: boolean` por
    `blocked: null | 'size' | 'checking' | 'offline' | 'unpriced'` e `onNeedSize?: () => void`.
  - Ação `{ action:'resend', email }` → `{ ok:true }`.

- [ ] **Passo 1: teste que falha no servidor.** Em `handler.test.mjs`:
  - `post({ action:'resend', email:'cliente@exemplo.com' })` responde 200.
  - Grava uma chamada a `/auth/v1/resend` com `type:'signup'` e o e-mail.
  - Um e-mail inválido responde 400.
- [ ] **Passo 2:** rodar → FALHA.
- [ ] **Passo 3: implementar no servidor.**
  - `'resend'` entra em `authActions`, com o mesmo `throttleAuth`.
  - `readAction` valida o e-mail.
  - `authenticate` chama `client.auth.resend({ type:'signup', email, options:{ emailRedirectTo: redirectTo } })` e
    ignora a recusa de usuário inexistente.
  - Rodar → PASSA.
- [ ] **Passo 4: produto (pontos 9 a 12).**
  - `Catalog` calcula `blocked`: `'checking'` com catálogo carregando, `'offline'` indisponível, `'size'` sem
    tamanho, `'unpriced'` sem preço.
  - Os botões aparecem desativados com o aviso colado:
    - "Escolha o tamanho para continuar";
    - "Conferindo o estoque…";
    - "Não deu para conferir o estoque agora. Tente de novo em instantes." com link para o WhatsApp
      (`company.whatsappUrl`).
  - Com `'unpriced'`, os botões continuam escondidos, como hoje.
  - Clicar em desativado por tamanho chama `onNeedSize`. O seletor de tamanho ganha a classe `is-nudged` por 700 ms,
    com um pulso laranja.
  - Depois de adicionar: "Adicionado ao carrinho." mais os botões "Ver carrinho" (`openCart`) e "Continuar
    comprando" (limpa o aviso).
  - "Comprar agora" leva a `/finalizar?item=…`. Sem login, leva ao login com `voltar=` para lá.
  - Favorito sem login: balão ancorado no coração com "Entre na sua conta para salvar favoritos." e o link
    "Entrar" para `/conta/entrar?voltar=<produto>`. Fecha com `Esc` ou clique fora.
- [ ] **Passo 5: conta (pontos 13 a 15).**
  - Pedido `review`: o texto do spec (a equipe confere, e-mail ao aprovar, o botão aparece aqui, cancelado se não for
    conferido em 7 dias) mais a linha Enviado → Em análise → Aprovado → Pago, reaproveitando
    `.account-order-progress`.
  - Pedido aprovado sem pagamento:
    - ordenado primeiro na lista;
    - borda laranja;
    - `PayApprovedOrder` mostra "Pague até {payDeadline(approvedAt)}".
  - Cadastro com confirmação pendente:
    - "Enviamos um link para {email}. Não chegou? Olhe a caixa de spam.";
    - botão "Reenviar e-mail", liberado depois de 60 s com contagem no rótulo, que chama `resend`.
- [ ] **Passo 6:** `npm run test:shop`, `npm run lint`, `npx tsc -b` → PASSAM. Conferir no navegador.
- [ ] **Passo 7: commit** `feat(loja): produto, pedidos e cadastro mais claros`.

### Tarefa 10: Conferência final

- [ ] `npm run test:shop`, `npm run test:catalog`, `npm run lint` e `npm run build` → PASSAM.
- [ ] Atualizar `.catalogo-local/estoque.json` só com o ok do usuário (Tarefa à parte, fora do git).
- [ ] No navegador, com conta de teste, conferir no computador (1280 px) e no celular (390 px):
  - sem endereço, com um endereço e com dois de CEPs diferentes;
  - "Comprar agora", entrando e sem entrar;
  - cupom válido e inválido;
  - pedido acima de R$ 3.000;
  - pedido zerado;
  - `canPay` falso (WhatsApp);
  - "reduzir movimento".
- [ ] Mostrar ao usuário. **Não** enviar nem juntar na `main` sem o pedido dele.
