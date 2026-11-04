# Pedido de base — Reconstrução a partir do banco do sistema anterior

Enviado em 04/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/reconstrucao-base-anterior.md`.

```markdown
## Pedido de base — Carteiras e memória de cálculo do banco, como reconstrução

Estou trazendo para a plataforma nova o que o sistema anterior **já leu** dos XMLs e das
memórias de cálculo, porque os arquivos brutos não foram guardados. Na arquitetura nova:

- a **exportação que você gerar vira o arquivo bruto** de uma fonte "sistema anterior",
  guardada com hash e lida por um leitor próprio (ADR 0007);
- o que entrar é marcado como **reconstrução**, com a origem de cada carteira (XML ou
  memória), e nunca se confunde com um XML relido;
- quando o XML real de um dia chegar, ele vira a versão vigente e a reconstruída fica
  guardada (dado bitemporal, ADR 0004);
- a memória é **saldo inicial e passado**, não fonte diária; a emenda memória × XML do
  sistema anterior não vem como regra de cálculo.

A ingestão do XML já está construída (pacote ingestao-xml-anbima): o leitor, as cinco
conferências e a carteira do administrador. O cadastro mestre também (pacote
cadastro-mestre).

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Memória de cálculo: `lib/memoria-calculo-*`, `tests/memoria-*.test.ts` (§20, §22)
- Carteiras: `portfolio_snapshots`, `portfolio_positions`, `portfolio_provisions`, de todas
  as origens (§18, §20)
- Correções sobre a carteira: `position_overrides`, `position_override_history` (§18)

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

A exportação (o "arquivo bruto" da reconstrução)

- Um script só de leitura que exporte **todas** as carteiras gravadas, de todas as origens
  (`xml`, `memoria`, `manual`), com o header completo, **todas as linhas** (com o `raw`)
  e todas as provisões. Formato JSON Lines, um registro por carteira, com nomes de campo
  estáveis e versão do formato no topo. Diga o tamanho esperado e se precisa ser
  partido por fundo.
- Para cada carteira: `origin`, `source_file`, `imported_at`, `imported_by`, `reconciled`,
  `validated` (com quem e quando), se foi substituída ou emendada, e a chave de classe
  como o sistema anterior a usou.
- As correções de `position_overrides` e o histórico, separados das carteiras (elas
  viram dado de instrumento ou de preço, com autor, não remendo na carteira).

Memória de cálculo

- Os arquivos originais das memórias (as planilhas) existem em algum lugar? Se existirem,
  prefiro guardá-los como bruto e escrever um leitor próprio; diga onde estão, quantos são
  e de quais fundos.
- O que o leitor da memória grava por dia: carteira com linhas, ou só PL, cota e
  quantidade? Quais blocos e abas ele lê (inclusive "Imoveis", "AJUSTES", "Mezanino I")?
- Como a memória identifica a classe (`outras_classes`, a cota e o PL, §22) e quais
  classes provisórias (`MEMORIA-…`) ainda existem?
- As lacunas na série (`lacunasNaSerie`), os dias com cota negativa (FII BTowers,
  11/2014 a 06/2017) e os dias que fecham ou não: como identificar cada um na exportação?
- O que a emenda memória × XML fazia exatamente, e quais carteiras foram emendadas (para
  marcá-las e não repetir a emenda)?

Números de aceitação

- Por fundo e classe: quantos dias de memória e de XML, primeiro e último dia, e o PL e a
  cota do primeiro e do último (HIGH Multi 1.881 dias; FII BTowers 2.337; FII HIGH 2.861,
  7 classes; HGAG11 1.093; HGI CI FII 1.390).
- A soma de controle de cada fundo (PL somado em todas as datas) para conferir a carga.

O que não trazer

- Quais dados do banco são **derivados** (consolidado, movimentações detectadas,
  eventos inferidos) e devem ser recalculados pelos motores em vez de importados?
```
