# Monte Verde: neblina abrindo no lugar da lama

## Por quê
A lama na lente (`LensMud`) não passa o que Monte Verde é. A sensação pedida: **neblina e serra fria**.

## Objetivo
A página abre com a foto da capa tomada por neblina, que passa devagar de lado. Conforme a pessoa rola, a neblina sobe e se dissolve e a paisagem aparece — como chegar na serra de manhã.

Não-objetivos: mudar o rastro de GPS, o roadbook, as cores do tema, ou qualquer outro destino.
Anti-objetivos: neblina que esconda o título ou deixe a página lenta no celular.

## Abordagens consideradas
- **A — Neblina que abre com a rolagem (escolhida).** Funciona igual em celular e computador; leve; o efeito conta uma chegada.
- B — Lente embaçada que o mouse desembaça. Descartada: perde a graça no celular e repete a ideia de "algo na lente".

## Design
- Novo componente `src/expeditions/ValleyFog.tsx`, recebe `progress` (o `scrollYProgress` do topo), no mesmo padrão de `DashGauges`.
- 3 camadas de neblina de largura maior que a tela, textura gerada uma vez (SVG `feTurbulence` estático), deslizando de lado em velocidades diferentes por `transform` (só compositor, sem redesenhar o filtro). A camada de baixo é a mais densa, como neblina de vale.
- Rolagem: na primeira parte do topo, a opacidade da neblina vai de cheia a zero e as camadas sobem um pouco.
- Fica acima da foto e abaixo do título: o título segue legível desde o início.
- Entra no topo da página do destino e no topo do formulário de inscrição de Monte Verde, nos dois lugares onde hoje está `LensMud`.
- Movimento reduzido: neblina leve e parada, sem deslizar e sem depender da rolagem.
- `LensMud.tsx` e o CSS `lens-mud*` (e keyframes só dele) saem.

## Fica para quem implementa
Valores exatos de opacidade, velocidade e quanto da rolagem a neblina leva pra sumir — ajustar olhando no navegador, desktop e celular.

## Verificação
build, lint, `test:expeditions`; conferir no navegador em 1280 e 375 px, abrindo e rolando, e com movimento reduzido.
