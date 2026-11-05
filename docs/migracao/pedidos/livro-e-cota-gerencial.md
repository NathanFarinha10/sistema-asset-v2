# Pedido de base — Livro de transações e cota gerencial (piloto DAMA FII)

Enviado em 04/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/livro-e-cota-gerencial.md`.

```markdown
## Pedido de base — Livro de transações e cota gerencial (piloto DAMA FII)

Estou construindo o **livro de transações da gestora** (IBOR) na plataforma nova
(Operação › Backoffice › Livro de transações; domínio `investment`). A carteira diária deixa
de ser montada pelo backoffice — por XML, memória de cálculo ou carteira manual — e passa a ser
**calculada**:

- **De onde vem:** saldo inicial, boletas, eventos aprovados, aplicações e resgates,
  provisões e preços.
- **Cota:** calculada pela plataforma, é a cota **gerencial**. Vira oficial quando confere
  com a do administrador (XML ANBIMA ou informe diário da CVM).
- **O que não confere** vira quebra com dono.
- **Livro só de acréscimos:** corrigir é estornar e lançar de novo, com motivo.

O piloto é o **DAMA FII (53.866.872/0001-01)**. A reconstrução do sistema anterior já está na
plataforma (pacote carteiras-reconstrucao): a última carteira é a da memória de 24/09/2026
(PL R$ 38.050.621,75; cota 6,87202617; 5.537.031 cotas; 16 linhas), e o último XML é de
25/08/2026. Entre os dois, RECD11 caiu de 222.652 para 181.912 cotas, TRXY11 de 112.288 para
63.584, e entraram cotas da Senior V e da Mezanino I do FII HIGH: são operações que nenhuma
boleta registra.

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Taxas apropriadas: `lib/taxas-fundo.ts`
- Carteira manual: `lib/carteira-manual-*`, `tests/carteira-manual.test.ts` (§13)
- Eventos de cota: `lib/eventos-cota-*` (§20, §21) — o código e os 87 eventos já vieram no
  pacote carteiras-reconstrucao; aqui só o que falta para o livro
- Resgates programados e passivo: `lib/resgates-*`, `tests/resgates*.test.ts` (§12)
- Esteira de operações: `lib/esteira-*`, `tests/esteira.test.ts` (§28) — só o que vira boleta
- Fechamento do dia: `lib/fechamento-types.ts`, `tests/fechamento.test.ts`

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

Operações do DAMA

- Que operações o DAMA faz e com que frequência: compra e venda de cotas de FII na bolsa,
  subscrição de cotas de fundos da casa (Senior V, Mezanino I), aplicação e resgate no Tesouro
  Selic FI, compromissada? Por onde passam hoje (corretora, BTG, mesa) e que documento cada uma
  gera (nota de corretagem, boletim de subscrição, extrato)?
- As mudanças entre 25/08 e 24/09/2026 (RECD11, TRXY11, Senior V, Mezanino I, RECM11, VVRI11):
  há registro delas em algum lugar (notas de corretagem, e-mails, planilha da mesa)? Com data
  de operação, quantidade, preço e corretagem?
- Liquidação: D+2 na bolsa? Como o ajuste de liquidação aparece no XML do BTG e na memória
  (bloco "AJUSTES", regra 4 do pacote da reconstrução)?

Taxas e provisões

- Como `taxas-fundo.ts` apropria taxa de administração, gestão, custódia e performance: base
  (PL do dia anterior?), dias úteis ou corridos, 252 ou 360, taxa mínima mensal? Qual é a do
  DAMA, e onde está o valor que o administrador cobra?
- Que outras despesas o DAMA provisiona (auditoria, CVM, ANBIMA, B3, escriturador) e como
  o sistema anterior as conhece? O a pagar de R$ 301.965,08 de 24/09 é o quê?

Eventos e passivo

- Rendimentos que o DAMA **recebe** dos FIIs que detém: o sistema anterior os registra? De onde
  viriam (B3, aviso do administrador do FII investido)?
- Rendimentos que o DAMA **distribui** aos cotistas: os 13 de jun/2025 a jun/2026 estão nos
  eventos de cota; data-com, data de pagamento e valor por cota estão todos lá?
- Emissões, amortizações e resgates de cotas do DAMA (é fundo fechado?): houve algum desde
  06/2025? Como o passivo é conhecido hoje?

Carteira manual e fechamento

- Regras do §13 da carteira manual: quem lança, o que é obrigatório, como confere; houve
  carteira manual real? (o pacote da reconstrução diz 0 no banco).
- O fechamento do dia: o que ele confere por fundo e em que ordem; o que conta como "fechado".

Preços

- Como o sistema anterior marca a mercado cada tipo de ativo do DAMA: FII listado (fechamento
  da B3?), cota de fundo não listado (cota do informe diário da CVM? do administrador?), cota de
  fundo da casa (a cota da nossa reconstrução?). Há preço digitado à mão (`position_overrides`)?

Números de aceitação

- Para o DAMA, uma janela real em que se saiba o que aconteceu (por exemplo, agosto/2026, com
  os XMLs do BTG): carteira de partida, operações do período e carteira de chegada, para o
  livro reproduzir.
```
