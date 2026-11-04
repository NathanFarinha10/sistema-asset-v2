# Plataforma de investimentos Highpar — pacote de partida

Este pacote tem tudo o que foi decidido para a plataforma nova:

- arquitetura;
- páginas;
- design;
- decisões registradas (ADRs);
- plano de partida;
- protocolo de migração a partir do sistema atual (Sistema Asset).

Ele **não tem código**. O código nasce no repositório novo, a partir destas decisões e da base técnica do HighSDK.

## Como começar

1. **Crie uma pasta vazia para o repositório novo**, por exemplo `C:\Users\<você>\Desktop\Plataforma Highpar`, e rode `git init` nela.
2. **Descompacte este pacote na raiz dessa pasta.** O `AGENTS.md` e o `CLAUDE.md` precisam ficar na raiz.
3. **Deixe o HighSDK à mão.** Ele é a base técnica (backend Express + Prisma, frontend Next, Storybook, lint, testes e agentes). Na máquina de quem montou este pacote, ele está em `C:\Users\NathanCardosoFarinha\Desktop\Sistema Asset\Embaixadores de IA Highpar - highsdk`.
4. **Abra o Claude Code na pasta nova** e cole o conteúdo de [`PRIMEIRO-PROMPT.md`](PRIMEIRO-PROMPT.md).
5. O agente monta a **estrutura rascunho do portal**: casca, navegação completa, todas as páginas como rascunho e a página de entidade com as sete abas. Não entra regra de negócio nesta etapa.

## Depois do rascunho: uma funcionalidade por vez

Cada funcionalidade de verdade (ingestão de carteira, cadastro de instrumentos, esteira, CCIs…) segue o **protocolo de migração** ([`docs/migracao/protocolo.md`](docs/migracao/protocolo.md)):

1. O agente do repositório novo escreve um **pedido de base**.
2. Você cola esse pedido no chat do **sistema anterior** (o Claude Code aberto no repositório Sistema Asset).
3. O sistema anterior responde com um **pacote de migração**: as regras de negócio, as funções e os testes, os dados a migrar e os números de aceitação.
4. Você traz esse pacote de volta, e o agente constrói a funcionalidade com base nele, seguindo a arquitetura nova.

É assim que o que o sistema atual levou meses para acertar entra no novo, sem trazer junto os vícios do sistema antigo.

## O que tem aqui

| Caminho | Conteúdo |
| --- | --- |
| `AGENTS.md`, `CLAUDE.md` | As regras do repositório novo, lidas pelo agente em toda sessão |
| `PRIMEIRO-PROMPT.md` | O pedido inicial para o agente montar o rascunho |
| `docs/referencia/arquitetura-alvo.md` | A arquitetura completa: diagnóstico, princípios, camadas, núcleo de dados, motores, UX |
| `docs/referencia/arquitetura-de-paginas.md` | As 56 páginas, as 8 entidades, os 12 fluxos e a rastreabilidade das telas atuais |
| `docs/design/DESIGN.md` | A linguagem visual (gramática da Stripe com a paleta Highpar) |
| `docs/adr/` | As decisões registradas, uma por arquivo |
| `docs/plano/estrutura-inicial.md` | O que o rascunho do portal precisa ter para estar "de pé" |
| `docs/plano/navegacao.json` | O mapa de navegação em formato de dado: seções, grupos, páginas, rotas, entidades, mesas e fluxos |
| `docs/plano/primeiros-90-dias.md` | As fatias depois do rascunho, com critério de pronto |
| `docs/migracao/protocolo.md` | Como pedir a base ao sistema anterior e o que fazer com o pacote |
| `docs/migracao/mapa-de-modulos.md` | Cada módulo do sistema atual, onde ele mora lá e para onde vai aqui |
| `docs/migracao/conjunto-ouro.md` | Os números que o sistema novo precisa reproduzir |
| `.claude/skills/migrar-modulo/` | A receita que o agente segue para migrar uma funcionalidade |

Versões online, editáveis, dos dois documentos de referência:

- [Arquitetura-alvo](https://claude.ai/artifact/6prKGJTAwA6kYopNHGggWk)
- [Arquitetura de páginas](https://claude.ai/artifact/XNMXTzExze5nJCLynRXBqA)

Data do pacote: 03/11/2026.
