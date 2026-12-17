import { dayInSaoPaulo } from '@shared/domain/calendar';
import {
  countOutside,
  documentStandings,
  isCurrentStanding,
  type DocumentStanding,
} from '@shared/domain/fundDocuments';
import type { ManagerScope } from '@shared/domain/managerScope';
import { MANAGER_DOCUMENT_GROUP } from '@shared/domain/subjectDocuments';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/managerRepository';
import {
  applyManagerEdit,
  checkOfficer,
  documentState,
  EMPTY_MANAGER,
  managerIssues,
  MANAGER_ISSUES,
  matchesSearch,
  type ManagerDocumentType,
  type ManagerIssue,
  type ManagerPatch,
  type ManagerStatus,
  resolveOfficerRole,
  type OfficerRoleChoice,
} from '../utils/managerRules';
import { managersInScope } from '../utils/managerScope';

/**
 * Cadastro › Gestoras (27/11/2026): a ficha das gestoras dos fundos internos do grupo. A gestora
 * é uma unidade da organização: criar e renomear continua em Admin › Organização. Tudo o que se
 * escreve aqui vale na hora, com autor e histórico, e nada se apaga.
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
  new AppError('Gestora não encontrada.', 404, { code: 'GESTORA_NAO_ENCONTRADA' });
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const dayOf = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

function versionAt<T extends { validFrom: Date; validTo: Date | null }>(known: T[], at: Date) {
  return known.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

export interface ListFilter {
  search?: string;
  status?: ManagerStatus;
  issue?: ManagerIssue | 'com_pendencia';
}

export const managerService = {
  /** A lista traz só as gestoras de que a pessoa é membro (escopo por gestora; todas, para quem vê todas). */
  async list(filter: ListFilter, scope: ManagerScope, now = new Date()) {
    const today = dayInSaoPaulo(now);
    const [allUnits, profiles, officers, documents] = await Promise.all([
      repository.managerUnits(),
      repository.currentProfiles(),
      repository.openOfficers(),
      repository.activeDocumentValidities(),
    ]);
    const units = managersInScope(allUnits, scope);
    const funds = await repository.fundsOfManagers(
      units.map((u) => u.cnpj).filter((cnpj): cnpj is string => Boolean(cnpj)),
    );
    const all = units.map((unit) => {
      const fields = profiles.get(unit.id) ?? EMPTY_MANAGER;
      const open = officers.filter((o) => o.unitId === unit.id);
      const managed = funds.filter((f) => unit.cnpj && f.managerCnpj === unit.cnpj);
      return {
        ...unit,
        fields,
        headOfManagement: open.find((o) => o.role === 'diretor_gestao')?.name ?? null,
        fundCount: managed.length,
        classCount: managed.reduce((sum, f) => sum + f.activeClasses, 0),
        issues: managerIssues(
          {
            status: fields.status,
            cvmCode: fields.cvmCode,
            openRoles: open.map((o) => o.role),
            documentValidities: documents
              .filter((d) => d.unitId === unit.id)
              .map((d) => dayOf(d.validTo)),
          },
          today,
        ),
      };
    });
    const searched = all.filter((m) =>
      matchesSearch(
        { name: m.name, legalName: m.fields.legalName, cnpj: m.cnpj, cvmCode: m.fields.cvmCode },
        filter.search ?? '',
      ),
    );
    // As contagens valem no recorte da busca, antes dos filtros de situação e de pendência.
    const issueCounts = Object.fromEntries(
      MANAGER_ISSUES.map((issue) => [
        issue,
        searched.filter((m) => m.issues.includes(issue)).length,
      ]),
    );
    const items = searched.filter(
      (m) =>
        (!filter.status || m.fields.status === filter.status) &&
        (!filter.issue ||
          (filter.issue === 'com_pendencia'
            ? m.issues.length > 0
            : m.issues.includes(filter.issue))),
    );
    return {
      items,
      total: items.length,
      totalInSearch: searched.length,
      withIssues: searched.filter((m) => m.issues.length > 0).length,
      issueCounts,
    };
  },

  /**
   * A gestora com a ficha, os responsáveis e os documentos. O Cadastro pede só os `vigentes` (o que
   * vale hoje); `todos` traz também a versão anterior, o vencido e o retirado. O histórico completo
   * é da Governança da gestora (Gestão › Gestoras).
   */
  async detail(id: string, now = new Date(), show: 'vigentes' | 'todos' = 'vigentes') {
    const unit = await repository.findManagerUnit(id);
    if (!unit) throw notFound();
    const today = dayInSaoPaulo(now);
    const known = await repository.knownVersions(id);
    const valid = versionAt(known, now) ?? known.at(-1);
    const [officers, allDocuments, funds] = await Promise.all([
      repository.officersOf(id),
      repository.documentsOf(id),
      repository.fundsOfManagers(unit.cnpj ? [unit.cnpj] : []),
    ]);
    const standings = documentStandings(
      allDocuments.map((d) => ({
        id: d.id,
        group: MANAGER_DOCUMENT_GROUP,
        type: d.type,
        title: d.title,
        counterparty: null,
        refDate: dayOf(d.refDate) ?? '',
        validTo: dayOf(d.validTo),
        createdAt: d.createdAt.toISOString(),
        withdrawn: d.withdrawnAt !== null,
      })),
      today,
    );
    const standingOf = (docId: string): DocumentStanding => standings.get(docId) ?? 'vigente';
    const documents =
      show === 'todos'
        ? allDocuments
        : allDocuments.filter((d) => isCurrentStanding(standingOf(d.id)));
    const outside = countOutside(allDocuments.map((d) => standingOf(d.id)));
    const people = await repository.userNames(
      documents.flatMap((d) => [d.createdBy, d.withdrawnBy]),
    );
    const fields = valid?.data ?? EMPTY_MANAGER;
    return {
      unit,
      fields,
      fieldSources: valid?.data.fieldSources ?? {},
      hasProfile: valid !== undefined,
      officers,
      documents,
      outside,
      standingOf,
      funds,
      people,
      issues: managerIssues(
        {
          status: fields.status,
          cvmCode: fields.cvmCode,
          openRoles: officers.filter((o) => o.validTo === null).map((o) => o.role),
          // Só o que vale conta: a versão substituída não gera pendência de validade.
          documentValidities: allDocuments
            .filter((d) => isCurrentStanding(standingOf(d.id)) || standingOf(d.id) === 'vencido')
            .map((d) => dayOf(d.validTo)),
        },
        today,
      ),
      documentState: (validTo: Date | null) => documentState(dayOf(validTo), today),
    };
  },

  /** Edita a ficha. Só o campo mudado troca de fonte; nada mudou, nada grava. */
  async update(id: string, patch: ManagerPatch, by: string | null, now = new Date()) {
    if (!(await repository.findManagerUnit(id))) throw notFound();
    const known = await repository.knownVersions(id);
    const base = versionAt(known, now);
    const edit = applyManagerEdit(
      base?.data ?? EMPTY_MANAGER,
      base?.data.fieldSources ?? {},
      patch,
      { author: by, at: now, today: dayInSaoPaulo(now) },
    );
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (edit.changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    await repository.recordProfile({
      unitId: id,
      known,
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      validFrom: now,
      validTo: base?.validTo ?? null,
      by,
      now,
    });
    return { changed: edit.changed };
  },

  async history(id: string) {
    if (!(await repository.findManagerUnit(id))) throw notFound();
    const versions = await repository.history(id);
    return {
      versions,
      people: await repository.userNames(versions.map((v) => v.recordedBy)),
    };
  },

  /* ------------------------------------ responsáveis ------------------------------------ */

  async addOfficer(
    unitId: string,
    input: {
      role: OfficerRoleChoice;
      /** O cargo digitado, quando `role` é "outro". */
      otherRole: string | null;
      name: string;
      email: string | null;
      phone: string | null;
      validFrom: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.findManagerUnit(unitId))) throw notFound();
    const resolved = resolveOfficerRole(input.role, input.otherRole);
    if (!resolved.ok) throw new AppError(resolved.message, 400, { code: resolved.code });
    const today = dayInSaoPaulo(now);
    const validFrom = input.validFrom ?? today;
    const open = (await repository.officersOf(unitId)).filter((o) => o.validTo === null);
    const check = checkOfficer({ role: resolved.role, name: input.name, validFrom }, open, today);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    return repository.createOfficer({
      unitId,
      role: resolved.role,
      name: input.name.trim(),
      email: input.email,
      phone: input.phone,
      validFrom,
      createdBy: by,
    });
  },

  async endOfficer(officerId: string, until: string | null, by: string | null, now = new Date()) {
    const officer = await repository.findOfficer(officerId);
    if (!officer || officer.validTo) {
      throw new AppError('Responsável não encontrado, ou já encerrado.', 404, {
        code: 'RESPONSAVEL_NAO_ENCONTRADO',
      });
    }
    const today = dayInSaoPaulo(now);
    const end = until ?? today;
    if (end > today || day(end).getTime() < officer.validFrom.getTime()) {
      throw new AppError('O fim do cargo fica entre o começo dele e hoje.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endOfficer(officerId, end, by, now);
  },

  /* ------------------------------------ documentos ------------------------------------ */

  async addDocument(
    unitId: string,
    input: { type: ManagerDocumentType; title: string; refDate: string; validTo: string | null },
    file: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
  ) {
    if (!(await repository.findManagerUnit(unitId))) throw notFound();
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
      unitId,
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
