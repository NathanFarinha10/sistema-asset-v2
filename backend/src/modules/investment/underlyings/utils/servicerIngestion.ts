import { isCetipCode } from '@shared/domain/identity';

import {
  CREDIT_CORRECTABLE_FIELDS,
  issuedMonthOf,
  type CreditCorrectableField,
  type PlannedFact,
} from './legacyCreditLoad';
import type { ServicerRow } from './servicerSheet';
import { stableStringify } from './stableJson';

/**
 * A ingestão do arquivo mensal da servicer (pacote gestao-de-ccis, etapa 3). Função pura: casa cada
 * linha com o cadastro, monta o fato da data-base e diz o que não fecha. Nada se grava aqui.
 *
 * Uma regra só para o campo em branco (o sistema anterior tinha duas, opostas: o JSON do painel
 * apagava e a planilha preservava): **branco nunca apaga o preenchido** (regra de dado 3). O fato novo
 * parte do último fato conhecido da CCI e recebe só o que o arquivo trouxe, e os campos herdados ficam
 * listados no fato, para ninguém tomar um valor velho por novo.
 *
 * O que não fecha vira pendência com dono (regra de dado 7), nunca erro na tela nem dado errado em
 * silêncio: CCI sem cadastro, CCI que sumiu do arquivo (a posição fica sem confirmar; decisão de
 * 24/11/2026), CETIP novo, servicer que discorda de uma correção do analista.
 *
 * Versão do planejador: `1.0.0`.
 */

export const SERVICER_INGESTION_VERSION = '1.0.0';

export const SERVICER_QUEUE_ORIGIN = 'credito';
/** Acompanhar o lastro da carteira é Monitoramento; a mesa de crédito é só a etiqueta. */
export const SERVICER_QUEUE_AREA = 'monitoramento';
export const SERVICER_QUEUE_DESKS = ['credito'];

/** O que o sistema sabe de uma CCI do cadastro. */
export interface KnownCredit {
  instrumentId: string;
  name: string;
  identifiers: { kind: string; value: string; source: string }[];
  /** Os fatos abertos (conhecidos hoje), da data-base mais recente para a mais antiga. */
  facts: PlannedFact[];
  /** As correções abertas do analista. */
  corrections: { field: CreditCorrectableField; value: string | number }[];
  /** A CCI está na carteira ativa (só essas podem "sumir" do arquivo). */
  active: boolean;
}

export interface PendencyDraft {
  kind:
    'cci_sem_cadastro' | 'cci_ausente_no_arquivo' | 'cetip_novo' | 'servicer_diverge_da_correcao';
  title: string;
  description: string;
  /** O assunto: o instrumento, ou o código da servicer quando ainda não há cadastro. */
  subjectId: string;
  subjectLabel: string;
  dedupeKey: string;
  details: Record<string, unknown>;
}

export interface ServicerFinding {
  code: string;
  /** O código da servicer da CCI, quando o achado é de uma CCI. */
  contractCode: string | null;
  /** A linha do arquivo, quando o achado é de uma linha. */
  line: number | null;
  message: string;
}

export interface PlannedServicerFact {
  line: number;
  code: string;
  instrumentId: string;
  fact: PlannedFact;
  /** Os campos que o arquivo trouxe em branco e herdaram o valor do fato anterior. */
  carriedFields: string[];
  /** O fato é novo ou mudou em relação ao que o sistema já sabe desta data-base. */
  changed: boolean;
  /** O CETIP que o arquivo traz e o cadastro ainda não tem. */
  newCetip: string | null;
}

export interface ServicerPlan {
  version: string;
  /** Recusa do arquivo inteiro: nada entra. */
  refusal: { code: string; message: string } | null;
  items: PlannedServicerFact[];
  /** Linhas sem cadastro: entram quando o cadastro existir (reprocessar o mesmo arquivo). */
  unmatched: ServicerRow[];
  /** CCIs ativas do cadastro que não vieram no arquivo. */
  absent: KnownCredit[];
  pendencies: PendencyDraft[];
  /** Chaves das pendências que este arquivo resolve (a CCI voltou, ganhou cadastro, a servicer concordou). */
  resolvedKeys: string[];
  findings: ServicerFinding[];
  counts: {
    rows: number;
    matched: number;
    changed: number;
    unchanged: number;
    unmatched: number;
    absent: number;
    refusedRows: number;
    duplicates: number;
    withoutCode: number;
    carriedFields: number;
    newVehicles: number;
  };
  /** Veículos que o arquivo traz e o sistema ainda não tem. */
  newVehicles: string[];
  /** A data-base mais comum entre as linhas (para o resumo). */
  dataBase: string | null;
}

