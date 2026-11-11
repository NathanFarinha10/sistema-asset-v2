# Domínio `registration` — Cadastro

> O que é cada coisa e quem é cada pessoa? O dado mestre (ADR 0005).

A carga inicial dos instrumentos, a partir da exportação do sistema anterior, roda uma vez, com o banco no ar:

```bash
npm run registration:load-legacy -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
```

A de fundos, classes e emissores segue o mesmo caminho (fundos primeiro, depois emissores, cada parte numa transação e uma vez só):

```bash
npm run registration:load-legacy-funds -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
```

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/registration/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo              | O que guarda ou faz                                                                                                                                                                                                                                                                                                                                                                                                                 | Tela                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `instruments`       | Instrumentos, com molde econômico, categoria e identificadores. **Em uso:** regras, carga inicial, rotas (`/registration/instruments`) e tela, com a escrita (ADR 0005, adendo de 10/11/2026): novo, editar, identificadores, encerrar o criado à mão, decidir proposta, e unir e separar por pedido de aprovação                                                                                                                   | Cadastro › Instrumentos                  |
| `issuers`           | Emissores e grupos econômicos. **Em uso:** carga inicial (15 CNPJs), rotas (`/registration/issuers`) e tela, com a escrita (ADR 0005, fase B): novo emissor, edição (nome, grupo, setor, rating público), grupos econômicos e encerrar o criado à mão                                                                                                                                                                               | Cadastro › Emissores e grupos            |
| `people`            | Pessoas físicas e jurídicas com papéis (cotista, devedor, contraparte, prestador, contato), KYC e documentos. **Em uso:** rotas (`/registration/people`) e tela, com a escrita (ADR 0005, adendo de 11/11/2026); os cotistas do sistema anterior entram depois, pelo protocolo                                                                                                                                                      | Cadastro › Pessoas                       |
| `fund-structures`   | Fundos, classes e subclasses da 175, taxas e prazos. **Em uso:** carga inicial (10 fundos, 16 classes), rotas (`/registration/funds`) e tela, com a escrita (ADR 0005, fase C): novo fundo, ficha (prestadores, taxas, prazos), classes (nova, editar, encerrar) e mudança de tipo de classe por pedido de aprovação                                                                                                                | Cadastro › Fundos e classes              |
| `classifications`   | Classificação de investimento (ADR 0012, fase 2): classes de ativo e subclasses, estratégia, listagem, indexador, setor e região; padrão por categoria, exceção por ativo, mandato do fundo, mesa padrão de cada classe de ativo e exceção de mesa por posição. **Em uso:** rotas (`/registration/classifications`), carga inicial (`npm run taxonomy:seed`) e tela                                                                 | Cadastro › Classificações                |
| `market-references` | Índices, curvas, calendários e convenções de contagem. **Em uso (fase B do Dashboard):** séries do BCB, Focus e ETTJ da ANBIMA, coleta por `npm run market:collect` ou pelo botão, rotas `/registration/market` e a tela Dashboard Geral › Mercado. **Cadastro (11/11/2026):** série nova do SGS, correção de ponto por pedido de aprovação, feriados por praça (o da praça nacional conta nos dias úteis) e convenções de contagem | Cadastro › Índices, curvas e calendários |
| `sources`           | Contrato de cada fonte (catálogo em `shared/domain/sources.ts`) e correspondência de códigos. **Em uso:** leitura do contrato com a saúde ao vivo, tabela de correspondência e linhas sem par (`/registration/sources`); a correspondência se escreve no dono da entidade                                                                                                                                                           | Cadastro › Fontes e correspondências     |
