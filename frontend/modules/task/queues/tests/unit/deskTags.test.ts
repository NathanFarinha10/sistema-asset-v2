import { describe, expect, it } from 'vitest';

import { newTaskSchema } from '../../schemas/queue.schemas';
import { deskName, toggleDesk } from '../../utils/deskTags';

describe('etiquetas de mesa', () => {
  it('liga a mesa que estava desligada, no fim da lista', () => {
    expect(toggleDesk([], 'credito')).toEqual(['credito']);
    expect(toggleDesk(['credito'], 'real-estate')).toEqual(['credito', 'real-estate']);
  });

  it('desliga a que estava ligada, sem mexer nas outras', () => {
    expect(toggleDesk(['credito', 'real-estate'], 'credito')).toEqual(['real-estate']);
    expect(toggleDesk(['credito'], 'credito')).toEqual([]);
  });

  it('não muda a lista de quem chamou', () => {
    const current = ['credito'];
    toggleDesk(current, 'real-estate');
    expect(current).toEqual(['credito']);
  });

  it('o nome vem do catálogo; a mesa que saiu dele aparece pelo slug', () => {
    const catalog = [{ slug: 'credito', nome: 'Crédito' }];
    expect(deskName(catalog, 'credito')).toBe('Crédito');
    expect(deskName(catalog, 'encerrada')).toBe('encerrada');
  });
});

describe('formulário da nova tarefa', () => {
  const base = {
    titulo: 'Conferir a servicer',
    descricao: '',
    destino: 'area' as const,
    area: 'monitoramento',
    mesas: ['credito'],
    prioridade: 'media' as const,
    prazo: '',
    repete: false,
    fim: '',
  };

  it('aceita as mesas como etiqueta, junto da área', () => {
    expect(newTaskSchema.safeParse(base).success).toBe(true);
  });

  it('a mesa não substitui a área: ir para a fila sem área continua sendo erro', () => {
    const result = newTaskSchema.safeParse({ ...base, area: '' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Escolha a área');
  });

  it('a tarefa pode não ter mesa nenhuma', () => {
    expect(newTaskSchema.safeParse({ ...base, mesas: [] }).success).toBe(true);
  });
});
