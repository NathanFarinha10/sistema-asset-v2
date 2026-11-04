# Docs técnicos herdados do HighSDK

Cópias de `docs/` do HighSDK, com um aviso no topo de cada arquivo dizendo o que mudou. Elas
explicam as **camadas**, as **convenções de API**, os **testes** e o **passo a passo de um
módulo**, que valem aqui como no HighSDK.

Onde o texto daqui e o pacote da plataforma divergem, **vale o pacote** (os ADRs em
`docs/adr/` e o `AGENTS.md` da raiz). As divergências registradas:

| Tema | HighSDK | Plataforma | Onde está |
| --- | --- | --- | --- |
| Domínios | Quatro | Cinco, com `investment` | ADR 0006, `docs/domains.md` |
| Rotas do frontend | Pelo recurso (`/contatos`) | Prefixo da seção em português (`/operacao/fundos`) | ADR 0009 |
| Exclusão | Soft delete (`deletedAt`) | Vigência bitemporal; livro só de acréscimo | ADR 0003, ADR 0004 |
| Design | `design-system.md`, tokens `crm-*`, `Topbar` | `docs/design/DESIGN.md`, `PageHeader`, `SectionBand` | ADR 0010 |
| Storybook | Pacote com cópias dos componentes | Mostra os componentes reais de `frontend/shared/components/ui` | ADR 0010 (adendo) |
| Acesso | Perfis + áreas | Perfis + áreas + escopo por fundo e mesa | ADR 0002 (adendo) |
| Testes do backend | `npm test` sobe Postgres em Docker | `npm test` sem banco; e2e em configuração própria | ADR 0002 (adendo) |

Não vieram: `design-system.md` (substituído pelo DESIGN.md), `domains.md` (reescrito em
`docs/domains.md`), `getting-started.md` (substituído pelo README da raiz), os guias e
instruções do programa Embaixadores de IA, e os módulos de CRM.
