# Expedições: volta fluida, ritmo mais rápido e próximas edições

## Por quê
- Voltar de um destino ao índice hoje escurece a tela e o índice reencena tudo do zero ("tudo caindo"): parece lento.
- Angra × Paraty passa a ser a próxima expedição; Serra Negra não aconteceu este ano e fica para o último fim de semana de fevereiro de 2027.

## Objetivos
1. **Volta reversa:** "← Expedições" encolhe a capa do destino até o card dele no índice (inverso da abertura), com o índice já rolado até esse card e os cards já prontos. Some a cortina preta.
2. **Ritmo:** abrir destino 1s → ~0,7s; entradas do índice mais curtas (título 1,2s → 0,8s, cards 1,2s → 0,8s, zoom 1,6s → 1s) e não reencenadas na volta.
3. **Próximas edições:** Angra × Paraty (data a confirmar) e Serra Negra (27 e 28 de fevereiro de 2027) aparecem como próximas no índice, nessa ordem. Menu, home e "Garantir vaga" levam a Angra × Paraty.

Não-objetivos: mudar páginas de destino além do que a volta pede; data de Angra (o usuário passa depois).

## Abordagens consideradas
- **Reaproveitar a camada fixa de `openTransition` (escolhida):** mesma peça da abertura, funciona em qualquer navegador, controle total do quadro inicial/final.
- View Transitions API: menos código, mas suporte desigual (Safari/Firefox) e conflita com a camada da abertura.

## Design
- `status` continua dizendo se a viagem aconteceu (Angra segue `realizada`: página mostra "Como foi" e a galeria). Nova lista `NEXT_UP = ['angra-paraty', 'serra-negra']` em `src/config/expeditions.ts` define as próximas e a ordem.
- Índice: seção de próximas = `NEXT_UP`; "Por onde já passamos" = o resto. Card das próximas mostra "Próxima expedição" e a data.
- Serra Negra: `nextEdition.dateLabel = '27 e 28 de fevereiro de 2027'`.
- `routes.ts`: `EXPEDITION_PATH` e `REGISTRATION_TARGET` passam para `angra-paraty`. Textos com "Serra Negra" no menu (aria-label) e na home viram Angra × Paraty.
- `openTransition.ts` ganha `holdClose(slug, src, position)` (camada cheia com a capa, sem animação) e `playClose(rectInset)` (clip da tela cheia até o card, cruzando para a imagem do card, depois some). O destino chama `holdClose` e navega; o índice, ao montar com volta pendente, marca os cards como já vistos, rola até o card (depois do ScrollToTop do App) e chama `playClose`.
- Movimento reduzido: sem animação; volta direta ao card.

## Verificação
build, lint, `test:expeditions` (testes de config atualizados); navegador desktop e celular: abrir e voltar de vários cards, inclusive o de cima e um do fim da grade.
