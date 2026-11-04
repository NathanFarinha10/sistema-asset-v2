# Pedido de base — Filas por área e pendências

Enviado em 04/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/filas-de-atividades.md`.

```markdown
## Pedido de base — Atividades e filas por área (com SLA)

Estou construindo a **fila de trabalho** da plataforma nova: Atividades › Filas por área
(`/atividades/filas`) e Atividades › Pendências de dados (`/atividades/pendencias`), no
domínio `task`. Na arquitetura nova, tudo o que não fecha vira item de fila com dono, prazo
e SLA: a exceção da ingestão, a quebra de reconciliação, o cadastro sem par e as etapas da
esteira caem no mesmo motor de fila, por área. O primeiro uso será receber as pendências do
cadastro mestre (cota sem CNPJ, emissor sem nome, união de cadastros a decidir, taxas a
confirmar), todas na fila do **backoffice**.

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Atividades e filas por área: `lib/tarefas-*`, `tests/fila-atividades.test.ts` (§26)
- As áreas de trabalho e o vínculo usuário × área (`user_areas` ou equivalente)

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

Fila e dono

- Quais áreas existem hoje e quem pertence a cada uma? Uma pessoa pode estar em várias?
- Como um item chega a uma área: regra fixa por tipo, escolha de quem cria, ou outra?
- Como a pessoa "pega" um item da fila? Há dono individual além da área? Dá para devolver
  à fila ou passar para outra área? Isso fica registrado?

Situações e histórico

- Quais situações um item tem (aberto, em andamento, aguardando terceiro, resolvido,
  cancelado...)? Quais transições valem e quem pode fazer cada uma?
- O que fica registrado em cada mudança (quem, quando, comentário)? Item resolvido pode
  ser reaberto?
- Item que deixou de fazer sentido (o problema sumiu sozinho) é fechado por quem, e como?

Prazo e SLA

- Como o prazo de cada item é definido: SLA fixo por tipo e área, prazo digitado, dia útil
  ou corrido? Qual calendário de feriados?
- O que acontece quando o SLA estoura: alerta, cor, escalonamento para alguém?
- Há prioridade além do prazo? Como é calculada?

Duplicidade e origem

- Como o sistema evita abrir duas vezes o mesmo item (o mesmo problema achado de novo)?
- Itens criados automaticamente (por uma carga, por uma regra) aparecem diferentes dos
  criados por pessoas? Guardam de onde vieram?

Dados

- Quantos itens existem hoje, por área e situação? Quais itens abertos precisam vir para
  a plataforma nova, e quais são só histórico?
- Há SLAs ou configurações por área digitados à mão que precisam vir?
```
