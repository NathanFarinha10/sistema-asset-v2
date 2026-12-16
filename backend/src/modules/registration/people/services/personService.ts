import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/personRepository';
import {
  applyPersonEdit,
  checkDocument,
  checkRole,
  EMPTY_PERSON,
  kycState,
  maskAccount,
  matchesSearch,
  PERSON_ISSUES,
  PERSON_ROLES,
  personIssues,
  type InvestorProfile,
  type PersonDocumentType,
  type PersonIssue,
  type PersonKind,
  type PersonPatch,
  type PersonRoleId,
  type SuitabilityLevel,
} from '../utils/personRules';

/**
 * Cadastro › Pessoas (decisão do usuário de 11/11/2026): PF e PJ com papéis para a gestora,
 * KYC e documentos. Tudo vale na hora, com autor e histórico; nada se apaga. Os cotistas do
 * sistema anterior entram depois, pelo protocolo de migração.
 */

export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
export const ALLOWED_FILE_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx'];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const notFound = () =>
  new AppError('Pessoa não encontrada.', 404, { code: 'PESSOA_NAO_ENCONTRADA' });
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function versionAt<T extends { validFrom: Date; validTo: Date | null }>(known: T[], at: Date) {
  return known.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

export interface ListFilter {
  search?: string;
  role?: PersonRoleId;
  kind?: PersonKind;
  issue?: PersonIssue | 'com_pendencia';
  page: number;
  pageSize: number;
}

export const personService = {
  async list(filter: ListFilter, now = new Date()) {
    const today = dayInSaoPaulo(now);
    const people = (await repository.currentPeople()).map((p) => ({
      ...p,
      kycState: kycState(p.fields, today),
      issues: personIssues(p, today),
    }));
    const searched = people.filter(
      (p) => matchesSearch(p, filter.search ?? '') && (!filter.kind || p.kind === filter.kind),
    );
    // As contagens valem no recorte da busca, antes dos filtros de papel e de pendência.
    const roleCounts = Object.fromEntries(
      PERSON_ROLES.map((role) => [role, searched.filter((p) => p.openRoles.includes(role)).length]),
    );
    const issueCounts = Object.fromEntries(
      PERSON_ISSUES.map((issue) => [
        issue,
        searched.filter((p) => p.issues.includes(issue)).length,
      ]),
    );
    const filtered = searched.filter(
      (p) =>
        (!filter.role || p.openRoles.includes(filter.role)) &&
        (!filter.issue ||
          (filter.issue === 'com_pendencia'
            ? p.issues.length > 0
            : p.issues.includes(filter.issue))),
    );
    const start = (filter.page - 1) * filter.pageSize;
    return {
      items: filtered.slice(start, start + filter.pageSize),
      total: filtered.length,
      totalInSearch: searched.length,
      withIssues: searched.filter((p) => p.issues.length > 0).length,
      roleCounts,
      issueCounts,
    };
  },

  async detail(id: string, now = new Date()) {
    const person = await repository.findPerson(id);
    const known = await repository.knownVersions(id);
    const valid = versionAt(known, now);
    const current = valid ?? known.at(-1);
    if (!person || !current) throw notFound();
    const today = dayInSaoPaulo(now);
    const [roles, contacts, documents, fundList, links] = await Promise.all([
      repository.rolesOf(id),
      repository.contactsOf(id),
      repository.documentsOf(id),
      repository.funds(),
      person.kind === 'pj' && person.document
        ? repository.registryLinks(person.document)
        : Promise.resolve(null),
    ]);
    const [personNames, userNames, classNames] = await Promise.all([
      repository.personNames([
        ...roles.map((r) => r.relatedPersonId),
        ...roles.map((r) => r.distributorId),
        ...contacts.map((c) => c.personId),
      ]),
      repository.userNames(documents.flatMap((d) => [d.createdBy, d.withdrawnBy])),
      repository.classNames(roles.map((r) => r.classId)),
    ]);
    const openRoles = roles.filter((r) => r.validTo === null).map((r) => r.role);
    return {
      person,
      current,
      ended: valid === undefined,
      kycState: kycState(current.data, today),
      issues: personIssues({ document: person.document, fields: current.data, openRoles }, today),
      roles,
      contacts,
      documents,
      fundNames: new Map(fundList.map((f) => [f.id, f.name])),
      personNames,
      userNames,
      classNames,
      links,
    };
  },

  async options() {
    const [funds, classes] = await Promise.all([repository.funds(), repository.fundClasses()]);
    return { funds, classes };
  },

  async create(
    input: { kind: PersonKind; document: string | null },
    patch: PersonPatch,
    by: string | null,
    now = new Date(),
  ) {
    const documentCheck = checkDocument(input.kind, input.document);
    if (!documentCheck.ok) {
      throw new AppError(documentCheck.message, 400, { code: documentCheck.code });
    }
    const existingId = input.document ? await repository.personIdByDocument(input.document) : null;
    const known = existingId ? await repository.knownVersions(existingId) : [];
    if (versionAt(known, now)) {
      throw new AppError('Já existe uma pessoa com este documento.', 409, {
        code: 'PESSOA_JA_EXISTE',
        details: { pessoa_id: existingId },
      });
    }
    const edit = applyPersonEdit(EMPTY_PERSON, {}, patch, {
      author: by,
      at: now,
      today: dayInSaoPaulo(now),
    });
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (existingId) {
      const existing = await repository.findPerson(existingId);
      if (existing?.kind !== input.kind) {
        throw new AppError('Este documento já foi de uma pessoa de outro tipo.', 409, {
          code: 'TIPO_DIFERENTE',
        });
      }
      // A pessoa foi encerrada e volta: o histórico que tinha continua com ela.
      await repository.recordVersion({
        personId: existingId,
        known,
        fields: edit.fields,
        fieldSources: edit.fieldSources,
        validFrom: now,
        validTo: null,
        by,
        now,
      });
      return existingId;
    }
    return repository.createPerson({
      kind: input.kind,
      document: input.document,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      by,
      now,
    });
  },

  /** Edita a pessoa. O documento só entra quando faltava: a identidade não troca de documento. */
  async update(
    id: string,
    patch: PersonPatch,
    document: string | undefined,
    by: string | null,
    now = new Date(),
  ) {
    const person = await repository.findPerson(id);
    const known = await repository.knownVersions(id);
    const base = versionAt(known, now);
    if (!person || !base) throw notFound();
    let newDocument: string | undefined;
    if (document !== undefined && document !== person.document) {
      if (person.document) {
        throw new AppError(
          'O documento é a identidade da pessoa e não se troca. Se foi digitado errado, encerre este cadastro e crie outro.',
          409,
          { code: 'DOCUMENTO_IMUTAVEL' },
        );
      }
      const check = checkDocument(person.kind as PersonKind, document);
      if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
      if (await repository.personIdByDocument(document)) {
        throw new AppError('Já existe uma pessoa com este documento.', 409, {
          code: 'PESSOA_JA_EXISTE',
        });
      }
      newDocument = document;
    }
    const edit = applyPersonEdit(base.data, base.data.fieldSources, patch, {
      author: by,
      at: now,
      today: dayInSaoPaulo(now),
    });
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (edit.changed.length === 0 && !newDocument) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    await repository.recordVersion({
      personId: id,
      known,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      validFrom: now,
      validTo: base.validTo,
      document: newDocument,
      by,
      now,
    });
    return { changed: [...(newDocument ? ['documento'] : []), ...edit.changed] };
  },

  /** Encerra a pessoa que não tem papel vigente nem tem contato apontando para ela. */
  async end(id: string, now = new Date()) {
    if (!versionAt(await repository.knownVersions(id), now)) throw notFound();
    const [roles, contacts] = await Promise.all([
      repository.rolesOf(id),
      repository.contactsOf(id),
    ]);
    const open = roles.filter((r) => r.validTo === null).length;
    if (open > 0 || contacts.length > 0) {
      throw new AppError(
        'A pessoa ainda tem papel vigente, ou há contato ligado a ela: encerre os papéis antes.',
        409,
        { code: 'PESSOA_EM_USO' },
      );
    }
    await repository.endPerson(id, now);
  },

  async history(id: string) {
    const versions = await repository.history(id);
    if (versions.length === 0) throw notFound();
    return {
      versions,
      people: await repository.userNames(versions.map((v) => v.recordedBy)),
    };
  },

  /* ------------------------------------ papéis ------------------------------------ */

  async addRole(
    personId: string,
    input: {
      role: PersonRoleId;
      detail: string | null;
      fundId: string | null;
      relatedPersonId: string | null;
      validFrom: string | null;
      classId: string | null;
      distributorId: string | null;
      account: string | null;
      investorProfile: InvestorProfile | null;
      suitability: SuitabilityLevel | null;
      suitabilityDate: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!versionAt(await repository.knownVersions(personId), now)) throw notFound();
    const today = dayInSaoPaulo(now);
    const { account, ...rest } = input;
    const draft = {
      ...rest,
      validFrom: input.validFrom ?? today,
      accountRef: maskAccount(account),
    };
    const open = (await repository.rolesOf(personId)).filter((r) => r.validTo === null);
    const check = checkRole(personId, draft, open, today);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    if (draft.fundId && !(await repository.funds()).some((f) => f.id === draft.fundId)) {
      throw new AppError('Fundo não encontrado.', 400, { code: 'FUNDO_INVALIDO' });
    }
    if (
      draft.relatedPersonId &&
      !versionAt(await repository.knownVersions(draft.relatedPersonId), now)
    ) {
      throw new AppError('A pessoa de quem ela é contato não foi encontrada.', 400, {
        code: 'PESSOA_RELACIONADA_INVALIDA',
      });
    }
    if (draft.classId && !(await repository.classOfFund(draft.classId, draft.fundId as string))) {
      throw new AppError('A subclasse não é deste fundo.', 400, { code: 'CLASSE_DE_OUTRO_FUNDO' });
    }
    if (draft.distributorId) {
      const distributor = await repository.findPerson(draft.distributorId);
      if (!distributor || !versionAt(await repository.knownVersions(draft.distributorId), now)) {
        throw new AppError('O distribuidor não foi encontrado no cadastro.', 400, {
          code: 'DISTRIBUIDOR_INVALIDO',
        });
      }
      if (distributor.kind !== 'pj') {
        throw new AppError('O distribuidor é uma pessoa jurídica.', 400, {
          code: 'DISTRIBUIDOR_NAO_PJ',
        });
      }
    }
    return repository.createRole({
      personId,
      ...draft,
      classId: draft.classId ?? null,
      distributorId: draft.distributorId ?? null,
      investorProfile: draft.investorProfile ?? null,
      suitability: draft.suitability ?? null,
      suitabilityDate: draft.suitabilityDate ?? null,
      createdBy: by,
    });
  },

  async endRole(roleId: string, until: string | null, by: string | null, now = new Date()) {
    const role = await repository.findRole(roleId);
    if (!role || role.validTo) {
      throw new AppError('Papel não encontrado, ou já encerrado.', 404, {
        code: 'PAPEL_NAO_ENCONTRADO',
      });
    }
    const today = dayInSaoPaulo(now);
    const end = until ?? today;
    if (end > today || day(end).getTime() < role.validFrom.getTime()) {
      throw new AppError('O fim do papel fica entre o começo dele e hoje.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endRole(roleId, end, by, now);
  },

  /* ------------------------------------ documentos ------------------------------------ */

  async addDocument(
    personId: string,
    input: { type: PersonDocumentType; title: string; refDate: string; validTo: string | null },
    file: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
    now = new Date(),
  ) {
    if (!versionAt(await repository.knownVersions(personId), now)) throw notFound();
    if (!file) {
      throw new AppError('Anexe o arquivo do documento.', 400, { code: 'DOCUMENTO_VAZIO' });
    }
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      throw new AppError('Formato não aceito: anexe PDF, imagem ou documento do Word.', 400, {
        code: 'FORMATO_NAO_ACEITO',
      });
    }
    if (input.validTo && input.validTo < input.refDate) {
      throw new AppError('A validade é anterior à data do documento.', 400, {
        code: 'VALIDADE_INVALIDA',
      });
    }
    const sha = sha256Hex(file.bytes);
    await rawFileStore.put({
      key: rawFileKey('documentos', sha),
      bytes: file.bytes,
      contentType: file.type,
    });
    return repository.createDocument({
      personId,
      type: input.type,
      title: input.title,
      refDate: day(input.refDate),
      validTo: input.validTo ? day(input.validTo) : null,
      fileName: file.name,
      fileSha256: sha,
      fileSize: file.bytes.length,
      fileType: file.type,
      createdBy: by,
    });
  },

  async documentFile(id: string) {
    const d = await repository.findDocument(id);
    if (!d || d.withdrawnAt) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    const bytes = await rawFileStore.get(rawFileKey('documentos', d.fileSha256));
    return { bytes, name: d.fileName, type: d.fileType };
  },

  async withdrawDocument(id: string, reason: string, by: string | null, now = new Date()) {
    const d = await repository.findDocument(id);
    if (!d) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    if (d.withdrawnAt) {
      throw new AppError('O documento já foi retirado.', 409, { code: 'DOCUMENTO_RETIRADO' });
    }
    await repository.withdrawDocument(id, by, reason, now);
  },
};
