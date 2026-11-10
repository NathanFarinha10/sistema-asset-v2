import { describe, expect, it } from 'vitest';

import {
  documentFieldsSchema,
  groupOfType,
  isContract,
  needsQueueItem,
  opensOn,
  profileOfType,
  suggestedTemplates,
  topicKey,
  validityStatus,
} from '../../utils/governance';

// Portados de `governanca.test.ts` (9 dos 13; os 4 do regulamento esperam a tela dele) do
// pacote atividades, mais a janela da fila, que é nova.

describe('vigência de contrato', () => {
  it('sem data de fim é prazo indeterminado', () => {
    expect(validityStatus(null, '2026-10-14')).toEqual({ status: 'sem_prazo', days: null });
  });

  it('o dia do vencimento ainda é vigente, e entra na janela', () => {
    expect(validityStatus('2026-10-14', '2026-10-14')).toEqual({ status: 'a_vencer', days: 0 });
  });

  it('vence dentro da janela de 60 dias: a vencer', () => {
    expect(validityStatus('2026-12-13', '2026-10-14').status).toBe('a_vencer');
    expect(validityStatus('2026-12-14', '2026-10-14').status).toBe('vigente');
  });

  it('venceu ontem: vencido, com dias negativos', () => {
    expect(validityStatus('2026-10-13', '2026-10-14')).toEqual({ status: 'vencido', days: -1 });
  });
});

describe('textos e modelos', () => {
  it('tópico casa sem acento, caixa ou pontuação', () => {
    expect(topicKey('Quórum para alteração do regulamento')).toBe(
      topicKey('quorum para alteracao do regulamento.'),
    );
  });

  it('modelos: filtra pelo tipo do fundo e tira o que já está na agenda', () => {
    const fii = suggestedTemplates('FII', [
      { title: 'Auditoria das demonstrações financeiras' },
    ]).map((t) => t.title);
    expect(fii).not.toContain('Auditoria das demonstrações financeiras');
    expect(fii).toContain('Distribuição de rendimentos');
    expect(fii).not.toContain('Renovação do rating');
  });

  it('o perfil sai do tipo ANBIMA', () => {
    expect(profileOfType('1353')).toBe('FII');
    expect(profileOfType('348')).toBe('FIDC');
    expect(profileOfType('431')).toBe('OUTRO');
  });
});

describe('documento do fundo', () => {
  const base = { tipo: 'contrato_custodia', titulo: 'Custódia', data_ref: '2026-01-02' };

  it('o grupo sai do tipo', () => {
    expect(groupOfType('fato_relevante')).toBe('comunicado');
    expect(groupOfType('contrato_gestao')).toBe('gestao');
    expect(isContract('contrato_gestao')).toBe(true);
    expect(isContract('regulamento')).toBe(false);
  });

  it('fim de vigência antes do início é recusado', () => {
    expect(
      documentFieldsSchema.safeParse({
        ...base,
        vigencia_inicio: '2026-05-01',
        vigencia_fim: '2026-04-30',
      }).success,
    ).toBe(false);
  });
});

describe('janela da fila', () => {
  it('o item abre N dias úteis antes do vencimento', () => {
    // 10 dias úteis antes de 13/11/2026 (sexta): 29/10 (02/11 é Finados).
    expect(opensOn('2026-11-13', 10)).toBe('2026-10-29');
    expect(opensOn('2026-11-13', 0)).toBe('2026-11-13');
  });

  it('só a pendente, sem item, que já entrou na janela', () => {
    const o = { dueDate: '2026-11-13', status: 'pendente', queueItemId: null };
    expect(needsQueueItem(o, 10, '2026-10-29')).toBe(true);
    expect(needsQueueItem(o, 10, '2026-10-28')).toBe(false);
    expect(needsQueueItem({ ...o, queueItemId: 'x' }, 10, '2026-11-01')).toBe(false);
    expect(needsQueueItem({ ...o, status: 'cumprida' }, 10, '2026-11-01')).toBe(false);
  });
});
