import { describe, expect, it } from 'vitest';

import { boardQuery, parseBoardState, withBoardState } from '../../utils/boletaBoardView';

describe('estado do quadro de boletas na URL', () => {
  it('sem nada na URL, tudo no padrão', () => {
    expect(parseBoardState(new URLSearchParams())).toEqual({
      from: '',
      to: '',
      fundId: '',
      link: 'todas',
    });
  });

  it('lê período, fundo e vínculo; ignora data e vínculo inválidos', () => {
    const ok = parseBoardState(
      new URLSearchParams('de=2026-12-01&ate=2026-12-12&fundo=f1&vinculo=sem_operacao')
    );
    expect(ok).toEqual({
      from: '2026-12-01',
      to: '2026-12-12',
      fundId: 'f1',
      link: 'sem_operacao',
    });
    const bad = parseBoardState(new URLSearchParams('de=ontem&vinculo=qualquer'));
    expect(bad.from).toBe('');
    expect(bad.link).toBe('todas');
  });

  it('a consulta da API leva só o que foi escolhido', () => {
    expect(boardQuery({ from: '', to: '', fundId: '', link: 'todas' })).toBe('');
    expect(boardQuery({ from: '2026-12-01', to: '', fundId: 'f1', link: 'ligada' })).toBe(
      'de=2026-12-01&fundo_id=f1&vinculo=ligada'
    );
  });

  it('voltar ao padrão tira o parâmetro da URL e guarda os outros', () => {
    const params = new URLSearchParams('de=2026-12-01&vinculo=ligada&fundo=f1');
    expect(withBoardState(params, { link: 'todas' }).toString()).toBe('de=2026-12-01&fundo=f1');
    expect(withBoardState(params, { from: '' }).toString()).toBe('vinculo=ligada&fundo=f1');
    expect(withBoardState(params, { fundId: 'f2' }).get('fundo')).toBe('f2');
  });
});
