# Expedições cinematográficas: índice e uma página por destino

Data: 2026-12-11 · Branch: `feat/expedicoes-cinema`

## Intenção

O dono do projeto vê o site como um filme: a pessoa se encanta com o que vê e então se inscreve. Hoje a página `/expedicoes` é a parte mais feia do site: ela troca do escuro da home para um creme claro, esconde as fotos reais atrás de um clique e usa as artes de divulgação (com texto embutido na imagem) como capa. Os efeitos atuais (recorte de imagem no scroll) parecem imagem cortada.

O objetivo é refazer as expedições como uma experiência cinematográfica, bonita e fluida, inclusive no celular, que leve a pessoa da memória (o que a Usina viveu em cada destino) até a próxima data daquele destino e à inscrição.

## Metas

- Página índice `/expedicoes` com os 6 destinos, no tom escuro do resto do site.
- Uma página por **destino** (não por edição): Angra × Paraty, São Sebastião × Ilhabela, Capitólio, Campos do Jordão, Monte Verde, Serra Negra.
- Cada página termina na **próxima edição daquele mesmo destino**: data, vagas e o botão de inscrição. Todos os destinos têm próxima data (o dono vai passar as datas).
- A página inteira é cinematográfica (transições, ritmo, tipografia), não só as fotos.
- Cada destino pode ter um efeito visual próprio na abertura; a estrutura é a mesma para todos.
- Rápido de carregar, inclusive com vídeo no futuro.

## Fora do escopo agora (vem depois, cada um com sua conversa)

- Novo visual do formulário de inscrição ([ExpedicaoForm.tsx](../../../src/pages/ExpedicaoForm.tsx)). Os campos continuam os mesmos; os ícones de jet e quadri ficam, mais animados.
- Pagamento da inscrição pelo Mercado Pago. Precisa de uma parte nova no servidor (vagas, acompanhantes); só reaproveita a conexão do Mercado Pago da loja.
- Vídeos e conteúdo novo (roteiro por dia, fotos novas). A estrutura fica pronta para receber.
- A seção "Próxima expedição" da home.

## Anti-metas (falha mesmo se funcionar)

- Parecer "feito por IA" ou tosco: brilho neon, distorção em cima de pessoas, efeito em tudo. Na prova de conceito, dois de três efeitos de filtro sobre foto foram rejeitados por isso; só a poeira da Serra Negra foi aprovada.
- Scroll cansativo. Na prova de conceito, uma página com quatro trechos presos ao scroll foi rejeitada. Regra: **no máximo um momento preso ao scroll por página** (a abertura, cerca de 1,5 tela de altura).
- Site pesado. O dono já teve um site que demorava a carregar fotos mesmo num notebook bom.
- Tela preta ou vazia enquanto carrega (a página atual fica preta alguns segundos no hero).
- Inventar conteúdo: datas, vagas, roteiro e frases dos dias vêm do dono. Até lá, texto provisório claramente marcado.

## Abordagens consideradas

1. **Só framer-motion + filtros CSS.** Leve, mas não entrega o "uau" que o dono quer.
2. **WebGL de verdade (estilo profitize.com.br/build).** Escolhida pelo dono ("acho MUITO FODA isso que o profitize faz"), com framer-motion nas coisas menores. Cuidado explícito: sofisticado, não tosco.
3. **Misto, WebGL só na abertura.** Era a recomendação inicial.

**Decisão:** WebGL para os efeitos de assinatura de cada destino, framer-motion para transições e microinterações. Na prática, o WebGL fica restrito à abertura de cada página (mesmo uso do Profitize), carregado só na página daquele destino.

Lição das referências: no Profitize o encanto não vem de filtro sobre foto, e sim de uma história presa ao scroll (voo de drone, plano contínuo, íris que abre), com tipografia grande e silêncio em volta. As páginas seguem essa linha.

## Protótipo aprovado

