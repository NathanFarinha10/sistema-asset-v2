import { describe, expect, it } from 'vitest';

import type { Breach, RuleResult } from '../../schemas/compliance.schemas';
import {
  baseLabel,
  buildRuleBody,
  formatLimit,
  formatPct,
  initialRuleForm,
  isFutureDate,
  parseDecimal,
  readBreachDetails,
  ruleChipText,
  ruleStatusLabel,
  ruleTone,
  runSummary,
  sealFor,
  sortBreaches,
  sortRules,
  targetText,
} from '../../utils/compliance';

const rule = (over: Partial<RuleResult>): RuleResult => ({
  regra_id: 'r',
  nome: 'Concentração máxima por emissor',
  tipo: 'issuer_max',
  alvo: null,
  limite: 20,
  direcao: 'max',
  severidade: 'alerta',
  fonte: 'anbima',
  fonte_nome: 'ANBIMA',
  clausula: null,
  modelo: true,
  valor: 10,
  situacao: 'ok',
  composicao: [],
  mede_securitizadora: false,
  ...over,
});

const breach = (over: Partial<Breach>): Breach => ({
  id: 'x',
  base_id: 'b',
  fundo_id: 'f',
  fundo: 'Fundo A',
  classe_id: null,
  classe: null,
  regra_id: 'r',
  regra: 'Regra',
  tipo: 'issuer_max',
  tipo_nome: 'Máximo por emissor',
  alvo: null,
  severidade: 'alerta',
  fonte: 'anbima',
  fonte_nome: 'ANBIMA',
  limite: 20,
  direcao: 'max',
  valor: 30,
  desde: '2026-10-01',
  ate: '2026-11-12',
  situacao: 'aberto',
  situacao_nome: 'Aberto',
  excecao_ate: null,
  excecao_motivo: null,
  pedido_de_excecao_id: null,
  aberto_em: '2026-10-01T10:00:00Z',
  fechado_em: null,
  ...over,
});

describe('formatação do limite', () => {
  it('mostra o sentido e uma casa decimal, sem multiplicar por 100', () => {
    expect(formatLimit('max', 20)).toBe('máx. 20,0%');
    expect(formatLimit('min', 50)).toBe('mín. 50,0%');
  });
  it('formata o percentual com vírgula e vazio como traço', () => {
    expect(formatPct(88.64)).toBe('88,6%');
    expect(formatPct(null)).toBe('—');
  });
});

describe('situação da regra', () => {
  it('dentro é neutro, fora segue a severidade e não se aplica é discreto', () => {
    expect(ruleTone('ok', 'bloqueante')).toBe('neutral');
    expect(ruleTone('rompida', 'alerta')).toBe('alert');
    expect(ruleTone('rompida', 'bloqueante')).toBe('blocking');
    expect(ruleTone('nao_se_aplica', 'alerta')).toBe('muted');
  });
  it('dá o rótulo da situação', () => {
    expect(ruleStatusLabel('ok', 'alerta')).toBe('dentro do limite');
    expect(ruleStatusLabel('nao_se_aplica', 'alerta')).toBe('não se aplica');
    expect(ruleStatusLabel('rompida', 'bloqueante')).toContain('bloqueante');
  });
  it('monta o texto do chip', () => {
    expect(ruleChipText(rule({ valor: 25, situacao: 'rompida' }))).toBe('Emissor · 25,0% / 20,0%');
    expect(ruleChipText(rule({ valor: null, situacao: 'nao_se_aplica' }))).toBe(
      'Emissor · não se aplica'
    );
  });
});

describe('ordenação', () => {
  it('põe as regras fora do limite primeiro, bloqueantes antes', () => {
    const sorted = sortRules([
      rule({ regra_id: 'a', nome: 'A', situacao: 'ok' }),
      rule({ regra_id: 'b', nome: 'B', situacao: 'nao_se_aplica' }),
      rule({ regra_id: 'c', nome: 'C', situacao: 'rompida', severidade: 'alerta' }),
      rule({ regra_id: 'd', nome: 'D', situacao: 'rompida', severidade: 'bloqueante' }),
    ]);
    expect(sorted.map((item) => item.regra_id)).toEqual(['d', 'c', 'a', 'b']);
  });
  it('põe os rompimentos bloqueantes e mais antigos primeiro', () => {
    const sorted = sortBreaches([
      breach({ id: 'novo', desde: '2026-11-01' }),
      breach({ id: 'antigo', desde: '2026-09-01' }),
      breach({ id: 'bloq', desde: '2026-11-10', severidade: 'bloqueante' }),
    ]);
    expect(sorted.map((row) => row.id)).toEqual(['bloq', 'antigo', 'novo']);
  });
});

