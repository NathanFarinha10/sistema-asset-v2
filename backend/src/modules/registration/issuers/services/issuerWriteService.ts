import { isValidCnpj } from '@shared/domain/cnpj';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/issuerWriteRepository';
import { applyIssuerEdit, EMPTY_ISSUER, type IssuerPatch } from '../utils/issuerEdit';

/**
 * A escrita de Cadastro › Emissores e grupos (ADR 0005, adendo de 10/11/2026): novo emissor,
 * edição (nome, grupo, setor, rating público) e os grupos econômicos. Tudo vale na hora, com
 * autor e histórico.
 */

const notFound = () => new AppError('Emissor não encontrado.', 404, { code: 'ISSUER_NOT_FOUND' });
const groupNotFound = () =>
  new AppError('Grupo econômico não encontrado.', 404, { code: 'GRUPO_NAO_ENCONTRADO' });

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function versionAt<T extends { validFrom: Date; validTo: Date | null }>(known: T[], at: Date) {
  return known.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

/** O grupo e o setor que a edição aponta existem e estão vigentes? */
async function checkReferences(patch: IssuerPatch, now: Date) {
  if (patch.groupId) {
    if (!versionAt(await repository.knownGroupVersions(patch.groupId), now)) throw groupNotFound();
  }
  if (patch.sectorNodeId && !(await repository.sectorExists(patch.sectorNodeId))) {
    throw new AppError('Setor não encontrado nas Classificações.', 400, {
      code: 'SETOR_INVALIDO',
    });
  }
  if (patch.ratingDate && day(patch.ratingDate).getTime() > now.getTime()) {
    throw new AppError('A data do rating não pode ser futura.', 400, { code: 'DATA_FUTURA' });
  }
}

export const issuerWriteService = {
  /** As listas da tela: grupos e setores vigentes. */
  async options() {
    const [groups, sectors] = await Promise.all([repository.groups(), repository.sectors()]);
    return { groups, sectors };
  },

  async create(cnpj: string, patch: IssuerPatch, by: string | null, now = new Date()) {
    if (!isValidCnpj(cnpj)) {
      throw new AppError('CNPJ inválido: confira os dígitos.', 400, { code: 'CNPJ_INVALIDO' });
    }
    const existingId = await repository.issuerIdByCnpj(cnpj);
    const known = existingId ? await repository.knownVersions(existingId) : [];
    if (versionAt(known, now)) {
      throw new AppError('Já existe um emissor com este CNPJ.', 409, {
        code: 'EMISSOR_JA_EXISTE',
      });
    }
    await checkReferences(patch, now);
    const edit = applyIssuerEdit(EMPTY_ISSUER, {}, patch, { author: by, at: now });
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (existingId) {
      // O CNPJ já foi emissor e foi encerrado: volta a valer, com o histórico que tinha.
      await repository.recordVersion({
        issuerId: existingId,
        known,
        fields: edit.fields,
        fieldSources: edit.fieldSources,
        validFrom: now,
        validTo: null,
        named: false,
        by,
        now,
      });
      return existingId;
    }
    return repository.createIssuer({
      cnpj,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      by,
      now,
    });
  },

  /** Edita a partir de uma data (padrão: agora), até o fim da versão que valia naquela data. */
  async update(
    id: string,
    patch: IssuerPatch,
    effectiveFrom: string | null,
    by: string | null,
    now = new Date(),
  ) {
    const known = await repository.knownVersions(id);
    if (known.length === 0) throw notFound();
    const from = effectiveFrom ? day(effectiveFrom) : now;
    if (from.getTime() > now.getTime()) {
      throw new AppError('A mudança não pode valer a partir do futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    const base = versionAt(known, from);
    if (!base) {
      throw new AppError('O emissor não estava vigente nessa data.', 409, {
        code: 'CADASTRO_FORA_DE_VIGENCIA',
      });
    }
    await checkReferences(patch, now);
    const edit = applyIssuerEdit(base.data, base.data.fieldSources, patch, { author: by, at: now });
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (edit.changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    await repository.recordVersion({
      issuerId: id,
      known,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      validFrom: from,
      validTo: base.validTo,
      named: edit.named,
      by,
      now,
    });
    return { changed: edit.changed };
  },

  /** Encerra um emissor criado à mão para o qual nenhum papel aponta. */
  async end(id: string, by: string | null, now = new Date()) {
    const usage = await repository.issuerUsage(id);
    if (!usage || !versionAt(await repository.knownVersions(id), now)) throw notFound();
    if (!usage.manual) {
      throw new AppError('Só o emissor criado à mão se encerra; o que veio da carga fica.', 409, {
        code: 'NAO_E_MANUAL',
      });
    }
    if (usage.instruments > 0) {
      throw new AppError(
        `Há ${usage.instruments} papel(éis) apontando para este emissor: troque o emissor deles antes.`,
        409,
        { code: 'EMISSOR_EM_USO' },
      );
    }
    await repository.endIssuer(id, by, now);
  },

  async history(id: string) {
    const [h, usage] = await Promise.all([repository.history(id), repository.issuerUsage(id)]);
    if (h.versions.length === 0 || !usage) throw notFound();
    return { ...h, manual: usage.manual };
  },

  /* ------------------------------------ grupos ------------------------------------ */

  async createGroup(name: string, notes: string | null, by: string | null, now = new Date()) {
    if (await repository.groupByName(name)) {
      throw new AppError('Já existe um grupo econômico com este nome.', 409, {
        code: 'GRUPO_JA_EXISTE',
      });
    }
    return repository.createGroup({ name, notes, by, now });
  },

  async updateGroup(
    id: string,
    patch: { name?: string; notes?: string | null },
    by: string | null,
    now = new Date(),
  ) {
    const known = await repository.knownGroupVersions(id);
    const current = versionAt(known, now);
    if (!current) throw groupNotFound();
    const name = patch.name ?? current.data.name;
    const notes = patch.notes === undefined ? current.data.notes : patch.notes;
    if (name === current.data.name && notes === current.data.notes) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    const other = name === current.data.name ? null : await repository.groupByName(name);
    if (other && other !== id) {
      throw new AppError('Já existe um grupo econômico com este nome.', 409, {
        code: 'GRUPO_JA_EXISTE',
      });
    }
    await repository.recordGroupVersion({
      groupId: id,
      known,
      name,
      notes,
      validTo: current.validTo,
      by,
      now,
    });
  },

  /** Encerra o grupo que ficou vazio: com emissores dentro, mova-os antes. */
  async endGroup(id: string, by: string | null, now = new Date()) {
    if (!versionAt(await repository.knownGroupVersions(id), now)) throw groupNotFound();
    const members = await repository.groupMemberCount(id);
    if (members > 0) {
      throw new AppError(
        `O grupo ainda tem ${members} emissor(es): mova-os para outro grupo ou tire-os antes.`,
        409,
        { code: 'GRUPO_COM_EMISSORES' },
      );
    }
    await repository.endGroup(id, by, now);
  },
};