export interface ServicerPlanOptions {
  /** Hoje (`AAAA-MM-DD`): a data-base não pode ser do futuro. */
  referenceDate: string;
  /** O que o arquivo tinha em linhas soltas sem código (para o resumo). */
  withoutCode?: number;
  /** Os nomes dos veículos que o sistema já tem. */
  knownVehicles: readonly string[];
}

/** Só letras e números, em maiúsculas: pontuação e caixa não impedem o encontro. */
const key = (value: string | null | undefined) =>
  (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** O nome do campo para quem lê a pendência (a chave interna é em inglês). */
const FIELD_LABELS: Record<CreditCorrectableField, string> = {
  balance: 'o saldo devedor',
  collateralValue: 'o valor da garantia',
  overdueAmount: 'o valor inadimplente',
  daysPastDue: 'os dias de atraso',
  paidInstallments: 'as parcelas pagas',
  totalInstallments: 'as parcelas totais',
  rate: 'a taxa',
  indexer: 'o indexador',
  duration: 'a duration',
  maturity: 'o vencimento',
  debtorName: 'o devedor',
  vehicle: 'o veículo',
};

const SAME_EPSILON = 0.005;
const sameValue = (a: unknown, b: unknown): boolean => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < SAME_EPSILON;
  return stableStringify(a ?? null) === stableStringify(b ?? null);
};

/** Os campos do fato que o arquivo preenche (os outros vêm do fato anterior ou da carga). */
const FILE_FIELDS = [
  'debtorName',
  'vehicle',
  'collateralValue',
  'overdueAmount',
  'daysPastDue',
  'paidInstallments',
  'totalInstallments',
  'rate',
  'indexer',
  'duration',
  'maturity',
  'issuedMonth',
  'issuedAmount',
  'behavior',
] as const;

const moneyOf = (value: number | null) => (value === null ? null : Math.round(value * 100) / 100);

