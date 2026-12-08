import { setCapabilityPolicy, type Capability } from '@shared/domain/capabilities';
import { ROLES } from '@shared/domain/roles';
import { AppError } from '@shared/errors';
import { logger } from '@shared/logger';

import {
  deleteUserException,
  findPerson,
  listRolePages,
  listRolePagesOf,
  listUserExceptions,
  loadRoleCapabilities,
  loadUserCapabilities,
  resetRole,
  setRoleCapability,
  setRolePage,
  upsertUserException,
  userNames,
} from '../repositories/accessRepository';
import {
  buildPolicy,
  byRoles,
  capabilityCatalog,
  effectiveCapabilities,
  isLockedRole,
  roleAdjustment,
  CAPABILITY_IDS,
} from '../utils/accessRules';
import { CAPABILITY_LABELS } from '@shared/domain/capabilities';

/** Quanto tempo a política carregada vale antes de reler (outro processo pode ter editado). */
const TTL_MS = 10_000;

let loadedAt = 0;
let loading: Promise<void> | null = null;

async function load(): Promise<void> {
  try {
    const [roles, users] = await Promise.all([loadRoleCapabilities(), loadUserCapabilities()]);
    setCapabilityPolicy(buildPolicy(roles, users));
  } catch (error) {
    // Sem banco ou com falha: segue o que já está instalado (ou o padrão do código).
    logger.error('access.policy_load_failed', { error: String(error) });
  } finally {
    loadedAt = Date.now();
  }
}

const locked = (role: string) =>
  new AppError(`O papel ${role} sempre tem todo o acesso e não se edita.`, 409, {
    code: 'PAPEL_TRAVADO',
  });

export const accessService = {
  /** Garante a política carregada e recente; chamada a cada pedido, barata quando está fresca. */
  async ensureFresh(): Promise<void> {
    if (Date.now() - loadedAt < TTL_MS) return;
    loading ??= load().finally(() => {
      loading = null;
    });
    await loading;
  },

  /** Relê já: depois de uma edição, para valer no mesmo instante. */
  async reload(): Promise<void> {
    loadedAt = 0;
    loading ??= load().finally(() => {
      loading = null;
    });
    await loading;
  },

  /** A matriz inteira, para a tela de Usuários e Acessos. */
  async policy() {
    const pages = await listRolePages();
    return {
      papeis: ROLES.map((role) => ({
        nome: role.name as string,
        descricao: role.description,
        travado: isLockedRole(role.name),
      })),
      capacidades: capabilityCatalog(),
      paginas: pages.map((page) => ({
        papel: page.role,
        pagina_id: page.pageId,
        visivel: page.visible,
      })),
    };
  },

  /** O acesso de quem está logado, no papel ativo: o que edita e as páginas que o papel ajustou. */
  async me(userId: string | null, roles: readonly string[], requestedRole: string | undefined) {
    const role = requestedRole && roles.includes(requestedRole) ? requestedRole : (roles[0] ?? '');
    const pages = role ? await listRolePagesOf(role) : [];
    return {
      papel: role,
      capacidades: effectiveCapabilities(role ? [role] : [], userId),
      paginas: {
        visiveis: pages.filter((page) => page.visible).map((page) => page.pageId),
        ocultas: pages.filter((page) => !page.visible).map((page) => page.pageId),
      },
    };
  },

  async changeRoleCapability(
    role: string,
    capability: Capability,
    granted: boolean | null,
    by: string | null,
  ) {
    if (isLockedRole(role)) throw locked(role);
    await setRoleCapability(role, capability, roleAdjustment(role, capability, granted), by);
    await this.reload();
  },

  async changeRolePage(role: string, pageId: string, visible: boolean | null, by: string | null) {
    if (isLockedRole(role)) throw locked(role);
    await setRolePage(role, pageId, visible, by);
  },

  async restoreRole(role: string) {
    if (isLockedRole(role)) throw locked(role);
    await resetRole(role);
    await this.reload();
  },

  /** As capacidades da pessoa: o que os papéis dão, a exceção e o que vale. */
  async person(userId: string) {
    const person = await findPerson(userId);
    if (!person) {
      throw new AppError('Pessoa não encontrada', 404, { code: 'PESSOA_NAO_ENCONTRADA' });
    }
    const roles = person.permissions.map((link) => link.permission.name);
    const exceptions = await listUserExceptions(userId);
    const names = await userNames(
      exceptions.flatMap((item) => (item.createdBy ? [item.createdBy] : [])),
    );
    const byCapability = new Map(exceptions.map((item) => [item.capability, item]));
    return {
      pessoa: { id: person.id, nome: person.name, email: person.email, papeis: roles },
      capacidades: CAPABILITY_IDS.map((id) => {
        const exception = byCapability.get(id);
        const viaRoles = byRoles(roles, id);
        return {
          id,
          nome: CAPABILITY_LABELS[id],
          pelo_papel: viaRoles,
          excecao: exception
            ? {
                concedida: exception.granted,
                motivo: exception.reason,
                por: exception.createdBy ? (names.get(exception.createdBy) ?? null) : null,
                em: exception.updatedAt.toISOString(),
              }
            : null,
          efetiva: exception ? exception.granted : viaRoles,
        };
      }),
    };
  },

  async setException(
    userId: string,
    capability: Capability,
    granted: boolean,
    reason: string,
    by: string | null,
  ) {
    if (!(await findPerson(userId))) {
      throw new AppError('Pessoa não encontrada', 404, { code: 'PESSOA_NAO_ENCONTRADA' });
    }
    await upsertUserException(userId, capability, granted, reason, by);
    await this.reload();
  },

  async removeException(userId: string, capability: Capability) {
    await deleteUserException(userId, capability);
    await this.reload();
  },
};
