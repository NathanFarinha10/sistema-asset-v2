# Relatórios em PDF: mapa e padrão de documento

Escrito em 15/12/2026; decisão técnica no [ADR 0014](../adr/0014-relatorios-em-pdf.md).

Mapa do que deve sair em PDF, em ondas, e o padrão visual de todos eles. O sistema anterior **não
é referência**: o kit de PDF dele ficou incompleto, e o gerador daqui foi feito do zero. Os
documentos que ele gerava (relatório mensal, risco, cotista, lâmina da CCI, ata, estudo do Equity)
servem só como lista de ideias.

## Estado

| Relatório                         | Situação                                                         |
| --------------------------------- | ---------------------------------------------------------------- |
| **Relatório Gerencial da classe** | **Entregue (15/12/2026)**: botão no cabeçalho da página do fundo |
| Ata do comitê e parecer do gestor | Saem pela impressão do navegador (ADR 0012)                      |
| Todos os demais                   | Não construídos                                                  |

## Onda 1: relatórios do fundo

| Relatório                         | Onde nasce                    | Conteúdo                                                                                                     |
| --------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Relatório Gerencial da classe** | Fundo, cabeçalho              | Resumo, composição, principais posições com custo, concentração, liquidez, crédito e PDD, vencimentos, taxas |
| Relatório de risco                | Fundo › Risco › Indicadores   | Nível, VaR, limites e os ativos que os compõem, metodologia                                                  |
| Relatório de enquadramento        | Fundo › Risco › Enquadramento | Situação das regras, rompimentos e pedidos de exceção                                                        |
| Relatório de liquidez             | Fundo › Risco › Liquidez      | Escada contra o passivo e a fila de resgates                                                                 |
| Lâmina da CCI                     | Ficha da CCI                  | Colateral, LTV, execução, rating, provisão e comportamento de pagamento                                      |
| Ata do comitê e parecer do gestor | Comitê e Pareceres            | Passam do navegador para o servidor, com versão, hash e arquivo guardado                                     |

O Relatório Gerencial ainda **não traz**: a rentabilidade contra o benchmark (depende do benchmark
cadastrado por classe), as demonstrações do mês, a liquidez contra o passivo e o passivo em si.
Entram quando o relatório puder ler esses módulos por um contrato público (ADR 0014).

## Onda 2: relatórios novos que a estrutura atual pede

Posição do Dia em PDF; fechamento diário da classe (carteira publicada, movimentações e eventos
decididos, ajustes justificados, quem decidiu); relatório de PDD e crédito; demonstrações do fundo
(só meses fechados); estudo de viabilidade do empreendimento (Equity).

## Onda 3: o que sai da casa

Extrato do cotista; relatório mensal e carta ao cotista (Relações com Investidores); lâmina
comercial do fundo (depende do benchmark cadastrado por classe); material do Investment
Solutions. Exigem regra de mascaramento, permissão própria e, talvez, aprovação antes do envio.

## Visões que podem virar relatório

Dashboard da casa; Portfólios e Books; Auditoria por período; Comparação Diária e Provisões (o
Excel já cobre).

## Padrão de documento (vale para todos)

Do `docs/design/DESIGN.md` e dos logotipos de `frontend/public/brand`. Mora em
`backend/src/shared/pdf/` (`theme.ts`, `reportDocument.ts`, `format.ts`).

- **Cores só pelos tokens da marca:** `primary` `#1b365d` na capa, na faixa do topo e nos títulos;
  `gold` `#ce8b42` só como acento (filete de seção, marca de bloco, faixa da capa);
  `canvas-soft` `#f4f6f9` no fundo de bloco; `hairline` `#e3e4e7` nos fios de tabela; `success`,
  `negative` e terracota (`overdue`) para sinal e atenção.
- **Tipografia:** Lora no título do documento (28px no `DESIGN.md`; 34pt na capa); Manrope no resto,
  com algarismos tabulares em toda célula de número; rótulo pequeno em caixa alta com
  espaçamento. Arquivos estáticos (`@fontsource`), porque o PDF não embute fonte variável.
- **Logotipo:** o existente é o branco, por isso só aparece sobre o azul (capa e faixa). A página de
  miolo é branca.
- **Capa cheia** nos documentos que circulam fora da mesa (gerencial, risco): logotipo, etiqueta da
  área, título, fundo, referência e o quadro de dados (CNPJ, classe, administrador, gestor,
  data-base, origem da carteira). Documento curto (extrato, lâmina) pode usar só a faixa.
- **Corpo:** seção com filete dourado, nota e **selo do estado do dado** (oficial, gerencial,
  estimado, manual); blocos de número; tabela com cabeçalho repetido a cada página, número à
  direita, totais que acompanham a última linha, tom pelo sinal; destaque em cor quando há
  veredito ou quebra.
- **Rodapé de toda página:** fundo e data-base, paginação; "confidencial" quando a permissão for
  restrita. No fim: aviso de que não é recomendação, e a data da geração com as versões do
  relatório e dos motores.

## Regras de construção

1. O relatório **lê resultado**: nunca soma posição nem refaz conta (ADR 0008).
2. Reabrir com a mesma data-base e o mesmo conhecimento devolve os mesmos números (ADR 0004).
3. Cada relatório é uma função pura sobre dados prontos, com teste, e um serviço que os junta.
4. Relatório que sai da casa tem capacidade própria, mascaramento de dado pessoal e, se preciso,
   aprovação.
5. Guardar o arquivo (versão, hash, quem gerou) e a fila para os pesados ficam para a etapa 3 do
   ADR 0014 e pedem migration.

## Decisões em aberto

- Hierarquia de preço: o do administrador ou o da gestora no relatório gerencial.
- Benchmark cadastrado por classe (sem ele, o desempenho contra o índice não entra).
- Quem pode enviar para fora e se há aprovação antes.
- Se o relatório passa a exigir uma capacidade para gerar, ou se a leitura do fundo basta.
