# Pedido de base — Ingestão do XML ANBIMA como ABOR

Enviado em 04/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/ingestao-xml-anbima.md`.

```markdown
## Pedido de base — Ingestão do XML ANBIMA (carteira do administrador)

Estou construindo a **ingestão do XML ANBIMA** na plataforma nova
(Operação › Backoffice › Ingestão, rota `/operacao/backoffice/ingestao`, e o fluxo
"Enviar arquivo"; domínio `investment`). Na arquitetura nova o XML do administrador é o
**ABOR**: ele entra por um pipeline (receber → guardar o bruto com hash → ler com o parser
da fonte e do leiaute → normalizar → validar → casar com o cadastro → publicar), e depois
é **reconciliado** contra o livro da gestora. Ele **não** vira a posição oficial do livro,
e nenhuma operação é deduzida da diferença entre dois XMLs. O que não fecha vira
pendência com dono, nunca erro na tela nem dado errado em silêncio.

O cadastro mestre já está na plataforma nova (pacote cadastro-mestre): instrumentos,
fundos, classes e emissores, com a regra de casamento por ISIN real, código CETIP,
ticker e rótulo de fonte.

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Leitura do XML: `lib/anbima-parser.ts`, `lib/anbima-types.ts`, `tests/anbima*.test.ts` (§18, §20)
- Carteira vigente e consolidação: `lib/carteiras-*`, `tests/ativos-consolidados.test.ts`,
  `tests/carteira-*.test.ts` (§18, §23, §24) — só no que toca a leitura e a validação do XML
- A action que recebe o upload e grava `portfolio_snapshots` e `portfolio_positions`

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md
   e o caso real que a provocou.
2. **Funções puras e testes** envolvidos — caminhos e código completo dos helpers
   e dos testes que os travam.
3. **Modelo de dados atual** (models Prisma envolvidos) e **o que é dado manual**
   que precisa vir para a plataforma nova, com contagem de registros.
4. **Fontes** (arquivos, planilhas, sistemas externos), onde ficam e um exemplo real.
5. **Números de aceitação**: casos reais com entrada e resultado esperado.
6. **Armadilhas**: o que deu errado e não pode voltar.
7. **O que NÃO trazer**: lógica que existe só por causa da arquitetura antiga
   (dedução por foto, remendo de chave etc.).

Perguntas específicas desta funcionalidade:

Leiaute e variações

- Qual versão do leiaute ANBIMA chega hoje (4.01?) e quais administradores mandam
  (Vórtx, BTG e outros)? O que muda de um administrador para outro: tags ausentes,
  campos em outro formato, arquivo por fundo ou por classe, encoding?
- Quais tags o parser lê em cada bloco (`header`, `titpublico`, `titprivado`, `acoes`,
  `opcoes`, `cotas`, `caixa`, `imoveis`, `provisao`, `despesas`, `swap`, `termo`,
  `futuro`, `outros`) e quais ignora de propósito? Por quê?
- Como o XML identifica a **classe** num fundo de várias classes (FII HIGH: SUB e MZ)?
  É um arquivo por classe? Que campo do header traz o ISIN da classe?
- Como apareceu a "classe" `BR0000000000` do FIDC HIGH BRAVE (66.940.344/0001-99) de
  29/05/2026 a 08/07/2026, antes da classe `BR0SKGCTF003`? O header vinha com ISIN de
  preenchimento?

Valores e campos

- Qual campo é o valor de mercado da linha em cada bloco (`valorfindisp`,
  `valorfinanceiro`, `puposicao` × `qtdisponivel`...)? Qual é o PU? Onde vem a PDD
  (`provision_pct`)?
- O `coupom` não é taxa confiável (§11). Qual é a fonte certa da taxa e do indexador de
  cada papel no XML, se houver?
- Como o "ajuste de liquidação" chega no XML e por que gravá-lo como caixa dava −R$ 267 mil
  no caixa do dia (DAMA −R$ 242 mil, HGI CI FII −R$ 47,5 mil)? Qual é a regra certa?
- Como entram provisões, despesas, valores a pagar e a receber? Eles fecham o PL?

Validações que o sistema anterior faz (ou devia fazer)

- O PL do header bate com a soma dos ativos menos os passivos? Com que tolerância?
- Cota × quantidade de cotas = PL? Com que tolerância, e o que acontece quando não bate?
- O que o parser faz com **duas linhas do mesmo papel no mesmo dia** (os dois lotes do
  CRI 22G0893940 no HGI ATIV, com o mesmo ISIN)? E com linhas idênticas repetidas?
- Como detecta **leiaute desconhecido** ou campo faltando? Hoje vira erro na tela, dado
  errado em silêncio, ou é recusado?
- Arquivo repetido (mesmo fundo, mesma data) substitui o anterior? Como saber que é o
  mesmo arquivo?

Arquivos e histórico

- Quantos XMLs o sistema já leu, por fundo, e de que período? O sistema guarda só o nome
  (`source_file`): onde estão os arquivos brutos hoje (e-mail, OneDrive do backoffice,
  portal do administrador), e quem pode juntá-los?
- Com que frequência cada administrador manda, a que horas, e o que acontece quando
  atrasa?
- Há XMLs conhecidos como quebrados ou corrigidos depois pelo administrador?

Exportação

- Como exportar, para conferir a carga do outro lado, o resumo por fundo, classe e data
  (PL, cota, quantidade de cotas, número de linhas, soma por bloco) de todos os XMLs já
  lidos? Isso vira o número de aceitação da ingestão nova.
```
