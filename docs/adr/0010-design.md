# 0010. Gramática da Stripe com a paleta Highpar

- Estado: aceita
- Data: 2026-11-03

## Contexto

O usuário pediu que a plataforma seguisse o design da Stripe, adaptado às cores da Highpar. Copiar a Stripe ao pé da letra falha em três pontos:

- o dourado com texto branco reprova no contraste AA;
- peso 300 no corpo de uma tabela densa cansa a leitura;
- a Stripe não tem paleta semântica nem estado do dado.

## Decisão

- Vale o `docs/design/DESIGN.md`, no formato do DESIGN.md da Stripe.
- **Um CTA preenchido por tela, em pílula, no azul institucional** `#1B365D`. O dourado `#CE8B42` é acento; quando é texto sobre branco, vira `#9A6328`.
- **Manrope no lugar da Söhne:** display em 300 com tracking negativo, corpo em 400. A Lora fica só para documento e PDF.
- **`tnum` em todo número.**
- **Paleta semântica própria:** sucesso em verde; atraso e alerta em terracota; vermelho só para erro e exclusão. Retorno negativo é sinal, não cor.
- **Selo de estado do dado:** oficial, gerencial, estimado, manual, quebra.
- **Faixa atmosférica** (o gradient mesh da Stripe nas cores da casa) só no login e no topo do Dashboard Geral.
- **Tema escuro** desde o início.

## Consequências

- O `design-system.md` do HighSDK é substituído por este.
- Os tokens são definidos no `globals.css`, em `:root` e no `@theme`. Nenhum componente tem cor literal.
- Os componentes base nascem no Storybook antes de entrar em tela.

## Adendo (2026-11-03) — Storybook e tokens

- **Storybook mostra o componente real.** No HighSDK, a vitrine é um pacote à parte com cópias dos componentes. Aqui o pacote `storybook/` importa os componentes de `frontend/shared/components/ui` e o `globals.css` do frontend, e troca só `next/link` e `next/navigation` por versões de vitrine. Uma cópia divergente não é possível.
- **Nomes dos tokens:** os do `DESIGN.md`, sem o prefixo `crm-` do HighSDK (`primary`, `gold`, `gold-ink`, `ink`, `canvas-soft`, `overdue`…). As telas do HighSDK que vieram (login e recuperação de senha) foram migradas para eles.
- **Casca:** o `Topbar` do HighSDK dá lugar a `PageHeader`, `SectionBand` e `EntityHeader`; a `Sidebar` deixa de agrupar por domínio e mostra as seis seções.