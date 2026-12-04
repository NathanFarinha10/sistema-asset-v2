import { dayInSaoPaulo } from '@shared/domain/calendar';
import { validityState } from '@shared/domain/validity';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/providerRepository';
import {
  applyProviderEdit,
  checkContact,
  checkContract,
  checkNewProvider,
  checkTermination,
  collectLinks,
  commonName,
  type ContractRoleChoice,
  contractState,
  EMPTY_PROVIDER,
  FIXED_ROLES,
  isLiveContract,
  matchesSearch,
  type ProviderDocumentType,
  type ProviderLink,
  type ProviderPatch,
  type ProviderStatus,
  resolveContractRole,
} from '../utils/providerRules';

/**
 * Cadastro › Prestadores (4/12/2026): o administrador, o custodiante, o auditor, o escriturador, o
 * distribuidor e a agência de rating dos fundos da casa, e os outros prestadores que os fundos
 * registram. A identidade é o CNPJ; quem o prestador atende vem dos fundos. Tudo o que se escreve
 * aqui vale na hora, com autor e histórico, e nada se apaga.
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
  new AppError('Prestador não encontrado.', 404, { code: 'PRESTADOR_NAO_ENCONTRADO' });
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const dayOf = repository.dayOf;

function versionAt<T extends { validFrom: Date; validTo: Date | null }>(known: T[], at: Date) {
  return known.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

/** As funções de um prestador: as fixas na ordem da ficha, depois as digitadas em ordem alfabética. */
function sortedRoles(roles: Iterable<string>): string[] {
  const set = new Set(roles);
  const fixed = FIXED_ROLES.filter((role) => set.has(role));
  const typed = [...set].filter((role) => !(FIXED_ROLES as readonly string[]).includes(role));
  return [...fixed, ...typed.sort((a, b) => a.localeCompare(b, 'pt-BR'))];
}

/** O CNPJ aparece em algum fundo vigente? Então já existe, mesmo sem linha própria. */
async function knownInFunds(cnpj: string): Promise<boolean> {
  const { links } = collectLinks(await repository.fundProviderLines());
  return links.some((l) => l.cnpj === cnpj);
}

/** A linha do prestador, criada se ainda não houver; 404 se o CNPJ não existe em lugar nenhum. */
async function providerFor(cnpj: string, by: string | null) {
  const row = await repository.findProvider(cnpj);
  if (row) return row;
  if (!(await knownInFunds(cnpj))) throw notFound();
  return repository.ensureProvider(cnpj, by);
}

export interface ListFilter {
  search?: string;
  /** Uma função fixa, ou `outras` para as digitadas. */
  role?: string;
  status?: ProviderStatus;
}

