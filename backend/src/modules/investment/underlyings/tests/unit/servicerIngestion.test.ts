import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { planCreditLoad, type PlannedFact } from '../../utils/legacyCreditLoad';
import { parseLegacyCreditExport } from '../../utils/legacyCreditReader';
import {
  planServicerIngestion,
  type KnownCredit,
  type ServicerPlan,
} from '../../utils/servicerIngestion';
import type { ServicerRow } from '../../utils/servicerSheet';

/**
 * A ingestão do arquivo mensal da servicer sobre a carteira real de 28 CCIs (fixture anonimizada da
 * carga da etapa 1, com a data-base de 31/07/2026): o arquivo de agosto traz os mesmos contratos.
 */
const FIXTURES = join(__dirname, '..', 'fixtures');
const REFERENCE = '2026-11-24';
const NEXT_BASE = '2026-08-31';

const loaded = planCreditLoad(
  parseLegacyCreditExport(
    (name) => (name === 'execucao.json' ? '[]' : readFileSync(join(FIXTURES, name), 'utf8')),
    REFERENCE,
  ),
  [],
);

/** O cadastro como ficou depois da carga: o código da servicer e o CETIP já são identificadores. */
const known = (): KnownCredit[] =>
  loaded.contracts.map((contract) => ({
    instrumentId: `inst-${contract.code}`,
    name: contract.name,
    identifiers: contract.identifiers.map((i) => ({
      kind: i.kind,
      value: i.value,
      source: i.source,
    })),
    facts: [contract.fact],
    corrections: contract.corrections.map((c) => ({ field: c.field, value: c.value })),
    active: true,
  }));

const VEHICLES = loaded.vehicles.map((v) => v.name);

/** A linha do arquivo de agosto de uma CCI: os mesmos números, com o que o teste mexer. */
const rowOf = (fact: PlannedFact, code: string, over: Partial<ServicerRow> = {}): ServicerRow => ({
  line: 1,
  code,
  ifCode: null,
  debtor: fact.debtorName,
  vehicle: fact.vehicle,
  balance: fact.balance,
  collateralValue: fact.collateralValue,
  overdueAmount: fact.overdueAmount,
  daysPastDue: fact.daysPastDue,
  paidInstallments: fact.paidInstallments,
  totalInstallments: fact.totalInstallments,
  behavior: fact.behavior as [number, number, number] | null,
  rate: fact.rate,
  indexer: fact.indexer,
  duration: fact.duration,
  maturity: fact.maturity,
  issuedOn: fact.issuedMonth,
  issuedAmount: fact.issuedAmount,
  dataBase: NEXT_BASE,
  ...over,
});

const fullFile = (over: (row: ServicerRow, i: number) => Partial<ServicerRow> = () => ({})) =>
  loaded.contracts.map((c, i) =>
    rowOf(c.fact, c.code, { line: i + 1, ...over(rowOf(c.fact, c.code), i) }),
  );

const plan = (
  rows: readonly ServicerRow[],
  credits: readonly KnownCredit[] = known(),
  vehicles: readonly string[] = VEHICLES,
): ServicerPlan =>
  planServicerIngestion(rows, credits, { referenceDate: REFERENCE, knownVehicles: vehicles });

const findings = (result: ServicerPlan, code: string) =>
  result.findings.filter((f) => f.code === code);
const pendencies = (result: ServicerPlan, kind: string) =>
  result.pendencies.filter((p) => p.kind === kind);

describe('o arquivo de agosto com os mesmos 28 contratos', () => {
  const result = plan(fullFile());

  it('casa as 28 CCIs com o cadastro, sem pendência de cadastro nem de ausência', () => {
    expect(result.refusal).toBeNull();
    expect(result.counts.matched).toBe(28);
    expect(result.counts.unmatched).toBe(0);
    expect(result.counts.absent).toBe(0);
    expect(pendencies(result, 'cci_sem_cadastro')).toEqual([]);
    expect(pendencies(result, 'cci_ausente_no_arquivo')).toEqual([]);
  });

  it('cada CCI ganha um fato novo na data-base de agosto, sem tocar no de julho', () => {
    expect(result.counts.changed).toBe(28);
    expect(result.items.every((i) => i.fact.dataBase === NEXT_BASE && i.changed)).toBe(true);
    expect(result.dataBase).toBe(NEXT_BASE);
  });

  it('o saldo é o do arquivo, com centavos', () => {
    const total = result.items.reduce((sum, i) => sum + i.fact.balance, 0);
    expect(Math.round(total * 100) / 100).toBe(22_174_152.73);
  });

  it('as CCIs do mesmo arquivo na data-base de julho não mudam nada (reenvio)', () => {
    const same = plan(fullFile((_, i) => ({ dataBase: loaded.contracts[i].fact.dataBase })));
    expect(same.counts.changed).toBe(0);
    expect(same.counts.unchanged).toBe(28);
  });
});

