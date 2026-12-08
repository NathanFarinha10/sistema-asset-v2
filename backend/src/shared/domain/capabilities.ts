import type { RoleName } from './roles';

/**
 * O que cada papel pode fazer (permissão por capacidade; arquitetura-alvo › Segurança). A rota
 * de escrita pede uma capacidade, e quem tem qualquer um dos papéis dela passa. A matriz foi
 * decidida pelo usuário em 05/11/2026 e passou aos papéis do ADR 0012; o escopo por fundo e
 * mesa entra depois.
 *
 * O frontend espelha esta tabela só para esconder botões
 * (`frontend/modules/management/auth/capabilities.ts`). A autoridade é esta.
 */
export const CAPABILITIES = {
  /** Lançar boleta no livro de transações. */
  lancar_boleta: ['Administrador', 'Operações'],
  /** Estornar lançamento do livro. */
  estornar_lancamento: ['Administrador', 'Operações'],
  /** Calcular (e gravar) a cota gerencial de um dia. */
  calcular_cota: [
    'Administrador',
    'Operações',
    'Controller',
    'Diretor de gestão',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /** Enviar, conferir antes de enviar e reprocessar arquivo da ingestão. */
  enviar_arquivo: ['Administrador', 'Operações'],
  /** Ressincronizar as pendências da ingestão na fila. */
  sincronizar_pendencias: ['Administrador', 'Operações'],
  /** Editar o organograma: unidades, cargos, pessoas e fundos das mesas (ADR 0012). */
  editar_organizacao: ['Administrador', 'Diretor de gestão'],
  /** Editar a classificação de investimento e as regras de mesa (ADR 0012, fase 2). */
  editar_classificacao: ['Administrador', 'Diretor de gestão'],
  /**
   * Esteira de operações (ADR 0012 fase 3; matriz decidida pelo usuário em 09/11/2026). A
   * segregação de funções é conferida no serviço: quem solicita não aprova sem comitê, quem
   * aprova não registra a ordem, quem registra a ordem não confere.
   */
  /** Solicitar e cancelar operação. */
  esteira_solicitar: [
    'Administrador',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de gestão',
  ],
  /** Registrar a análise de crédito. */
  esteira_analisar: ['Administrador', 'Analista de investimentos'],
  /** Rodar o pré-trade. */
  esteira_pretrade: [
    'Administrador',
    'Analista de risco e compliance',
    'Diretor de risco e compliance',
  ],
  /** Aprovar (dentro da alçada, ou com o item da ata). */
  esteira_aprovar: ['Administrador', 'Gestor de portfólio', 'Diretor de gestão'],
  /** Registrar a ordem. */
  esteira_ordem: ['Administrador', 'Trader'],
  /** Conferir a operação com as boletas do livro. */
  esteira_conferir: ['Administrador', 'Operações'],
  /** Redigir, fechar e corrigir a ata do comitê. */
  gerir_comite: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Diretor de risco e compliance',
  ],
  /** Definir a alçada de um fundo. */
  definir_alcada: ['Administrador', 'Diretor de gestão', 'Diretor de risco e compliance'],
  /** Coletar agora as séries de mercado, o Focus e a ETTJ (pacote dashboard-geral, fase B). */
  coletar_mercado: ['Administrador', 'Operações', 'Controller'],
  /** Criar e encerrar obrigação, cumprir ou cancelar ocorrência e guardar documento do fundo. */
  gerir_agenda: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Operações',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /** Triar, converter em tarefa e encerrar solicitação (registrar, qualquer pessoa registra). */
  gerir_solicitacoes: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Operações',
    'Controller',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /**
   * Editar o cadastro mestre: instrumentos, emissores, fundos e classes (decisão do usuário de
   * 10/11/2026: o backoffice é o dono). Unir e separar cadastros abrem pedido de aprovação.
   */
  editar_cadastro: ['Administrador', 'Operações', 'Controller'],
  /**
   * Reconciliar o livro com o administrador, apontar a causa de uma quebra, registrar chamado e
   * pedir (ou aprovar) justificativa. Matriz proposta em 11/11/2026, a confirmar pelo usuário.
   */
  reconciliar: ['Administrador', 'Operações', 'Controller'],
  /**
   * Pedir (e aprovar) o lançamento e a anulação de evento de cota. Matriz proposta em
   * 12/11/2026, a confirmar pelo usuário.
   */
  lancar_evento: ['Administrador', 'Operações', 'Controller'],
  /**
   * Avaliar o enquadramento, cadastrar e encerrar regra, configurar a base e o perfil do fundo e
   * pedir (ou aprovar) exceção. No sistema anterior era `manage_compliance` (gestor e
   * compliance). Matriz proposta em 13/11/2026, a confirmar pelo usuário.
   */
  gerir_enquadramento: [
    'Administrador',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
    'Diretor de gestão',
  ],
  /**
   * Avaliar a liquidez, lançar, liquidar e cancelar resgate programado, gravar a política de
   * caixa e o perfil de liquidez de um instrumento. No sistema anterior eram `manage_cotistas` e
   * `edit_fund_info` (gestor e operacional). Matriz proposta em 13/11/2026, a confirmar.
   */
  gerir_liquidez: [
    'Administrador',
    'Operações',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /**
   * Avaliar o risco e cadastrar ou encerrar cenário de stress. No sistema anterior era
   * `edit_risk_config` (gestor, compliance, analista). Matriz proposta em 13/11/2026, a
   * confirmar.
   */
  gerir_risco: ['Administrador', 'Diretor de risco e compliance', 'Analista de risco e compliance'],
  /**
   * Ver nomes, documentos e movimentações dos cotistas (decisão do usuário de 13/11/2026: dado
   * pessoal com permissão própria). Sem ela, o Passivo mostra os totais e a concentração sem
   * nomes. Matriz proposta, a confirmar.
   */
  ver_passivo: [
    'Administrador',
    'Operações',
    'Controller',
    'Diretor de gestão',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /**
   * Lançar e anular movimentação de cotista. No sistema anterior era `manage_cotistas` (gestor,
   * operacional). Matriz proposta em 13/11/2026, a confirmar.
   */
  gerir_passivo: ['Administrador', 'Operações'],
  /**
   * Salvar, alterar e arquivar cenários do Simulador. Simular é leitura e não pede capacidade.
   * Matriz proposta em 15/11/2026, a confirmar.
   */
  simular_operacao: [
    'Administrador',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de gestão',
    'Analista de risco e compliance',
    'Diretor de risco e compliance',
    'Trader',
  ],
  /**
   * Pedir e anular preço manual em Backoffice › Preços (o aprovador precisa da mesma). No
   * sistema anterior, a correção de PU não tinha permissão própria. Matriz proposta em
   * 16/11/2026, a confirmar.
   */
  informar_preco: ['Administrador', 'Operações', 'Controller'],
  /**
   * Oportunidades (pacote oportunidades, 16/11/2026). No sistema anterior, `manage_products`
   * era de gestor e analista, e `manage_crm` de gestor, analista e operacional; aqui o Comercial
   * e RI entra nos dois, por ser a área dona da seção. Matriz proposta, a confirmar.
   */
  /** Criar, versionar e arquivar simulações de viabilidade de novos produtos. */
  simular_produto: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Comercial e RI',
  ],
  /** Criar e mover oportunidades, fundos em estruturação, operacionalizados e metas. */
  gerir_oportunidades: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Comercial e RI',
  ],
  /** Analisar ativos novos em Oportunidades › Novos Ativos (os mesmos que solicitam operação). */
  analisar_novos_ativos: [
    'Administrador',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de gestão',
  ],
  /**
   * Imóveis (Real Estate Assets): registrar proposta, avançar etapa, recusar, bloquear, anotar,
   * pedir a venda e estornar, e aprovar o que o outro pediu (quem pede não aprova). No sistema
   * anterior era `manage_real_estate` (gestor, operacional e analista). Matriz proposta em
   * 23/11/2026, a confirmar.
   */
  gerir_imoveis: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Operações',
  ],
  /**
   * Criar, editar e encerrar os books do Real Estate Equity (cenários de alocação sobre fluxos). O
   * book não é posição: não move valor nem caixa. Proposta de 24/11/2026, a confirmar.
   */
  gerir_books_equity: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
  ],
  /**
   * Crédito (lastros de CCI): rodar o motor de rating e provisão e gravar a execução; adiante,
   * lançar a análise e o rating do comitê. No sistema anterior era `manage_cci` (gestor e
   * analista); mudar a metodologia lá era `edit_cci_metodologia` (só gestor) e aqui vai por
   * versão aprovada. Matriz proposta em 24/11/2026, a confirmar.
   */
  gerir_credito: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /**
   * Abrir a trilha de auditoria (Gestão › Auditoria): o que cada pessoa fez e quando entrou.
   * Decisão do usuário de 08/12/2026: quem governa o acesso e quem fiscaliza.
   */
  ver_auditoria: ['Administrador', 'Diretor de risco e compliance'],
} as const satisfies Record<string, readonly RoleName[]>;

