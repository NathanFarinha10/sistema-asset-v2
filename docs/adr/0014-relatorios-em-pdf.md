# 0014. Relatórios em PDF gerados no servidor, com o documento Highpar

- Estado: aceita (etapa 1 entregue em 15/12/2026; as demais pendentes)
- Data: 2026-12-15

## Contexto

Só a ata do comitê e o parecer saem em PDF, pela impressão do navegador (ADR 0012). Serve para um texto livre, mas não para um relatório de números: a impressão depende do navegador, não tem versão, não repete cabeçalho de tabela nem numera página de forma confiável, e não roda fora da tela. O sistema anterior tinha um kit de PDF próprio, mas ficou incompleto; a decisão é **construir do zero**, sem tomá-lo como referência (decisão do usuário, 15/12/2026).

O mapa dos relatórios que o sistema deve ter, em ondas, está em `docs/plano/relatorios-pdf.md`.

## Decisão

1. **O PDF nasce no servidor**, a partir de dados que o servidor já tem, e a tela só baixa o arquivo. A tela nunca monta o documento nem manda números para ele.
2. **O relatório lê resultado, nunca calcula** (ADR 0008). Cada número do documento é o mesmo que a tela da classe mostra, vindo dos mesmos motores (`positionCost`, `fundAnalysis`, a cota ajustada). Número novo em relatório exige a métrica no catálogo, como em tela.
3. **Biblioteca:** `pdfkit`, com as fontes estáticas dos pacotes `@fontsource/manrope` e `@fontsource/lora` (o PDF não embute fonte variável, que é a que o frontend usa). Não se usa navegador sem tela: pesa na instalação e no deploy, e o desenho é todo controlado.
4. **Um kit de documento** em `backend/src/shared/pdf/`, agnóstico de domínio: `ReportDocument` (capa, faixa e rodapé em toda página, seção, blocos de número, tabela com cabeçalho repetido e totais que não ficam sozinhos, aviso), o tema (`theme.ts`) e a formatação pt-BR (`format.ts`). Cada relatório é uma função pura que desenha dados prontos (`utils/`), e um serviço que os junta.
5. **O padrão visual é o do `DESIGN.md`:** azul `primary` na capa, na faixa e nos títulos; o dourado só como acento (filete, marca de bloco); Lora no título do documento e Manrope no resto, com algarismos tabulares; selo do estado do dado (oficial, gerencial, estimado, manual) em toda seção de número; `negative` e terracota (`overdue`) só para sinal e atenção. O tema é o único lugar do backend com cor, e o relatório pede um tom, nunca uma cor. O logotipo existente é o branco, por isso só aparece sobre o azul (capa e faixa); a página de miolo é branca.
6. **Rodapé de rastreabilidade:** o fundo e a data-base em toda página e, no fim, a data e a hora da geração, a versão do relatório e a de cada motor. Reabrir o relatório com a mesma data-base e o mesmo conhecimento (ADR 0004) devolve os mesmos números.
7. **Etapa 1 não guarda o arquivo.** Cada chamada o gera de novo. Guardar o arquivo gerado, com versão e hash (e a fila para os pesados), exige tabela e migration e fica para a etapa seguinte; a escolha de armazenamento segue o ADR 0007.

## Consequências

- Duas dependências novas no backend (`pdfkit` e, em desenvolvimento, `@types/pdfkit`) e dois pacotes de fonte. O logotipo vai embutido num módulo TypeScript, porque o `tsc` do build não copia imagem.
- Qualquer relatório novo reaproveita o kit: o custo de um relatório passa a ser juntar os dados e dizer o que desenhar.
- O relatório de uma classe lê vários serviços do módulo `funds`; relatório que junta vários módulos precisa de um contrato público de leitura em cada um (um módulo nunca importa arquivo interno de outro).
- O mesmo desenho vale para a ata e o parecer, que podem sair do navegador para o servidor quando houver o arquivo guardado.
- Quem consome o PDF fora da casa (cotista, administrador) passa a exigir permissão própria, mascaramento de dado pessoal e talvez aprovação antes do envio: ficam para a onda 3.

## Etapas

1. **Entregue (15/12/2026).** O kit de documento e o **Relatório Gerencial da classe** (`GET /investment/funds/:id/reports/management`), pelo botão "Relatório em PDF" do cabeçalho da página do fundo.
2. Relatório de risco, de liquidez e de enquadramento do fundo.
3. Guardar o arquivo gerado, com versão, hash e quem gerou (migration).
4. Relatórios que saem da casa: extrato do cotista, relatório mensal ao cotista, lâmina.
