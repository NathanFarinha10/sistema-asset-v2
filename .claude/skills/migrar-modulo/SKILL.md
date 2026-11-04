---
name: migrar-modulo
description: Conduz a construção de uma funcionalidade que já existe no sistema anterior (Sistema Asset) — identifica os módulos antigos, escreve o pedido de base para o usuário levar ao chat do sistema anterior, recebe o pacote de migração e constrói pela arquitetura nova. Use sempre que for estruturar uma funcionalidade, ferramenta ou tela de verdade (não o rascunho), em especial qualquer coisa de carteira, ativos, CCIs, PE imobiliário, imóveis, esteira, risco, performance, passivo ou relatórios.
---

# Migrar uma funcionalidade do sistema anterior

O sistema anterior sabe coisas que este repositório ainda não sabe. Esta receita garante que
a funcionalidade nasce **com** esse conhecimento e **sem** os vícios da arquitetura antiga.

## O princípio que não se quebra

Você **não adivinha** como o sistema anterior fazia. Você **pede**. E você **não copia**
código de lá direto para `modules/`: o pacote é referência, e a construção segue a
arquitetura nova.

---

## Passo 1 — Situar

1. Ache a funcionalidade em `docs/referencia/arquitetura-de-paginas.md` (página, rota, domínio, fluxos).
2. Ache os módulos correspondentes em `docs/migracao/mapa-de-modulos.md`.
3. Veja se já existe pacote em `docs/migracao/pacotes/`. Se existir, use-o e só peça o que faltar.

Diga ao usuário, em duas ou três frases, o que vai ser construído e de onde vem o
conhecimento.

## Passo 2 — Escrever o pedido de base

Preencha o modelo de `docs/migracao/protocolo.md` (seção 1). Inclua perguntas específicas,
por exemplo: "qual a regra de precedência entre o XML e a memória de cálculo quando os dois
têm o mesmo dia?".

Entregue o pedido **num bloco de código**, com a instrução:

> Cole este pedido no chat do Claude Code aberto no repositório **Sistema Asset** e me
> traga a resposta (o pacote de migração) aqui.

Pare aqui e espere o pacote. Não comece a construir com suposições.

## Passo 3 — Receber o pacote

1. Salve-o em `docs/migracao/pacotes/<modulo>.md`, com o código de referência em `docs/migracao/pacotes/<modulo>/`.
2. Confira se ele tem as sete partes do modelo. Se faltar alguma, escreva um pedido complementar só com o que falta.
3. Liste para o usuário as regras e os números de aceitação que vão virar teste.

## Passo 4 — Construir pela arquitetura nova

Para cada parte do pacote:

| Parte do pacote | Vira |
| --- | --- |
| Regra de negócio | Teste (com o caso real) + implementação na camada certa |
| Regra sobre dado de entrada | Validação da ingestão, com o arquivo de exemplo |
| Função pura com teste | Motor ou helper portado, revisado, com o teste junto |
| Função sem teste | Não vem; reescreva a partir da regra |
| Dado manual | Importação com proveniência ("sistema anterior", autor, data) |
| Dado derivado | Recalculado pelos motores; não se importa |
| Número de aceitação | Linha no `conjunto-ouro.md` e teste de aceitação |
| "Não trazer" | Confirmação de que a arquitetura nova cobre (livro, cadastro, bitemporal) |

Monte a tela pela arquitetura de páginas e pelo `DESIGN.md`.

## Passo 5 — Fechar

1. Rode lint, formatação e testes (o `AGENTS.md` lista os comandos).
2. Confira os números de aceitação do pacote.
3. Registre as divergências na seção "Divergências" do pacote, ou num ADR se forem estruturais.
4. Diga ao usuário o que ficou igual ao sistema anterior, o que mudou e por quê, e o que ficou pendente.
