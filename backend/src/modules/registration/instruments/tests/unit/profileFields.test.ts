import { describe, expect, it } from 'vitest';

import {
  applyProfilePatch,
  checkProfilePatch,
  hasProfile,
  PROFILE_CATEGORIES,
  profileGroups,
} from '../../utils/profileFields';

const keysOf = (category: string) =>
  profileGroups(category).flatMap((group) => group.fields.map((field) => field.key));

describe('catálogo da ficha por tipo', () => {
  it('começa pela família de crédito', () => {
    expect(PROFILE_CATEGORIES.sort()).toEqual(
      ['ccb', 'cci', 'cra', 'cri', 'debenture', 'imovel', 'nota_comercial', 'participacao'].sort(),
    );
    expect(hasProfile('acao')).toBe(false);
    expect(profileGroups('acao')).toEqual([]);
  });

  it('o CRI tem a base de crédito e os campos de securitização', () => {
    const keys = keysOf('cri');
    expect(keys).toEqual(
      expect.arrayContaining([
        'securitizadora',
        'regime_fiduciario',
        'classe',
        'lastro',
        'indexador',
        'taxa',
        'agente_fiduciario',
        'alienacao_fiduciaria',
        'rating_nota',
      ]),
    );
    expect(profileGroups('cri').map((g) => g.label)).toEqual([
      'Emissão',
      'Remuneração',
      'Partes',
      'Garantias',
      'Rating',
    ]);
  });

  it('cada tipo tem os seus: a debênture não tem securitizadora; a CCI tem matrícula', () => {
    expect(keysOf('debenture')).toContain('especie');
    expect(keysOf('debenture')).not.toContain('securitizadora');
    expect(keysOf('cci')).toContain('imovel_matricula');
  });

  it('o imóvel tem ficha própria, sem a base de crédito (pacote real-estate-assets)', () => {
    expect(profileGroups('imovel').map((g) => g.label)).toEqual([
      'Identificação',
      'Localização',
      'Registro e documentação',
      'Vagas e escaninhos',
    ]);
    expect(keysOf('imovel')).toEqual(
      expect.arrayContaining(['empreendimento', 'torre', 'unidade', 'cartorio', 'matricula_data']),
    );
    expect(keysOf('imovel')).not.toContain('indexador');
    expect(hasProfile('imovel')).toBe(true);
    const ok = checkProfilePatch('imovel', { cartorio: ' 1ª Circunscrição ', indisponivel: true });
    expect(ok).toEqual({ ok: true, values: { cartorio: '1ª Circunscrição', indisponivel: true } });
  });

  it('a participação societária tem ficha própria e só cadastral (pacote real-estate-equity)', () => {
    expect(profileGroups('participacao').map((g) => g.label)).toEqual([
      'Identificação',
      'Localização',
      'Participação informada pela fonte',
    ]);
    expect(keysOf('participacao')).toEqual(
      expect.arrayContaining([
        'natureza',
        'spe_nome',
        'spe_cnpj',
        'participacao_efetiva_informada',
      ]),
    );
    // VGV, custo, fluxo e valor são do motor e da carteira, nunca campo digitado.
    expect(keysOf('participacao')).not.toEqual(expect.arrayContaining(['vgv']));
    const ok = checkProfilePatch('participacao', {
      natureza: 'empreendimento',
      spe_cnpj: '12.345.678/0001-95',
      participacao_efetiva_informada: 87.04,
    });
    expect(ok).toEqual({
      ok: true,
      values: {
        natureza: 'empreendimento',
        spe_cnpj: '12345678000195',
        participacao_efetiva_informada: 87.04,
      },
    });
    expect(checkProfilePatch('participacao', { natureza: 'fundo' })).toMatchObject({ ok: false });
  });

  it('nenhuma chave se repete dentro de um tipo', () => {
    for (const category of PROFILE_CATEGORIES) {
      const keys = keysOf(category);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe('conferência de uma mudança na ficha', () => {
  it('normaliza e aceita os tipos de campo', () => {
    const check = checkProfilePatch('cri', {
      securitizadora: '  True Securitizadora ',
      securitizadora_cnpj: '12.345.678/0001-95',
      data_emissao: '2022-07-15',
      quantidade_emitida: '1500',
      taxa: 7.5,
      indexador: 'ipca',
      regime_fiduciario: true,
      serie: '',
    });
    expect(check).toEqual({
      ok: true,
      values: {
        securitizadora: 'True Securitizadora',
        securitizadora_cnpj: '12345678000195',
        data_emissao: '2022-07-15',
        quantidade_emitida: 1500,
        taxa: 7.5,
        indexador: 'ipca',
        regime_fiduciario: true,
        serie: null,
      },
    });
  });

  it('recusa campo fora do catálogo, valor fora da lista e CNPJ inválido', () => {
    expect(checkProfilePatch('debenture', { securitizadora: 'X' })).toMatchObject({ ok: false });
    expect(checkProfilePatch('cri', { indexador: 'dolar' })).toMatchObject({
      ok: false,
      field: 'Indexador',
    });
    expect(checkProfilePatch('cri', { devedor_cnpj: '11111111111111' })).toMatchObject({
      ok: false,
    });
    expect(checkProfilePatch('cri', { quantidade_emitida: -1 })).toMatchObject({ ok: false });
  });
});

describe('aplicar a mudança', () => {
  const by = { fonte: 'manual', autor: 'u1', em: '2026-11-16' };
  const old = { fonte: 'manual', autor: 'u0', em: '2026-11-01' };

  it('só o campo alterado muda de fonte; null remove; igual não conta', () => {
    const result = applyProfilePatch(
      { serie: '1', taxa: 7 },
      { serie: old, taxa: old },
      { serie: null, taxa: 7, securitizadora: 'True' },
      by,
    );
    expect(result.fields).toEqual({ taxa: 7, securitizadora: 'True' });
    expect(result.fieldSources).toEqual({ serie: by, taxa: old, securitizadora: by });
    expect(result.changed).toEqual(['serie', 'securitizadora']);
  });
});
