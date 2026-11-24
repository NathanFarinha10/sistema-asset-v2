import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  CREDIT_CORRECTABLE_FIELDS,
  issuedMonthOf,
  parseServicerNotes,
  planCreditLoad,
  type CreditLoadPlan,
  type LegacyCci,
  type LegacyCreditExport,
  type RegistryInstrument,
} from '../../utils/legacyCreditLoad';
import { parseLegacyCreditExport } from '../../utils/legacyCreditReader';

/**
 * A carga das 28 CCIs do pacote gestao-de-ccis. A fixture é o export do banco do sistema anterior
 * com o devedor trocado por apelido, o andamento processual omitido e o documento do mutuário
 * removido (os arquivos reais, com nome de pessoa física, ficam fora do git).
 */
const FIXTURES = join(__dirname, '..', 'fixtures');
const REFERENCE = '2026-11-24';

const exportOf = (): LegacyCreditExport =>
  parseLegacyCreditExport(
    (name) => (name === 'execucao.json' ? '[]' : readFileSync(join(FIXTURES, name), 'utf8')),
    REFERENCE,
  );

const plan = (registry: readonly RegistryInstrument[] = []): CreditLoadPlan =>
  planCreditLoad(exportOf(), registry);

const contractOf = (result: CreditLoadPlan, code: string) => {
  const found = result.contracts.find((contract) => contract.code === code);
  if (!found) throw new Error(`CCI ${code} não veio no plano`);
  return found;
};

const findings = (result: CreditLoadPlan, code: string) =>
  result.findings.filter((finding) => finding.code === code);

const sum = (values: (number | null)[]) =>
  Math.round(values.reduce<number>((total, value) => total + (value ?? 0), 0) * 100) / 100;

describe('números de aceitação do pacote (seção 5)', () => {
  const result = plan();

  it('são 28 CCIs ativas, com saldo devedor de R$ 22.174.152,73', () => {
    expect(result.counts.contracts).toBe(28);
    expect(result.counts.skipped).toBe(0);
    expect(result.counts.totalBalance).toBe(22_174_152.73);
  });

  it('26 CCIs têm garantia, somando R$ 40.132.462,82', () => {
    const withCollateral = result.contracts.filter((c) => c.fact.collateralValue !== null);
    expect(withCollateral).toHaveLength(26);
    expect(sum(withCollateral.map((c) => c.fact.collateralValue))).toBe(40_132_462.82);
  });

  it('18 CCIs têm valor vencido, somando R$ 4.630.498,52 (20,88% do saldo)', () => {
    const overdue = result.contracts.filter((c) => (c.fact.overdueAmount ?? 0) > 0);
    expect(overdue).toHaveLength(18);
    const total = sum(overdue.map((c) => c.fact.overdueAmount));
    expect(total).toBe(4_630_498.52);
    expect(Math.round((total / result.counts.totalBalance) * 10_000) / 100).toBe(20.88);
  });

  it('o saldo por veículo bate com o pacote', () => {
    const byVehicle = (name: string) =>
      sum(result.contracts.filter((c) => c.fact.vehicle === name).map((c) => c.fact.balance));
    expect(byVehicle('FIDC REAL ESTATE RELATED')).toBe(11_939_920.42);
    expect(byVehicle('FIDC HIGH BRAVE')).toBe(6_760_399.84);
    expect(byVehicle('FIM B2C WAREHOUSE')).toBe(3_269_733.76);
    expect(byVehicle('HIGH REALTY LTDA')).toBe(204_098.71);
  });

  it('a data-base é 31/07/2026 em 26 CCIs e 28/07/2026 nas duas de HIGH REALTY', () => {
    const bases = result.contracts.map((c) => c.fact.dataBase);
    expect(bases.filter((base) => base === '2026-07-31')).toHaveLength(26);
    expect(bases.filter((base) => base === '2026-07-28')).toHaveLength(2);
  });

  it('CCI-HB-503193: saldo, garantia e atraso como na tabela do pacote', () => {
    const cci = contractOf(result, 'CCI-HB-503193').fact;
    expect(cci.balance).toBe(249_685.03);
    expect(cci.collateralValue).toBe(1_083_000);
    expect(cci.daysPastDue).toBe(0);
  });

  it('CCI-HB-503176: 598 dias de atraso e saldo de R$ 2.854.021,31', () => {
    const cci = contractOf(result, 'CCI-HB-503176').fact;
    expect(cci.daysPastDue).toBe(598);
    expect(cci.balance).toBe(2_854_021.31);
    expect(cci.collateralValue).toBe(6_639_488.99);
  });
});

