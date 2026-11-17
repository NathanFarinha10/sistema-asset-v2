# Pedido de base — Oportunidades (as cinco páginas da seção)

Escrito em 16/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/oportunidades.md`, com o código em `docs/migracao/pacotes/oportunidades/`.

Hoje a seção Oportunidades é só rascunho: as cinco páginas existem na navegação, sem dado, e o
domínio `opportunity` não tem módulo no backend. Pelo mapa de módulos, o equivalente no
sistema anterior é o CRM (`lib/crm-*`, `components/crm/`) e a viabilidade de produtos
(`lib/product-*`, `lib/product-engine.ts`, `lib/product-pdf.ts`), na fase F5. Prospecção de
ativos e Relações com investidores não têm linha própria no mapa: o pedido pergunta o que
existe.

```markdown
## Pedido de base — Oportunidades

Estou construindo a seção **Oportunidades** na plataforma nova (domínio `opportunity`; páginas
em docs/referencia/arquitetura-de-paginas.md › Oportunidades). São cinco páginas, sobre tudo
que ainda não é carteira:

| Página | Rota | O que mostra |
| --- | --- | --- |
| Investment Solutions | `/oportunidades/investment-solutions` | Funil por etapa, empresas, contatos, tarefas comerciais, fundos operacionalizados |
| Fundos Discricionários | `/oportunidades/discricionarios` | Funil por fundo, distribuidores, lâminas, PL captado contra a meta |
| Novos Produtos | `/oportunidades/produtos` | Simulações de viabilidade: captação por classe, carteira-alvo, waterfall, DRE, TIR |
| Prospecção de Ativos | `/oportunidades/prospeccao` | Pipeline de ativos antes da esteira: originação, análise preliminar, documentos, mesa |
| Relações com Investidores | `/oportunidades/investidores` | Relatórios mensais, cartas, informes de rendimento, portal do cotista, calendário de envio |

O que já existe na plataforma nova e deve ser reaproveitado:

- **Pessoas e cotistas:** Cadastro › Pessoas, com papéis (cotista, contato, contraparte…),
  KYC e documentos.
- **Esteira e comitê:** Operação › Trading, onde a operação nasce. A prospecção deve
  desaguar nela.
- **Atividades:** tarefas com dono, prazo e fila; a tarefa comercial deve ser uma atividade.
- **Fundos e classes:** Cadastro › Fundos e Classes; a captação e o PL vêm da carteira.

Pelo mapa de módulos, o equivalente no Sistema Asset é `lib/crm-*` e `components/crm/` (CRM de
Investment Solutions e Fundos Discricionários) e `lib/product-*`, `lib/product-engine.ts` e
`lib/product-pdf.ts` (viabilidade de produtos). Para Relações com investidores, talvez
`lib/relatorio-mensal-*`, `lib/pdf-kit.ts` e `lib/cotistas-pdf.ts`.

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real
   que a provocou.
2. **Funções puras e testes:** caminhos e código completo dos helpers e dos testes que os
   travam (em especial o `product-engine` e o que houver de CRM).
3. **Modelo de dados atual** (models Prisma) e **o que é dado manual** a trazer, com a
   contagem de registros por tabela (oportunidades, empresas, contatos, etapas, tarefas,
   simulações).
4. **Fontes** (planilhas, sistemas externos, arquivos), onde ficam e um exemplo real.
5. **Números de aceitação:** ao menos uma simulação de produto real, com as entradas e o
   resultado (DRE, waterfall, TIR); e um funil com a contagem por etapa numa data.
6. **Armadilhas:** o que deu errado e não pode voltar.
7. **O que NÃO trazer:** lógica que existe só por causa da arquitetura antiga.

Perguntas específicas:

**Investment Solutions e Fundos Discricionários (CRM)**
- Quais são as etapas de cada funil, em ordem? Há regra para mudar de etapa (campo
  obrigatório, aprovação, etapa que não volta)? E motivo de perda?
- Que campos tem uma oportunidade (valor esperado, probabilidade, previsão de fechamento,
  produto, responsável)? Qual é a diferença entre os dois funis?
- Empresa e contato são tabelas próprias? Como se ligam ao cliente que vira cotista?
- O que é um "fundo operacionalizado"? Em que momento uma oportunidade vira fundo ou mandato?
- Há metas de captação por fundo? De onde vem o "PL captado" comparado com a meta?
- Distribuidores: são cadastro próprio? Têm comissão ou rebate registrado?
- Tarefas comerciais: têm prazo, dono e lembrete? Ficam ligadas à oportunidade ou ao contato?
- Lâmina do fundo: existe gerador? Que dados e que leiaute?

**Novos Produtos (viabilidade)**
- O motor (`product-engine`): entradas, saídas e a metodologia passo a passo (captação por
  classe, carteira-alvo, custos, waterfall entre classes, DRE da gestora, TIR do cotista).
- As simulações ficam salvas? Têm versão, nome, autor, comparação de cenários?
- O PDF exportado: o que contém?

**Prospecção de Ativos**
- Existe hoje um acompanhamento de ativo antes da esteira? Se sim, onde: tabela, planilha
  ou etapa da própria esteira? Que campos e etapas?
- O que precisa ir junto quando o ativo "vai para a esteira" (documentos, análise
  preliminar, mesa)?

**Relações com Investidores**
- Que comunicações a casa envia hoje (relatório mensal, carta do gestor, informe de
  rendimentos, fato relevante), para quem, com que frequência e como são geradas?
- Existe portal do cotista ou só o envio de arquivos? Há controle do que foi enviado e
  quando?
- Quais números do relatório mensal são calculados e quais são digitados?
```
