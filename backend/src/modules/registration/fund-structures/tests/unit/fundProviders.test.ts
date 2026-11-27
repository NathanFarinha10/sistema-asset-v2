import { describe, expect, it } from 'vitest';

import { checkExtraProvider, type ExtraProviderDraft } from '../../utils/fundProviders';

const TODAY = '2026-11-27';
const draft = (over: Partial<ExtraProviderDraft> = {}): ExtraProviderDraft => ({
  role: 'Consultor imobiliário',
  cnpj: '08647754000140',
  name: 'Consultoria Exemplo',
  validFrom: '2026-11-01',
  ...over,
});
const code = (r: ReturnType<typeof checkExtraProvider>) => (r.ok ? 'ok' : r.code);

describe('checkExtraProvider', () => {
  it('aceita o prestador e limpa os espaços do cargo', () => {
    const r = checkExtraProvider(draft({ role: '  Agente   fiduciário ' }), [], TODAY);
    expect(r).toEqual({ ok: true, role: 'Agente fiduciário' });
  });

  it('pede o cargo, e não passa de 80 caracteres', () => {
    expect(code(checkExtraProvider(draft({ role: ' ' }), [], TODAY))).toBe('CARGO_OBRIGATORIO');
    expect(code(checkExtraProvider(draft({ role: 'a'.repeat(81) }), [], TODAY))).toBe(
      'CARGO_LONGO',
    );
  });

  it('recusa os cargos que já têm campo próprio, com ou sem acento e caixa', () => {
    for (const role of ['Gestora', 'ADMINISTRADOR', 'Custódia', 'auditor', 'Escriturador']) {
      expect(code(checkExtraProvider(draft({ role }), [], TODAY))).toBe('CARGO_JA_TEM_CAMPO');
    }
  });

  it('confere os dígitos do CNPJ e pede o nome', () => {
    expect(code(checkExtraProvider(draft({ cnpj: '11111111111111' }), [], TODAY))).toBe(
      'CNPJ_INVALIDO',
    );
    expect(code(checkExtraProvider(draft({ name: ' ' }), [], TODAY))).toBe('NOME_OBRIGATORIO');
  });

  it('não começa no futuro', () => {
    expect(code(checkExtraProvider(draft({ validFrom: '2026-12-01' }), [], TODAY))).toBe(
      'VIGENCIA_FUTURA',
    );
  });

  it('não repete o mesmo cargo com o mesmo CNPJ vigente, mas aceita outro CNPJ no cargo', () => {
    const open = [{ role: 'consultor imobiliario', cnpj: '08647754000140' }];
    expect(code(checkExtraProvider(draft(), open, TODAY))).toBe('PRESTADOR_JA_EXISTE');
    expect(code(checkExtraProvider(draft({ cnpj: '33000167000101' }), open, TODAY))).toBe('ok');
  });
});
