# Monte Verde: neblina abrindo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a lama na lente de Monte Verde por neblina que se dissolve com a rolagem.

**Architecture:** Novo componente `ValleyFog` no padrão de `DashGauges` (recebe `progress: MotionValue<number>`), montado onde hoje está `LensMud` nas duas páginas. Textura de neblina: SVG `feTurbulence` estático; movimento só por `transform`/`opacity`.

**Tech Stack:** React 19, framer-motion 12, CSS em `src/pages/ExpeditionDestination.css` (importado também pelo formulário).

**Spec:** `docs/superpowers/specs/2026-12-14-monte-verde-neblina-design.md`

## Global Constraints
- Só a assinatura `trilha` (Monte Verde) muda. GPS, roadbook, cores e outros destinos intocados.
- Título sempre acima da neblina (z-order: neblina antes de `dest-open-credit` / `sg-hero-credit`).
- `prefers-reduced-motion`: neblina leve e parada, sem drift nem dependência da rolagem.
- Sem nova dependência.

## Review Focus
- Celular 375px: neblina não pode gerar rolagem horizontal (camadas mais largas que a tela ficam dentro de `overflow: hidden`).
- Desempenho: o filtro não pode ser re-rasterizado a cada quadro (animar só o contêiner com `transform`).
- Formulário: o topo do formulário tem rolagem própria (`scrollYProgress` de `useScroll()`), a neblina deve sumir também lá.
- Movimento reduzido: primeira tela continua com a foto legível.
- Nenhuma referência restante a `LensMud` / `lens-mud` / `lens-hit` / `lens-drip`.

---

### Task 1: ValleyFog no lugar de LensMud

**Files:**
- Create: `src/expeditions/ValleyFog.tsx`
- Delete: `src/expeditions/LensMud.tsx`
- Modify: `src/pages/ExpeditionDestination.tsx` (import + linha `signature === 'trilha' && <LensMud />`)
- Modify: `src/pages/ExpeditionSignup.tsx` (import + mesma linha, passando `scrollYProgress`)
- Modify: `src/pages/ExpeditionDestination.css` (remove `.dest-lens-mud`, `.lens-mud-*`, `@keyframes lens-hit|lens-drip`, regra reduced-motion delas; adiciona `.dest-fog*`)

**Interfaces:**
- Produces: `export default function ValleyFog({ progress }: { progress: MotionValue<number> })`

- [ ] **Step 1:** Implementar `ValleyFog`: 3 camadas (`.dest-fog-layer`), cada uma um SVG com `feTurbulence` estático, 200% da largura, drift horizontal CSS em loop (velocidades diferentes, camada de baixo mais densa, máscara vertical). Contêiner `motion.div` com `opacity = useTransform(progress, [0, .4], [1, 0])` e `y = useTransform(progress, [0, .4], ['0%', '-12%'])`; com `useReducedMotion()` sem `style` dinâmico e classe que deixa opacidade baixa fixa.
- [ ] **Step 2:** Trocar `LensMud` por `<ValleyFog progress={scrollYProgress} />` nas duas páginas; apagar `LensMud.tsx` e o CSS dele.
- [ ] **Step 3:** Verificar: `grep -rn "LensMud\|lens-mud\|lens-hit\|lens-drip" src` → vazio.
- [ ] **Step 4:** Rodar `npm run build`, `npm run lint`, `npm run test:expeditions`. Expected: exit 0, 25 pass.
- [ ] **Step 5:** Navegador: `/expedicoes/monte-verde` e o formulário em 1280 e 375 px — abre com neblina, título legível, rolar dissolve, `scrollWidth` = largura da tela. Calibrar valores.
- [ ] **Step 6:** Commit `feat(expedicoes): Monte Verde com neblina abrindo no lugar da lama`.
