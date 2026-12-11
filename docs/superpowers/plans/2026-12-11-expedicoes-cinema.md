# Expedições cinematográficas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a página `/expedicoes` por um índice cinematográfico dos 6 destinos e criar uma página por destino (`/expedicoes/:slug`) que termina na próxima edição daquele destino.

**Architecture:** Os dados dos destinos ficam num módulo TypeScript puro (testável com `node --test`). Uma página-modelo React renderiza qualquer destino a partir desses dados. A transição índice→destino é uma camada DOM fixa, fora da árvore React, criada no clique e liberada pela página do destino quando a foto da abertura está pronta. O WebGL fica só no efeito de poeira da Serra Negra, carregado sob demanda.

**Tech Stack:** React 19, react-router 7, framer-motion 12, CSS puro por página (padrão do projeto), WebGL2 sem biblioteca, testes com `node --test` importando `.ts` direto (Node 24).

**Spec:** [docs/superpowers/specs/2026-12-11-expedicoes-cinema-design.md](../specs/2026-12-11-expedicoes-cinema-design.md). Protótipo aprovado: `.superpowers/brainstorm/279-1797014243/content/cinema-v3.html` (estrutura, ritmo, valores de CSS) e `efeitos-webgl.html` (shader `poeira`). Leia os dois antes de cada tarefa de UI; copie os valores de lá.

## Global Constraints

- Branch `feat/expedicoes-cinema`. Não fazer merge em `main`.
- Nenhuma dependência nova no `package.json`. Conversão de imagem com `npx -y sharp-cli` (uso pontual, sem salvar).
- Fundo `#050505`; laranja `var(--orange)` do site (`#f26a1b` no protótipo); display em Bebas Neue e texto em Inter, que já são carregadas em `index.css`.
- Curvas: entrada `cubic-bezier(.23,1,.32,1)` e corte/transição `cubic-bezier(.76,0,.24,1)`.
- No máximo um trecho preso ao scroll por página: a abertura, com `height: 165vh`.
- `prefers-reduced-motion`: sem scroll suavizado, sem WebGL e transições quase instantâneas.
- WebGL: DPR no máximo 1,5, desenha só com o canvas visível (IntersectionObserver), e sem WebGL2 mostra a foto parada.
- Não inventar fatos. Data, vagas, roteiro e texto dos dias usam a constante `PROVISIONAL` do Task 1 até o dono mandar o conteúdo real. Fatos que já existem em `src/pages/Expeditions.tsx` (duração, grupo, estado, descrição, fotos) são copiados como estão.
- Botão de inscrição: aponta para o WhatsApp (`upcomingExpedition.whatsapp` em `src/config/upcomingExpedition.ts`, com a mensagem trocada pelo nome do destino).
- Textos da interface em português, frases normais (sem caixa-alta forçada em rótulos e sem `→` no fim de botões, exceto o "← Expedições" do protótipo).
- Verificação de cada tarefa de UI: `npm run build` sem erro, `npm run lint` sem erro novo e conferência no navegador em 1280×800 e 375×812.

## Review Focus

1. **Acesso direto ou recarregar** `/expedicoes/capitolio`, sem passar pelo índice: a abertura aparece normal e nenhuma camada de transição fica presa. Coberto no Task 5, Step 6.
2. **Slug desconhecido** (`/expedicoes/xyz`): mostra o `NotFound` do site, sem tela vazia. Coberto no Task 3, Step 5 (teste de `getDestination`) e no Step 8 (navegador).
3. **Foto da abertura que não carrega ou demora:** a camada de transição se solta sozinha em até 1500 ms. Coberto no Task 5, Step 6.
4. **Voltar do navegador** logo depois de abrir um destino: o índice volta inteiro, sem a faixa de foto presa e com a opacidade normal. Coberto no Task 5, Step 6.
5. **Aparelho de toque** (sem hover): tocar numa linha abre o destino direto, o carrossel arrasta com o dedo e o seletor de dias funciona com teclado. Coberto nos Tasks 4 e 5.

---

### Task 1: Dados dos destinos e imagens otimizadas

**Files:**
- Create: `src/config/expeditions.ts`
- Modify: `src/config/routes.ts`, `package.json` (script `test:expeditions`)
- Create: `public/images/Campos/image1.webp` … `image6.webp`, `public/images/monte-verde-realizada.webp`, `public/images/serra-negra-capa.webp` (convertidas das PNGs, qualidade 82, largura máxima 2400)
- Test: `tests/expeditions.test.mjs`

