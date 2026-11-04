# Primeiro prompt

Cole o texto abaixo no Claude Code aberto na pasta do repositório novo.

---

Este é o repositório novo da plataforma de investimentos da Highpar. Ele ainda não tem código, só as decisões.

**Antes de qualquer coisa**, leia por completo:

- `AGENTS.md`;
- `docs/referencia/arquitetura-alvo.md` e `docs/referencia/arquitetura-de-paginas.md`;
- `docs/design/DESIGN.md`;
- os ADRs em `docs/adr/`;
- `docs/plano/estrutura-inicial.md` e `docs/plano/navegacao.json`.

**Tarefa: colocar de pé a estrutura rascunho do portal**, exatamente como descrita em `docs/plano/estrutura-inicial.md`.

1. **Base técnica.** Use o HighSDK como base técnica (ADR 0002). Ele está em `C:\Users\NathanCardosoFarinha\Desktop\Sistema Asset\Embaixadores de IA Highpar - highsdk`; peça acesso à pasta se precisar.
   - **Copie:** a infraestrutura (configs de lint, Prettier, TypeScript e testes; `shared/` do backend e do frontend; tratamento de erro; validação; autenticação; Storybook; `.claude/agents`).
   - **Não copie:** os módulos de CRM do exemplo (clients, leads, journeys etc.).
   - **Adapte:** os docs do HighSDK, cuja leitura é obrigatória, às decisões deste pacote. Onde o HighSDK e este pacote divergem, vale o pacote, e a divergência vai para o ADR correspondente.
2. **Navegação gerada do mapa.** Monte a navegação a partir de `docs/plano/navegacao.json`, que vira a configuração tipada do frontend. A barra lateral tem as seis seções macro e mais nada; as páginas de cada seção ficam na faixa da seção.
3. **Páginas e entidades em rascunho.** Crie todas as páginas do mapa como rascunho: cabeçalho com o título e a pergunta que a página responde, o conteúdo previsto e as ações desativadas. Crie também a página de entidade com as sete abas para os oito tipos de entidade.
4. **Design primeiro.** Aplique o `DESIGN.md`: tokens, componentes base no `shared/components/ui` e cada componente na vitrine do Storybook antes de ser usado numa tela.
5. **Sem dado real e sem regra de negócio.** Dado de exemplo só onde ajuda a enxergar a tela, sempre marcado como exemplo.
6. **Validação.** No fim, rode lint, formatação e testes. Depois suba o frontend e me mostre o portal navegando pelas seis seções e por uma página de entidade.

Trabalhe em etapas curtas. Antes de começar, me mostre o plano e as divergências que encontrou entre o HighSDK e este pacote.

**Daqui em diante:** sempre que formos estruturar uma funcionalidade ou ferramenta de verdade, siga o protocolo de `docs/migracao/protocolo.md` (skill `migrar-modulo`). Escreva o pedido de base para eu levar ao chat do sistema anterior, e só construa depois de receber o pacote de migração.