describe('uma regra só para o campo em branco: branco nunca apaga o preenchido', () => {
  const code = 'CCI-HB-503193';
  const contract = loaded.contracts.find((c) => c.code === code)!;

  it('o garantia em branco no arquivo herda a do fato anterior, e diz que herdou', () => {
    const result = plan([rowOf(contract.fact, code, { collateralValue: null })]);
    const [item] = result.items;
    expect(item.fact.collateralValue).toBe(contract.fact.collateralValue);
    expect(item.carriedFields).toContain('collateralValue');
    expect(item.fact.details.carriedFields).toContain('collateralValue');
  });

  it('o valor novo do arquivo vence o anterior', () => {
    const result = plan([rowOf(contract.fact, code, { daysPastDue: 12 })]);
    expect(result.items[0].fact.daysPastDue).toBe(12);
    expect(result.items[0].carriedFields).not.toContain('daysPastDue');
  });

  it('o atraso zero é um valor, não ausência: 0 dias no arquivo apaga os 30 de antes', () => {
    const late: KnownCredit[] = known().map((c) =>
      c.name === contract.name ? { ...c, facts: [{ ...c.facts[0], daysPastDue: 30 }] } : c,
    );
    const result = plan([rowOf(contract.fact, code, { daysPastDue: 0 })], late);
    expect(result.items[0].fact.daysPastDue).toBe(0);
  });

  it('a amortização e o cedente (que a planilha não traz) ficam os do fato anterior', () => {
    const result = plan([rowOf(contract.fact, code)]);
    expect(result.items[0].fact.amortization).toBe(contract.fact.amortization);
    expect(result.items[0].fact.details.assignor).toBe(contract.fact.details.assignor);
  });

  it('o behavior em branco herda o trio anterior', () => {
    const result = plan([rowOf(contract.fact, code, { behavior: null })]);
    expect(result.items[0].fact.behavior).toEqual(contract.fact.behavior);
  });
});

