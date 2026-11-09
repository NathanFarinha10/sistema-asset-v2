import { z } from 'zod';

/**
 * A ata do comitê (portada de `comite-types` e `comite-helpers`, com os 15 testes do ESG;
 * pacote esteira-e-comite). Puro: recebe o que está gravado e devolve o que a tela desenha e o
 * que o servidor confere.
 *
 * O que é novo (o sistema anterior não tinha):
 * - **quórum** (decisão do usuário, 09/11/2026): a ata só fecha como aprovada com voto
 *   favorável do Diretor de risco e compliance e de pelo menos um entre o Diretor de gestão e
 *   o Gestor de portfólio;
 * - **itens nomeados**: a ata aprova operações com ativo, sentido e valor máximo, e a
 *   operação consome o item (armadilha 2 do pacote: qualquer ata do fundo servia).
 */

export const DECISIONS = ['aprovado', 'aprovado_ressalvas', 'reprovado'] as const;
export type Decision = (typeof DECISIONS)[number];
export const DECISION_LABELS: Record<Decision, string> = {
  aprovado: 'Aprovado',
  aprovado_ressalvas: 'Aprovado com ressalvas',
  reprovado: 'Reprovado',
};

export const MINUTE_STATUSES = ['rascunho', 'fechada', 'substituida'] as const;
export type MinuteStatus = (typeof MINUTE_STATUSES)[number];
export const MINUTE_STATUS_LABELS: Record<MinuteStatus, string> = {
  rascunho: 'Rascunho',
  fechada: 'Fechada',
  substituida: 'Substituída',
};

export const VOTES = ['favoravel', 'contrario', 'abstencao'] as const;
export type Vote = (typeof VOTES)[number];
export const VOTE_LABELS: Record<Vote, string> = {
  favoravel: 'Favorável',
  contrario: 'Contrário',
  abstencao: 'Abstenção',
};

/** Os papéis em que se vota; "Convidado" participa sem contar para o quórum. */
export const RISK_DIRECTOR = 'Diretor de risco e compliance';
export const MANAGEMENT_VOTERS = ['Diretor de gestão', 'Gestor de portfólio'] as const;
export const GUEST = 'Convidado';
export const VOTING_ROLES = [RISK_DIRECTOR, ...MANAGEMENT_VOTERS, GUEST] as const;
export type VotingRole = (typeof VOTING_ROLES)[number];

/* ------------------------------------- ESG ------------------------------------- */

export const ESG_PILLAR_KEYS = ['ambiental', 'social', 'governanca'] as const;
export type EsgPillar = (typeof ESG_PILLAR_KEYS)[number];

export interface EsgPillarSpec {
  key: EsgPillar;
  label: string;
  factorTitle: string;
  factor: string;
  mitigation: string;
}

/**
 * Roteiro fixo da análise ESG, transcrito do modelo de ata da Highpar ("7. Análise de
 * adequação aos princípios ESG"). Não reescreva: o que muda de ata para ata é o aceite de cada
 * pilar e a evidência.
 */
export const ESG_PILLARS: EsgPillarSpec[] = [
  {
    key: 'ambiental',
    label: 'Ambiental (E)',
    factorTitle: 'Regularidade Ambiental e Eficiência',
    factor:
      'Risco de embargos por questões de licenciamento ou passivos ambientais nos terrenos do pipeline.',
    mitigation:
      'Verificação de licenças (LP, LI, LO) e preferência por ativos com certificações de sustentabilidade ou gestão eficiente de resíduos e água.',
  },
  {
    key: 'social',
    label: 'Social (S)',
    factorTitle: 'Saúde, Segurança e Direitos Humanos',
    factor:
      'Risco de práticas laborais inadequadas em canteiros de obra ou na cadeia de suprimentos.',
    mitigation:
      'Auditoria de conformidade com normas de segurança do trabalho (NRs) e verificação de listas restritivas para garantir a ausência de trabalho análogo ao escravo.',
  },
  {
    key: 'governanca',
    label: 'Governança (G)',
    factorTitle: 'Transparência e Alinhamento',
    factor:
      'Avaliação da integridade do gestor/emissor/parceiro e transparência na comunicação de dados.',
    mitigation:
      'Análise do histórico do gestor/emissor e conferência dos mecanismos de segregação de funções e gestão de conflitos de interesse.',
  },
];

/** Abertura da seção ESG da ata. */
export const ESG_INTRO =
  'Em observância à Política Socioambiental e de Governança Corporativa da Highpar e à adesão aos princípios do PRI (Principles for Responsible Investment), o Comitê avaliou a operação sob a ótica de riscos e oportunidades socioambientais e de governança.';

export interface EsgReview {
  pillar: EsgPillar;
  /** A coluna "Analisado" do modelo. */
  analisado: boolean;
  /** Evidência desta operação (licença conferida, auditoria...). */
  evidencia: string | null;
}

export const esgReviewSchema = z.object({
  pillar: z.enum(ESG_PILLAR_KEYS),
  analisado: z.boolean(),
  evidencia: z
    .string()
    .trim()
    .max(2000, 'máximo de 2000 caracteres')
    .nullish()
    .transform((v) => v || null),
});
export const esgReviewsSchema = z
  .array(esgReviewSchema)
  .max(ESG_PILLARS.length, 'pilar ESG desconhecido');

