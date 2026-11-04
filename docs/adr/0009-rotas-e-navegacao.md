# 0009. Rotas, faixa da seção e contexto na URL

- Estado: aceita
- Data: 2026-11-03

## Contexto

O usuário decidiu manter a organização macro da barra lateral e levar a quebra por página para dentro de cada seção. O Sistema Asset chegou a achatar a barra e voltou atrás.

O HighSDK usa route groups que não aparecem na URL, com URLs pelo recurso.

## Decisão

- **Barra lateral:** só as seis seções, na ordem fixa, com a busca (Ctrl+K) no topo. Clicar numa seção leva à página de entrada dela.
- **Faixa da seção:** no topo de toda tela, mostra o nome da seção e as páginas agrupadas. Em Operação, mostra também o seletor de mesa e a data de referência. É a faixa que cresce, nunca a barra.
- **Rotas em português, sem acento, com o prefixo da seção:** `/inicio`, `/atividades/...`, `/cadastro/...`, `/oportunidades/...`, `/operacao/...`, `/gestao/...`. Isso diverge do HighSDK, porque a URL é lida por quem usa e a seção é a primeira informação dela.
- **A aba é parte do endereço:** `/operacao/fundos/:id/risco`.
- **O contexto viaja na query:** `?data=` (data de referência), `?conhecido=` (visão bitemporal), `?mesa=`, `?fluxo=` (fluxo guiado aberto). Copiar o link reproduz a tela.
- **Rotas curtas** para e-mail e relatório: `/f/:id`, `/a/:id` e `/l/:id`.
- A configuração de navegação é **gerada de `docs/plano/navegacao.json`**, e qualquer página nova entra primeiro nesse arquivo.
- **API:** paths em inglês, pelo recurso, como no HighSDK.

## Consequências

- A barra lateral nunca passa de seis itens.
- Link compartilhado mostra o que a pessoa via, inclusive a data.
- Mudar a navegação exige atualizar o JSON e a arquitetura de páginas juntos.
