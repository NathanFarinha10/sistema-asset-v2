# 0011. Migração por pacotes pedidos ao sistema anterior

- Estado: aceita
- Data: 2026-11-03

## Contexto

O valor do Sistema Asset está em três coisas: as regras escritas a partir de casos reais, as funções puras com teste e os números que levaram meses para fechar. Copiar o código traria junto as fundações erradas (ADR 0001). Reescrever de memória perderia as regras.

## Decisão

- Toda funcionalidade com equivalente no sistema anterior começa por um **pedido de base**, escrito pelo agente deste repositório.
- O usuário leva o pedido ao chat do sistema anterior, que responde com um **pacote de migração**. O pacote tem sete partes:
  1. regras;
  2. funções e testes;
  3. dados;
  4. fontes;
  5. números de aceitação;
  6. armadilhas;
  7. o que não trazer.
- O pacote é guardado em `docs/migracao/pacotes/` como **referência**, nunca importado diretamente.
- Na construção:
  - a regra vira teste;
  - a função com teste é portada com revisão, e a função sem teste é reescrita a partir da regra;
  - o dado manual entra com proveniência;
  - o dado derivado é recalculado.
- O processo está em `docs/migracao/protocolo.md` e na skill `migrar-modulo`.

## Consequências

- Cada funcionalidade nasce com o conhecimento acumulado e um teste de aceitação.
- A migração depende de o usuário levar e trazer os pacotes. É um passo manual, mas deliberado.
- O sistema anterior precisa saber responder no formato: a instrução está registrada lá, em `docs/plataforma/PROTOCOLO-MIGRACAO.md`.
