import type { FieldSource, FundLoadPlan, LegacyFund } from './initialLoad';

type IdentifierRow<Owner extends string> = {
  id: string;
  kind: string;
  value: string;
  source: string;
  firstSeenOn: Date | null;
  lastSeenOn: Date | null;
  validFrom: Date;
  knownFrom: Date;
} & Record<Owner, string>;

/** Linhas das tabelas de fundos e subclasses, prontas para gravar. */
export interface FundLoadRows {
  funds: { id: string; cnpj: string }[];
  fundVersions: {
    id: string;
    fundId: string;
    name: string;
    anbimaTypeCode: string | null;
    managerCnpj: string | null;
    managerName: string | null;
    administratorCnpj: string | null;
    administratorName: string | null;
    custodianCnpj: string | null;
    custodianName: string | null;
    listed: boolean | null;
    ticker: string | null;
    condominium: string | null;
    managementFee: number | null;
    administrationFee: number | null;
    custodyFee: number | null;
    fieldSources: Record<string, FieldSource>;
    validFrom: Date;
    knownFrom: Date;
  }[];
  fundIdentifiers: IdentifierRow<'fundId'>[];
  classes: { id: string; fundId: string; legacyKey: string }[];
  classVersions: {
    id: string;
    classId: string;
    name: string;
    kind: string;
    kindSource: string;
    fieldSources: Record<string, FieldSource>;
    validFrom: Date;
    validTo: Date | null;
    knownFrom: Date;
  }[];
  classIdentifiers: IdentifierRow<'classId'>[];
}

const day = (isoDate: string): Date => new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);

/** Fonte única de uma linha: se a subclasse veio de mais de uma fonte, vale "sistema_anterior". */
const singleSource = (source: string): string =>
  source.includes('+') ? 'sistema_anterior' : source;

/**
 * Os nomes que a exportação de fundos já sabe por CNPJ, para nomear emissores: o fundo da
 * casa e os prestadores (administrador, gestor, custodiante), com o nome mais completo.
 */
export function knownNamesFromFunds(
  plan: FundLoadPlan,
  legacy: LegacyFund[],
): Map<string, { name: string; source: string }> {
  const names = new Map<string, { name: string; source: string }>();
  for (const fund of plan.funds)
    names.set(fund.cnpj, { name: fund.name, source: 'cadastro de fundos' });
  for (const fund of legacy) {
    const header = fund.prestadores_ultima_carteira;
    for (const provider of [header?.administrador, header?.gestor, header?.custodiante]) {
      const name = provider?.nome?.trim();
      if (!provider?.cnpj || !name) continue;
      const current = names.get(provider.cnpj);
      if (current?.source === 'cadastro de fundos') continue;
      if (!current || current.name.length < name.length) {
        names.set(provider.cnpj, { name, source: 'prestador de fundo' });
      }
    }
  }
  return names;
}

/**
 * Transforma o plano de fundos nas linhas das tabelas (função pura). Tudo nasce conhecido em
 * `knownAt`; o fundo vale desde a primeira subclasse, a subclasse desde a primeira carteira, e a
 * subclasse encerrada tem fim.
 */
export function toFundLoadRows(
  plan: FundLoadPlan,
  options: { knownAt: Date; newId: () => string },
): FundLoadRows {
  const { knownAt, newId } = options;
  const rows: FundLoadRows = {
    funds: [],
    fundVersions: [],
    fundIdentifiers: [],
    classes: [],
    classVersions: [],
    classIdentifiers: [],
  };

  for (const fund of plan.funds) {
    const fundId = newId();
    rows.funds.push({ id: fundId, cnpj: fund.cnpj });
    rows.fundVersions.push({
      id: newId(),
      fundId,
      name: fund.name,
      anbimaTypeCode: fund.anbimaTypeCode,
      managerCnpj: fund.manager?.cnpj ?? null,
      managerName: fund.manager?.label ?? null,
      administratorCnpj: fund.administrator?.cnpj ?? null,
      administratorName: fund.administrator?.name ?? null,
      custodianCnpj: fund.custodian?.cnpj ?? null,
      custodianName: fund.custodian?.name ?? null,
      listed: fund.listed,
      ticker: fund.ticker,
      condominium: fund.condominium,
      managementFee: fund.fees.management,
      administrationFee: fund.fees.administration,
      custodyFee: fund.fees.custody,
      fieldSources: fund.fieldSources,
      validFrom: day(fund.validFrom),
      knownFrom: knownAt,
    });
    for (const label of fund.labels) {
      rows.fundIdentifiers.push({
        id: newId(),
        fundId,
        kind: 'rotulo_fonte',
        value: label.name,
        source: label.source,
        firstSeenOn: day(label.from),
        lastSeenOn: day(label.to),
        validFrom: day(label.from),
        knownFrom: knownAt,
      });
    }

    for (const planned of fund.classes) {
      const classId = newId();
      rows.classes.push({ id: classId, fundId, legacyKey: planned.legacyKey });
      rows.classVersions.push({
        id: newId(),
        classId,
        name: planned.name,
        kind: planned.kind,
        kindSource: planned.kindSource,
        fieldSources: {
          kind: {
            fonte: planned.kindSource === 'decisao' ? 'decisao_do_usuario' : planned.kindSource,
            autor: null,
            em: knownAt.toISOString(),
          },
        },
        validFrom: day(planned.validFrom),
        validTo: planned.validTo ? day(planned.validTo) : null,
        knownFrom: knownAt,
      });
      const identifier = (kind: string, value: string, source: string) => ({
        id: newId(),
        classId,
        kind,
        value,
        source,
        firstSeenOn: day(planned.validFrom),
        lastSeenOn: null,
        validFrom: day(planned.validFrom),
        knownFrom: knownAt,
      });
      if (planned.isin)
        rows.classIdentifiers.push(identifier('isin', planned.isin, 'sistema_anterior'));
      if (planned.provisionalKey) {
        rows.classIdentifiers.push(
          identifier('chave_provisoria', planned.provisionalKey, 'memoria_de_calculo'),
        );
      }
      for (const label of planned.labels) {
        rows.classIdentifiers.push(
          identifier('rotulo_fonte', label.name, singleSource(label.source)),
        );
      }
    }
  }
  return rows;
}