O dono aprovou o ritmo e a estrutura do protótipo 3: `.superpowers/brainstorm/279-1797014243/content/cinema-v3.html` (não versionado; abrir pelo servidor do companheiro visual ou direto no navegador, ajustando os caminhos `/files/` para as imagens em `public/images`). O efeito de poeira aprovado está em `efeitos-webgl.html` (shader `poeira`) na mesma pasta.

## Desenho

### Índice `/expedicoes`

- Fundo escuro (#050505), granulação leve por cima (SVG feTurbulence, opacidade cerca de 0,065).
- Título "Expedições" grande em Bebas Neue (fonte de display que o site já usa) e uma linha de apoio.
- Lista dos 6 destinos como créditos de filme: ordinal (1ª a 6ª, porque é uma sequência cronológica real), nome enorme, e à direita estado + tipo (por mar, serra, off-road) e o status da próxima data. Serra Negra destacada em laranja (`--orange` do site) como próxima expedição.
- **Desktop (hover):** a foto do destino aparece só na faixa da linha (uma única camada fixa com `clip-path: inset(...)` calculado pela posição da linha) e as outras linhas apagam para cerca de 28% de opacidade.
- **Clique:** essa faixa se abre até a tela cheia (clip-path da faixa até `inset(0)`, com a foto indo de escala 1,12 para 1, cerca de 1s, `cubic-bezier(.76,0,.24,1)`) e vira a abertura da página do destino, sem tela branca. No celular, o toque abre direto pela mesma faixa.

### Página do destino `/expedicoes/:slug`

Ordem fixa:

1. **Abertura (único trecho preso ao scroll, cerca de 165vh).** Foto (no futuro vídeo) em tela cheia. O título entra linha a linha por máscara e logo abaixo vêm três dados (duração, grupo, onde). Ao rolar, a imagem avança devagar (escala até 1,12), escurece e os créditos sobem e somem. O efeito WebGL do destino vive aqui. Botão de vidro "← Expedições" fixo no topo (blur 14px saturate 1.7).
2. **Como foi.** Texto curto + seletor de dias (botões Dia 1…Dia N). Tocar num dia troca a foto com fusão (opacidade + leve escala). Sem scroll preso.
3. **Galeria.** Colunas tipo alvenaria. Cada foto sobe como cortina (clip-path de baixo para cima) quando entra na tela, com escalonamento de 90ms por coluna. É o único reveal automático da página.
4. **Próxima edição.** Bloco com tarjas pretas em cima e embaixo (formato de cinema), foto escurecida ao fundo, "Próxima edição de {destino}", a data em tipografia enorme, vagas e o botão de inscrição em estilo "pop" (sombra sólida que afunda ao clicar).

**Variante "ainda não aconteceu" (hoje só Serra Negra):** no lugar de "Como foi" e "Galeria" entra **"O que esperar"**: o roteiro (dia a dia, mesmo seletor de dias) e um carrossel de imagens (arrastável no celular, setas no desktop). A abertura e a "Próxima edição" ficam iguais. O conteúdo do roteiro vem do dono; até lá, provisório marcado. Quando a edição acontecer, a página passa para a variante normal só trocando dados.

**Monte Verde:** tem fotos reais, que o dono vai mandar. Até lá, a página usa a arte atual como provisório.

Voltar para o índice: fusão para preto (cerca de 450ms) e reabre o índice.

### Efeito por destino

- **Serra Negra:** poeira aprovada (névoa de terra rente ao chão, grãos em 3 camadas, ar tremendo perto do solo, o cursor/dedo empurra a poeira).
- **Os outros 5:** ainda não definidos. Serão prototipados um a um com o dono antes de entrar. A página precisa de um encaixe para o efeito; sem efeito, a abertura funciona só com a foto e o movimento de scroll.

### Movimento e acessibilidade

- Uma curva para entradas (`cubic-bezier(.23,1,.32,1)`) e uma para cortes/transições (`cubic-bezier(.76,0,.24,1)`).
- `prefers-reduced-motion`: sem scroll animado, sem WebGL (foto parada), transições quase instantâneas.
- Sem WebGL2 ou em aparelho fraco: foto parada.
- Foco visível em todos os botões; o seletor de dias tem teclado e ARIA de abas.

### Desempenho

- Imagem da abertura com prioridade alta; o resto com `loading="lazy"`.
- A abertura nunca fica preta: mostra a imagem já decodificada (a transição espera `img.decode()`).
- O WebGL só desenha enquanto o canvas está visível (IntersectionObserver), com DPR limitado a 1,5.
- PNGs de 3 MB ou mais (Campos, Monte Verde, capa da Serra Negra) precisam virar WebP.
- Vídeos futuros: 720p/1080p, 8 a 15 s, sem áudio, cerca de 2 a 4 MB cada, com imagem de pôster.

## Restrições do projeto

- React 19 + react-router 7 + framer-motion 12 + Tailwind 4 já instalados. Nenhuma dependência nova obrigatória.
- Rotas hoje em [App.tsx](../../../src/App.tsx), constantes em [routes.ts](../../../src/config/routes.ts). Já existem `/expedicoes/serra-negra` (`EXPEDITION_PATH`) e redirecionamentos de Monte Verde e Campos para âncoras do índice; esses viram as páginas novas.
- Links para expedições: Navbar (inclusive um tratamento especial quando a rota é `/expedicoes`, linha 148), Footer, Home e TopBar (`REGISTRATION_TARGET`). Precisam continuar funcionando.
- Os dados das expedições hoje estão dentro de [Expeditions.tsx](../../../src/pages/Expeditions.tsx) (`EXPEDITIONS`, `HERO_SLIDES`) e em [upcomingExpedition.ts](../../../src/config/upcomingExpedition.ts). Os fatos reais (duração, grupo, estado, descrição, galeria) devem ser preservados.
- Hospedagem na Vercel (plano Hobby).

## Decididos pelo dono

- WebGL (estilo Profitize) + framer-motion nas coisas simples.
- Página por destino, 6 destinos.
- Termina na próxima edição do mesmo destino; todos terão data.
- Ritmo e estrutura do protótipo 3 aprovados.
- Poeira para a Serra Negra.
- Tudo numa branch separada.
- Serra Negra, antes de acontecer: "O que esperar" com roteiro e carrossel.
- Monte Verde terá fotos reais (a enviar).

## Deixado para o construtor (decisões minhas, corrigíveis)

- Onde guardar os dados de destino (sugestão: `src/config/expeditions.ts`, um objeto por slug com fatos, fotos, dias e próxima edição).
- Como fazer a transição entre rotas (camada fixa animada com framer-motion ou Web Animations antes de navegar, ou View Transitions).
- Como converter as PNGs para WebP.
- Texto provisório para data, vagas e dias até o dono mandar, sempre marcado como provisório.
- Modelo de dados dos dias: `days: [{ label, text, photos[] }]` por destino, para aceitar fotos separadas por dia quando o dono mandar. Até lá, as fotos atuais são distribuídas entre os dias como provisório.
- Campos do Jordão: a capa atual (`Expedição4.jpeg`) é arte de divulgação; usar as fotos de `images/Campos/` na abertura.
- URLs antigas (`/expedicoes/monte-verde-2026`, `/expedicoes/campos-do-jordao-2026`, suas `/inscricao`, `/inscricao`) e o `REGISTRATION_TARGET` da TopBar passam a apontar para as páginas novas por destino; o que hoje leva à Monte Verde (já realizada) passa a levar à Serra Negra.
- Conferir os rewrites do `vercel.json` para que links diretos das páginas novas abram.
- Para onde o botão de inscrição aponta enquanto o formulário novo não existe (sugestão: WhatsApp da expedição, como hoje em `upcomingExpedition.whatsapp`).
