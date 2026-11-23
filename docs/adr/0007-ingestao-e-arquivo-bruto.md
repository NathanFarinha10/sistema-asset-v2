# 0007. Ingestão por pipeline e arquivo bruto imutável

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, cada fonte entrava do seu jeito: o XML por uma action, a memória de cálculo lida no navegador, o painel de CCIs por conversor próprio. Os problemas:

- PDFs e fotos ficavam dentro do banco;
- um leiaute novo virava erro na tela, ou dado errado em silêncio;
- a memória de 43 MB travava o navegador.

## Decisão

- Toda fonte passa pelo mesmo pipeline:
  1. receber;
  2. **guardar o bruto** (armazenamento de objetos, com hash; o repetido é descartado);
  3. ler com o **parser da fonte e do leiaute** (versionado);
  4. normalizar para o modelo comum;
  5. **validar**;
  6. **casar com o cadastro**;
  7. publicar no núcleo;
  8. disparar os recálculos.
- O processamento é **assíncrono**, numa fila com reexecução e idempotência. A tela nunca espera um parser.
- O que não fecha (leiaute novo, regra violada, sem par) vira **pendência** em Atividades › Pendências de dados, com dono e SLA. Resolvido, o mesmo arquivo bruto é reprocessado.
- Cada fonte tem um **contrato**: o que traz, quando deve chegar, quem é o dono e qual leiaute. Arquivo atrasado gera alerta.
- As regras sobre dado de entrada aprendidas no sistema anterior viram **validações**, cada uma com teste e com o arquivo que a provocou.

## Consequências

- Reprocessar é barato e seguro, e o histórico de cada número aponta para o arquivo de origem.
- O armazenamento de objetos é obrigatório desde o começo (o HighSDK já traz Azure Blob).
- Documentos (laudos, contratos, fotos) usam o mesmo armazenamento, com metadados no banco.

## Adendo de 19/11/2026 — primeira etapa de Carteiras

- A faixa de Operação › Carteiras oferece **Arquivos de Carteira**. O usuário consulta o
  histórico ou usa **Nova carteira**, escolhe o XML ANBIMA, revisa os resultados e decide
  se quer salvar. A validação mostra os valores declarados e calculados no próprio XML.
- A prévia não grava. A confirmação preserva o bruto, a origem e as versões já existentes.
  Uma recusa pode ser registrada como arquivo, sem gerar carteira. Divergências internas e
  problemas de cadastro continuam identificados no histórico e geram pendências conforme o
  pipeline existente.
- A aba Carteira do fundo mostra as posições históricas por classe e data. Livro, transações
  e reconciliação saem da navegação do fluxo. Os registros, as APIs e os endereços diretos
  desses módulos são preservados para os vínculos existentes.

## Adendo de 19/11/2026 — Gestão Diária e publicação com aprovação

- A operação escolhe fundo, classe e data. Os dias úteis posteriores à base histórica
  e os dias com XML em revisão permanecem na fila enquanto não forem publicados. A data explícita permite
  consultar outros dias ou iniciar uma classe sem histórico.
- A prévia de Gestão Diária associa o XML a uma classe e data, guarda o original e
  congela a leitura em uma revisão. As posições publicadas da classe continuam disponíveis
  durante a conferência.
- A carteira paralela usa a última posição publicada anterior à data e a variação dos
  lançamentos do livro até o dia, incluindo efeitos de registros e estornos conhecidos
  depois da versão-base. Os preços seguem a hierarquia existente. A projeção exclui os
  preços do XML do administrador da própria data comparada.
- A decisão do usuário é partir do XML para o consolidado. Ajustes de posição, valor
  e saldo exigem motivo. O motor calcula PL e cota e aplica as verificações existentes.
  A diferença entre as fontes não gera transação. Sem posição anterior, a tela identifica
  a primeira carteira e permite validar o XML e encaminhá-lo com justificativa.
- Um pedido de publicação guarda entradas da comparação, versão dos métodos, valores
  propostos e ajustes. A outra pessoa aprova em Atividades › Aprovações. A aprovação
  revalida a versão e publica no histórico em transação, com autoria e data. Se o XML
  ou as entradas da projeção mudaram, o pedido precisa ser revisto. A versão anterior
  permanece disponível pela data de conhecimento.
