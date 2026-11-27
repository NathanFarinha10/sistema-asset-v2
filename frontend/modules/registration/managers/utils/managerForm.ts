import type { ManagerForm, ManagerRecord } from '../schemas/manager.schemas';
import { formatZip } from './managerLabels';

/** A ficha como o formulário a mostra: campo vazio é texto vazio. */
export function formFromRecord(record: ManagerRecord): ManagerForm {
  return {
    razao_social: record.razao_social ?? '',
    codigo_cvm: record.codigo_cvm ?? '',
    codigo_anbima: record.codigo_anbima ?? '',
    categoria_cvm: record.categoria_cvm ?? '',
    ato_autorizacao: record.ato_autorizacao ?? '',
    data_autorizacao: record.data_autorizacao ?? '',
    inicio_atividades: record.inicio_atividades ?? '',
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

export type ManagerPayload = Partial<Record<keyof ManagerForm, string | null>>;

const digits = (value: string) => value.replace(/\D/g, '');

/**
 * Só o que mudou, para a API: campo igual ao que já está não vai; campo esvaziado vai como `null`
 * (limpa), porque ausente não muda. O CEP compara pelos dígitos.
 */
export function buildPatch(record: ManagerRecord, form: ManagerForm): ManagerPayload {
  const before = formFromRecord(record);
  const patch: ManagerPayload = {};
  for (const key of Object.keys(before) as (keyof ManagerForm)[]) {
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

/** A URL do site para o link: sem o esquema, o navegador trataria como caminho. */
export function websiteHref(site: string): string {
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}