export const providerService = {
  async list(filter: ListFilter, now = new Date()) {
    const today = dayInSaoPaulo(now);
    const [lines, registered, profiles, contracts] = await Promise.all([
      repository.fundProviderLines(),
      repository.registeredProviders(),
      repository.currentProfiles(),
      repository.allContractDates(),
    ]);
    const { links, names } = collectLinks(lines);
    const idOf = new Map(registered.map((p) => [p.cnpj, p.id]));
    const cnpjs = new Set([...links.map((l) => l.cnpj), ...registered.map((p) => p.cnpj)]);

    const all = [...cnpjs].map((cnpj) => {
      const id = idOf.get(cnpj) ?? null;
      const fields = (id ? profiles.get(id) : undefined) ?? EMPTY_PROVIDER;
      const mine = links.filter((l) => l.cnpj === cnpj);
      const live = contracts.filter(
        (c) =>
          c.providerId === id &&
          isLiveContract(
            contractState(
              {
                validFrom: dayOf(c.validFrom) ?? today,
                validTo: dayOf(c.validTo),
                terminatedOn: dayOf(c.terminatedOn),
              },
              today,
            ),
          ),
      );
      return {
        cnpj,
        registered: id !== null,
        fields,
        name: fields.name ?? commonName(names.get(cnpj)) ?? cnpj,
        roles: sortedRoles(mine.map((l) => l.role)),
        fundCount: new Set(mine.map((l) => l.fundId)).size,
        liveContracts: live.length,
      };
    });

    const searched = all.filter((p) =>
      matchesSearch(
        { name: p.name, legalName: p.fields.legalName, cnpj: p.cnpj, cvmCode: p.fields.cvmCode },
        filter.search ?? '',
      ),
    );
    const hasRole = (p: (typeof all)[number], role: string) =>
      role === 'outras'
        ? p.roles.some((r) => !(FIXED_ROLES as readonly string[]).includes(r))
        : p.roles.includes(role);
    // As contagens valem no recorte da busca, antes dos filtros de função e de situação.
    const roleCounts = Object.fromEntries(
      [...FIXED_ROLES, 'outras'].map((role) => [
        role,
        searched.filter((p) => hasRole(p, role)).length,
      ]),
    );
    const items = searched
      .filter(
        (p) =>
          (!filter.status || p.fields.status === filter.status) &&
          (!filter.role || hasRole(p, filter.role)),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return { items, total: items.length, totalInSearch: searched.length, roleCounts };
  },

  async detail(cnpj: string, now = new Date()) {
    const today = dayInSaoPaulo(now);
    const [row, lines] = await Promise.all([
      repository.findProvider(cnpj),
      repository.fundProviderLines(),
    ]);
    const { links, names } = collectLinks(lines);
    const mine: ProviderLink[] = links.filter((l) => l.cnpj === cnpj);
    if (!row && mine.length === 0) throw notFound();

    const known = row ? await repository.knownVersions(row.id) : [];
    const valid = versionAt(known, now) ?? known.at(-1);
    const [contacts, contracts, documents] = row
      ? await Promise.all([
          repository.contactsOf(row.id),
          repository.contractsOf(row.id),
          repository.documentsOf(row.id),
        ])
      : [[], [], []];
    const fundNames = await repository.fundNames(
      contracts.map((c) => c.fundId).filter((id): id is string => id !== null),
    );
    const people = await repository.userNames([
      ...documents.flatMap((d) => [d.createdBy, d.withdrawnBy]),
      ...contracts.flatMap((c) => [c.createdBy, c.terminatedBy]),
    ]);

    const byFund = new Map<string, { id: string; name: string; roles: string[] }>();
    for (const link of mine) {
      const entry = byFund.get(link.fundId) ?? { id: link.fundId, name: link.fundName, roles: [] };
      entry.roles.push(link.role);
      byFund.set(link.fundId, entry);
    }
    const fields = valid?.data ?? EMPTY_PROVIDER;
    return {
      cnpj,
      registered: row !== null,
      name: fields.name ?? commonName(names.get(cnpj)) ?? cnpj,
      /** Os nomes com que os fundos chamam este CNPJ, para quem quer conferir. */
      namesInFunds: [...(names.get(cnpj)?.keys() ?? [])].sort((a, b) =>
        a.localeCompare(b, 'pt-BR'),
      ),
      fields,
      fieldSources: valid?.data.fieldSources ?? {},
      hasProfile: valid !== undefined,
      roles: sortedRoles(mine.map((l) => l.role)),
      funds: [...byFund.values()]
        .map((f) => ({ ...f, roles: sortedRoles(f.roles) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      contacts,
      contracts: contracts.map((c) => ({
        ...c,
        fundName: c.fundId ? (fundNames.get(c.fundId) ?? null) : null,
        state: contractState(
          {
            validFrom: dayOf(c.validFrom) ?? today,
            validTo: dayOf(c.validTo),
            terminatedOn: dayOf(c.terminatedOn),
          },
          today,
        ),
      })),
      documents,
      people,
      documentState: (validTo: Date | null) => validityState(dayOf(validTo), today),
    };
  },

  /** Cadastra um prestador pelo CNPJ e nome, mesmo que nenhum fundo o use ainda. */
  async create(input: { cnpj: string; name: string }, by: string | null, now = new Date()) {
    const check = checkNewProvider(input);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const created = await repository.createProvider({
      cnpj: input.cnpj,
      fields: { ...EMPTY_PROVIDER, name: input.name.trim() },
      fieldSources: { name: { fonte: 'manual', autor: by, em: now.toISOString() } },
      by,
      now,
    });
    if (!created) {
      throw new AppError('Este CNPJ já está cadastrado como prestador.', 409, {
        code: 'PRESTADOR_JA_CADASTRADO',
      });
    }
    return { cnpj: created.cnpj };
  },

  /** Edita a ficha. Só o campo mudado troca de fonte; nada mudou, nada grava. */
  async update(cnpj: string, patch: ProviderPatch, by: string | null, now = new Date()) {
    const row = await repository.findProvider(cnpj);
    if (!row && !(await knownInFunds(cnpj))) throw notFound();
    const known = row ? await repository.knownVersions(row.id) : [];
    const base = versionAt(known, now);
    const edit = applyProviderEdit(
      base?.data ?? EMPTY_PROVIDER,
      base?.data.fieldSources ?? {},
      patch,
      { author: by, at: now },
    );
    if (!edit.ok) throw new AppError(edit.message, 400, { code: edit.code });
    if (edit.changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    const provider = row ?? (await repository.ensureProvider(cnpj, by));
    await repository.recordProfile({
      providerId: provider.id,
      known: row ? known : await repository.knownVersions(provider.id),
      fields: edit.fields,
      fieldSources: edit.fieldSources,
      validFrom: now,
      validTo: base?.validTo ?? null,
      by,
      now,
    });
    return { changed: edit.changed };
  },

  async history(cnpj: string) {
    const row = await repository.findProvider(cnpj);
    if (!row) return { versions: [], people: new Map<string, string>() };
    const versions = await repository.history(row.id);
    return {
      versions,
      people: await repository.userNames(versions.map((v) => v.recordedBy)),
    };
  },

  /* ------------------------------------ contatos ------------------------------------ */

  async addContact(
    cnpj: string,
    input: {
      name: string;
      role: string | null;
      email: string | null;
      phone: string | null;
      validFrom: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    const today = dayInSaoPaulo(now);
    const validFrom = input.validFrom ?? today;
    const check = checkContact({ name: input.name, validFrom }, today);
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const provider = await providerFor(cnpj, by);
    return repository.createContact({
      providerId: provider.id,
      name: input.name.trim(),
      role: input.role,
      email: input.email,
      phone: input.phone,
      validFrom,
      createdBy: by,
    });
  },

  async endContact(contactId: string, until: string | null, by: string | null, now = new Date()) {
    const contact = await repository.findContact(contactId);
    if (!contact || contact.validTo) {
      throw new AppError('Contato não encontrado, ou já encerrado.', 404, {
        code: 'CONTATO_NAO_ENCONTRADO',
      });
    }
    const today = dayInSaoPaulo(now);
    const end = until ?? today;
    if (end > today || day(end).getTime() < contact.validFrom.getTime()) {
      throw new AppError('O fim do contato fica entre o começo dele e hoje.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endContact(contactId, end, by, now);
  },

  /* ------------------------------------ contratos ------------------------------------ */

  async addContract(
    cnpj: string,
    input: {
      role: ContractRoleChoice;
      /** A função digitada, quando `role` é "outro". */
      otherRole: string | null;
      fundId: string | null;
      reference: string;
      validFrom: string | null;
      validTo: string | null;
      noticeDays: number | null;
      serviceLevel: string | null;
      notes: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    const resolved = resolveContractRole(input.role, input.otherRole);
    if (!resolved.ok) throw new AppError(resolved.message, 400, { code: resolved.code });
    const validFrom = input.validFrom ?? dayInSaoPaulo(now);
    const check = checkContract({
      reference: input.reference,
      validFrom,
      validTo: input.validTo,
      noticeDays: input.noticeDays,
    });
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    if (input.fundId && (await repository.fundName(input.fundId)) === null) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    const provider = await providerFor(cnpj, by);
    return repository.createContract({
      providerId: provider.id,
      role: resolved.role,
      fundId: input.fundId,
      reference: input.reference.trim(),
      validFrom,
      validTo: input.validTo,
      noticeDays: input.noticeDays,
      serviceLevel: input.serviceLevel,
      notes: input.notes,
      createdBy: by,
    });
  },

  async terminateContract(
    contractId: string,
    input: { on: string | null; reason: string },
    by: string | null,
    now = new Date(),
  ) {
    const contract = await repository.findContract(contractId);
    if (!contract) {
      throw new AppError('Contrato não encontrado.', 404, { code: 'CONTRATO_NAO_ENCONTRADO' });
    }
    const today = dayInSaoPaulo(now);
    const on = input.on ?? today;
    const check = checkTermination(
      { validFrom: dayOf(contract.validFrom) ?? today, terminatedOn: dayOf(contract.terminatedOn) },
      on,
      today,
    );
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    await repository.terminateContract(contractId, on, input.reason, by, now);
  },

  /* ------------------------------------ documentos ------------------------------------ */

  async addDocument(
    cnpj: string,
    input: { type: ProviderDocumentType; title: string; refDate: string; validTo: string | null },
    file: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
  ) {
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
    const provider = await providerFor(cnpj, by);
    const sha = sha256Hex(file.bytes);
    await rawFileStore.put({
      key: rawFileKey('documentos', sha),
      bytes: file.bytes,
      contentType: file.type,
    });
    return repository.createDocument({
      providerId: provider.id,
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
