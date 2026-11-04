# Protocolo de migração a partir do sistema anterior

O sistema anterior (repositório **Sistema Asset**) é a fonte do conhecimento, não do código. Ele guarda três coisas que custaram meses:

- **Regras de negócio** escritas a partir de casos reais (o `AGENTS.md` de lá, §11 a §29).
- **Funções puras com teste** (`lib/*-helpers.ts`, `tests/*.test.ts`).
- **Dados lançados à mão** e **números de referência** (fichas, análises, eventos de cota, operações, mapeamentos; os resultados que o conjunto-ouro trava).

A regra é simples: **antes de estruturar qualquer funcionalidade que tenha equivalente lá, pergunte lá.** Quem pergunta é o usuário, colando no chat do sistema anterior o pedido de base que o agente daqui escreve.

```mermaid
sequenceDiagram
  participant N as Agente (repositório novo)
  participant U as Usuário
  participant A as Chat do sistema anterior
  N->>N: Consulta mapa-de-modulos.md
  N->>U: Pedido de base (modelo abaixo)
  U->>A: Cola o pedido
  A->>A: Lê AGENTS.md, lib/, tests/, schema e dados
  A->>U: Pacote de migração (modelo abaixo)
  U->>N: Cola o pacote
  N->>N: Guarda em docs/migracao/pacotes/<modulo>.md
  N->>N: Constrói pela arquitetura nova; regra vira teste
  N->>U: Divergências registradas e conjunto-ouro passando
```

## Quando o protocolo é obrigatório

- **Sempre** que a funcionalidade aparece em `mapa-de-modulos.md` com origem no sistema anterior.
- **Sempre** que a funcionalidade toca um número do `conjunto-ouro.md`.
- **Dispensado** para o que é só casca: o rascunho do portal, componente visual sem regra, configuração de infraestrutura.

Na dúvida, o agente pergunta ao usuário se vale pedir a base. Nunca adivinha uma regra do sistema antigo.

## 1. Pedido de base (o agente daqui escreve; o usuário leva)

O agente preenche o modelo e entrega ao usuário dentro de um bloco de código, pronto para colar:

````markdown
## Pedido de base — <nome da funcionalidade>

Estou construindo **<página ou fluxo>** na plataforma nova
(rota `<rota>` em docs/referencia/arquitetura-de-paginas.md; domínio `<domínio>`).
Pelo mapa de módulos, o equivalente no Sistema Asset é: <módulos e arquivos>.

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
- <pergunta 1>
- <pergunta 2>
````

## 2. Pacote de migração (o sistema anterior responde; o usuário traz)

O chat do sistema anterior responde neste formato. Código vem completo, nunca resumido.

````markdown
# Pacote de migração — <nome>

Origem: Sistema Asset, commit <hash>, <data>.

## Regras
| # | Regra | Seção do AGENTS.md | Caso real |
| --- | --- | --- | --- |

## Funções e testes
Para cada arquivo: caminho, papel e código completo (helpers e testes).

## Dados
| Tabela antiga | O que é | Registros | Manual ou derivado | Como exportar |

## Fontes
| Fonte | Formato | Onde está | Exemplo |

## Números de aceitação
| Caso | Entrada | Resultado esperado | Como conferir no sistema anterior |

## Armadilhas

## Não trazer
| O que | Por quê | O que substitui na arquitetura nova |

## Divergências conhecidas com a arquitetura nova
````

## 3. O que o agente daqui faz com o pacote

1. **Guarda o pacote** em `docs/migracao/pacotes/<modulo>.md`. O código de referência fica em `docs/migracao/pacotes/<modulo>/`, fora de `modules/`, porque é referência e não importação.
2. **Converte cada regra em teste**: a regra, o caso real e o arquivo de exemplo quando houver.
3. **Porta cada função com revisão.** Ela vai para a camada certa (motor puro, validação de ingestão ou service), com o nome em inglês e o teste junto. **Função sem teste não é portada.**
4. **Leva o dado manual por importação com proveniência** (`origem: "sistema anterior"`, autor e data originais). Dado derivado não se importa; ele é recalculado.
5. **Monta a tela** conforme `arquitetura-de-paginas.md`.
6. **Acrescenta os números de aceitação** ao `conjunto-ouro.md` e aos testes.
7. **Registra as divergências:** o que mudou em relação ao pacote, e por quê, na seção "Divergências" do pacote ou num ADR, se for estrutural.

## 4. Ordem sugerida

Segue `docs/plano/primeiros-90-dias.md`:

1. Cadastro mestre.
2. Ingestão do XML como ABOR.
3. Livro e eventos.
4. Conjunto-ouro.
5. Lastros (CCIs, empreendimentos, unidades).
6. Esteira.
7. Os demais módulos, por seção.