export type Capability = keyof typeof CAPABILITIES;

export const CAPABILITY_LABELS: Record<Capability, string> = {
  lancar_boleta: 'lançar boleta',
  estornar_lancamento: 'estornar lançamento',
  calcular_cota: 'calcular a cota gerencial',
  enviar_arquivo: 'enviar ou reprocessar arquivo',
  sincronizar_pendencias: 'sincronizar pendências',
  editar_organizacao: 'editar a organização',
  editar_classificacao: 'editar a classificação',
  esteira_solicitar: 'solicitar ou cancelar operação',
  esteira_analisar: 'registrar a análise da operação',
  esteira_pretrade: 'rodar o pré-trade',
  esteira_aprovar: 'aprovar operação',
  esteira_ordem: 'registrar a ordem',
  esteira_conferir: 'conferir a operação',
  gerir_comite: 'redigir e fechar a ata do comitê',
  definir_alcada: 'definir a alçada do fundo',
  coletar_mercado: 'coletar os dados de mercado',
  gerir_agenda: 'gerir a agenda do fundo',
  gerir_solicitacoes: 'triar e encerrar solicitações',
  editar_cadastro: 'editar o cadastro mestre',
  reconciliar: 'reconciliar o livro com o administrador',
  lancar_evento: 'lançar ou anular evento de cota ou de ativo',
  gerir_enquadramento: 'avaliar o enquadramento e gerir as regras',
  gerir_liquidez: 'avaliar a liquidez e gerir os resgates programados',
  gerir_risco: 'avaliar o risco e gerir os cenários de stress',
  ver_passivo: 'ver os cotistas e as movimentações do passivo',
  gerir_passivo: 'lançar e anular movimentação de cotista e captação do fundo',
  simular_operacao: 'salvar e arquivar cenários do simulador',
  informar_preco: 'informar ou anular preço manual',
  simular_produto: 'salvar e arquivar simulações de novos produtos',
  gerir_oportunidades: 'gerir oportunidades e fundos em estruturação',
  analisar_novos_ativos: 'analisar ativos novos antes da esteira',
  gerir_imoveis: 'gerir o ciclo comercial dos imóveis e aprovar o que o outro pediu',
  gerir_books_equity: 'criar e editar os books do Real Estate Equity',
  gerir_credito: 'rodar o motor de crédito e gravar a execução',
  ver_auditoria: 'ver a trilha de auditoria',
};

/** Algum dos papéis da pessoa tem a capacidade. */
export function hasCapability(roles: readonly string[], capability: Capability): boolean {
  const allowed: readonly string[] = CAPABILITIES[capability];
  return roles.some((role) => allowed.includes(role));
}
