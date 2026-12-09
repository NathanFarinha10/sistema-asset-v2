import type { EntityTypeId, TabId } from '@/shared/config/navigation';

/**
 * O que cada aba vai mostrar, por tipo de entidade (arquitetura de páginas › Página de
 * entidade). É texto de rascunho: descreve o conteúdo previsto, não o calcula.
 */
type TabContent = Partial<Record<TabId, string>>;

const FUND: TabContent = {
  panorama:
    'PL, cota oficial e gerencial, retorno no mês, no ano e em 12 meses, liquidez e alertas.',
  carteira: 'Posição do dia (IBOR e oficial); extrato do livro de transações; passivo.',
  analise: 'Composição, vencimentos, concentração por emissor; look-through.',
  resultados:
    'Performance contra o benchmark na janela comum; atribuição; visões contábil e gerencial.',
  risco: 'VaR, stress, sensibilidades, liquidez contra o passivo; enquadramento.',
  governanca: 'Regulamento, comunicados, documentos, agenda e atas.',
  cadastro:
    'Resumo de leitura: ficha, classes e subclasses, taxas, prazos, contas e prestadores. Editar no Cadastro.',
};

export const TAB_CONTENT: Record<EntityTypeId, TabContent> = {
  gestora: {
    panorama:
      'AUM, receita, captação, AUM por classe de ativo e por tipo; o que mudou desde ontem.',
    carteira: 'Fundos e classes com PL; matriz de exposição fundo × classe de ativo.',
    analise: 'Alocação por classe de ativo, categoria e portfólio contra a política.',
    resultados: 'Receita da gestora; retorno ponderado; atribuição por classe de ativo.',
    risco: 'Concentração por emissor e classe de ativo entre fundos; limites da casa.',
    governanca: 'Políticas, comitês e contratos da gestora.',
    cadastro: 'Resumo de leitura: CNPJ, prestadores e pessoas. Editar no Cadastro.',
  },
  fundo: FUND,
  classe: FUND,
  ativo: {
    panorama: 'Posição total, fundos que detêm, taxa, vencimento, PDD e exposição no tempo.',
    carteira: 'Detido por (para cima), lastros (para baixo) e negociações.',
    analise: 'Tese, ficha da emissão ou do fundo, critérios e parecer.',
    resultados: 'PU e carrego; retorno com fluxos pagos.',
    risco: 'Peso no PL de cada fundo, emissor, garantia e prazo.',
    governanca: 'Operações da esteira, atas do comitê, correções manuais e documentos do papel.',
    cadastro:
      'Resumo de leitura: identificadores, emissor, molde, categoria e ligações. Editar no Cadastro.',
  },
  lastro: {
    panorama: 'Saldo, atraso, LTV e etapa de cobrança; no imóvel, obra e vendas.',
    carteira: 'Unidades dentro do imóvel; extrato do colateral; quem carrega este lastro.',
    analise: 'Rating e critérios; DSCR; laudo e fotos.',
    resultados: 'Fluxo pago contra o previsto; no imóvel, TIR, DCF e curva de obra.',
    risco:
      'Inadimplência, comportamento de pagamento, PDD e simulador de PDD; execução 9.514 da CCI.',
    governanca: 'Matrícula, certidão, IPTU, contrato, laudo e marcos da cobrança.',
    cadastro:
      'Resumo de leitura: devedor, ficha do imóvel, dados da servicer e campos protegidos. Editar no Cadastro.',
  },
  emissor: {
    panorama: 'Exposição total ao emissor e ao grupo, somando todos os fundos.',
    carteira: 'Todos os papéis do emissor, por fundo.',
    analise: 'Ficha do emissor, rating público e interno, notas de research.',
    risco: 'Concentração do emissor e do grupo contra os limites.',
    governanca: 'Documentos, atas e decisões sobre o emissor.',
    cadastro: 'Resumo de leitura: CNPJ, grupo econômico e setor. Editar no Cadastro.',
  },
  portfolio: {
    panorama: 'Situação da tese ou do book: capital, valor e marcos.',
    carteira: 'A lista escolhida à mão de ativos e lastros que formam o portfólio.',
    resultados: 'Consolidado que soma fluxos mês a mês, nunca métricas.',
    risco: 'Concentração e exposição do portfólio.',
    governanca: 'Decisões, comitês e documentos do portfólio.',
  },
  cotista: {
    panorama: 'Posição total do cotista e movimentações recentes.',
    carteira: 'Posição por fundo e classe.',
    resultados: 'Retorno da posição do cotista.',
    governanca: 'Documentos, KYC e comunicações.',
    cadastro:
      'Resumo de leitura do cadastro da pessoa. Dado pessoal mascarado fora do escopo de quem vê.',
  },
};
