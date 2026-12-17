import { describe, expect, it } from 'vitest';

import {
  createDocumentSchema,
  createSeriesSchema,
  optionalSubjectQuerySchema,
  overviewQuerySchema,
  subjectQuerySchema,
} from '../../schemas/agendaSchemas';
import { subjectCount, subjectOf, subjectOfSeries } from '../../utils/subject';
import { DOCUMENT_TYPES_BY_SUBJECT, documentTypeLabel } from '../../utils/subjectDocuments';

const FUND = '2e455aa8-94b2-4356-a292-f864dd140a13';
const MANAGER = '8a8c68e4-6ad4-4d06-aedc-75ccbea0515f';
const ASSET = 'ec7b5242-67a1-4026-b945-743f6bcc65b0';

describe('o sujeito da agenda', () => {
  it('lê o sujeito dos três identificadores, e nada quando nenhum veio', () => {
    expect(subjectOf({ fundo_id: FUND })).toEqual({ kind: 'fundo', id: FUND });
    expect(subjectOf({ gestora_id: MANAGER })).toEqual({ kind: 'gestora', id: MANAGER });
    expect(subjectOf({ ativo_id: ASSET })).toEqual({ kind: 'ativo', id: ASSET });
    expect(subjectOf({})).toBeNull();
    expect(subjectCount({ fundo_id: FUND, ativo_id: ASSET })).toBe(2);
    expect(subjectCount({ fundo_id: null, gestora_id: undefined })).toBe(0);
  });

  it('o sujeito de uma obrigação vem da coluna preenchida', () => {
    const none = { fundId: null, managerUnitId: null, instrumentId: null };
    expect(subjectOfSeries({ ...none, fundId: FUND })).toEqual({ kind: 'fundo', id: FUND });
    expect(subjectOfSeries({ ...none, managerUnitId: MANAGER })).toEqual({
      kind: 'gestora',
      id: MANAGER,
    });
    expect(subjectOfSeries({ ...none, instrumentId: ASSET })).toEqual({ kind: 'ativo', id: ASSET });
  });
});

describe('a borda recusa mais de um sujeito, ou nenhum quando é obrigatório', () => {
  it('histórico: exatamente um', () => {
    expect(subjectQuerySchema.safeParse({ gestora_id: MANAGER }).success).toBe(true);
    expect(subjectQuerySchema.safeParse({}).success).toBe(false);
    expect(subjectQuerySchema.safeParse({ fundo_id: FUND, ativo_id: ASSET }).success).toBe(false);
  });

  it('eventos e visão geral: no máximo um', () => {
    expect(optionalSubjectQuerySchema.safeParse({}).success).toBe(true);
    expect(optionalSubjectQuerySchema.safeParse({ ativo_id: ASSET }).success).toBe(true);
    expect(
      optionalSubjectQuerySchema.safeParse({ gestora_id: MANAGER, ativo_id: ASSET }).success,
    ).toBe(false);
    const range = { de: '2026-12-01', ate: '2026-12-31' };
    expect(overviewQuerySchema.safeParse(range).success).toBe(true);
    expect(overviewQuerySchema.safeParse({ ...range, gestora_id: MANAGER }).success).toBe(true);
    expect(
      overviewQuerySchema.safeParse({ ...range, fundo_id: FUND, gestora_id: MANAGER }).success,
    ).toBe(false);
  });

  const series = {
    titulo: 'Renovação do seguro',
    categoria: 'contratual',
    area: 'backoffice',
    regra: {
      unidade: null,
      intervalo: 1,
      ancora: 'mesmo_dia',
      deslocamento: 0,
      ajuste: 'anterior',
    },
    inicio: '2026-12-30',
  };

  it('novo evento: um sujeito, e subclasse só com o fundo', () => {
    expect(createSeriesSchema.safeParse({ ...series, gestora_id: MANAGER }).success).toBe(true);
    expect(createSeriesSchema.safeParse({ ...series, ativo_id: ASSET }).success).toBe(true);
    expect(createSeriesSchema.safeParse(series).success).toBe(false);
    expect(
      createSeriesSchema.safeParse({ ...series, fundo_id: FUND, gestora_id: MANAGER }).success,
    ).toBe(false);
    expect(
      createSeriesSchema.safeParse({ ...series, gestora_id: MANAGER, classe_id: FUND }).success,
    ).toBe(false);
    expect(
      createSeriesSchema.safeParse({ ...series, fundo_id: FUND, classe_id: ASSET }).success,
    ).toBe(true);
  });

  const document = { titulo: 'Apólice', data_ref: '2026-12-01' };

  it('novo documento: o tipo tem de ser da lista do sujeito', () => {
    const accepts = (body: Record<string, unknown>) =>
      createDocumentSchema.safeParse({ ...document, ...body }).success;
    expect(accepts({ gestora_id: MANAGER, tipo: 'seguro' })).toBe(true);
    expect(accepts({ gestora_id: MANAGER, tipo: 'laudo_avaliacao' })).toBe(false);
    expect(accepts({ ativo_id: ASSET, tipo: 'laudo_avaliacao' })).toBe(true);
    expect(accepts({ ativo_id: ASSET, tipo: 'contrato_social' })).toBe(false);
    expect(accepts({ fundo_id: FUND, tipo: 'regulamento' })).toBe(true);
    expect(accepts({ tipo: 'seguro' })).toBe(false);
  });
});

describe('os tipos de documento por sujeito', () => {
  it('cada sujeito tem a sua lista, e o nome sai no vocabulário dele', () => {
    expect(DOCUMENT_TYPES_BY_SUBJECT.gestora).toContain('contrato_social');
    expect(DOCUMENT_TYPES_BY_SUBJECT.ativo).toContain('termo_securitizacao');
    expect(DOCUMENT_TYPES_BY_SUBJECT.fundo).toContain('regulamento');
    expect(documentTypeLabel('gestora', 'contrato_social')).toBe('Contrato social');
    expect(documentTypeLabel('ativo', 'laudo_avaliacao')).toBe('Laudo de avaliação');
    expect(documentTypeLabel('fundo', 'regulamento')).toBe('Regulamento');
    expect(documentTypeLabel('gestora', 'tipo_que_nao_existe')).toBe('tipo_que_nao_existe');
  });
});
