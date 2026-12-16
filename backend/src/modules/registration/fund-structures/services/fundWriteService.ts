import { openApprovalRequest } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { isValidCnpj } from '@shared/domain/cnpj';
import { isFundQuotaIsin, realIsin } from '@shared/domain/identity';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/fundWriteRepository';
import { CLASS_KINDS, type ClassKind } from '../types/fundStructure.types';
import {
  applyClassEdit,
  applyFundEdit,
  checkKindChange,
  checkNewClass,
  emptyFund,
  PROVIDER_FIELDS,
  type ClassPatch,
  type FundPatch,
  type FundSourceGroup,
} from '../utils/fundEdit';
import { emptyClassSheet } from '../utils/fundSheet';

/**
 * A escrita de Cadastro › Fundos e subclasses (ADR 0005, adendo de 10/11/2026, fase C): novo fundo,
 * edição (ficha, prestadores, taxas e prazos), nova subclasse, edição e encerramento de subclasse.
 * Tudo vale na hora, com autor e histórico, menos o tipo de uma subclasse existente, que passa pelo
 * segundo olho (decisão do usuário de 11/11/2026; pacote cadastro-mestre, Armadilha 1).
 */

export const CLASS_KIND_CHANGE = 'tipo_de_classe';

const KIND_LABELS: Record<ClassKind, string> = {
  unica: 'Classe única',
  senior: 'Sênior',
  mezanino: 'Mezanino',
  subordinada: 'Subordinada',
};