describe('rótulos e leitura tolerante', () => {
  it('rotula a base, com o fundo inteiro quando não há classe', () => {
    expect(baseLabel('Fundo A', 'Sênior')).toBe('Fundo A › Sênior');
    expect(baseLabel('Fundo A', null)).toBe('Fundo A');
  });
  it('traduz o selo do catálogo', () => {
    expect(sealFor('gerencial')).toBe('managerial');
    expect(sealFor('outro')).toBeNull();
  });
  it('lê a composição do rompimento com as chaves em inglês', () => {
    const details = readBreachDetails({
      composicao: [{ label: 'Emissor X', value: 10, pct: 5 }],
      clausula: ' ',
      modelo: true,
    });
    expect(details.composition).toHaveLength(1);
    expect(details.clause).toBeNull();
    expect(details.model).toBe(true);
    expect(readBreachDetails('lixo').composition).toEqual([]);
    expect(readBreachDetails(null).model).toBe(false);
  });
  it('resume a avaliação', () => {
    expect(
      runSummary({ avaliadas: 5, sem_carteira: 1, novos: 2, mantidos: 1, resolvidos: 0 })
    ).toBe('5 bases avaliadas: 2 novos, 1 mantidos, 0 resolvidos. 1 sem carteira.');
  });
  it('mostra o alvo como a pessoa lê', () => {
    const segments = [{ id: 'credito_privado', nome: 'Crédito privado' }];
    expect(targetText('segment_min', 'credito_privado', segments)).toBe('Crédito privado');
    expect(targetText('top_issuers_max', 5, segments)).toBe('5 maiores');
    expect(targetText('issuer_max', '11222333000181', segments)).toBe('11.222.333/0001-81');
    expect(targetText('asset_max', null, segments)).toBeNull();
  });
});

describe('formulário da regra', () => {
  const filled = () => ({
    ...initialRuleForm('2026-11-13'),
    fundId: 'f1',
    name: 'Emissor máximo',
    type: 'issuer_max',
    limit: '15,5',
    source: 'regulamento',
    clause: 'Art. 5º',
  });

  it('lê decimal em pt-BR', () => {
    expect(parseDecimal('15,5')).toBe(15.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });
  it('monta o corpo de uma regra por emissor sem alvo', () => {
    const built = buildRuleBody(filled());
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body.limite).toBe(15.5);
      expect(built.body.alvo).toBeNull();
      expect(built.body.classe_id).toBeNull();
    }
  });
  it('exige o segmento, o limite entre 0 e 100 e a cláusula', () => {
    expect(buildRuleBody({ ...filled(), type: 'segment_min' }).ok).toBe(false);
    expect(buildRuleBody({ ...filled(), limit: '120' }).ok).toBe(false);
    expect(buildRuleBody({ ...filled(), limit: '' }).ok).toBe(false);
    expect(buildRuleBody({ ...filled(), clause: '' }).ok).toBe(false);
  });
  it('confere o CNPJ e a quantidade de emissores', () => {
    expect(buildRuleBody({ ...filled(), target: '123' }).ok).toBe(false);
    const cnpj = buildRuleBody({ ...filled(), target: '11.222.333/0001-81' });
    expect(cnpj.ok && cnpj.body.alvo).toBe('11222333000181');
    expect(buildRuleBody({ ...filled(), type: 'top_issuers_max', target: '1' }).ok).toBe(false);
    expect(buildRuleBody({ ...filled(), type: 'top_issuers_max', target: '5' }).ok).toBe(true);
  });
  it('a exceção só vale numa data futura', () => {
    expect(isFutureDate('2026-11-14', '2026-11-13')).toBe(true);
    expect(isFutureDate('2026-11-13', '2026-11-13')).toBe(false);
    expect(isFutureDate('', '2026-11-13')).toBe(false);
  });
});
