import { z } from 'zod';

import type {
  LegacyAnalysis,
  LegacyCci,
  LegacyCollateral,
  LegacyCreditExport,
  LegacyExecutionMarker,
  LegacyTransfer,
  LegacyVehicle,
} from './legacyCreditLoad';

/**
 * A leitura da pasta `exportacao/` do pacote gestao-de-ccis (o que o sistema anterior gerou):
 * valida cada arquivo na borda (Zod) e devolve a exportação no formato do planejador. Recebe uma
 * função que lê o texto de um arquivo pelo nome, para servir à carga, aos testes e a quem tiver os
 * bytes em memória. Coluna se acha pelo nome, nunca pela posição (regra de dado 4).
 */

/** Os arquivos da exportação que entram no lote (cada um é guardado bruto pelo hash). */
export const CREDIT_EXPORT_FILES = {
  required: ['ccis.json', 'veiculos.json'],
  optional: ['execucao.json', 'repasses.json'],
} as const;

/** O número do export: já vem como número, mas "1.234,56" e vazio também valem. */
const numeric = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((value, ctx) => {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return value;
    const text = value.trim();
    if (text === '') return null;
    const parsed = Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text);
    if (!Number.isFinite(parsed)) {
      ctx.addIssue({ code: 'custom', message: `Número inválido: "${value}".` });
      return z.NEVER;
    }
    return parsed;
  });

const text = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  });

/** A data do export, `AAAA-MM-DD` (o horário, se vier, não faz parte do dia). */
const day = text.transform((value) => (value ? value.slice(0, 10) : null));

/** Sim, não ou em branco: em branco é "sem decisão", diferente de não. */
const flag = z
  .union([z.boolean(), z.null()])
  .optional()
  .transform((value) => value ?? null);

const cciRow = z
  .object({
    id: z.string(),
    codigo: z.string().trim().min(1),
    devedor: text,
    veiculo: text,
    saldo_devedor: numeric,
    valor_garantia: numeric,
    valor_inadimplente: numeric,
    dias_atraso: numeric,
    parcelas_pagas: numeric,
    parcelas_total: numeric,
    taxa: numeric,
    indexador: text,
    duration: numeric,
    vencimento: day,
    emissao: text,
    valor_emissao: numeric,
    finalidade: text,
    behav: z.array(z.number()).nullish(),
    status_manual: text,
    status_detalhe: text,
    situacao: text,
    codigo_if: text,
    atualizado_em: day,
    manual_keys: z.array(z.string()).nullish(),
    obs: text,
    // A análise que o analista fixou e o colateral e o imóvel que a servicer não manda.
    dscr: numeric,
    rating_manual: text,
    elegivel_manual: flag,
    default_declarado: flag,
    em_recuperacao: flag,
    criterios: z.record(z.string(), z.unknown()).nullish(),
    data_analise: day,
    estado: text,
    localizacao: text,
    tipologia: text,
    area: numeric,
    data_laudo: day,
    venda_forcada: numeric,
    pasta: text,
    col_tem: flag,
    col_valor: numeric,
    col_ltv_alvo: numeric,
    col_meses: numeric,
    col_proxima: day,
    extras: z.record(z.string(), z.unknown()).nullish(),
  })
  .passthrough();

type CciRow = z.infer<typeof cciRow>;

/** Campos preenchidos que a carga ainda não leva (nenhum hoje; o aviso fica para o que vier). */
const UNSUPPORTED_FIELDS: readonly string[] = [];

const filled = (value: unknown): boolean => {
  if (value === null || value === undefined || value === false || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value as object).length > 0;
  return true;
};

const integer = (value: number | null): number | null =>
  value === null ? null : Math.round(value);

/** O número que o painel guardou nos `extras` (JSON livre), ou nulo. */
const extraNumber = (extras: CciRow['extras'], key: string): number | null => {
  const value = extras?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

/**
 * As notas por critério do sistema anterior: um número, ou `{ score | nota, justification |
 * justificativa }`. O que não se lê vai para `unsupported` (aparece como pendência), nunca sai como
 * nota inventada.
 */
function criteriaOf(raw: CciRow['criterios']): {
  criteria: LegacyAnalysis['criteria'];
  unreadable: string[];
} {
  const criteria: LegacyAnalysis['criteria'] = {};
  const unreadable: string[] = [];
  for (const [id, value] of Object.entries(raw ?? {})) {
    const object = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
    const score = typeof value === 'number' ? value : (object?.score ?? object?.nota);
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      unreadable.push(id);
      continue;
    }
    const justification = object?.justification ?? object?.justificativa;
    criteria[id] = {
      score,
      justification:
        typeof justification === 'string' && justification.trim() ? justification.trim() : null,
    };
  }
  return { criteria, unreadable };
}