describe('identidade da CCI', () => {
  const result = plan();

  it('cada CCI leva o rótulo da servicer; só duas têm CETIP (as de HIGH REALTY)', () => {
    for (const contract of result.contracts) {
      expect(contract.identifiers).toContainEqual({
        kind: 'rotulo_fonte',
        value: contract.code,
        source: 'sistema_anterior',
      });
    }
    const withCetip = result.contracts.filter((c) => c.identifiers.some((i) => i.kind === 'cetip'));
    expect(withCetip.map((c) => c.code).sort()).toEqual(['22C00048306', '22E01056901']);
  });

  it('o código interno da servicer não é CETIP: 26 CCIs não casam com a carteira (pendência)', () => {
    expect(findings(result, 'sem_codigo_if')).toHaveLength(26);
    expect(findings(result, 'sem_codigo_if')[0].message).toMatch(/não casa com a carteira/);
  });

  it('o código CETIP vira instrumento "CCI <código>"; o da servicer já começa por CCI', () => {
    expect(contractOf(result, '22C00048306').name).toBe('CCI 22C00048306');
    expect(contractOf(result, 'CCI-HB-503193').name).toBe('CCI-HB-503193');
  });

  it('sem cadastro prévio, todas são criadas', () => {
    expect(result.counts.toCreate).toBe(28);
    expect(result.contracts.every((c) => c.instrumentId === null)).toBe(true);
  });

  it('a CCI que o cadastro já tem pelo CETIP é reaproveitada e só ganha o rótulo da servicer', () => {
    const registry: RegistryInstrument[] = [
      {
        id: 'instrumento-1',
        name: 'CCI 22C00048306',
        category: 'cci',
        identifiers: [{ kind: 'cetip', value: '22C00048306', source: 'xml_anbima' }],
      },
    ];
    // O CETIP do XML tem fonte própria; só o rótulo da servicer falta, e o CETIP vindo do sistema
    // anterior também (a fonte é outra).
    const reused = contractOf(plan(registry), '22C00048306');
    expect(reused.instrumentId).toBeNull();

    const sameSource: RegistryInstrument[] = [
      {
        id: 'instrumento-1',
        name: 'CCI 22C00048306',
        category: 'cci',
        identifiers: [{ kind: 'cetip', value: '22C00048306', source: 'sistema_anterior' }],
      },
    ];
    const matched = plan(sameSource);
    const contract = contractOf(matched, '22C00048306');
    expect(contract.instrumentId).toBe('instrumento-1');
    expect(contract.identifiersToAdd).toEqual([
      { kind: 'rotulo_fonte', value: '22C00048306', source: 'sistema_anterior' },
    ]);
    expect(matched.counts.alreadyInRegistry).toBe(1);
    expect(matched.counts.toCreate).toBe(27);
  });

  it('instrumento de outra categoria com o mesmo código não é reaproveitado', () => {
    const registry: RegistryInstrument[] = [
      {
        id: 'instrumento-2',
        name: 'CRI qualquer',
        category: 'cri',
        identifiers: [{ kind: 'cetip', value: '22C00048306', source: 'sistema_anterior' }],
      },
    ];
    expect(contractOf(plan(registry), '22C00048306').instrumentId).toBeNull();
  });
});

describe('correções do analista (manual_keys)', () => {
  const result = plan();
  const all = result.contracts.flatMap((c) => c.corrections.map((x) => ({ code: c.code, ...x })));

  it('três correções fixadas, cada uma com o valor que está no fato', () => {
    expect(all).toHaveLength(3);
    expect(all).toContainEqual(
      expect.objectContaining({ code: '22C00048306', field: 'daysPastDue', value: 1495 }),
    );
    expect(all).toContainEqual(
      expect.objectContaining({
        code: 'CCI-HB-503176',
        field: 'vehicle',
        value: 'FIDC REAL ESTATE RELATED',
      }),
    );
    expect(all).toContainEqual(
      expect.objectContaining({
        code: 'CCI-HB-503180',
        field: 'balance',
        value: contractOf(result, 'CCI-HB-503180').fact.balance,
      }),
    );
  });

  it('as chaves do painel sem equivalente (colLtv, colMeses, colProxima) ficam de fora e contadas', () => {
    expect(result.counts.ignoredProtectedKeys).toBe(6);
  });

  it('a correção diz de onde veio: não guardou autor nem valor da servicer', () => {
    expect(all[0].reason).toMatch(/manual_keys/);
  });

  it('só se corrige campo conhecido da servicer', () => {
    for (const correction of all) expect(CREDIT_CORRECTABLE_FIELDS).toContain(correction.field);
  });
});

