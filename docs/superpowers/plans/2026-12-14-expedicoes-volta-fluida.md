# Expedições: volta fluida e próximas edições — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Voltar do destino ao índice com a capa encolhendo até o card, índice mais rápido, e Angra × Paraty + Serra Negra (fev/2027) como próximas.

**Architecture:** Config (`NEXT_UP`, datas, rotas) testada por `node --test`; transição reversa na camada fixa já existente em `openTransition.ts`.

**Tech Stack:** React 19, react-router 7, framer-motion 12, Web Animations API.

**Spec:** `docs/superpowers/specs/2026-12-14-expedicoes-volta-fluida-design.md`

## Global Constraints
- `status` não muda (Angra segue `realizada`).
- Data de Angra segue `Data a confirmar`.
- Sem nova dependência. Movimento reduzido: sem animação.

## Review Focus
- Volta com card fora da tela (fim da grade): índice precisa rolar antes de medir o card.
- ScrollToTop do App roda depois dos efeitos do índice e jogaria a página pro topo.
- Link direto para um destino (sem ter vindo do índice) e voltar: deve funcionar igual.
- Clique duplo no "← Expedições" ou voltar pelo botão do navegador: nenhuma camada pode ficar presa na tela (há o `SAFETY_MS`).
- Celular: cards em 1 coluna e próximas em 4:5.

---

### Task 1: Próximas edições na config

**Files:** Modify `src/config/expeditions.ts`, `src/config/routes.ts`, `tests/expeditions.test.mjs`

**Interfaces:** Produces `export const NEXT_UP: readonly string[]` (slugs na ordem).

- [ ] Teste: `NEXT_UP` = `['angra-paraty', 'serra-negra']`; `getDestination('serra-negra').nextEdition.dateLabel` = `'26 a 28 de fevereiro de 2027'`; `REGISTRATION_TARGET` = `signupPath('angra-paraty')`; teste de "provisória" passa a excluir Serra Negra. Rodar: falha.
- [ ] Implementar config e rotas. Rodar `npm run test:expeditions`: passa.

### Task 2: Índice, home e menu usam as próximas

**Files:** Modify `src/pages/Expeditions.tsx`, `src/pages/Home.tsx`, `src/components/Navbar.tsx`

- [ ] Índice: próximas = `NEXT_UP` (na ordem), passadas = o resto; card próximo mostra data se não provisória.
- [ ] Home e aria-label do menu: "Serra Negra" → "Angra × Paraty".

### Task 3: Volta reversa e ritmo

**Files:** Modify `src/expeditions/openTransition.ts`, `src/pages/ExpeditionDestination.tsx`, `src/pages/Expeditions.tsx`, `src/pages/Expeditions.css`

**Interfaces:** `holdClose(slug: string, src: string, position?: string): void`; `takeClose(): string | null` (slug pendente); `playClose(to: string, cardSrc: string): Promise<void>`.

- [ ] `openTransition`: abrir 1000 → 700ms; `holdClose`/`takeClose`/`playClose`; `playCurtain` removido.
- [ ] Destino: `goBack` chama `holdClose(slug, cover, coverPosition)` e navega.
- [ ] Índice: com slug pendente, classe `is-return` (sem entradas), cards `is-in`, rola até o card no próximo quadro, mede e chama `playClose`.
- [ ] CSS: durações mais curtas; `.is-return` desliga entradas.
- [ ] build, lint, `test:expeditions`; navegador desktop e celular; commit.
