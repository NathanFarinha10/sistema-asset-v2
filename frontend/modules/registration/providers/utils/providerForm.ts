import type { ContractForm, ProviderForm, ProviderRecord } from '../schemas/provider.schemas';

import { formatZip } from './providerLabels';

/** A ficha como o formulário a mostra: campo vazio é texto vazio. */
export function formFromRecord(record: ProviderRecord): ProviderForm {
  return {
    nome: record.nome ?? '',
    razao_social: record.razao_social ?? '',
    codigo_cvm: record.codigo_cvm ?? '',
    codigo_anbima: record.codigo_anbima ?? '',
    situacao: record.situacao,
    site: record.site ?? '',
    email: record.email ?? '',
    telefone: record.telefone ?? '',
    endereco: record.endereco ?? '',
    cidade: record.cidade ?? '',
    uf: record.uf ?? '',
    cep: formatZip(record.cep) ?? '',
    observacoes: record.observacoes ?? '',
  };
}

export type ProviderPayload = Partial<Record<keyof ProviderForm, string | null>>;

const digits = (value: string) => value.replace(/\D/g, '');

/**
 * Só o que mudou, para a API: campo igual ao que já está não vai; campo esvaziado vai como `null`
 * (limpa), porque ausente não muda. O CEP compara pelos dígitos.
 */
export function buildPatch(record: ProviderRecord, form: ProviderForm): ProviderPayload {
  const before = formFromRecord(record);
  const patch: ProviderPayload = {};
  for (const key of Object.keys(before) as (keyof ProviderForm)[]) {
    const same =
      key === 'cep' ? digits(form[key]) === digits(before[key]) : form[key] === before[key];
    if (same) continue;
    const value = key === 'cep' ? digits(form[key]) : form[key];
    patch[key] = value === '' ? null : value;
  }
  // A situação nunca limpa: não há "sem situação".
  if (patch.situacao === null) delete patch.situacao;
  return patch;
}

/** O contrato como a API o recebe: o campo vazio não vai, e o aviso prévio vai como número. */
export function contractPayload(form: ContractForm): Record<string, string | number> {
  const payload: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(form)) {
    if (value === '') continue;
    payload[key] = key === 'aviso_previo_dias' ? Number(value) : value;
  }
  // O texto da função só vale quando a função é "outro".
  if (form.funcao !== 'outro') delete payload.outra_funcao;
  return payload;
}

/** A URL do site para o link: sem o esquema, o navegador trataria como caminho. */
export function websiteHref(site: string): string {
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}