function toLegacyCci(row: CciRow): LegacyCci {
  const unsupported: Record<string, unknown> = {};
  for (const field of UNSUPPORTED_FIELDS) {
    if (filled(row[field])) unsupported[field] = row[field];
  }
  const { criteria, unreadable } = criteriaOf(row.criterios);
  if (unreadable.length > 0) unsupported.criterios = unreadable;
  const collateral: LegacyCollateral = {
    hasRetention:
      row.col_tem ?? (typeof row.extras?.colTem === 'boolean' ? row.extras.colTem : null),
    retained: row.col_valor,
    targetLtv: row.col_ltv_alvo ?? extraNumber(row.extras, 'colLtv'),
    reviewMonths: integer(row.col_meses ?? extraNumber(row.extras, 'colMeses')),
    nextReview: row.col_proxima,
    forcedSaleValue: row.venda_forcada,
    appraisalDate: row.data_laudo,
    state: row.estado,
    location: row.localizacao,
    typology: row.tipologia,
    areaM2: row.area,
    folderUrl: row.pasta,
  };
  return {
    legacyId: row.id,
    code: row.codigo,
    debtor: row.devedor,
    vehicle: row.veiculo,
    balance: row.saldo_devedor,
    collateralValue: row.valor_garantia,
    overdueAmount: row.valor_inadimplente,
    daysPastDue: integer(row.dias_atraso),
    paidInstallments: integer(row.parcelas_pagas),
    totalInstallments: integer(row.parcelas_total),
    rate: row.taxa,
    indexer: row.indexador,
    duration: row.duration,
    maturity: row.vencimento,
    issuedOn: row.emissao,
    issuedAmount: row.valor_emissao,
    purpose: row.finalidade,
    behavior: row.behav && row.behav.length > 0 ? row.behav : null,
    stage: row.status_manual,
    stageNote: row.status_detalhe,
    situation: row.situacao,
    ifCode: row.codigo_if,
    dataBase: row.atualizado_em,
    manualKeys: row.manual_keys ?? [],
    notes: row.obs,
    analysis: {
      dscr: row.dscr,
      committeeRating: row.rating_manual,
      manualEligible: row.elegivel_manual,
      declaredDefault: row.default_declarado === true,
      inRecovery: row.em_recuperacao === true,
      criteria,
      decidedOn: row.data_analise,
    },
    collateral: Object.values(collateral).some((value) => value !== null) ? collateral : null,
    unsupported,
  };
}

const vehicleRow = z.object({
  nome: z.string().trim().min(1),
  fund_cnpj: text,
  notas: text,
});

const markerRow = z.object({
  cci: z.string(),
  status: z.string(),
  data: z.string(),
  nota: text,
});

const transferRow = z.object({
  cci: z.string(),
  data: z.string(),
  valor: z.number().positive(),
  nota: text,
});

const onlyDigits = (value: string | null) => (value ? value.replace(/\D/g, '') || null : null);

/**
 * Lê a exportação. `read` devolve o texto do arquivo, ou nulo se ele não existe (só o `execucao.json`
 * pode faltar). `referenceDate` é a data em que o sistema anterior foi lido (`aceitacao.json`).
 */
export function parseLegacyCreditExport(
  read: (name: string) => string | null,
  referenceDate: string,
): LegacyCreditExport {
  const required = (name: string) => {
    const content = read(name);
    if (content === null) throw new Error(`Arquivo "${name}" não achado na exportação.`);
    return JSON.parse(content) as unknown;
  };

  const ccis = z.array(cciRow).parse(required('ccis.json')).map(toLegacyCci);
  const vehicles: LegacyVehicle[] = z
    .array(vehicleRow)
    .parse(required('veiculos.json'))
    .map((row) => ({ name: row.nome, fundCnpj: onlyDigits(row.fund_cnpj), notes: row.notas }));
  const markersText = read('execucao.json');
  const markers: LegacyExecutionMarker[] = markersText
    ? z
        .array(markerRow)
        .parse(JSON.parse(markersText))
        .map((row) => ({
          code: row.cci,
          stage: row.status,
          date: row.data.slice(0, 10),
          note: row.nota,
        }))
    : [];

  const transfersText = read('repasses.json');
  const transfers: LegacyTransfer[] = transfersText
    ? z
        .array(transferRow)
        .parse(JSON.parse(transfersText))
        .map((row) => ({
          code: row.cci,
          date: row.data.slice(0, 10),
          amount: row.valor,
          note: row.nota,
        }))
    : [];

  return { referenceDate, ccis, vehicles, markers, transfers };
}