const isPillar = (value: unknown): value is EsgPillar =>
  typeof value === 'string' && (ESG_PILLAR_KEYS as readonly string[]).includes(value);

/**
 * Sempre devolve os três pilares, na ordem do modelo. O dado vem de uma coluna JSON: pode
 * chegar nulo, fora de ordem, incompleto ou com um pilar que não existe mais.
 */
export function normalizeEsg(raw: unknown): EsgReview[] {
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  const byPillar = new Map<EsgPillar, EsgReview>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const review = item as { pillar?: unknown; analisado?: unknown; evidencia?: unknown };
    if (!isPillar(review.pillar)) continue;
    byPillar.set(review.pillar, {
      pillar: review.pillar,
      analisado: review.analisado === true,
      evidencia:
        typeof review.evidencia === 'string' && review.evidencia.trim()
          ? review.evidencia.trim()
          : null,
    });
  }
  return ESG_PILLARS.map(
    (p) => byPillar.get(p.key) ?? { pillar: p.key, analisado: false, evidencia: null },
  );
}

export interface EsgSummary {
  analisados: number;
  total: number;
  completo: boolean;
  /** Nenhum pilar tocado: ata que ainda não passou pelo crivo ESG. */
  vazio: boolean;
  pendentes: EsgPillar[];
}

export function esgSummary(esg: EsgReview[]): EsgSummary {
  const list = normalizeEsg(esg);
  const analysed = list.filter((r) => r.analisado);
  return {
    analisados: analysed.length,
    total: list.length,
    completo: analysed.length === list.length,
    vazio: analysed.length === 0 && list.every((r) => !r.evidencia),
    pendentes: list.filter((r) => !r.analisado).map((r) => r.pillar),
  };
}

/**
 * Aprovar sem passar pelos três pilares é o caso que a tela avisa. Reprovar ou deixar
 * pendente, não. É aviso, não trava: quem preside decide, o sistema registra.
 */
export function esgPendingOnApproval(decision: Decision | 'pendente', esg: EsgReview[]): boolean {
  const approving = decision === 'aprovado' || decision === 'aprovado_ressalvas';
  return approving && !esgSummary(esg).completo;
}

/** Rótulo curto: "2/3". */
export function esgLabel(esg: EsgReview[]): string {
  const s = esgSummary(esg);
  return `${s.analisados}/${s.total}`;
}

/* ------------------------------------ quórum ------------------------------------ */

export interface CastVote {
  userId: string;
  role: VotingRole;
  vote: Vote;
}

/**
 * A ata pode fechar com esta decisão? Aprovar pede voto favorável do Diretor de risco e
 * compliance e de pelo menos um entre o Diretor de gestão e o Gestor de portfólio. Reprovar
 * pede ao menos um participante votante registrado. Devolve os problemas (vazio = pode).
 */
export function quorumProblems(decision: Decision, votes: CastVote[]): string[] {
  const voters = votes.filter((v) => v.role !== GUEST);
  if (voters.length === 0) return ['Registre os participantes e os votos antes de fechar a ata.'];
  if (decision === 'reprovado') return [];
  const favourable = (roles: readonly string[]) =>
    votes.some((v) => roles.includes(v.role) && v.vote === 'favoravel');
  const problems: string[] = [];
  if (!favourable([RISK_DIRECTOR])) {
    problems.push('Falta o voto favorável do Diretor de risco e compliance.');
  }
  if (!favourable(MANAGEMENT_VOTERS)) {
    problems.push('Falta o voto favorável do Diretor de gestão ou do Gestor de portfólio.');
  }
  return problems;
}

/* ------------------------------ item da ata × operação ------------------------------ */

export interface ApprovalItem {
  id: string;
  side: string;
  instrumentId: string | null;
  assetLabel: string;
  maxAmount: number;
  minute: {
    fundId: string;
    status: MinuteStatus;
    decision: Decision | null;
    legacy: boolean;
    meetingDate: string;
  };
  /** A operação que já consumiu o item, se houver. */
  consumedBy: string | null;
}

/**
 * O item da ata pode aprovar esta operação? Mesmo fundo, ata fechada e aprovada (não a do
 * sistema anterior), mesmo sentido, mesmo ativo (quando os dois têm cadastro), valor dentro do
 * máximo e item ainda livre. Devolve o motivo da recusa, ou null.
 */
export function committeeItemProblem(
  item: ApprovalItem,
  operation: {
    id: string;
    fundId: string;
    side: string;
    instrumentId: string | null;
    amount: number;
  },
): string | null {
  if (item.minute.fundId !== operation.fundId) return 'A ata é de outro fundo.';
  if (item.minute.legacy)
    return 'A ata do sistema anterior é histórico e não aprova operação nova.';
  if (item.minute.status !== 'fechada') return 'A ata não está fechada.';
  if (item.minute.decision !== 'aprovado' && item.minute.decision !== 'aprovado_ressalvas') {
    return 'A ata não aprovou.';
  }
  if (item.side !== operation.side) return 'O item da ata é de outro sentido.';
  if (item.instrumentId && operation.instrumentId && item.instrumentId !== operation.instrumentId) {
    return 'O item da ata é de outro ativo.';
  }
  if (operation.amount > item.maxAmount + 0.005) {
    return 'O valor da operação passa do máximo aprovado no item da ata.';
  }
  if (item.consumedBy && item.consumedBy !== operation.id) {
    return 'Este item da ata já aprovou outra operação.';
  }
  return null;
}
