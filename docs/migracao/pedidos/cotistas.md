# Pedido de base — Cotistas (para Cadastro › Pessoas e Backoffice › Passivo)

Escrito em 11/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/cotistas.md`, com o código em `docs/migracao/pacotes/cotistas/`.

O cadastro de Pessoas já existe na plataforma nova (ADR 0005, adendo de 11/11/2026) e nasceu
vazio, por decisão do usuário: os cotistas do sistema anterior entram por este pedido.

```markdown
## Pedido de base — Cotistas

Estou trazendo os **cotistas** para a plataforma nova. Lá, a página Cadastro › Pessoas
(`/cadastro/pessoas`, domínio `registration`) já existe:

- **Pessoa:** PF ou PJ, com a identidade num UUID e o documento (CPF ou CNPJ, dígitos
  conferidos) único quando existe e imutável depois de preenchido.
- **Versão bitemporal:** nome, nome fantasia ou social, e-mail, telefone, observações e o KYC
  (situação, data, validade, risco, PEP), com a fonte de cada campo.
- **Papéis com vigência:** cotista, devedor, contraparte, prestador e contato. O papel pode
  ser de um fundo só; o contato é sempre de outra pessoa.
- **Documentos** anexos, guardados por hash.

O que ainda não existe lá: a **posição** do cotista (cotas, aplicações, resgates), que vai
para Operação › Backoffice › Passivo, e o relatório ao cotista. Não vou construir isso agora,
mas preciso saber o que o cadastro tem de carregar para não refazer depois.

Pelo mapa de módulos, o equivalente no Sistema Asset é `lib/cotistas-*` e
`lib/cotistas-pdf.ts` (sem teste registrado no mapa). Os resgates programados
(`lib/resgates-*`) já estão mapeados para o Passivo, em outro pedido.

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje para cotistas, cada uma com a seção do AGENTS.md e o
   caso real que a motivou.
2. **Funções puras com teste** que valem portar (com o teste junto). O que não tem teste,
   descreva a regra em palavras.
3. **Modelo de dados:** as tabelas e os campos de cotista, com o que cada campo significa, e
   quantas linhas há hoje em cada uma.
4. **Dados lançados à mão** que só existem aí (cadastro de cotistas, contatos, observações) e
   como exportá-los com proveniência (quem lançou e quando, se houver).
5. **Dados derivados** que não se importam (o que os motores novos recalculam).
6. **Números de aceitação:** contagens e totais que a carga tem de reproduzir.
7. **O que não trazer**, e por quê.

Perguntas específicas:

1. **Quem é o cotista no sistema?** Há um cadastro de pessoa (uma linha por CPF ou CNPJ) ou o
   cotista é só um nome dentro de cada fundo? O mesmo cotista em dois fundos é uma linha ou
   duas?
2. **Qual é a chave?** CPF e CNPJ estão preenchidos e válidos? Quantos cotistas não têm
   documento, e quantos têm nome igual com documentos diferentes (ou o contrário)?
3. **De onde vem a lista de cotistas?** Digitada, importada de arquivo do administrador ou do
   escriturador (qual leiaute, com que frequência) ou lida de PDF (`cotistas-pdf.ts`: de que
   documento, e quão confiável é a leitura)?
4. **Quais campos existem por cotista?** Tipo (PF, PJ, fundo, conta e ordem), distribuidor,
   contato, e-mail, endereço, perfil de investidor (qualificado, profissional), suitability,
   KYC, PEP, situação cadastral. Diga quais estão de fato preenchidos.
5. **Cotista que é fundo da casa ou conta e ordem:** como aparece? Há ligação com o cadastro
   de fundos ou com o distribuidor?
6. **Há posição por cotista** (cotas, valor, data) e histórico de movimentações (aplicação,
   resgate, amortização, come-cotas)? Em que tabelas, por fundo ou por classe e subclasse, e
   desde quando?
7. **Concentração:** existe o cálculo de maior cotista ou dos dez maiores? Onde, e com que
   definição (por fundo, por classe, por grupo de cotistas ligados)?
8. **Grupos de cotistas** (família, grupo econômico, mesmo beneficiário final): existe essa
   ligação?
9. **Quem pode ver** os dados de cotista hoje (papel ou permissão)? Há algum mascaramento de
   CPF?
10. **Armadilhas conhecidas** com cotistas (duplicidade, nome truncado no PDF, cotista que
    zerou e voltou, data de posição diferente da data da carteira).
```

Cole este pedido no chat do Claude Code aberto no repositório **Sistema Asset** e traga a
resposta (o pacote de migração) para o chat da plataforma nova.