**Interfaces:**
- Produces (`src/config/routes.ts`):
  - `export const expeditionPath = (slug: string) => \`/expedicoes/${slug}\``
  - `EXPEDITION_PATH` continua `'/expedicoes/serra-negra'`
  - `export const NEXT_EDITION_ID = 'proxima-edicao'`
  - `export const LEGACY_REDIRECTS: Record<string, string>`
  - `REGISTRATION_TARGET` passa a ser `` `${EXPEDITION_PATH}#${NEXT_EDITION_ID}` ``
  - Remove `MONTE_VERDE_ARCHIVE`, `REGISTRATION_PATH`, `REGISTRATION_SECTION_ID` e `MONTE_VERDE_PATH` se nenhum arquivo além de `App.tsx` e `ExpedicaoForm.tsx` usar. Em `ExpedicaoForm.tsx`, troque por constantes locais (o formulário não tem rota hoje).
- Produces (`src/config/expeditions.ts`):
  ```ts
  export type ExpeditionMode = 'por mar' | 'serra' | 'off-road'
  export interface ExpeditionDay { label: string; text: string; photos: string[] }
  export interface NextEdition { dateLabel: string; spotsLabel: string; signupUrl: string }
  export interface Destination {
    slug: string; ord: string; name: string; titleLines: string[];
    state: string; mode: ExpeditionMode; description: string;
    cover: string; coverPosition?: string;
    facts: { label: string; value: string }[];
    status: 'realizada' | 'proxima';
    days: ExpeditionDay[];   // "Como foi" (realizada) ou roteiro (proxima)
    gallery: string[];       // galeria (realizada) ou carrossel (proxima)
    nextEdition: NextEdition;
    effect?: 'poeira';
  }
  export const PROVISIONAL = 'a confirmar'
  export const DESTINATIONS: Destination[]
  export function getDestination(slug: string): Destination | undefined
  export function splitIntoDays(photos: string[], count: number): string[][]
  ```

- [ ] **Step 1: Converter as PNGs para WebP**

Run: `npx -y sharp-cli -i "public/images/Campos/*.png" -o public/images/Campos/ -f webp -q 82 resize 2400 --withoutEnlargement`. Repita para `public/images/monte-verde-realizada.png` e `public/images/serra-negra-capa.png`.
Expected: os 8 `.webp` existem, cada um abaixo de 900 KB. Mantenha as PNGs, porque a home e outras páginas podem usar.

- [ ] **Step 2: Escrever o teste que falha** `tests/expeditions.test.mjs`

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync } from 'node:fs'
import { DESTINATIONS, getDestination, splitIntoDays, PROVISIONAL } from '../src/config/expeditions.ts'
import { LEGACY_REDIRECTS, expeditionPath, REGISTRATION_TARGET } from '../src/config/routes.ts'

const onDisk = p => existsSync(new URL('../public' + decodeURI(p), import.meta.url))