describe('execução 9.514', () => {
  const result = plan();
  const executions = result.contracts.flatMap((c) =>
    c.executions.map((x) => ({ code: c.code, balance: c.fact.balance, ...x })),
  );

  it('12 CCIs estão em alguma etapa: 6 notificação, 5 judicial e 1 consolidação', () => {
    const byStage = (stage: string) => executions.filter((e) => e.stage === stage).length;
    expect(executions).toHaveLength(12);
    expect(byStage('notificacao')).toBe(6);
    expect(byStage('judicial')).toBe(5);
    expect(byStage('consolidacao')).toBe(1);
    expect(sum(executions.map((e) => e.balance))).toBe(13_907_487.59);
  });

  it('nenhuma tem marco datado: a data fica em branco e cada uma vira pendência', () => {
    expect(result.counts.executionsWithoutDate).toBe(12);
    expect(executions.every((e) => e.date === null)).toBe(true);
    expect(findings(result, 'etapa_sem_marco')).toHaveLength(12);
  });

  it('o marco datado do histórico vence a etapa sem data', () => {
    const base = exportOf();
    const code = base.ccis.find((c) => c.stage)?.code as string;
    const stage = base.ccis.find((c) => c.code === code)?.stage as string;
    const dated = planCreditLoad(
      { ...base, markers: [{ code, stage, date: '2026-09-01', note: 'notificação enviada' }] },
      [],
    );
    expect(contractOf(dated, code).executions).toEqual([
      { stage, date: '2026-09-01', note: 'notificação enviada' },
    ]);
    expect(findings(dated, 'etapa_sem_marco')).toHaveLength(11);
  });

  it('texto que não é etapa não entra e avisa', () => {
    const base = exportOf();
    const ccis: LegacyCci[] = base.ccis.map((c, i) =>
      i === 0 ? { ...c, stage: 'renegociado' } : c,
    );
    const result2 = planCreditLoad({ ...base, ccis }, []);
    expect(contractOf(result2, ccis[0].code).executions).toEqual([]);
    expect(findings(result2, 'etapa_desconhecida')).toHaveLength(1);
  });
});

describe('veículos', () => {
  const result = plan();

  it('são quatro; só o FIDC HIGH BRAVE está ligado a um fundo da plataforma', () => {
    expect(result.vehicles.map((v) => v.name).sort()).toEqual([
      'FIDC HIGH BRAVE',
      'FIDC REAL ESTATE RELATED',
      'FIM B2C WAREHOUSE',
      'HIGH REALTY LTDA',
    ]);
    expect(result.counts.vehiclesWithFund).toBe(1);
    expect(result.vehicles.find((v) => v.name === 'FIDC HIGH BRAVE')?.fundCnpj).toBe(
      '66940344000199',
    );
  });

  it('os três sem fundo viram pendência, inclusive o que carrega 8 CCIs com carteira', () => {
    const missing = findings(result, 'veiculo_sem_fundo');
    expect(missing).toHaveLength(3);
    expect(missing.map((f) => f.message).join(' ')).toMatch(
      /"FIDC REAL ESTATE RELATED" \(8 CCIs\)/,
    );
  });

  it('conta as CCIs de cada veículo', () => {
    const counts = Object.fromEntries(result.vehicles.map((v) => [v.name, v.contracts]));
    expect(counts).toEqual({
      'FIDC HIGH BRAVE': 13,
      'FIDC REAL ESTATE RELATED': 8,
      'FIM B2C WAREHOUSE': 5,
      'HIGH REALTY LTDA': 2,
    });
  });

  it('veículo que só aparece no nome da CCI é criado sem fundo e avisa', () => {
    const base = exportOf();
    const result2 = planCreditLoad({ ...base, vehicles: base.vehicles.slice(1) }, []);
    expect(findings(result2, 'veiculo_nao_cadastrado').length).toBeGreaterThan(0);
  });
});

