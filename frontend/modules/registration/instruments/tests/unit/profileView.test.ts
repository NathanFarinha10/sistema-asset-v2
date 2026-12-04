import { describe, expect, it } from 'vitest';

import { profileResponseSchema, type InstrumentProfile } from '../../schemas/profile.schemas';
import {
  appliesTo,
  filledCount,
  formatProfileValue,
  pendingCount,
  profilePatch,
  remunerationText,
  suggestionNote,
  summaryOf,
  toFormValues,
} from '../../utils/profileView';

const field = (
  chave: string,
  nome: string,
  tipo: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> => ({
  chave,
  nome,
  tipo,
  opcoes: null,
  dica: null,
  essencial: false,
  faixa: null,
  aplica_quando: [],
  ...extra,
});

const INDEXERS = [
  { id: 'cdi', nome: 'CDI' },
  { id: 'ipca', nome: 'IPCA' },
  { id: 'pre', nome: 'Prefixado' },
];

function build(
  valores: Record<string, unknown>,
  sugestoes: Record<string, unknown> = {}
): InstrumentProfile {
  return profileResponseSchema.parse({
    ficha: {
      categoria: 'cri',
      tem_ficha: true,
      vigente_desde: '2026-11-16',
      grupos: [
        {
          id: 'emissao',
          nome: 'Emissão',
          campos: [
            field('securitizadora', 'Securitizadora', 'text', { essencial: true }),
            field('montante_emitido', 'Montante', 'money'),
            field('classe', 'Classe', 'enum', {
              essencial: true,
              opcoes: [{ id: 'senior', nome: 'Sênior' }],
            }),
            field('regime_fiduciario', 'Regime', 'boolean', { essencial: true }),
          ],
        },
        {
          id: 'remuneracao',
          nome: 'Remuneração',
          campos: [
            field('indexador', 'Indexador', 'enum', { essencial: true, opcoes: INDEXERS }),
            field('taxa', 'Taxa', 'percent', {
              essencial: true,
              faixa: { min: -100, max: 1000 },
            }),
            field('percentual_indice', '% do indexador', 'percent', {
              essencial: true,
              faixa: { min: 0.01, max: 1000 },
              aplica_quando: [{ campo: 'indexador', em: null, fora_de: ['pre'] }],
            }),
          ],
        },
        {
          id: 'garantias',
          nome: 'Garantias',
          campos: [field('fundo_reserva', 'Fundo de reserva', 'boolean')],
        },
      ],
      valores,
      fontes: {},
      sugestoes,
    },
  }).ficha;
}

const XML = (valor: unknown, data_ref = '2026-05-29') => ({
  valor,
  fonte: 'xml_anbima',
  data_ref,
});

const profile = build({
  securitizadora: 'True',
  montante_emitido: 1500000,
  regime_fiduciario: true,
});

const classField = profile.grupos[0].campos.find((f) => f.chave === 'classe')!;
const fieldOf = (p: InstrumentProfile, key: string) =>
  p.grupos.flatMap((group) => group.campos).find((f) => f.chave === key)!;

describe('ficha por tipo na tela', () => {
  it('mostra cada tipo de valor do jeito de ler', () => {
    expect(formatProfileValue(fieldOf(profile, 'regime_fiduciario'), true)).toBe('Sim');
    expect(formatProfileValue(classField, 'senior')).toBe('Sênior');
    expect(formatProfileValue(fieldOf(profile, 'taxa'), 7.25)).toBe('7,25%');
    expect(formatProfileValue(fieldOf(profile, 'montante_emitido'), 1500000)).toContain(
      '1.500.000,00'
    );
    expect(formatProfileValue(fieldOf(profile, 'securitizadora'), undefined)).toBe('—');
  });

  it('conta o preenchido do grupo, só o que se aplica', () => {
    expect(filledCount(profile.grupos[0], profile)).toEqual({ filled: 3, total: 4 });
    // Prefixado: o % do indexador não conta no total.
    const pre = build({ indexador: 'pre', taxa: 13.5 });
    expect(filledCount(pre.grupos[1], pre)).toEqual({ filled: 2, total: 2 });
    expect(filledCount(profile.grupos[1], profile)).toEqual({ filled: 0, total: 3 });
  });

  it('o Resumo traz só o essencial, por grupo, e conta o que falta', () => {
    const summary = summaryOf(profile);
    expect(summary.groups.map((group) => group.id)).toEqual(['emissao', 'remuneracao']);
    expect(summary.groups[0].campos.map((f) => f.chave)).toEqual([
      'securitizadora',
      'classe',
      'regime_fiduciario',
    ]);
    // Preenchidos: securitizadora e regime fiduciário (o montante não é essencial).
    expect(summary).toMatchObject({ filled: 2, suggested: 0, total: 6 });
  });

  it('o Resumo separa o salvo do que só a fonte sugere e esconde o que não se aplica', () => {
    const withXml = build(
      { securitizadora: 'True' },
      { indexador: XML('pre'), taxa: XML(13.5), percentual_indice: XML(100) }
    );
    const summary = summaryOf(withXml);
    // Indexador prefixado: o % do indexador não se aplica e sai da conta.
    expect(summary.groups[1].campos.map((f) => f.chave)).toEqual(['indexador', 'taxa']);
    expect(summary).toMatchObject({ filled: 1, suggested: 2, total: 5 });
    expect(pendingCount(withXml)).toBe(2);
    // Salvo vale mais que sugerido: o que já está na ficha não é pendência.
    expect(pendingCount(build({ taxa: 13.5 }, { taxa: XML(13.5) }))).toBe(0);
  });

  it('só o que mudou vai para a API; apagar vai como null; número em pt-BR vira número', () => {
    const form = toFormValues(profile);
    expect(form.montante_emitido).toBe('1500000');
    expect(form.regime_fiduciario).toBe(true);
    expect(form.classe).toBe('');
    const patch = profilePatch(profile, {
      ...form,
      securitizadora: '',
      taxa: '7,25',
      classe: 'senior',
    });
    expect(patch).toEqual({ securitizadora: null, taxa: 7.25, classe: 'senior' });
    expect(profilePatch(profile, form)).toEqual({});
    expect(profilePatch(profile, { ...form, montante_emitido: '2.000.000' })).toEqual({
      montante_emitido: 2000000,
    });
    expect(profilePatch(profile, { ...form, montante_emitido: '2.000.000,50' })).toEqual({
      montante_emitido: 2000000.5,
    });
  });

  it('o número salvo volta ao formulário com vírgula, e 1,234 não vira 1.234', () => {
    const p = build({ taxa: 1.234 });
    const form = toFormValues(p);
    expect(form.taxa).toBe('1,234');
    expect(profilePatch(p, form)).toEqual({});
  });
});

describe('o que o XML já sugere', () => {
  const withXml = build(
    {},
    {
      indexador: XML('ipca'),
      taxa: XML(11.24),
      data_vencimento: XML('2034-02-10'),
    }
  );

  it('o formulário já vem preenchido com a sugestão, e salvar a leva para a ficha', () => {
    const form = toFormValues(withXml);
    expect(form.indexador).toBe('ipca');
    expect(form.taxa).toBe('11,24');
    expect(profilePatch(withXml, form)).toEqual({ indexador: 'ipca', taxa: 11.24 });
  });

  it('a pessoa corrige o que o XML trouxe errado', () => {
    const form = { ...toFormValues(withXml), taxa: '1,24' };
    expect(profilePatch(withXml, form)).toEqual({ indexador: 'ipca', taxa: 1.24 });
  });

  it('a nota diz de onde veio e, se a pessoa mudou, o que o XML traz', () => {
    const taxa = fieldOf(withXml, 'taxa');
    expect(suggestionNote(withXml, taxa, '11,24')).toBe(
      'Veio do XML do administrador de 29/05/2026.'
    );
    expect(suggestionNote(withXml, taxa, '1,24')).toBe(
      'XML do administrador de 29/05/2026 traz 11,24%.'
    );
    expect(suggestionNote(withXml, fieldOf(withXml, 'classe'), '')).toBeNull();
    // Já salvo igual ao sugerido: nada a dizer.
    const saved = build({ taxa: 11.24 }, { taxa: XML(11.24) });
    expect(suggestionNote(saved, fieldOf(saved, 'taxa'), '11,24')).toBeNull();
    // Salvo diferente do sugerido: a divergência aparece.
    const diverges = build({ taxa: 9 }, { taxa: XML(11.24) });
    expect(suggestionNote(diverges, fieldOf(diverges, 'taxa'), '9')).toContain('traz 11,24%');
  });
});

describe('campos que dependem de outro', () => {
  const percent = fieldOf(profile, 'percentual_indice');

  it('o % do indexador não se aplica a um prefixado, e se aplica sem indexador', () => {
    expect(appliesTo(percent, { indexador: 'pre' })).toBe(false);
    expect(appliesTo(percent, { indexador: 'cdi' })).toBe(true);
    expect(appliesTo(percent, {})).toBe(true);
  });

  it('trocar para prefixado limpa o % do indexador que estava salvo', () => {
    const p = build({ indexador: 'cdi', percentual_indice: 110, taxa: 1 });
    const form = { ...toFormValues(p), indexador: 'pre' };
    expect(profilePatch(p, form)).toEqual({ indexador: 'pre', percentual_indice: null });
  });
});

describe('como a remuneração se lê', () => {
  const label = (id: string) => INDEXERS.find((option) => option.id === id)?.nome ?? id;

  it('mostra se o número é spread ou taxa cheia', () => {
    expect(remunerationText({ indexador: 'ipca', taxa: 7.25 }, label)).toBe('IPCA + 7,25% a.a.');
    expect(remunerationText({ indexador: 'cdi', percentual_indice: 110 }, label)).toBe(
      '110% do CDI'
    );
    expect(remunerationText({ indexador: 'cdi', percentual_indice: 100, taxa: 1.2 }, label)).toBe(
      'CDI + 1,20% a.a.'
    );
    expect(remunerationText({ indexador: 'cdi', percentual_indice: 110, taxa: 0.5 }, label)).toBe(
      '110% do CDI + 0,50% a.a.'
    );
    expect(remunerationText({ indexador: 'cdi', taxa: -0.5 }, label)).toBe('CDI − 0,50% a.a.');
    expect(remunerationText({ indexador: 'pre', taxa: 13.5 }, label)).toBe('Prefixado 13,50% a.a.');
    expect(remunerationText({ indexador: 'pre' }, label)).toBeNull();
    expect(remunerationText({ taxa: 7 }, label)).toBeNull();
  });
});
