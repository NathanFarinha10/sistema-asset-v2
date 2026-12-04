import { describe, expect, it } from 'vitest';

import { INSTRUMENT_CATEGORIES } from '../../types/instrument.types';
import {
  applyProfilePatch,
  checkProfileConsistency,
  checkProfilePatch,
  hasProfile,
  PROFILE_CATEGORIES,
  profileGroups,
  RATING_SCALE,
} from '../../utils/profileFields';

const keysOf = (category: string) =>
  profileGroups(category).flatMap((group) => group.fields.map((field) => field.key));

describe('catálogo da ficha por tipo', () => {
  it('toda categoria de instrumento tem ficha', () => {
    expect([...PROFILE_CATEGORIES].sort()).toEqual([...INSTRUMENT_CATEGORIES].sort());
    expect(hasProfile('acao')).toBe(true);
    expect(hasProfile('categoria_inventada')).toBe(false);
    expect(profileGroups('categoria_inventada')).toEqual([]);
  });

  it('cada tipo de ativo tem os seus campos próprios', () => {
    expect(keysOf('acao')).toEqual(
      expect.arrayContaining(['especie', 'segmento_listagem', 'setor', 'moeda']),
    );
    expect(keysOf('acao')).not.toContain('indexador');
    expect(keysOf('titulo_bancario')).toEqual(
      expect.arrayContaining(['tipo_titulo', 'liquidez_diaria', 'cobertura_fgc', 'indexador']),
    );
    expect(keysOf('titulo_publico')).toEqual(
      expect.arrayContaining(['tipo_titulo', 'cupom', 'periodicidade_cupom']),
    );
    expect(keysOf('cota_fii')).toEqual(expect.arrayContaining(['segmento', 'cnpj_fundo']));
    expect(keysOf('cota_fidc')).toEqual(expect.arrayContaining(['classe', 'indexador']));
    expect(keysOf('cota_fundo')).toEqual(
      expect.arrayContaining(['classificacao', 'cotizacao_resgate_dias', 'taxa_administracao']),
    );
    expect(keysOf('opcao')).toEqual(expect.arrayContaining(['tipo_opcao', 'preco_exercicio']));
    expect(keysOf('derivativo')).toEqual(
      expect.arrayContaining(['tipo_derivativo', 'valor_nocional']),
    );
    expect(keysOf('caixa')).toEqual(expect.arrayContaining(['tipo_caixa', 'instituicao']));
    // O crédito sem tipo próprio usa a base de crédito.
    expect(keysOf('credito_outro')).toEqual(expect.arrayContaining(['indexador', 'devedor']));
  });

  it('toda categoria tem o essencial marcado, e as de ficha longa não mostram tudo', () => {
    for (const category of PROFILE_CATEGORIES) {
      const fields = profileGroups(category).flatMap((group) => group.fields);
      const essential = fields.filter((field) => field.essential);
      expect(essential.length, category).toBeGreaterThanOrEqual(4);
      if (fields.length > 10) expect(essential.length, category).toBeLessThan(fields.length);
    }
  });

  it('o essencial muda com o tipo: o crédito tem vencimento e taxa; a ação não', () => {
    const essentialOf = (category: string) =>
      profileGroups(category)
        .flatMap((group) => group.fields)
        .filter((field) => field.essential)
        .map((field) => field.key);
    expect(essentialOf('cri')).toEqual(
      expect.arrayContaining(['data_vencimento', 'indexador', 'taxa', 'securitizadora']),
    );
    expect(essentialOf('debenture')).toEqual(expect.arrayContaining(['especie', 'incentivada']));
    expect(essentialOf('debenture')).not.toContain('securitizadora');
    expect(essentialOf('acao')).toEqual(expect.arrayContaining(['especie', 'setor']));
    expect(essentialOf('acao')).not.toContain('data_vencimento');
    expect(essentialOf('imovel')).toEqual(expect.arrayContaining(['empreendimento', 'unidade']));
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

describe('o que alimenta cálculo tem formato padrão', () => {
  const allFields = () =>
    PROFILE_CATEGORIES.flatMap((category) =>
      profileGroups(category)
        .flatMap((group) => group.fields)
        .map((field) => ({ category, field })),
    );

  it('taxa, prazo e percentual nunca são texto livre', () => {
    const numeric = /taxa|prazo|dias|percentual|cupom|spread|razao|participacao_efetiva/;
    for (const { category, field } of allFields()) {
      if (numeric.test(field.key)) {
        expect(field.type, `${category}.${field.key}`).not.toMatch(/^(text|longtext)$/);
      }
    }
  });

  it('rating e indexador são listas fechadas; a nota segue a escala nacional', () => {
    const rating = profileGroups('cri')
      .flatMap((group) => group.fields)
      .find((field) => field.key === 'rating_nota');
    expect(rating?.type).toBe('enum');
    expect(rating?.options?.map((option) => option.id)).toEqual([...RATING_SCALE]);
    expect(RATING_SCALE[0]).toBe('AAA');
    expect(checkProfilePatch('cri', { rating_nota: 'brAA-' })).toMatchObject({ ok: false });
    expect(checkProfilePatch('cri', { rating_nota: 'AA-' })).toMatchObject({ ok: true });
  });

  it('os prazos do fundo são dias, com a contagem à parte', () => {
    expect(checkProfilePatch('cota_fundo', { cotizacao_resgate_dias: 'D+30' })).toMatchObject({
      ok: false,
    });
    expect(
      checkProfilePatch('cota_fundo', {
        cotizacao_resgate_dias: 30,
        liquidacao_resgate_dias: '32',
        contagem_prazos: 'uteis',
        taxa_performance: 20,
        benchmark_performance: 'cdi',
      }),
    ).toEqual({
      ok: true,
      values: {
        cotizacao_resgate_dias: 30,
        liquidacao_resgate_dias: 32,
        contagem_prazos: 'uteis',
        taxa_performance: 20,
        benchmark_performance: 'cdi',
      },
    });
  });

  it('o número tem faixa: spread pode ser negativo, % do indexador não, percentual passa de 100', () => {
    expect(checkProfilePatch('cri', { taxa: -0.5 })).toMatchObject({ ok: true });
    expect(checkProfilePatch('cri', { taxa: -150 })).toMatchObject({
      ok: false,
      field: 'Taxa (% a.a.)',
    });
    expect(checkProfilePatch('cri', { percentual_indice: 110 })).toMatchObject({ ok: true });
    expect(checkProfilePatch('cri', { percentual_indice: 0 })).toMatchObject({ ok: false });
    expect(checkProfilePatch('cri', { percentual_indice: 5000 })).toMatchObject({ ok: false });
    expect(
      checkProfilePatch('participacao', { participacao_efetiva_informada: 120 }),
    ).toMatchObject({
      ok: false,
    });
    expect(checkProfilePatch('cri', { emissao_numero: 0 })).toMatchObject({ ok: false });
    expect(checkProfilePatch('cri', { emissao_numero: 4 })).toMatchObject({ ok: true });
  });

  it('toda condição de aplicação aponta um campo do mesmo tipo de ativo', () => {
    for (const category of PROFILE_CATEGORIES) {
      const keys = new Set(
        profileGroups(category).flatMap((group) => group.fields.map((field) => field.key)),
      );
      for (const { field } of allFields().filter((entry) => entry.category === category)) {
        for (const rule of field.appliesWhen ?? []) {
          expect(keys.has(rule.field), `${category}.${field.key} → ${rule.field}`).toBe(true);
        }
      }
    }
  });
});

describe('a ficha inteira tem de fazer sentido', () => {
  it('o % do indexador não existe num papel prefixado', () => {
    const bad = checkProfileConsistency('cri', { indexador: 'pre', percentual_indice: 110 });
    expect(bad).toEqual({
      ok: false,
      field: '% do indexador',
      message: 'não se aplica quando Indexador é Prefixado',
    });
    expect(checkProfileConsistency('cri', { indexador: 'cdi', percentual_indice: 110 })).toEqual({
      ok: true,
    });
    // Sem indexador informado, o campo ainda pode ser preenchido.
    expect(checkProfileConsistency('cri', { percentual_indice: 110 })).toEqual({ ok: true });
  });

  it('a ponta do swap só existe num swap, e a ponta prefixada não tem % do indexador', () => {
    expect(
      checkProfileConsistency('derivativo', { tipo_derivativo: 'termo', ponta_ativa_taxa: 13.5 }),
    ).toMatchObject({ ok: false, field: 'Ponta ativa: taxa (% a.a.)' });
    expect(checkProfileConsistency('derivativo', { ponta_ativa_taxa: 13.5 })).toMatchObject({
      ok: false,
    });
    expect(
      checkProfileConsistency('derivativo', {
        tipo_derivativo: 'swap',
        ponta_ativa_indexador: 'cdi',
        ponta_ativa_percentual: 100,
        ponta_ativa_taxa: 1.2,
        ponta_passiva_indexador: 'pre',
        ponta_passiva_taxa: 13.5,
      }),
    ).toEqual({ ok: true });
    expect(
      checkProfileConsistency('derivativo', {
        tipo_derivativo: 'swap',
        ponta_passiva_indexador: 'pre',
        ponta_passiva_percentual: 100,
      }),
    ).toMatchObject({ ok: false, field: 'Ponta passiva: % do indexador' });
  });

  it('a emissão não vem depois do vencimento', () => {
    expect(
      checkProfileConsistency('cri', { data_emissao: '2030-01-01', data_vencimento: '2029-01-01' }),
    ).toEqual({
      ok: false,
      field: 'Data de emissão',
      message: 'não pode ser depois de Data de vencimento',
    });
    expect(
      checkProfileConsistency('cri', { data_emissao: '2024-01-01', data_vencimento: '2029-01-01' }),
    ).toEqual({ ok: true });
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