describe('o que não fecha vira pendência com dono (regra de dado 7)', () => {
  const result = plan();

  it('duas CCIs sem garantia (as de HIGH REALTY)', () => {
    expect(findings(result, 'sem_garantia').map((f) => f.contractCode)).toEqual([
      '22C00048306',
      '22E01056901',
    ]);
  });

  it('CCI-WH-546863 tem mais parcelas pagas do que o total', () => {
    const [finding] = findings(result, 'parcelas_pagas_maior_que_total');
    expect(finding.contractCode).toBe('CCI-WH-546863');
    expect(findings(result, 'parcelas_pagas_maior_que_total')).toHaveLength(1);
  });

  it('a data-base de 31/07 está velha na referência de 24/11: um aviso só, com a mais antiga', () => {
    const [finding] = findings(result, 'data_base_defasada');
    expect(findings(result, 'data_base_defasada')).toHaveLength(1);
    expect(finding.message).toMatch(/28 CCIs/);
    expect(finding.message).toMatch(/2026-07-28/);
  });

  it('data-base recente não gera aviso', () => {
    const base = exportOf();
    const fresh = planCreditLoad({ ...base, referenceDate: '2026-08-15' }, []);
    expect(findings(fresh, 'data_base_defasada')).toEqual([]);
  });

  it('campo preenchido que a carga ainda não leva avisa, em vez de sumir', () => {
    const base = exportOf();
    const ccis = base.ccis.map((c, i) =>
      i === 0 ? { ...c, unsupported: { dscr: 1.2, rating_manual: 'AA' } } : c,
    );
    const [finding] = findings(planCreditLoad({ ...base, ccis }, []), 'campo_nao_carregado');
    expect(finding.message).toMatch(/dscr, rating_manual/);
  });

  it('na carteira real nada fica sem carregar: as duas CCIs com colateral entram com o parâmetro', () => {
    // Análise (DSCR, critérios, rating do comitê) e ficha do imóvel estão vazias nas 28; as duas
    // CCIs com LTV-alvo e janela do colateral entram com eles.
    expect(findings(result, 'campo_nao_carregado')).toEqual([]);
    const withCollateral = result.contracts.filter((c) => c.collateral !== null);
    expect(withCollateral.map((c) => c.code)).toEqual(['CCI-HB-503176', 'CCI-HB-503180']);
    for (const contract of withCollateral) {
      expect(contract.collateral).toMatchObject({
        hasRetention: false,
        initialRetained: 0,
        targetLtv: 70,
        reviewMonths: 3,
      });
    }
    expect(result.counts).toMatchObject({ analysis: 0, collaterals: 2, transfers: 0 });
  });

  it('a análise do sistema anterior entra só com o que foi preenchido', () => {
    const base = exportOf();
    const ccis = base.ccis.map((c, i) =>
      i === 0
        ? {
            ...c,
            analysis: {
              dscr: 1.3,
              committeeRating: 'BB',
              manualEligible: false,
              declaredDefault: true,
              inRecovery: false,
              criteria: { garantia_tipo: { score: 80, justification: 'Imóvel residencial' } },
              decidedOn: '2026-06-30',
            },
          }
        : c,
    );
    const contract = planCreditLoad({ ...base, ccis }, []).contracts[0];
    expect(contract.analysis.map((a) => [a.kind, a.key, a.value])).toEqual([
      ['dscr', '', 1.3],
      ['qualitative', 'garantia_tipo', { score: 80, justification: 'Imóvel residencial' }],
      ['committee_rating', '', 'BB'],
      ['manual_eligibility', '', false],
      ['declared_default', '', true],
    ]);
    expect(new Set(contract.analysis.map((a) => a.validFrom))).toEqual(new Set(['2026-06-30']));
  });

  it('elegibilidade em branco é "sem decisão"; não nasce como "não elegível"', () => {
    const contract = plan().contracts[0];
    expect(contract.analysis).toEqual([]);
  });

  it('o colateral retido é o que sobrou mais os repasses lançados', () => {
    const base = exportOf();
    const code = base.ccis[0].code;
    const ccis = base.ccis.map((c, i) =>
      i === 0
        ? {
            ...c,
            collateral: {
              hasRetention: true,
              retained: 200_000,
              targetLtv: 65,
              reviewMonths: 6,
              nextReview: null,
              forcedSaleValue: 900_000,
              appraisalDate: '2026-05-10',
              state: 'SP',
              location: 'Campinas',
              typology: 'Home Equity',
              areaM2: 120,
              folderUrl: null,
            },
          }
        : c,
    );
    const contract = planCreditLoad(
      {
        ...base,
        ccis,
        transfers: [
          { code, date: '2026-08-01', amount: 50_000, note: null },
          { code, date: '2026-09-01', amount: 25_000, note: 'segundo repasse' },
        ],
      },
      [],
    ).contracts[0];
    expect(contract.collateral?.initialRetained).toBe(275_000);
    expect(contract.collateral?.forcedSaleValue).toBe(900_000);
    expect(contract.transfers).toHaveLength(2);
  });

  it('repasse sem colateral gravado vira aviso, não valor inventado', () => {
    const base = exportOf();
    const code = base.ccis[0].code;
    const result2 = planCreditLoad(
      { ...base, transfers: [{ code, date: '2026-08-01', amount: 10_000, note: null }] },
      [],
    );
    expect(findings(result2, 'repasses_sem_colateral')).toHaveLength(1);
  });

  it('CCI que não está ativa não entra e avisa', () => {
    const base = exportOf();
    const ccis = base.ccis.map((c, i) => (i === 0 ? { ...c, situation: 'arquivada' } : c));
    const result2 = planCreditLoad({ ...base, ccis }, []);
    expect(result2.counts.contracts).toBe(27);
    expect(result2.counts.skipped).toBe(1);
    expect(findings(result2, 'situacao_nao_carregada')).toHaveLength(1);
  });

  it('CCI sem saldo ou sem data-base não entra (não há o que datar)', () => {
    const base = exportOf();
    const ccis = base.ccis.map((c, i) =>
      i === 0 ? { ...c, balance: null } : i === 1 ? { ...c, dataBase: null } : c,
    );
    const result2 = planCreditLoad({ ...base, ccis }, []);
    expect(result2.counts.skipped).toBe(2);
    expect(findings(result2, 'saldo_ausente')).toHaveLength(1);
    expect(findings(result2, 'sem_data_base')).toHaveLength(1);
  });
});