describe('o que não fecha vira pendência com dono (regra de dado 7)', () => {
  it('CCI do arquivo sem cadastro espera o cadastro, e a pendência diz o que fazer', () => {
    const extra = rowOf(loaded.contracts[0].fact, 'CCI-NOVA-1', { line: 29 });
    const result = plan([...fullFile(), extra]);
    expect(result.counts.matched).toBe(28);
    expect(result.unmatched.map((r) => r.code)).toEqual(['CCI-NOVA-1']);
    const [pendency] = pendencies(result, 'cci_sem_cadastro');
    expect(pendency.subjectId).toBe('CCI-NOVA-1');
    expect(pendency.dedupeKey).toBe('credito_sem_cadastro|CCINOVA1');
    expect(pendency.description).toMatch(/reprocesse/);
  });

  it('CCI ativa que some do arquivo fica sem confirmar, e nada é arquivado sozinho', () => {
    const rows = fullFile().filter((r) => r.code !== 'CCI-HB-503193');
    const result = plan(rows);
    expect(result.counts.absent).toBe(1);
    const [pendency] = pendencies(result, 'cci_ausente_no_arquivo');
    expect(pendency.subjectId).toBe('inst-CCI-HB-503193');
    expect(pendency.description).toMatch(/quitada, cedida, arrematada ou estoque/);
  });

  it('CCI já arquivada não gera pendência de ausência', () => {
    const credits = known().map((c) => (c.name === 'CCI-HB-503193' ? { ...c, active: false } : c));
    const rows = fullFile().filter((r) => r.code !== 'CCI-HB-503193');
    expect(plan(rows, credits).counts.absent).toBe(0);
  });

  it('quando a CCI volta ao arquivo, a pendência de ausência se resolve', () => {
    const result = plan(fullFile());
    expect(result.resolvedKeys).toContain('credito_ausente|inst-CCI-HB-503193');
  });

  it('quando o cadastro passa a existir, a pendência de "sem cadastro" se resolve', () => {
    const result = plan(fullFile());
    expect(result.resolvedKeys).toContain('credito_sem_cadastro|CCIHB503193');
  });

  it('o código repetido no arquivo vale uma vez só, e o achado diz a linha ignorada', () => {
    const rows = [...fullFile(), { ...fullFile()[0], line: 30, balance: 1 }];
    const result = plan(rows);
    expect(result.counts.duplicates).toBe(1);
    expect(result.counts.matched).toBe(28);
    expect(findings(result, 'codigo_duplicado')[0].line).toBe(30);
    expect(result.items.find((i) => i.code === rows[0].code)?.fact.balance).not.toBe(1);
  });

  it('linha sem saldo não entra, e o fato anterior continua valendo', () => {
    const result = plan(fullFile((_, i) => (i === 0 ? { balance: null } : {})));
    expect(result.counts.refusedRows).toBe(1);
    expect(result.counts.matched).toBe(27);
    expect(findings(result, 'saldo_ausente')).toHaveLength(1);
    expect(pendencies(result, 'cci_ausente_no_arquivo')).toHaveLength(1);
  });

  it('linha sem data-base (nem no arquivo nem no envio) não entra', () => {
    const result = plan(fullFile((_, i) => (i === 0 ? { dataBase: null } : {})));
    expect(findings(result, 'sem_data_base')).toHaveLength(1);
    expect(result.counts.matched).toBe(27);
  });

  it('dias de atraso negativo não existe na régua: vale o anterior, com aviso', () => {
    const result = plan(fullFile((_, i) => (i === 0 ? { daysPastDue: -5 } : {})));
    expect(findings(result, 'dias_atraso_negativo')).toHaveLength(1);
    expect(result.items[0].fact.daysPastDue).toBe(loaded.contracts[0].fact.daysPastDue);
  });

  it('parcelas pagas acima do total é achado, e a linha entra (como no sistema anterior)', () => {
    const result = plan(
      fullFile((_, i) => (i === 0 ? { paidInstallments: 130, totalInstallments: 120 } : {})),
    );
    expect(findings(result, 'parcelas_pagas_maior_que_total').length).toBeGreaterThanOrEqual(1);
    expect(result.items[0].fact.paidInstallments).toBe(130);
  });

  it('emissão que não se lê como mês fica com a anterior, com aviso', () => {
    const result = plan(fullFile((_, i) => (i === 0 ? { issuedOn: 'xyz' } : {})));
    expect(findings(result, 'emissao_ilegivel')).toHaveLength(1);
    expect(result.items[0].fact.issuedMonth).toBe(loaded.contracts[0].fact.issuedMonth);
  });
});

describe('recusa do arquivo inteiro', () => {
  it('arquivo sem nenhuma linha com código', () => {
    const result = plan([]);
    expect(result.refusal?.code).toBe('arquivo_sem_linhas');
    expect(result.items).toEqual([]);
  });

  it('data-base no futuro', () => {
    const result = plan(fullFile(() => ({ dataBase: '2027-01-31' })));
    expect(result.refusal?.code).toBe('data_base_futura');
    expect(result.counts.matched).toBe(0);
  });
});

describe('o CETIP que a servicer traz', () => {
  const code = 'CCI-HB-503193';
  const contract = loaded.contracts.find((c) => c.code === code)!;

  it('CETIP que o cadastro não tem vira pendência para o cadastro, e a CCI entra do mesmo jeito', () => {
    const result = plan([rowOf(contract.fact, code, { ifCode: '24H01996387' })]);
    expect(result.items[0].newCetip).toBe('24H01996387');
    const [pendency] = pendencies(result, 'cetip_novo');
    expect(pendency.dedupeKey).toBe('credito_cetip|inst-CCI-HB-503193');
    expect(pendency.description).toMatch(/duas vezes/);
  });

  it('CETIP que o cadastro já tem não gera pendência, e resolve a que havia', () => {
    const credits = known().map((c) =>
      c.name === code
        ? {
            ...c,
            identifiers: [
              ...c.identifiers,
              { kind: 'cetip', value: '24H01996387', source: 'servicer' },
            ],
          }
        : c,
    );
    const result = plan([rowOf(contract.fact, code, { ifCode: '24H01996387' })], credits);
    expect(pendencies(result, 'cetip_novo')).toEqual([]);
    expect(result.resolvedKeys).toContain('credito_cetip|inst-CCI-HB-503193');
  });

  it('código que não tem a forma de CETIP não é usado, e o achado diz isso', () => {
    const result = plan([rowOf(contract.fact, code, { ifCode: 'IF-001' })]);
    expect(findings(result, 'codigo_if_invalido')).toHaveLength(1);
    expect(result.items[0].newCetip).toBeNull();
  });

  it('a linha que traz só o CETIP casa com a CCI que o cadastro tem por CETIP', () => {
    const hr = loaded.contracts.find((c) => c.code === '22C00048306')!;
    const result = plan([rowOf(hr.fact, '22C00048306')]);
    expect(result.items[0].instrumentId).toBe('inst-22C00048306');
  });

  it('o código da servicer casa mesmo com caixa e pontuação diferentes', () => {
    const result = plan([rowOf(contract.fact, 'cci-hb.503193')]);
    expect(result.items[0].instrumentId).toBe('inst-CCI-HB-503193');
  });

  it('a linha casa pelo CETIP do arquivo quando o código da servicer mudou', () => {
    const hr = loaded.contracts.find((c) => c.code === '22C00048306')!;
    const result = plan([rowOf(hr.fact, 'CODIGO-NOVO-DA-SERVICER', { ifCode: '22C00048306' })]);
    expect(result.items[0].instrumentId).toBe('inst-22C00048306');
  });
});