const fundNotFound = () => new AppError('Fundo não encontrado.', 404, { code: 'FUND_NOT_FOUND' });
const classNotFound = () =>
  new AppError('Subclasse não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function versionAt<T extends { validFrom: Date; validTo: Date | null }>(known: T[], at: Date) {
  return known.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

/** Os CNPJs dos prestadores conferem? */
function checkProviders(patch: FundPatch) {
  const rating = patch.sheet?.ratingAgency?.cnpj;
  if (rating && !isValidCnpj(rating)) {
    throw new AppError('CNPJ da agência de rating inválido: confira os dígitos.', 400, {
      code: 'CNPJ_INVALIDO',
      details: { campo: 'ratingAgency' },
    });
  }
  for (const key of PROVIDER_FIELDS) {
    const cnpj = patch[key]?.cnpj;
    if (cnpj && !isValidCnpj(cnpj)) {
      throw new AppError('CNPJ de prestador inválido: confira os dígitos.', 400, {
        code: 'CNPJ_INVALIDO',
        details: { campo: key },
      });
    }
  }
}

function effectiveFrom(value: string | null, now: Date) {
  const from = value ? day(value) : now;
  if (from.getTime() > now.getTime()) {
    throw new AppError('A mudança não pode valer a partir do futuro.', 400, {
      code: 'VIGENCIA_FUTURA',
    });
  }
  return from;
}

async function checkedIsin(value: string, ownClassId: string | null) {
  const isin = realIsin(value);
  if (!isin || !isFundQuotaIsin(isin)) {
    throw new AppError(
      'Este não é o ISIN de uma subclasse de fundo: é de preenchimento, ou não é de cota (CTF).',
      400,
      { code: 'ISIN_NAO_IDENTIFICA' },
    );
  }
  const owner = await repository.classIsinOwner(isin);
  if (owner && owner !== ownClassId) {
    throw new AppError('Este ISIN já é de outra subclasse.', 409, { code: 'ISIN_COM_DONO' });
  }
  return owner === ownClassId && ownClassId ? null : isin;
}

export const fundWriteService = {
  async create(
    input: {
      cnpj: string;
      patch: FundPatch & { name: string };
      singleClass: boolean;
      validFrom: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!isValidCnpj(input.cnpj)) {
      throw new AppError('CNPJ inválido: confira os dígitos.', 400, { code: 'CNPJ_INVALIDO' });
    }
    if (await repository.fundIdByCnpj(input.cnpj)) {
      throw new AppError('Já existe um fundo com este CNPJ.', 409, { code: 'FUNDO_JA_EXISTE' });
    }
    checkProviders(input.patch);
    const edit = applyFundEdit(emptyFund(input.patch.name), {}, input.patch, ['name'], {
      author: by,
      at: now,
    });
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    return repository.createFund({
      cnpj: input.cnpj,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      singleClass: input.singleClass,
      validFrom: effectiveFrom(input.validFrom, now),
      by,
      now,
    });
  },

  /**
   * Edita a ficha do fundo a partir de uma data (padrão: agora). `confirm` são os grupos que a
   * pessoa conferiu e manteve, como a gestora achada pelo nome.
   */
  async update(
    id: string,
    patch: FundPatch,
    confirm: FundSourceGroup[],
    validFrom: string | null,
    by: string | null,
    now = new Date(),
  ) {
    const known = await repository.knownFundVersions(id);
    if (known.length === 0) throw fundNotFound();
    const from = effectiveFrom(validFrom, now);
    const base = versionAt(known, from);
    if (!base) {
      throw new AppError('O fundo não estava vigente nessa data.', 409, {
        code: 'CADASTRO_FORA_DE_VIGENCIA',
      });
    }
    checkProviders(patch);
    const edit = applyFundEdit(base.data, base.data.fieldSources, patch, confirm, {
      author: by,
      at: now,
    });
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (edit.changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    await repository.recordFundVersion({
      fundId: id,
      known,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      validFrom: from,
      validTo: base.validTo,
      resolved: edit.resolved,
      by,
      now,
    });
    return { changed: edit.changed };
  },

  /** Encerra um fundo criado à mão que ainda não tem carteira, boleta, movimentação, operação nem agenda. */
  async end(id: string, by: string | null, now = new Date()) {
    const usage = await repository.fundUsage(id);
    if (!usage || !versionAt(await repository.knownFundVersions(id), now)) throw fundNotFound();
    if (!usage.manual) {
      throw new AppError('Só o fundo criado à mão se encerra; o que veio da carga fica.', 409, {
        code: 'NAO_E_MANUAL',
      });
    }
    if (usage.references > 0) {
      throw new AppError(
        'O fundo já tem carteira, lançamento, operação ou obrigação: não se encerra por aqui.',
        409,
        { code: 'FUNDO_EM_USO' },
      );
    }
    await repository.endFund(id, by, now);
  },

  async history(id: string) {
    const [h, usage] = await Promise.all([repository.fundHistory(id), repository.fundUsage(id)]);
    if (!h.exists || !usage) throw fundNotFound();
    return { ...h, manual: usage.manual };
  },

  /* ------------------------------------ correspondências ------------------------------------ */

  /** Como uma fonte chama o fundo (o nome no arquivo): correspondência só daquela fonte. */
  async addFundLabel(
    fundId: string,
    value: string,
    source: string,
    by: string | null,
    now = new Date(),
  ) {
    if (!versionAt(await repository.knownFundVersions(fundId), now)) throw fundNotFound();
    if (await repository.fundLabelExists(fundId, value, source)) {
      throw new AppError('O fundo já tem esse nome nessa fonte.', 409, {
        code: 'CORRESPONDENCIA_REPETIDA',
      });
    }
    return repository.addFundLabel({ fundId, value, source, by, now });
  },

  /** Como uma fonte chama a subclasse: o nome no arquivo (o ISIN entra pela edição da subclasse). */
  async addClassLabel(
    classId: string,
    value: string,
    source: string,
    by: string | null,
    now = new Date(),
  ) {
    if (!versionAt(await repository.knownClassVersions(classId), now)) throw classNotFound();
    if (await repository.classLabelExists(classId, value, source)) {
      throw new AppError('A subclasse já tem esse nome nessa fonte.', 409, {
        code: 'CORRESPONDENCIA_REPETIDA',
      });
    }
    return repository.addClassLabel({ classId, value, source, by, now });
  },

  async endIdentifier(owner: 'fundo' | 'classe', id: string, by: string | null, now = new Date()) {
    const ended =
      owner === 'fundo'
        ? await repository.endFundIdentifier(id, by, now)
        : await repository.endClassIdentifier(id, by, now);
    if (!ended) {
      throw new AppError('Correspondência não encontrada, ou já encerrada.', 404, {
        code: 'IDENTIFICADOR_NAO_ENCONTRADO',
      });
    }
  },

  /* ------------------------------------ subclasses ------------------------------------ */

  async createClass(
    fundId: string,
    input: {
      name: string;
      kind: ClassKind;
      isin: string | null;
      validFrom: string | null;
      fees: Pick<ClassPatch, 'managementFee' | 'administrationFee' | 'custodyFee'>;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!versionAt(await repository.knownFundVersions(fundId), now)) throw fundNotFound();
    const check = checkNewClass(input.kind, await repository.openClassKinds(fundId, now));
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    const isin = input.isin ? await checkedIsin(input.isin, null) : null;
    const edit = applyClassEdit(
      {
        name: input.name,
        kind: input.kind,
        kindSource: input.kind === 'unica' ? 'classe_unica' : 'decisao',
        managementFee: null,
        administrationFee: null,
        custodyFee: null,
        sheet: emptyClassSheet(),
      },
      {},
      input.fees,
      { author: by, at: now },
    );
    if ('error' in edit) throw new AppError(edit.error.message, 400, { code: edit.error.code });
    return repository.createClass({
      fundId,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      isin,
      validFrom: effectiveFrom(input.validFrom, now),
      by,
      now,
    });
  },

  /** Edita o nome e as taxas da subclasse, e acrescenta o ISIN quando ele chega. */
  async updateClass(
    classId: string,
    patch: ClassPatch,
    isin: string | null,
    by: string | null,
    now = new Date(),
  ) {
    const known = await repository.knownClassVersions(classId);
    const current = versionAt(known, now);
    if (!current) throw classNotFound();
    const edit = applyClassEdit(current.data, current.data.fieldSources, patch, {
      author: by,
      at: now,
    });
    if ('error' in edit) throw new AppError(edit.error.message, 400, { code: edit.error.code });
    const newIsin = isin ? await checkedIsin(isin, classId) : null;
    if (edit.changed.length === 0 && !newIsin) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    if (edit.changed.length > 0) {
      await repository.recordClassVersion({
        classId,
        known,
        fields: edit.fields,
        fieldSources: edit.fieldSources,
        validFrom: now,
        validTo: current.validTo,
        resolved: [],
        by,
        now,
      });
    }
    if (newIsin) await repository.addClassIsin(classId, newIsin, by, now);
    return { changed: [...edit.changed, ...(newIsin ? ['isin'] : [])] };
  },

  /** Encerra a subclasse numa data: ela continua na estrutura do fundo, marcada como encerrada. */
  async endClass(classId: string, endedOn: string, by: string | null, now = new Date()) {
    const known = await repository.knownClassVersions(classId);
    const current = versionAt(known, now);
    if (!current) throw classNotFound();
    if (current.validTo) {
      throw new AppError('A subclasse já tem data de encerramento.', 409, {
        code: 'CLASSE_ENCERRADA',
      });
    }
    const end = day(endedOn);
    if (end.getTime() > now.getTime() || end.getTime() <= current.validFrom.getTime()) {
      throw new AppError('A data de encerramento fica entre o início da subclasse e hoje.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endClass({ classId, known, endedOn: end, now });
  },

  /** Pede a mudança do tipo da subclasse: outra pessoa aprova. */
  async requestKindChange(
    classId: string,
    kind: ClassKind,
    reason: string,
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const label = await repository.classLabel(classId);
    const current = versionAt(await repository.knownClassVersions(classId), now);
    if (!label || !current) throw classNotFound();
    const check = checkKindChange(
      current.data.kind,
      kind,
      await repository.openClassKinds(label.fundId, now, classId),
    );
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const requestId = await openApprovalRequest({
      kind: CLASS_KIND_CHANGE,
      subjectType: 'classe',
      subjectId: classId,
      subjectLabel: `${label.fundName} › ${label.className}: tipo da subclasse`,
      fundId: label.fundId,
      payload: { class_id: classId, fund_id: label.fundId, kind },
      before: {
        itens: [
          { rotulo: 'Tipo hoje', valor: KIND_LABELS[current.data.kind] },
          {
            rotulo: 'De onde veio',
            valor: current.data.kindSource === 'nome' ? 'Sugestão pelo nome' : 'Decisão registrada',
          },
          { rotulo: 'Tipo pedido', valor: KIND_LABELS[kind] },
        ],
      },
      after: {
        efeito:
          'A subclasse passa a ter o tipo pedido, marcado como decisão. O tipo define a senioridade na cascata do fundo; a versão anterior fica no histórico.',
      },
      reason,
      requestedBy: by,
      openKey: `tipo_de_classe:${classId}`,
    });
    return { requestId };
  },
};

/** O executor do pedido de mudança de tipo, registrado no `app.ts`. */
export const classKindExecutor: ApprovalExecutor = {
  kind: CLASS_KIND_CHANGE,
  label: 'Tipo de subclasse',
  capability: 'editar_cadastro',
  whereToSee: (request) =>
    `/cadastro/fundos?fundo=${(request.payload as { fund_id?: string }).fund_id ?? ''}`,
  async execute(request) {
    const payload = request.payload as { class_id: string; kind: string };
    const kind = CLASS_KINDS.find((k) => k === payload.kind);
    const label = await repository.classLabel(payload.class_id);
    const now = new Date();
    const known = await repository.knownClassVersions(payload.class_id);
    const current = versionAt(known, now);
    if (!kind || !label || !current) throw classNotFound();
    // Confere de novo: a estrutura do fundo pode ter mudado desde o pedido.
    const check = checkKindChange(
      current.data.kind,
      kind,
      await repository.openClassKinds(label.fundId, now, payload.class_id),
    );
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    // É correção, não mudança: o tipo certo vale desde o início desta versão da subclasse. O que
    // se sabia antes continua consultável pela data de conhecimento.
    await repository.recordClassVersion({
      classId: payload.class_id,
      known,
      fields: { ...current.data, kind, kindSource: 'decisao' },
      fieldSources: {
        ...current.data.fieldSources,
        kind: { fonte: 'manual', autor: request.requestedBy, em: now.toISOString() },
      },
      validFrom: current.validFrom,
      validTo: current.validTo,
      resolved: ['tipo_de_classe_sugerido'],
      by: request.approvedBy,
      now,
    });
    return { classe_id: payload.class_id, tipo: kind };
  },
};