describe('campos lidos da servicer', () => {
  it('a emissão do painel vira mês ISO', () => {
    expect(issuedMonthOf('mai/22')).toBe('2022-05');
    expect(issuedMonthOf('dez/23')).toBe('2023-12');
    expect(issuedMonthOf('2015-03')).toBe('2015-03');
    expect(issuedMonthOf('03/2015')).toBe('2015-03');
    expect(issuedMonthOf('xyz/22')).toBeNull();
    expect(issuedMonthOf('2015-13')).toBeNull();
    expect(issuedMonthOf('')).toBeNull();
  });

  it('o texto livre da servicer vira campos, e o documento do mutuário vai para o seu campo', () => {
    const parsed = parseServicerNotes(
      'Servicer ref. 06/2026 · emissor 20220531-1755 · amort. PRICE · BLUE CREDITO IMOBILIARIO - FIDC · CPF/CNPJ 123.456.789-00',
    );
    expect(parsed).toEqual({
      servicerRef: '06/2026',
      issuanceId: '20220531-1755',
      amortization: 'PRICE',
      assignor: 'BLUE CREDITO IMOBILIARIO - FIDC',
      debtorDocument: '123.456.789-00',
    });
    expect(parseServicerNotes(null)).toEqual({});
  });

  it('o documento já mascarado pela servicer entra como veio, sem completar', () => {
    const parsed = parseServicerNotes('Servicer ref. 06/2026 · CPF/CNPJ ***.***.***-34');
    expect(parsed.debtorDocument).toBe('***.***.***-34');
  });

  it('o documento do mutuário vai para o fato, nunca para o cedente nem para o nome', () => {
    const base = exportOf();
    const ccis = base.ccis.map((c, i) =>
      i === 0
        ? {
            ...c,
            notes:
              'Servicer ref. 06/2026 · emissor 1 · amort. PRICE · FIDC X · CPF/CNPJ 12.345.678/0001-90',
          }
        : c,
    );
    const contract = planCreditLoad({ ...base, ccis }, []).contracts[0];
    expect(contract.fact.details.debtorDocument).toBe('12.345.678/0001-90');
    expect(contract.fact.details.assignor).toBe('FIDC X');
    expect(contract.name).not.toMatch(/\d{2}\.\d{3}/);
  });

  it('a emissão e a amortização saem do texto: a maioria das CCIs tem as duas', () => {
    const result = plan();
    const withMonth = result.contracts.filter((c) => c.fact.issuedMonth !== null);
    expect(withMonth.length).toBeGreaterThan(0);
    for (const contract of withMonth) {
      expect(contract.fact.issuedMonth).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    }
    expect(result.contracts.some((c) => c.fact.amortization === 'PRICE')).toBe(true);
  });
});
