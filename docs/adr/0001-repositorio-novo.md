# 0001. Repositório novo; o sistema anterior vira referência

- Estado: aceita
- Data: 2026-11-03

## Contexto

O Sistema Asset funciona porque cada armadilha do dado real ganhou uma regra. As falhas de fundação, porém, não se corrigem com mais regras:

- a posição é tirada da foto do administrador;
- operações são deduzidas da diferença entre fotos;
- o ativo é identificado pelo campo que vier preenchido;
- server actions fazem as vezes de API;
- arquivos ficam dentro do banco;
- o consolidado é calculado na leitura.

Trocar essas fundações com o sistema em uso custa mais do que construir ao lado.

## Decisão

- A plataforma nasce num **repositório novo**.
- O Sistema Asset fica **em produção e como referência** até cada seção ser substituída, e é a fonte somente leitura de conhecimento, dados manuais e números de aceitação.
- **Nenhum código é copiado em bloco.** O conhecimento chega por pacotes de migração (ADR 0011).
- Uma tela antiga só é desligada quando a nova reproduz o conjunto-ouro da sua área.

## Consequências

- Dois sistemas rodam em paralelo por um tempo, e a paridade precisa ser conferida.
- O que o sistema novo herda é escolhido, não arrastado.
- O `AGENTS.md` de lá é lido como fonte de regras e casos reais, não como padrão de código.