test('seis destinos na ordem cronológica, slugs únicos', () => {
  assert.deepEqual(DESTINATIONS.map(d => d.slug),
    ['angra-paraty', 'capitolio', 'sao-sebastiao-ilhabela', 'campos-do-jordao', 'monte-verde', 'serra-negra'])
  assert.deepEqual(DESTINATIONS.map(d => d.ord), ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'])
})
test('só a Serra Negra é próxima e só ela tem poeira', () => {
  assert.deepEqual(DESTINATIONS.filter(d => d.status === 'proxima').map(d => d.slug), ['serra-negra'])
  assert.deepEqual(DESTINATIONS.filter(d => d.effect).map(d => d.slug), ['serra-negra'])
})
test('toda imagem referenciada existe em public/', () => {
  for (const d of DESTINATIONS)
    for (const p of [d.cover, ...d.gallery, ...d.days.flatMap(x => x.photos)]) assert.ok(onDisk(p), `${d.slug}: ${p}`)
})
test('capas não são artes de divulgação com texto (exceto Monte Verde e Serra Negra, provisórias)', () => {
  assert.ok(!getDestination('campos-do-jordao').cover.includes('Expedi'))
  assert.ok(!getDestination('angra-paraty').cover.includes('CAPA'))
})
test('fatos reais preservados', () => {
  assert.deepEqual(getDestination('capitolio').facts.map(f => f.value), ['8 dias, 7 noites', '20 pessoas', 'Minas Gerais'])
  assert.equal(getDestination('angra-paraty').days.length, 4)
})
test('próxima edição sem dado real fica marcada como provisória', () => {
  for (const d of DESTINATIONS) assert.match(d.nextEdition.dateLabel, new RegExp(PROVISIONAL))
  assert.match(getDestination('serra-negra').nextEdition.signupUrl, /^https:\/\/wa\.me\//)
})
test('slug desconhecido', () => assert.equal(getDestination('xyz'), undefined))
test('splitIntoDays divide em blocos contíguos sem perder fotos', () => {
  assert.deepEqual(splitIntoDays(['a','b','c','d','e'], 2), [['a','b','c'], ['d','e']])
  assert.deepEqual(splitIntoDays(['a'], 3), [['a'], [], []])
  assert.deepEqual(splitIntoDays([], 2), [[], []])
})
test('URLs antigas apontam para as páginas novas', () => {
  assert.equal(LEGACY_REDIRECTS['/expedicoes/monte-verde-2026'], expeditionPath('monte-verde'))
  assert.equal(LEGACY_REDIRECTS['/expedicoes/monte-verde-2026/inscricao'], REGISTRATION_TARGET)
  assert.equal(LEGACY_REDIRECTS['/inscricao'], REGISTRATION_TARGET)
  assert.equal(LEGACY_REDIRECTS['/expedicoes/campos-do-jordao-2026'], expeditionPath('campos-do-jordao'))
  assert.equal(LEGACY_REDIRECTS['/expedicoes/campos-do-jordao-2026/inscricao'], `${expeditionPath('campos-do-jordao')}#proxima-edicao`)
  assert.equal(REGISTRATION_TARGET, '/expedicoes/serra-negra#proxima-edicao')
})
```

- [ ] **Step 3: Rodar o teste e confirmar que falha**

Run: `node --test tests/expeditions.test.mjs`
Expected: FAIL com `Cannot find module` em `expeditions.ts`.

- [ ] **Step 4: Implementar `src/config/expeditions.ts` e as mudanças em `routes.ts`**

- Copie os fatos de `EXPEDITIONS` em `src/pages/Expeditions.tsx`: descrição, duração, `spots` vira o fato "Grupo" (`'14 pessoas'`) e a lista de fotos vira `gallery`. Os fatos ficam na ordem Duração, Grupo e Onde; omita Grupo quando não existir.
- `cover`:
  - Angra: `/images/Angra/FOTO%202.webp`
  - Capitólio: `/images/Capitolio/FOTO%201.webp`
  - São Sebastião: `/images/S%C3%A3o-Sebasti%C3%A3o/FOTO%203.webp`
  - Campos: `/images/Campos/image2.webp`
  - Monte Verde: `/images/monte-verde-realizada.webp`
  - Serra Negra: `/images/serra-negra-capa.webp`
  - Use os `position` de `HERO_SLIDES` como `coverPosition`.
- `days` dos destinos realizados: N dias conforme a duração (Angra 4, Capitólio 8, São Sebastião 4, Campos 3, Monte Verde 3). Rótulo `Dia 1`…, `text: \`Texto do dia ${PROVISIONAL}\``. Fotos vêm de `splitIntoDays(gallery sem a arte de capa, N)`; o dia sem foto herda a `cover` no componente, não nos dados.
- Serra Negra: `status: 'proxima'`, `days: []` (roteiro ainda não existe), `gallery: [cover]`, `effect: 'poeira'`, fatos `Tipo: Off-road` e `Onde: São Paulo`.
- `nextEdition`:
  - `dateLabel: \`Data ${PROVISIONAL}\``
  - `spotsLabel: \`Vagas ${PROVISIONAL}\``
  - `signupUrl`: `https://wa.me/5511964467000?text=` + `encodeURIComponent(\`Olá! Tenho interesse na próxima Expedição ${name} e gostaria de receber as informações sobre data, roteiro e vagas.\`)`
- Normalize caminhos: todos começam com `/` (os de Campos hoje não começam) e as PNGs convertidas apontam para o `.webp`. Monte Verde: `gallery: []`, dias sem fotos.
- Arte de capa com texto (`CAPA ANGRA`, `SAO SEBAS X ILHABELA FOTOS SITE`, `Expedição4.jpeg`): fica fora de `cover` e de `days`. Pode continuar em `gallery`.
- Adicione `"test:expeditions": "node --test tests/expeditions.test.mjs"` no `package.json`.

- [ ] **Step 5: Rodar os testes**

Run: `npm run test:expeditions && npx tsc -b`
Expected: todos PASS e nenhum erro de tipo. Se `tsc` reclamar de constantes removidas de `routes.ts`, corrija os importadores (`App.tsx`, `TopBar.tsx`, `ExpedicaoForm.tsx`), mantendo em `App.tsx` as rotas antigas apontando para os mesmos destinos (o Task 3 troca por `LEGACY_REDIRECTS`).

- [ ] **Step 6: Commit**

```bash
git add src/config tests/expeditions.test.mjs package.json public/images src/App.tsx src/components/TopBar.tsx src/pages/ExpedicaoForm.tsx
git commit -m "feat(expedicoes): dados por destino, redirecionamentos e imagens em webp"
```

---

### Task 2: Faixa de foto e camada de transição

**Files:**
- Create: `src/expeditions/reelBand.ts`, `src/expeditions/openTransition.ts`
- Test: `tests/expeditions.test.mjs` (adicionar)

**Interfaces:**
- Produces:
  - `bandInset(rect: { top: number; bottom: number }, viewportHeight: number): string`, que retorna `` `inset(${top}px 0px ${vh - bottom}px 0px)` ``, com top e bottom presos a [0, vh].
  - `HIDDEN_BAND = 'inset(50% 0px 50% 0px)'`
  - `playOpen(from: string, src: string, position?: string): Promise<void>` cria uma `<div>` fixa (z-index 80) com a imagem e anima o clip-path de `from` para `inset(0px 0px 0px 0px)`, com escala 1.12 até 1, em 1000 ms e `cubic-bezier(.76,0,.24,1)`, via Web Animations. Ela resolve quando a animação termina e deixa a camada na tela.
  - `releaseOpen(): void` remove a camada com fade de 250 ms. É idempotente.
  - `playOpen` agenda `releaseOpen()` automático 1500 ms depois de a animação terminar.
  - Com `prefers-reduced-motion`, `playOpen` resolve na hora, sem animar.
  - `playCurtain(): Promise<void>`: camada preta fixa (z-index 85) que vai de opacidade 0 a 1 em 450 ms com a curva de corte e resolve. `releaseOpen()` também a remove (fade de 300 ms). O "← Expedições" usa antes de navegar.

- [ ] **Step 1: Teste que falha**

```js
import { bandInset, HIDDEN_BAND } from '../src/expeditions/reelBand.ts'
test('bandInset recorta a faixa da linha', () => {
  assert.equal(bandInset({ top: 200, bottom: 320 }, 800), 'inset(200px 0px 480px 0px)')
  assert.equal(bandInset({ top: -40, bottom: 60 }, 800), 'inset(0px 0px 740px 0px)')
  assert.equal(HIDDEN_BAND, 'inset(50% 0px 50% 0px)')
})
```

- [ ] **Step 2: Rodar e confirmar FAIL** (`npm run test:expeditions`, módulo não encontrado)
- [ ] **Step 3: Implementar os dois arquivos** conforme as Interfaces. `openTransition.ts` só usa DOM, sem React. Use `img.decode()` antes de animar e não deixe uma falha de decode impedir a abertura.
- [ ] **Step 4: Rodar** `npm run test:expeditions && npx tsc -b`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(expedicoes): faixa de foto e camada de transição`

---

### Task 3: Página do destino (abertura, próxima edição, rotas)

**Files:**
- Create: `src/pages/ExpeditionDestination.tsx`, `src/pages/ExpeditionDestination.css`
- Modify: `src/App.tsx` (rotas), `src/components/Navbar.tsx:146-148` (`isHero`), `src/components/TopBar.tsx`
- Delete: `src/pages/UpcomingExpedition.tsx`, `src/pages/UpcomingExpedition.css`

**Interfaces:**
- Consumes: `getDestination`, `Destination` (Task 1); `releaseOpen` (Task 2); `NEXT_EDITION_ID`, `LEGACY_REDIRECTS` (Task 1).
- Produces: `export default function ExpeditionDestination()`, que lê `:slug` via `useParams`. A seção do meio fica num slot: o Task 4 preenche `<DestinationStory destination={d} />` neste mesmo arquivo.

- [ ] **Step 1: Rotas em `App.tsx`**
  - Troque a rota `EXPEDITION_PATH` e as `Navigate` antigas por `<Route path="/expedicoes/:slug" element={<ExpeditionDestination />} />`.
  - Para as URLs antigas, use `Object.entries(LEGACY_REDIRECTS).map(([from, to]) => <Route key={from} path={from} element={<Navigate to={to} replace />} />)`, declaradas antes da rota `:slug`.
  - Em `pageImports`, a chave `EXPEDITION_PATH` passa a importar `./pages/ExpeditionDestination`.
  - `MAIN_ROUTES` continua com `EXPEDITION_PATH`.
- [ ] **Step 2: Navbar.** `isHero` passa a ser verdadeiro também para `location.pathname.startsWith('/expedicoes/')`, porque toda página de destino abre escura.
- [ ] **Step 3: Implementar a abertura.**
  - Siga `#open` do protótipo: `section` com 165vh, `div` sticky de 100svh e a foto `cover` com `fetchPriority="high"` e `object-position` = `coverPosition`.
  - Gradiente e camada escura conforme o protótipo. O título usa `titleLines`, uma linha por `span` com máscara, e entra quando a imagem decodifica (classe `ready`).
  - Os fatos aparecem com atraso de 0.35s.
  - Scroll: mesma conta do protótipo (escala `1 + p*.12`, `translateY(p*-3%)`, escuro `p*.85`, créditos sobem 40px e somem), usando `useScroll({ target })` + `useTransform` do framer-motion, sem loop próprio.
  - Botão de vidro "← Expedições": no clique, `await playCurtain()` e depois `navigate('/expedicoes')`. O índice chama `releaseOpen()` ao montar.
  - Granulação fixa por cima da página: SVG feTurbulence do protótipo, opacidade .065, `animation: none` com movimento reduzido.
  - Quando a imagem decodifica, chamar `releaseOpen()`.
- [ ] **Step 4: Implementar a próxima edição.**
  - `section id={NEXT_EDITION_ID}` como `.next` do protótipo: tarjas pretas de 9vh, foto ao fundo com opacidade .28 e grayscale .4.
  - Linha de cima: "Próxima edição de {name}", ou "Primeira edição" se `status === 'proxima'`.
  - `dateLabel` em display enorme. Se contiver `PROVISIONAL`, usar cor `#ffffff55`.
  - Botão pop "Quero me inscrever" é um `<a href={signupUrl} target="_blank" rel="noopener noreferrer">`. Ao lado, `spotsLabel`.
- [ ] **Step 5: Slug desconhecido.** Se `getDestination` retornar `undefined`, renderizar o mesmo `NotFound` que `App.tsx` usa (exporte-o ou mova-o para `src/pages/NotFound.tsx`).
- [ ] **Step 6: TopBar.** Ela já importa `REGISTRATION_TARGET`; confirme que o link resolve para a Serra Negra na seção da próxima edição. O `ScrollToTop` do `App.tsx` já rola até o hash.
- [ ] **Step 7: Apagar `UpcomingExpedition.*`.** Depois, `grep -r UpcomingExpedition src` deve retornar vazio.
- [ ] **Step 8: Verificar.**
  - Run: `npm run build && npm run lint && npm run test:expeditions`. Expected: tudo sem erro.
  - Run: `npm run dev`. Abra `/expedicoes/capitolio`, `/expedicoes/serra-negra`, `/expedicoes/xyz` (NotFound), `/inscricao` (cai na Serra Negra, na próxima edição) e `/expedicoes/monte-verde-2026` (cai em `/expedicoes/monte-verde`).
  - Faça isso em 1280×800 e em 375×812.
- [ ] **Step 9: Commit** `feat(expedicoes): página por destino com abertura e próxima edição`

---

### Task 4: Meio da página: "Como foi", galeria, "O que esperar" e carrossel

**Files:**
- Modify: `src/pages/ExpeditionDestination.tsx`, `src/pages/ExpeditionDestination.css`

**Interfaces:**
- Consumes: `Destination.days`, `Destination.gallery`, `status`.
- Produces: `DestinationStory({ destination }: { destination: Destination })`, `DaySelector({ days, fallbackPhoto, heading, lead }: {...})`, `Gallery({ photos })`, `Carousel({ photos })`.

- [ ] **Step 1: `DaySelector`.**
  - Siga `.story` do protótipo: duas colunas no desktop e uma no celular, com a foto em cima.
  - Os botões ficam num `role="tablist"`, cada um com `role="tab"` e `aria-selected`. As setas ←/→ do teclado trocam o dia.
  - A foto troca com fusão (opacidade .9s com a curva de corte e escala 1.06 até 1).
  - O dia sem foto mostra `fallbackPhoto` (a `cover`).
  - Se houver mais de uma foto no dia, mostre só a primeira. A galeria mostra o resto.
- [ ] **Step 2: `Gallery`.**
  - Não renderiza com 0 fotos (Monte Verde até chegarem as fotos).
  - Colunas `columns: 3 260px`.
  - Cada `figure` entra com clip-path de baixo para cima quando 18% dela fica visível, usando `useInView` do framer-motion com `once: true`.
  - Atraso de `(i % 3) * 90ms`.
  - As imagens usam `loading="lazy"`.
- [ ] **Step 3: `Carousel`.**
  - É um trilho horizontal com `drag="x"` do framer-motion, preso às bordas, mais setas anterior/próxima no desktop.
  - Não renderiza com menos de 2 fotos.
- [ ] **Step 4: `DestinationStory`.**
  - Destino `realizada`: `DaySelector` com heading "Como foi" e lead = `description`, depois `Gallery(gallery)`.
  - Destino `proxima`: heading "O que esperar" e lead = `description`.
    - Se `days.length`, mostra `DaySelector` com o roteiro. Senão, um parágrafo "Roteiro {PROVISIONAL}".
    - Depois, `Carousel(gallery)`.
- [ ] **Step 5: Verificar.**
  - Run: `npm run build && npm run lint`.
  - No navegador, em `/expedicoes/angra-paraty`: o Dia 2 troca a foto; Tab + setas funcionam; a galeria sobe ao rolar.
  - Em `/expedicoes/serra-negra`: aparece "O que esperar" com "Roteiro a confirmar"; o carrossel fica escondido, porque só há 1 foto.
  - Em 375×812, o carrossel arrasta quando houver 2+ fotos. Teste trocando temporariamente o `gallery` e desfaça antes do commit.
- [ ] **Step 6: Commit** `feat(expedicoes): como foi, galeria e o que esperar`

---

### Task 5: Índice `/expedicoes`

**Files:**
- Rewrite: `src/pages/Expeditions.tsx`, `src/pages/Expeditions.css` (substitui todo o conteúdo atual)

**Interfaces:**
- Consumes: `DESTINATIONS`, `expeditionPath` (Task 1); `bandInset`, `HIDDEN_BAND`, `playOpen` (Task 2).

- [ ] **Step 1: Estrutura.**
  - Ao montar, chamar `releaseOpen()` (fecha a cortina do "← Expedições"). Mesma granulação fixa do Task 3.
  - Siga `#index` do protótipo:
    - título "Expedições";
    - apoio "Seis destinos, cada um com sua história e sua próxima data. Escolha um.";
    - lista de botões com ordinal, nome em display e meta.
  - A meta é "Próxima expedição" em laranja na Serra Negra e "Próxima data {PROVISIONAL}" nos outros, seguida de `{state}, {mode}`.
  - No celular, a meta desce para baixo do nome.
- [ ] **Step 2: Faixa de foto no hover.**
  - Só com `matchMedia('(hover:hover)')`.
  - Uma camada fixa com uma `<img>` por destino. A ativa tem opacidade 1 e escala 1.
  - `clip-path = bandInset(row.getBoundingClientRect(), innerHeight)` com transição .7s. Ela é recalculada no scroll enquanto houver linha ativa.
  - As outras linhas ficam com opacidade .28. Ao sair da lista, volta para `HIDDEN_BAND`.
  - `focus` faz o mesmo que hover.
- [ ] **Step 3: Clique.**
  - `await playOpen(bandInset(rect, innerHeight), d.cover, d.coverPosition)` e depois `navigate(expeditionPath(d.slug))`. A página do destino chama `releaseOpen()` (Task 3).
  - Bloqueie um segundo clique enquanto abre.
  - Em toque, o `rect` é o da própria linha, igual.
- [ ] **Step 4: Fundo escuro.** O `Navbar` já trata `/expedicoes` como hero transparente. Confirme o contraste do menu sobre `#050505`.
- [ ] **Step 5: Remover o código morto.** Saem a galeria em diálogo, o hero com slides e o `upcomingExpedition` importado nesta página. `src/config/upcomingExpedition.ts` continua existindo, porque o Navbar usa.
- [ ] **Step 6: Verificar (Review Focus 1, 3 e 4).**
  - Run: `npm run build && npm run lint`.
  - No navegador:
    - **Hover:** o hover em cada linha mostra a foto só na faixa.
    - **Abrir:** clicar em Capitólio abre a faixa até a tela cheia e cai na página sem piscar branco.
    - **Voltar:** o botão Voltar do navegador logo em seguida mostra o índice inteiro, com opacidade 1, sem faixa presa.
    - **Recarregar:** recarregar `/expedicoes/capitolio` não mostra camada nenhuma.
    - **Imagem que não carrega:** com o DevTools em "Slow 3G" e a imagem bloqueada, a camada some sozinha em ≤1,5s depois da animação.
    - **Celular:** em 375×812, tocar numa linha abre o destino.
- [ ] **Step 7: Commit** `feat(expedicoes): índice cinematográfico com abertura pela faixa da foto`

---

### Task 6: Efeito de poeira da Serra Negra

**Files:**
- Create: `src/expeditions/DustEffect.tsx`
- Modify: `src/pages/ExpeditionDestination.tsx` (carrega com `lazy()` quando `destination.effect === 'poeira'`)

**Interfaces:**
- Produces: `export default function DustEffect({ src, position }: { src: string; position?: string })`, um `<canvas>` absoluto por cima da foto da abertura. Ele desenha a própria foto como textura, então a `<img>` continua embaixo como fallback.

- [ ] **Step 1: Portar o shader.**
  - Copie `VERT`, `COMMON` e `FX.poeira` de `efeitos-webgl.html`, na versão aprovada: névoa `smoothstep(.3,.9,f)*smoothstep(.85,.1,v.y)`, cor `vec3(.9,.8,.66)`, mistura `.7`.
  - Copie também o laço de 3 camadas de grãos, o tremor perto do chão, o empurrão do cursor e a suavização do mouse (`.08`) e do hover (`.05`).
- [ ] **Step 2: Fallbacks.**
  - Sem WebGL2, sem compilar, com `prefers-reduced-motion` ou com `webglcontextlost`: o componente retorna `null` e fica a `<img>`.
  - DPR no máximo 1,5. `requestAnimationFrame` só roda com o canvas visível (IntersectionObserver).
  - No unmount, `cancelAnimationFrame`, remover listeners e `gl.getExtension('WEBGL_lose_context')?.loseContext()`.
  - Toque: `pointermove` + `pointerdown` empurram a poeira; `touch-action: pan-y` deixa o scroll funcionar.
- [ ] **Step 3: Verificar.**
  - Run: `npm run build && npm run lint`.
  - Em `/expedicoes/serra-negra`: a poeira aparece e o cursor a empurra.
  - No DevTools → Rendering → `prefers-reduced-motion: reduce`, fica só a foto.
  - Saia e volte 5 vezes; o console não mostra aviso de "too many WebGL contexts".
  - Abra `/expedicoes/capitolio` e confirme na aba Network que nenhum chunk do `DustEffect` foi baixado.
- [ ] **Step 4: Commit** `feat(expedicoes): poeira em WebGL na abertura da Serra Negra`

---

### Task 7: Passada final

- [ ] **Step 1:** Run `npm run build && npm run lint && npm run test:expeditions && npm run test:shop`. Expected: tudo PASS.
- [ ] **Step 2:** Navegue pelo site inteiro a partir da home. Confira os links "Expedições" do Navbar e do Footer, os links de expedição da Home (`EXPEDITION_PATH`) e o "Garantir vaga" da TopBar. Faça isso em 1280×800 e 375×812.
- [ ] **Step 3:** `grep -rn "PROVISIONAL\|a confirmar" src` lista onde falta conteúdo real. Cole essa lista no resumo para o dono.
- [ ] **Step 4: Commit** de ajustes, se houver: `fix(expedicoes): ajustes da passada final`
