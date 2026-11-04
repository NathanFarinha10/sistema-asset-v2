# 0004. Dado bitemporal

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, o dado tem uma versão só:

- reimportar sobrescreve;
- o campo corrigido à mão sobrevive só por proteção explícita (`manualKeys`);
- a exclusão é física;
- a ata do comitê precisa congelar o impacto porque recalcular depois daria outro número.

## Decisão

- Tabelas de negócio que mudam (cadastro, preço, posição materializada, evento, resultado de motor) guardam **duas dimensões de tempo**:
  - **vigência** (`valid_from`, `valid_to`): quando o fato valeu;
  - **conhecimento** (`known_from`, `known_to`): quando o sistema passou a saber.
- Atualizar é **fechar a linha vigente e abrir outra**. Nada se apaga.
- A leitura padrão é "vigente em X, como sabemos hoje". A tela pode pedir "como sabíamos em Y" (`?conhecido=`).
- O livro de transações (ADR 0003) é só de acréscimo e não precisa da segunda dimensão: o estorno é o registro da correção.
- Funções de leitura prontas, em `shared/`, escondem o detalhe das duas datas de quem escreve o service.

## Consequências

- A pendência de soft delete do sistema anterior desaparece.
- Reproduzir um número antigo é uma consulta. A ata, o relatório mensal e o comitê reabrem com o que se sabia na data.
- As consultas ficam mais complexas, e por isso as funções prontas e os modelos de leitura do "agora" são obrigatórios.
- O volume cresce. O índice por vigência e conhecimento é parte do desenho, não otimização posterior.

## Adendo (2026-11-03) — onde fica o código

- As funções prontas ficam em `backend/src/shared/database/bitemporal/`: tipos da linha bitemporal, leitura "vigente em X, como sabíamos em Y", e os planos de escrita (corrigir, encerrar vigência) como funções puras, testadas sobre uma tabela em memória.
- O soft delete do HighSDK (`deletedAt`) fica restrito às tabelas de configuração herdadas (usuários, permissões, status), que não são dado de negócio. Registrado em `docs/highsdk/database.md`.