export function planServicerIngestion(
  rows: readonly ServicerRow[],
  known: readonly KnownCredit[],
  options: ServicerPlanOptions,
): ServicerPlan {
  const findings: ServicerFinding[] = [];
  const pendencies: PendencyDraft[] = [];
  const resolvedKeys: string[] = [];
  const items: PlannedServicerFact[] = [];
  const unmatched: ServicerRow[] = [];
  const newVehicles = new Set<string>();
  const knownVehicles = new Set(options.knownVehicles.map(key));
  let duplicates = 0;
  let refusedRows = 0;
  let carriedTotal = 0;

  const refuse = (code: string, message: string): ServicerPlan => ({
    version: SERVICER_INGESTION_VERSION,
    refusal: { code, message },
    items: [],
    unmatched: [],
    absent: [],
    pendencies: [],
    resolvedKeys: [],
    findings: [{ code, contractCode: null, line: null, message }],
    counts: {
      rows: rows.length,
      matched: 0,
      changed: 0,
      unchanged: 0,
      unmatched: 0,
      absent: 0,
      refusedRows: 0,
      duplicates: 0,
      withoutCode: options.withoutCode ?? 0,
      carriedFields: 0,
      newVehicles: 0,
    },
    newVehicles: [],
    dataBase: null,
  });

  if (rows.length === 0) {
    return refuse('arquivo_sem_linhas', 'O arquivo não tem nenhuma linha com código.');
  }
  const futureBase = rows.find((r) => r.dataBase && r.dataBase > options.referenceDate);
  if (futureBase) {
    return refuse(
      'data_base_futura',
      `A data-base ${futureBase.dataBase} (linha ${futureBase.line}) é posterior a ${options.referenceDate}.`,
    );
  }

  // O índice do cadastro: o código da servicer e o CETIP casam a linha com a CCI.
  const byKey = new Map<string, KnownCredit>();
  for (const credit of known) {
    for (const identifier of credit.identifiers) {
      if (identifier.kind === 'rotulo_fonte' || identifier.kind === 'cetip') {
        const k = key(identifier.value);
        if (k && !byKey.has(k)) byKey.set(k, credit);
      }
    }
  }

  const seen = new Set<string>();
  const present = new Set<string>();

  for (const row of rows) {
    const rowKey = key(row.code);
    if (seen.has(rowKey)) {
      duplicates += 1;
      findings.push({
        code: 'codigo_duplicado',
        contractCode: row.code,
        line: row.line,
        message: `O código ${row.code} aparece mais de uma vez no arquivo; vale a primeira linha, a ${row.line} foi ignorada.`,
      });
      continue;
    }
    seen.add(rowKey);

    if (row.balance === null) {
      refusedRows += 1;
      findings.push({
        code: 'saldo_ausente',
        contractCode: row.code,
        line: row.line,
        message: `${row.code} (linha ${row.line}) não tem saldo devedor: a linha não entra.`,
      });
      continue;
    }
    if (!row.dataBase) {
      refusedRows += 1;
      findings.push({
        code: 'sem_data_base',
        contractCode: row.code,
        line: row.line,
        message: `${row.code} (linha ${row.line}) não tem data-base e o envio não informou uma: a linha não entra.`,
      });
      continue;
    }

    const credit = byKey.get(rowKey) ?? (row.ifCode ? byKey.get(key(row.ifCode)) : undefined);
    if (!credit) {
      unmatched.push(row);
      pendencies.push({
        kind: 'cci_sem_cadastro',
        title: `CCI ${row.code} do arquivo da servicer sem cadastro`,
        description: `A servicer trouxe a CCI ${row.code} (saldo ${row.balance.toFixed(2)}, data-base ${row.dataBase}), que não está no cadastro de instrumentos. Cadastre a CCI com o código da servicer como rótulo e reprocesse o arquivo.`,
        subjectId: row.code,
        subjectLabel: row.code,
        dedupeKey: `credito_sem_cadastro|${rowKey}`,
        details: { codigo: row.code, linha: row.line, saldo: row.balance, data_base: row.dataBase },
      });
      findings.push({
        code: 'cci_sem_cadastro',
        contractCode: row.code,
        line: row.line,
        message: `${row.code} não está no cadastro: a linha espera o cadastro (reprocessar o arquivo).`,
      });
      continue;
    }

    present.add(credit.instrumentId);
    resolvedKeys.push(`credito_sem_cadastro|${rowKey}`, `credito_ausente|${credit.instrumentId}`);

    // O fato parte do último fato anterior a esta data-base (ou do desta, se já existe).
    const previous = credit.facts.find((f) => f.dataBase <= row.dataBase!) ?? null;
    const sameBase = credit.facts.find((f) => f.dataBase === row.dataBase) ?? null;

    const fileValues: Pick<PlannedFact, (typeof FILE_FIELDS)[number]> = {
      debtorName: row.debtor,
      vehicle: row.vehicle,
      collateralValue: moneyOf(row.collateralValue),
      overdueAmount: moneyOf(row.overdueAmount),
      daysPastDue: row.daysPastDue,
      paidInstallments: row.paidInstallments,
      totalInstallments: row.totalInstallments,
      rate: row.rate,
      indexer: row.indexer,
      duration: row.duration,
      maturity: row.maturity,
      issuedMonth: issuedMonthOf(row.issuedOn),
      issuedAmount: moneyOf(row.issuedAmount),
      behavior: row.behavior,
    };
    if (row.issuedOn && !fileValues.issuedMonth) {
      findings.push({
        code: 'emissao_ilegivel',
        contractCode: row.code,
        line: row.line,
        message: `${row.code}: a emissão "${row.issuedOn}" não se lê como mês; vale a anterior.`,
      });
    }
    if (fileValues.daysPastDue !== null && fileValues.daysPastDue < 0) {
      findings.push({
        code: 'dias_atraso_negativo',
        contractCode: row.code,
        line: row.line,
        message: `${row.code}: dias de atraso negativo (${fileValues.daysPastDue}) não existe na régua; vale o anterior.`,
      });
      fileValues.daysPastDue = null;
    }

    const merged: Record<string, unknown> = {};
    const carried: string[] = [];
    for (const field of FILE_FIELDS) {
      const incoming = fileValues[field];
      if (incoming !== null && incoming !== undefined) merged[field] = incoming;
      else {
        merged[field] = previous ? previous[field] : null;
        if (previous && previous[field] !== null && previous[field] !== undefined)
          carried.push(field);
      }
    }
    carriedTotal += carried.length;

    const fact: PlannedFact = {
      ...(merged as Pick<PlannedFact, (typeof FILE_FIELDS)[number]>),
      dataBase: row.dataBase,
      balance: moneyOf(row.balance) as number,
      // A planilha não traz a amortização nem o cedente: ficam os do fato anterior.
      amortization: previous?.amortization ?? null,
      purpose: previous?.purpose ?? null,
      details: {
        ...(previous?.details ?? {}),
        ...(carried.length > 0 ? { carriedFields: carried } : {}),
      },
    };

    if (
      fact.paidInstallments !== null &&
      fact.totalInstallments !== null &&
      fact.paidInstallments > fact.totalInstallments
    ) {
      findings.push({
        code: 'parcelas_pagas_maior_que_total',
        contractCode: row.code,
        line: row.line,
        message: `${row.code} tem ${fact.paidInstallments} parcelas pagas de ${fact.totalInstallments}.`,
      });
    }
    if (fact.vehicle && !knownVehicles.has(key(fact.vehicle)) && !newVehicles.has(fact.vehicle)) {
      newVehicles.add(fact.vehicle);
    }

    // O CETIP do arquivo: se for CETIP e o cadastro não o tem, é pendência para o cadastro (o módulo
    // não escreve no cadastro de outro módulo). Se não tiver a forma de CETIP, é só aviso.
    let newCetip: string | null = null;
    if (row.ifCode) {
      const cetip = row.ifCode.trim().toUpperCase();
      if (!isCetipCode(cetip)) {
        findings.push({
          code: 'codigo_if_invalido',
          contractCode: row.code,
          line: row.line,
          message: `${row.code}: "${row.ifCode}" não tem a forma de um código CETIP (22G0893940); não foi usado.`,
        });
      } else if (
        !credit.identifiers.some((i) => i.kind === 'cetip' && key(i.value) === key(cetip))
      ) {
        newCetip = cetip;
        pendencies.push({
          kind: 'cetip_novo',
          title: `CCI ${row.code}: incluir o CETIP ${cetip} no cadastro`,
          description: `A servicer informou o código CETIP ${cetip} para a CCI ${row.code}. Incluí-lo no cadastro liga a CCI à carteira do fundo que a detém e evita contar a mesma exposição duas vezes.`,
          subjectId: credit.instrumentId,
          subjectLabel: credit.name,
          dedupeKey: `credito_cetip|${credit.instrumentId}`,
          details: { codigo: row.code, cetip },
        });
      } else {
        resolvedKeys.push(`credito_cetip|${credit.instrumentId}`);
      }
    }

    // A servicer discorda de uma correção do analista? A correção continua valendo (quem solta é o
    // analista), mas a divergência vira pendência, porque a correção pode ter ficado velha.
    for (const correction of credit.corrections) {
      if (!CREDIT_CORRECTABLE_FIELDS.includes(correction.field)) continue;
      const fromFile = (fileValues as Record<string, unknown>)[correction.field];
      const dedupeKey = `credito_divergencia|${credit.instrumentId}|${correction.field}`;
      const incoming = correction.field === 'balance' ? moneyOf(row.balance) : fromFile;
      if (incoming === null || incoming === undefined || sameValue(incoming, correction.value)) {
        resolvedKeys.push(dedupeKey);
        continue;
      }
      pendencies.push({
        kind: 'servicer_diverge_da_correcao',
        title: `CCI ${row.code}: a servicer discorda da correção de ${FIELD_LABELS[correction.field]}`,
        description: `A servicer trouxe ${JSON.stringify(incoming)} para ${FIELD_LABELS[correction.field]}, e o analista tinha fixado ${JSON.stringify(correction.value)}. A correção continua valendo até ser solta. Confira se ela ainda se justifica.`,
        subjectId: credit.instrumentId,
        subjectLabel: credit.name,
        dedupeKey,
        details: {
          codigo: row.code,
          campo: correction.field,
          servicer: incoming,
          correcao: correction.value,
        },
      });
      findings.push({
        code: 'servicer_diverge_da_correcao',
        contractCode: row.code,
        line: row.line,
        message: `${row.code}: a servicer trouxe ${JSON.stringify(incoming)} para ${FIELD_LABELS[correction.field]}; vale a correção do analista (${JSON.stringify(correction.value)}).`,
      });
    }

    const changed = !sameBase || !sameFact(sameBase, fact);
    items.push({
      line: row.line,
      code: row.code,
      instrumentId: credit.instrumentId,
      fact,
      carriedFields: carried,
      changed,
      newCetip,
    });
  }

  // As CCIs ativas do cadastro que não vieram no arquivo: a posição fica sem confirmar e o analista
  // decide (quitada, cedida, arrematada ou estoque). Nada se arquiva sozinho.
  const absent = known.filter(
    (credit) => credit.active && credit.facts.length > 0 && !present.has(credit.instrumentId),
  );
  for (const credit of absent) {
    const last = credit.facts[0];
    pendencies.push({
      kind: 'cci_ausente_no_arquivo',
      title: `CCI ${credit.name} não veio no arquivo da servicer`,
      description: `A CCI ${credit.name} (saldo ${last.balance.toFixed(2)} na data-base ${last.dataBase}) não está no arquivo mais recente. A posição fica sem confirmar. Decida: quitada, cedida, arrematada ou estoque (arquivar), ou o arquivo veio incompleto.`,
      subjectId: credit.instrumentId,
      subjectLabel: credit.name,
      dedupeKey: `credito_ausente|${credit.instrumentId}`,
      details: { saldo: last.balance, ultima_data_base: last.dataBase },
    });
    findings.push({
      code: 'cci_ausente_no_arquivo',
      contractCode: credit.name,
      line: null,
      message: `${credit.name} não veio no arquivo: a posição fica sem confirmar até o analista decidir.`,
    });
  }

  const dates = items.map((i) => i.fact.dataBase);
  const counts = new Map<string, number>();
  for (const d of dates) counts.set(d, (counts.get(d) ?? 0) + 1);
  const mostCommon = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];

  return {
    version: SERVICER_INGESTION_VERSION,
    refusal: null,
    items,
    unmatched,
    absent,
    pendencies,
    resolvedKeys: [...new Set(resolvedKeys)],
    findings,
    counts: {
      rows: rows.length,
      matched: items.length,
      changed: items.filter((i) => i.changed).length,
      unchanged: items.filter((i) => !i.changed).length,
      unmatched: unmatched.length,
      absent: absent.length,
      refusedRows,
      duplicates,
      withoutCode: options.withoutCode ?? 0,
      carriedFields: carriedTotal,
      newVehicles: newVehicles.size,
    },
    newVehicles: [...newVehicles],
    dataBase: mostCommon ? mostCommon[0] : null,
  };
}

/** O fato novo é o mesmo que o sistema já sabe da data-base? */
function sameFact(a: PlannedFact, b: PlannedFact): boolean {
  const fields: (keyof PlannedFact)[] = [
    'vehicle',
    'debtorName',
    'balance',
    'collateralValue',
    'overdueAmount',
    'daysPastDue',
    'paidInstallments',
    'totalInstallments',
    'rate',
    'indexer',
    'duration',
    'maturity',
    'issuedMonth',
    'issuedAmount',
    'purpose',
    'behavior',
    'amortization',
    'details',
  ];
  return fields.every((field) => sameValue(a[field], b[field]));
}
