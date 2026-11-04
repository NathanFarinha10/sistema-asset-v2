# Os primeiros 90 dias

Cada fatia entrega valor sozinha e tem um critério de pronto verificável. As fases (F1 a F5) são as do `docs/migracao/mapa-de-modulos.md`.

| Semanas | Fatia | Pacotes de migração a pedir | Pronto quando |
| --- | --- | --- | --- |
| 1–2 | **Fundação e rascunho** (`estrutura-inicial.md`) | Nenhum | O portal navega pelas 6 seções, pelas 56 páginas e pelas 8 entidades; componentes no Storybook; validações passando |
| 3–4 | **F1 · Cadastro mestre** de instrumentos, emissores e fundos e classes, com correspondência de códigos | Cadastro de ativos (§29); fichas de crédito e fundo investido; estrutura de fundos e classes (§18) | Os 414 instrumentos do sistema anterior entram com identificadores e proveniência; nenhum "FIDC HIGH" ambíguo |
| 4–6 | **F1 · Ingestão do XML como ABOR** num fundo de classe única, com XML regular | Leitura do XML ANBIMA; validações do XML (§18, §20) | O XML entra pelo pipeline, com o arquivo bruto guardado; o PL e a carteira batem com o sistema anterior em todos os dias do período; o que não fecha vira pendência |
| 7–8 | **F2 · Livro e saldo inicial** no mesmo fundo | Carteira manual (§13); extrato (§27, para saber o que **não** trazer) | O saldo inicial está na data de corte e as boletas são lançadas a partir dela; a posição do IBOR é calculada e reconciliada contra o ABOR |
| 8–10 | **F2 · Eventos e cota gerencial** | Eventos de cota (§21); performance e benchmark (§23); taxas | Os eventos têm aprovação; a cota gerencial fica dentro da tolerância por 20 dias úteis; o retorno do fundo bate com o sistema anterior |
| 10–11 | **F2 · Memória de cálculo como histórico** | Memória de cálculo (§20, §22) | O histórico do fundo piloto entra marcado como reconstrução; as lacunas aparecem; os números do conjunto-ouro do fundo passam |
| 11–13 | **Conjunto-ouro e o segundo caso difícil:** FII HIGH (várias classes) e um ativo de crédito com lastro | Memória com uma aba por classe (§22); CCIs (§14), só o necessário para o lastro | As linhas do conjunto-ouro dessas áreas passam como testes de aceitação |

Depois dos 90 dias, a ordem segue as fases do mapa de módulos:

- **F3:** esteira e boletas; simulador; comitê; enquadramento; liquidez; passivo; atividades; governança.
- **F4:** CCIs completas; PE imobiliário; imóveis; demonstrações; FIDC; relatórios.
- **F5:** oportunidades e CRM; produtos; organograma; research.

Cada seção da barra só é desligada no sistema anterior quando o conjunto-ouro dela passa aqui.