describe('a servicer contra a correção do analista', () => {
  // CCI-HB-503180 tem o saldo fixado pelo analista (manual_keys): a correção vale sobre a servicer.
  const code = 'CCI-HB-503180';
  const contract = loaded.contracts.find((c) => c.code === code)!;
  const fixedBalance = contract.corrections.find((c) => c.field === 'balance')!.value as number;

  it('saldo diferente do fixado vira pendência, e a correção continua valendo', () => {
    const result = plan([rowOf(contract.fact, code, { balance: fixedBalance + 1000 })]);
    const [pendency] = pendencies(result, 'servicer_diverge_da_correcao');
    expect(pendency.dedupeKey).toBe(`credito_divergencia|inst-${code}|balance`);
    expect(findings(result, 'servicer_diverge_da_correcao')).toHaveLength(1);
    // O fato guarda o que a servicer disse; quem aplica a correção por cima é a leitura.
    expect(result.items[0].fact.balance).toBe(fixedBalance + 1000);
  });

  it('saldo igual ao fixado não gera pendência e resolve a que havia', () => {
    const result = plan([rowOf(contract.fact, code, { balance: fixedBalance })]);
    expect(pendencies(result, 'servicer_diverge_da_correcao')).toEqual([]);
    expect(result.resolvedKeys).toContain(`credito_divergencia|inst-${code}|balance`);
  });

  it('o veículo corrigido que o arquivo contradiz também é divergência', () => {
    const code2 = 'CCI-HB-503176'; // veículo fixado: FIDC REAL ESTATE RELATED
    const c2 = loaded.contracts.find((c) => c.code === code2)!;
    const result = plan([rowOf(c2.fact, code2, { vehicle: 'FIDC HIGH BRAVE' })]);
    expect(pendencies(result, 'servicer_diverge_da_correcao')[0].dedupeKey).toBe(
      `credito_divergencia|inst-${code2}|vehicle`,
    );
  });
});

describe('veículos', () => {
  it('veículo que o sistema ainda não tem é listado para ser criado', () => {
    const result = plan(fullFile((_, i) => (i === 0 ? { vehicle: 'FIDC NOVO' } : {})));
    expect(result.newVehicles).toEqual(['FIDC NOVO']);
    expect(result.counts.newVehicles).toBe(1);
  });

  it('veículo conhecido não aparece como novo, mesmo com caixa diferente', () => {
    const result = plan(fullFile((_, i) => (i === 0 ? { vehicle: 'fidc high brave' } : {})));
    expect(result.newVehicles).toEqual([]);
  });
});

describe('dados do mês anterior em arquivo de outra data-base', () => {
  it('um arquivo de data-base anterior parte do fato daquela época, não do mais novo', () => {
    const contract = loaded.contracts[0];
    const credits = known().map((c, i) =>
      i === 0
        ? {
            ...c,
            facts: [
              { ...contract.fact, dataBase: '2026-09-30', collateralValue: 999 },
              { ...contract.fact, dataBase: '2026-07-31' },
            ],
          }
        : c,
    );
    const result = plan(
      [rowOf(contract.fact, contract.code, { dataBase: '2026-08-31', collateralValue: null })],
      credits,
    );
    // O de setembro é futuro em relação a agosto: a garantia herdada é a de julho.
    expect(result.items[0].fact.collateralValue).toBe(contract.fact.collateralValue);
  });
});
