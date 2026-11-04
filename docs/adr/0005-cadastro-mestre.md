# 0005. Cadastro mestre e correspondência de identificadores

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, a identidade do ativo era o primeiro campo preenchido: ISIN, depois código, emissor, descrição. Isso trouxe três erros:

- o ISIN `BR0000000000` juntava papéis diferentes;
- o código 210100 vale para toda LFT;
- dois fundos com o nome "FIDC HIGH" foram tratados como um.

O cadastro mestre só veio na fase 1 da arquitetura (414 ativos), depois de tudo isso.

## Decisão

- **Instrumento, emissor, grupo econômico, pessoa, fundo, classe, subclasse, índice e curva têm identidade própria (UUID)**. Nenhum identificador de mercado é chave primária.
- Uma **tabela de correspondência** liga cada identificador de cada fonte à entidade, com vigência. Exemplos: o ISIN; o código CETIP; o ticker; o CNPJ; o código do administrador; o código da servicer.
- **Identificador de preenchimento não identifica:** `BR0000000000`, o código de tipo de título público e o nome igual.
- Cada campo do cadastro guarda a fonte e segue uma **regra de precedência por campo**. O vazio de uma fonte nunca vence o preenchido.
- **Unir e separar cadastros** são operações explícitas, com histórico e aprovação.
- O instrumento tem um **molde econômico** (fluxo programado, participação listada, cota de fundo, derivativo, ativo real e privado, caixa e financiamento) e uma **categoria** de mercado por cima.

## Consequências

- Posição, operação, preço e evento sempre apontam para o UUID; o código de mercado é atributo.
- Instrumento sem par na ingestão vira pendência ("sem par"), resolvida no fluxo Novo instrumento.
- A seção Cadastro deixa de ser vazia: é a bancada do dado mestre.
