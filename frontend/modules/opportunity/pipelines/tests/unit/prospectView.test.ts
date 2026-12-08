import { describe, expect, it } from 'vitest';

import type { FichaField } from '../../schemas/prospect.schemas';
import {
  fichaDisplay,
  fichaFromForm,
  fichaToForm,
  parseProspectState,
  prospectPendingCriteria,
  withProspectState,
} from '../../utils/prospectView';

const ID = '1b978f1d-8c83-4542-8121-4d06f82492e6';

describe('Novos Ativos na URL', () => {
  it('só o ativo aberto conta; um ?esteira= de link antigo é ignorado', () => {
    expect(parseProspectState(new URLSearchParams())).toEqual({ prospectId: null });
    expect(parseProspectState(new URLSearchParams('esteira=fundos'))).toEqual({
      prospectId: null,
    });
    expect(parseProspectState(new URLSearchParams(`esteira=fundos&ativo=${ID}`))).toEqual({
      prospectId: ID,
    });
    expect(parseProspectState(new URLSearchParams('ativo=nao-e-id')).prospectId).toBeNull();
  });

  it('abrir e fechar o ativo mexe só no ?ativo=, e o link antigo perde o ?esteira=', () => {
    const opened = withProspectState(new URLSearchParams('esteira=fundos'), { prospectId: ID });
    expect(opened.toString()).toBe(`ativo=${ID}`);
    expect(withProspectState(opened, { prospectId: null }).toString()).toBe('');
  });
});

describe('critérios ao mover', () => {
  const criteria = [
    {
      etapa: 'aprovado',
      itens: [{ id: 'parecer:analise', nome: 'Parecer de análise', cumprido: true }],
    },
  ];

  it('ao aprovar, a recomendação conta pelo que foi digitado', () => {
    expect(prospectPendingCriteria(criteria, 'aprovado', 'aprovado', '')).toEqual([
      { id: 'parecer:analise', nome: 'Parecer de análise', cumprido: true },
      { id: 'recomendacao', nome: 'Recomendação escrita', cumprido: false },
    ]);
    expect(
      prospectPendingCriteria(criteria, 'aprovado', 'aprovado', 'Comprar').every((c) => c.cumprido)
    ).toBe(true);
  });

  it('outra etapa não pede a recomendação', () => {
    expect(prospectPendingCriteria(criteria, 'conclusao', 'aprovado', '')).toEqual([]);
  });
});

const fields: FichaField[] = [
  { chave: 'securitizadora', nome: 'Securitizadora', tipo: 'text', opcoes: null },
  {
    chave: 'amortizacao',
    nome: 'Amortização',
    tipo: 'enum',
    opcoes: [
      { id: 'bullet', nome: 'No vencimento (bullet)' },
      { id: 'sac', nome: 'SAC' },
    ],
  },
  { chave: 'valuation', nome: 'Valor da empresa', tipo: 'money', opcoes: null },
  { chave: 'vacancia', nome: 'Vacância (%)', tipo: 'percent', opcoes: null },
  { chave: 'liquidez_diaria', nome: 'Liquidez diária', tipo: 'boolean', opcoes: null },
  { chave: 'data_emissao', nome: 'Data de emissão', tipo: 'date', opcoes: null },
];

describe('a ficha da classe entre o formulário e a API', () => {
  it('do guardado ao formulário: número com vírgula, sim ou não, vazio para o que falta', () => {
    expect(
      fichaToForm(fields, { vacancia: 7.5, liquidez_diaria: false, amortizacao: 'sac' })
    ).toEqual({
      securitizadora: '',
      amortizacao: 'sac',
      valuation: '',
      vacancia: '7,5',
      liquidez_diaria: 'nao',
      data_emissao: '',
    });
  });

  it('ao criar, só vão os campos preenchidos, já no tipo certo', () => {
    expect(
      fichaFromForm(
        fields,
        { securitizadora: ' Sec X ', valuation: '1.500.000,50', liquidez_diaria: 'sim' },
        'create'
      )
    ).toEqual({ securitizadora: 'Sec X', valuation: 1500000.5, liquidez_diaria: true });
  });

  it('ao editar, o campo em branco vai como null e limpa o que estava guardado', () => {
    const out = fichaFromForm(fields, { securitizadora: 'Sec X' }, 'edit');
    expect(out.securitizadora).toBe('Sec X');
    expect(out.valuation).toBeNull();
    expect(Object.keys(out)).toHaveLength(fields.length);
  });

  it('número ilegível é recusado, dizendo qual campo', () => {
    expect(() => fichaFromForm(fields, { vacancia: 'muito' }, 'create')).toThrow(
      'Vacância (%): digite um número.'
    );
  });

  it('mostra o valor como se lê: opção pelo nome, sim ou não, percentual e data', () => {
    expect(fichaDisplay(fields[1], 'bullet')).toBe('No vencimento (bullet)');
    expect(fichaDisplay(fields[4], true)).toBe('Sim');
    expect(fichaDisplay(fields[4], false)).toBe('Não');
    expect(fichaDisplay(fields[3], 7.5)).toBe('7,5%');
    expect(fichaDisplay(fields[5], '2026-12-08')).toBe('08/12/2026');
    expect(fichaDisplay(fields[0], undefined)).toBeNull();
  });
});
