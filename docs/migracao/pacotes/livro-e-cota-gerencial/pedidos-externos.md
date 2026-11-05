# Pedidos externos do livro do DAMA

O que o livro do DAMA precisa de fora do sistema para sair de 24/09/2026 e virar a
cota gerencial que concilia com a oficial. Cada item responde a uma decisão pendente do
[pacote](../livro-e-cota-gerencial.md). Situação em 05/11/2026.

---

## 1. Documentos para o Backoffice (decisão 1)

**Quem lança:** o Backoffice, pela tela Operação › Backoffice › Livro de transações,
botão "Lançar", com o documento de cada operação.

**Controle:** a conciliação diária contra o XML do administrador. O que faltar ou estiver
errado aparece como quebra na fila do Backoffice; não há aprovação em duas etapas.

O sistema não tem nenhuma carteira do DAMA depois de 24/09/2026. Para lançar e conferir de
25/09 até hoje faltam:

| Documento                                    | De quem                                     | Para quê                                                               |
| -------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------- |
| XMLs ANBIMA diários do DAMA desde 25/09/2026 | BTG (administrador)                         | Entram pela ingestão; são a carteira contra a qual o livro se concilia |
| Notas de corretagem desde 25/09/2026         | Corretora(s) do DAMA                        | Cada compra e venda em bolsa vira uma boleta                           |
| Boletins de subscrição e integralização      | BTG e administradores dos fundos investidos | Subscrições em ofertas e em fundos da casa (FII HIGH)                  |
| Aplicações e resgates de cotistas, se houver | BTG (passivo)                               | Movimento de cotas do fundo                                            |

**Ordem de trabalho:**

1. Ingerir os XMLs.
2. Lançar as notas em ordem de data.
3. Para cada dia, a conciliação mostra o que ainda não bate.

---

## 2. Roteiro de leitura do regulamento (decisão 2)

No regulamento vigente do DAMA (e no anexo da classe, se houver), procurar:

1. **Taxa de administração:**
   - se é global (cobre gestão, custódia e escrituração) ou só da administração;
   - o percentual ao ano;
   - a base: dias úteis (1/252) ou dias corridos (1/360 ou 1/365);
   - sobre o que incide: PL, valor de mercado das cotas ou outra base.
2. **Taxa de gestão:**
   - se é separada da de administração;
   - o percentual;
   - a mesma base da administração ou outra.
3. **Valor mínimo mensal (piso)**, em reais, e se é corrigido por algum índice.
4. **Custódia e escrituração:** se são cobradas à parte, quanto e sobre qual base.
5. **Taxa de performance:** se existe, qual o índice de referência, a periodicidade e a
   linha-d'água.
6. **Quando se paga:** o mês de competência e o dia de pagamento.

**O que os números já indicam** (motor contra a provisão do XML de 03/08/2026, julho/2026, PLs da memória):

| Cálculo                                       | Administração | Gestão       | Total            |
| --------------------------------------------- | ------------- | ------------ | ---------------- |
| Provisões 34 do XML (o que o BTG provisionou) | R$ 21.319,13  | R$ 20.198,11 | **R$ 41.517,24** |
| 0,2% + 1,0% a.a., base 252 (23 dias úteis)    | R$ 7.327,48   | R$ 36.637,40 | R$ 43.964,88     |
| 0,2% + 1,0% a.a., base 365 (31 dias corridos) | R$ 6.816,27   | R$ 34.081,36 | R$ 40.897,64     |

- **O total bate melhor em dias corridos.** O provisionado equivale a cerca de 1,22% a.a.
  sobre o PL médio de R$ 40,1 milhões, em 365 dias. A diferença de R$ 619,60 cabe num piso,
  numa taxa de custódia ou numa base de PL diferente.
- **A divisão não é 0,2% e 1,0%.** As duas provisões têm quase o mesmo valor (cerca de
  0,63% e 0,59% a.a.). Pode ser uma taxa global dividida de outro jeito ou um piso na
  administração. É o principal ponto a ler no regulamento.

Até a resposta, o motor calcula a estimativa (selo "estimado") e a provisão oficial é a do XML.

---

## 3. Rendimentos distribuídos pelo DAMA (decisão 3)

É o evento de cota da regra 13: o que o DAMA distribui aos cotistas. O pacote tem os 13 de
jun/2025 a jun/2026, com data (último dia útil do mês), total e valor por cota, mas **sem
data-com nem data de pagamento**. Faltam jul, ago e set/2026.

| O quê                                                                     | Fonte                                                              |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Valor por cota, data-com e data de pagamento de cada distribuição do DAMA | Avisos de rendimentos do próprio DAMA no Fundos.NET (B3/CVM)       |
| Total pago                                                                | Extrato de conta do DAMA no BTG, ou o aviso × 5.537.031 cotas      |
| Os 13 já registrados                                                      | Aba "Dados RGv1" da memória, completada com as datas do Fundos.NET |

**Por que importa para o livro:**

- **Retorno:** sem as distribuições, a cota cai a cada pagamento e o retorno sai errado.
  No período do pacote, o retorno do DAMA vai de −18,0% para −7,4% com os 13 rendimentos.
- **O a pagar do corte pode ser um rendimento.** O saldo inicial abriu com R$ 301.965,08
  a pagar, marcado como diferença a investigar. Isso dá R$ 0,0545 por cota (5.537.031
  cotas), na ordem de grandeza de um rendimento mensal de FII. Se o aviso de setembro
  confirmar esse valor com data-com até 24/09, o a pagar é o rendimento declarado e ainda
  não pago. A nota da perna deixa de ser "a investigar".
- **Daqui em diante,** cada distribuição entra como evento registrado e aprovado
  (regra 8), na data-com, com o pagamento na data de pagamento. Nunca é deduzida do caixa.

**Rendimento recebido dos FIIs da carteira** é outra coisa. O sistema anterior não
registrava; tinha só a provisão 28 do XML. A fonte são os avisos de cada FII investido no
Fundos.NET. Entra no mesmo motor de eventos, depois do distribuído.

---

## 4. Pergunta ao BTG sobre a Mezanino I (decisão 4)

Rascunho para enviar ao atendimento do administrador:

> **Assunto:** DAMA FII (CNPJ 53.866.872/0001-01): classificação das cotas do FII HIGH
> Mezanino I no XML ANBIMA
>
> Olá,
>
> No XML ANBIMA diário do DAMA FII, as cotas do FII HIGH Mezanino I aparecem como valor
> a receber (provisão), e não no bloco de cotas, como acontece com a Senior V do mesmo
> FII HIGH.
>
> Poderiam confirmar:
>
> 1. Se essa classificação é definitiva ou transitória. Por exemplo, se são cotas
>    subscritas e ainda não integralizadas ou emitidas.
> 2. Se for transitória: em que data as cotas passam para o bloco de cotas, e por qual
>    quantidade e valor unitário.
> 3. Se for definitiva: qual o critério contábil e se o valor acompanha a cota diária
>    do FII HIGH Mezanino I.
>
> Obrigado.

**Enquanto não houver resposta:**

- o livro mantém a Mezanino I como posição em cotas, como a memória de cálculo;
- a conferência da cota gerencial com a oficial se faz no PL e na cota, que não mudam
  com a classificação.
