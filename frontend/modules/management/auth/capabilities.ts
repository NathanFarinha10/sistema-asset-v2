import type { Role } from './types/auth.types';

/**
 * O que cada papel pode fazer: espelho de `backend/src/shared/domain/capabilities.ts`, só para
 * esconder o botão de quem não pode. A autoridade é a API, que recusa com 403
 * (`SEM_PERMISSAO`). Na tela vale o papel ativo.
 */
export const CAPABILITIES = {
  lancar_boleta: ['Administrador', 'Operações'],
  enviar_arquivo: ['Administrador', 'Operações'],
  sincronizar_pendencias: ['Administrador', 'Operações'],
  editar_organizacao: ['Administrador', 'Diretor de gestão'],
  /** Editar a classificação de investimento (ADR 0012, fase 2). */
  editar_classificacao: ['Administrador', 'Diretor de gestão'],
  /** Esteira e comitê (ADR 0012, fase 3). */
  esteira_solicitar: [
    'Administrador',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de gestão',
  ],
  esteira_analisar: ['Administrador', 'Analista de investimentos'],
  esteira_pretrade: [
    'Administrador',
    'Analista de risco e compliance',
    'Diretor de risco e compliance',
  ],
  esteira_aprovar: ['Administrador', 'Gestor de portfólio', 'Diretor de gestão'],
  esteira_ordem: ['Administrador', 'Trader'],
  esteira_conferir: ['Administrador', 'Operações'],
  gerir_comite: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Diretor de risco e compliance',
  ],
  /** Pedir o parecer do gestor e cancelar o pedido. */
  solicitar_parecer_gestor: [
    'Administrador',
    'Operações',
    'Trader',
    'Analista de investimentos',
    'Diretor de gestão',
    'Gestor de portfólio',
  ],
  /** Redigir e assinar o parecer do gestor: só o Gestor de portfólio assina. */
  assinar_parecer_gestor: ['Gestor de portfólio'],
  coletar_mercado: ['Administrador', 'Operações', 'Controller'],
  gerir_agenda: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Operações',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  gerir_solicitacoes: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Operações',
    'Controller',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  editar_cadastro: ['Administrador', 'Operações', 'Controller'],
  /** Informar e anular o preço médio de uma posição (Carteira › Preço Médio). */
  informar_preco_medio: [
    'Administrador',
    'Operações',
    'Controller',
    'Analista de investimentos',
    'Gestor de portfólio',
  ],
  reconciliar: ['Administrador', 'Operações', 'Controller'],
  lancar_evento: ['Administrador', 'Operações', 'Controller'],
  /** Avaliar o enquadramento e gerir as regras. */
  gerir_enquadramento: [
    'Administrador',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
    'Diretor de gestão',
  ],
  /** Avaliar a liquidez e gerir os resgates programados. */
  gerir_liquidez: [
    'Administrador',
    'Operações',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /** Ver os cotistas e as movimentações do passivo. */
  ver_passivo: [
    'Administrador',
    'Operações',
    'Controller',
    'Diretor de gestão',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /** Lançar e anular movimentação de cotista. */
  gerir_passivo: ['Administrador', 'Operações'],
  /** Informar e anular preço manual de ativo (abre pedido de aprovação). */
  informar_preco: ['Administrador', 'Operações', 'Controller'],
  /** Avaliar o risco e gerir os cenários de stress. */
  gerir_risco: ['Administrador', 'Diretor de risco e compliance', 'Analista de risco e compliance'],
  /** Salvar e arquivar cenários do simulador de operações. */
  simular_operacao: [
    'Administrador',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de gestão',
    'Analista de risco e compliance',
    'Diretor de risco e compliance',
    'Trader',
  ],
  /** Criar, versionar e arquivar simulações de novos produtos. */
  simular_produto: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Comercial e RI',
  ],
  /** Gerir oportunidades, fundos em estruturação, operacionalizados e metas. */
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
  /** Criar, editar e encerrar os books do Real Estate Equity (cenários de alocação sobre fluxos). */
  gerir_books_equity: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
  ],
  /** Ajustar o fluxo mensal dos empreendimentos do Real Estate Equity por cima da planilha. */
  ajustar_fluxos_equity: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
  ],
  /** Crédito (lastros de CCI): rodar o motor de rating e provisão e gravar a execução. */
  gerir_credito: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Diretor de risco e compliance',
    'Analista de risco e compliance',
  ],
  /** Gerir os modelos e as apurações das demonstrações do fundo (Resultados › Demonstrações). */
  gerir_demonstracoes: ['Administrador', 'Operações', 'Controller', 'Diretor de gestão'],
  /** Abrir a trilha de auditoria (Gestão › Auditoria). */
  ver_auditoria: ['Administrador', 'Diretor de risco e compliance'],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

/** As chaves das capacidades, na ordem do código. */
export const CAPABILITY_IDS = Object.keys(CAPABILITIES) as Capability[];

/** O que o código dá ao papel, sem os ajustes do Administrador. */
export function defaultCanDo(role: Role, capability: Capability): boolean {
  const allowed: readonly Role[] = CAPABILITIES[capability];
  return allowed.includes(role);
}

/**
 * Quem sabe o que a pessoa pode agora (padrão, ajustes por papel e exceção dela). A tela de
 * servidor instala um por pedido (`auth/server/requestAccess.ts`); sem ele, vale o padrão.
 * Devolve `undefined` quando não sabe (pedido sem acesso carregado ou outro papel).
 */
export type CapabilityResolver = (role: Role, capability: Capability) => boolean | undefined;

let resolver: CapabilityResolver | null = null;

export function registerCapabilityResolver(next: CapabilityResolver | null): void {
  resolver = next;
}

export function canDo(role: Role, capability: Capability): boolean {
  return resolver?.(role, capability) ?? defaultCanDo(role, capability);
}
