# 0009. Rotas, faixa da seção e contexto na URL

- Estado: aceita
- Data: 2026-11-03

## Contexto

O usuário decidiu manter a organização macro da barra lateral e levar a quebra por página para dentro de cada seção. O Sistema Asset chegou a achatar a barra e voltou atrás.

O HighSDK usa route groups que não aparecem na URL, com URLs pelo recurso.

## Decisão

- **Barra lateral:** só as seis seções, na ordem fixa, com a busca (Ctrl+K) no topo. Clicar numa seção leva à página de entrada dela.
- **Faixa da seção:** no topo de toda tela, mostra o nome da seção e as páginas agrupadas. Não mostra seletor de mesa nem data de referência (adendo de 23/11/2026). É a faixa que cresce, nunca a barra.
- **Rotas em português, sem acento, com o prefixo da seção:** `/inicio`, `/atividades/...`, `/cadastro/...`, `/oportunidades/...`, `/operacao/...`, `/gestao/...`. Isso diverge do HighSDK, porque a URL é lida por quem usa e a seção é a primeira informação dela.
- **A aba é parte do endereço:** `/operacao/fundos/:id/risco`.
- **O contexto viaja na query:** `?data=` (data de referência), `?fluxo=` (fluxo guiado aberto). Copiar o link reproduz a tela.
- **Rotas curtas** para e-mail e relatório: `/f/:id`, `/a/:id` e `/l/:id`.
- A configuração de navegação é **gerada de `docs/plano/navegacao.json`**, e qualquer página nova entra primeiro nesse arquivo.
- **API:** paths em inglês, pelo recurso, como no HighSDK.

## Consequências

- A barra lateral nunca passa de seis itens.
- Link compartilhado mostra o que a pessoa via, inclusive a data.
- Mudar a navegação exige atualizar o JSON e a arquitetura de páginas juntos.

## Adendo de 16/11/2026: Painel de Desenvolvimento

**Contexto.** Algumas telas são de quem mantém a plataforma, não do dia a dia da gestora: a
classificação de investimento, os índices, curvas e calendários e as fontes com as
correspondências de códigos. O usuário pediu que saíssem do Cadastro para um painel só do
desenvolvimento, aberto por um ícone discreto.

**Decisão.**

- **Fora das seis seções e da barra lateral:** o painel não é seção nem item da barra. Ele
  segue o precedente de `/conta`: rota fora da barra (`rotasForaDaBarra`), aberta por um ícone
  discreto ao lado do nome do usuário, no rodapé da barra (desde 26/11/2026, ver o adendo abaixo).
- **Rota `/desenvolvimento`:** abre em `/desenvolvimento/classificacoes`. As outras páginas
  são `/desenvolvimento/mercado` e `/desenvolvimento/fontes`.
- **Mapa:** o bloco `painelDesenvolvimento` do `navegacao.json` lista as páginas e gera o
  `DEV_PANEL` da configuração tipada. Quem entra vê uma faixa própria com as três páginas.
- **Acesso:** o papel novo **Desenvolvimento** (ADR 0012) dá a entrada, seja qual for o papel
  ativo. O ícone aparece para todos. Quem não tem o papel vê "Você não tem permissão de
  acesso", e a página não carrega. As páginas do painel só entram na busca para quem tem o
  papel.
- **A API não muda:** as rotas de classificação, mercado e fontes continuam servindo as
  outras telas, como o Dashboard Geral › Mercado e a Operação. As escritas seguem as
  capacidades de sempre.

**Consequências.**

- O Cadastro passa a ter quatro páginas, e o mapa passa a ter 53 páginas de seção.
- Os usuários fixos de desenvolvimento recebem o papel. Em ambiente com login, o
  Administrador o atribui em Gestão › Usuários e Acessos, depois de rodar o seed, que cria o
  papel.
- Quem não tem o papel (por exemplo, o Diretor de gestão, que edita a classificação) deixa de
  ver essas telas, até receber o papel.

## Adendo de 23/11/2026 — sem mesa e sem data na faixa

- A faixa da seção deixa de ter o seletor de mesa e o seletor de data. Não se filtra a visualização por mesa, e ?mesa= não é mais lido.
- A data de referência (`?data=`) continua na URL, mas o controle mora dentro das páginas em que a data muda o que se vê (Fundos, Gestoras, Ativos e a página do fundo), pelo componente `ContextDateControl`. Ele mostra os números oficiais do dia escolhido.
- A visão retroativa ("como sabíamos em", `?conhecido=`) deixou de existir na tela: o parâmetro é ignorado. A bitemporalidade do dado (ADR 0004) segue no banco.

## Adendo de 26/11/2026 — o usuário em círculo, barra recolhida e busca nos dados

- **O usuário sai da barra lateral.** Vira um círculo com as iniciais no canto superior direito (na faixa da seção, ao lado das notificações; nas páginas sem faixa, numa linha só dele). O menu traz nome, papel, Minha conta, o Painel de Desenvolvimento e Sair.
- **O Painel de Desenvolvimento só aparece no menu de quem tem o papel Desenvolvimento.** O ícone que aparecia para todos (adendo de 16/11/2026) deixou de existir. A rota `/desenvolvimento` continua mostrando "Você não tem permissão de acesso" a quem chegar sem o papel.
- **A barra lateral abre recolhida** (ícones de 64px), para dar espaço ao conteúdo. Quem a expande tem a escolha lembrada no navegador (`localStorage`, só conveniência). No celular, o menu é uma gaveta sempre aberta por inteiro.
- **A busca (Ctrl+K) acha os dados.** Além das telas e dos fluxos, consulta fundos, ativos, CCIs, emissores e pessoas pelo parâmetro `busca` das listas do Cadastro, depois de uma pausa na digitação e com 2 letras ou mais. A permissão é a da própria API. As "entidades de exemplo" saíram da busca. O instrumento abre a ficha do Cadastro, que existe para todos; a página de CCIs só existe para a que já tem dado da servicer.