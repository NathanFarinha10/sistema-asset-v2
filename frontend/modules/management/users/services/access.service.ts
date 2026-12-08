import { apiFetch } from '@/shared/lib/api';

import {
  exceptionFormSchema,
  personAccessSchema,
  policySchema,
  type AccessPolicy,
  type ExceptionForm,
  type PersonAccess,
} from '../schemas/access.schemas';

const enc = encodeURIComponent;

export async function getPolicy(): Promise<AccessPolicy> {
  const body = await apiFetch<unknown>('/management/access/policy', {
    fallbackError: 'Não foi possível carregar a matriz de acesso.',
  });
  return policySchema.parse(body);
}

/** `granted` nulo volta ao padrão do código. Devolve a matriz inteira. */
export async function setRoleCapability(
  role: string,
  capability: string,
  granted: boolean | null
): Promise<AccessPolicy> {
  const body = await apiFetch<unknown>(
    `/management/access/roles/${enc(role)}/capabilities/${enc(capability)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ concedida: granted }),
      fallbackError: 'Não foi possível salvar a permissão.',
    }
  );
  return policySchema.parse(body);
}

/** `visible` nulo volta ao padrão da página para o papel. */
export async function setRolePage(
  role: string,
  pageId: string,
  visible: boolean | null
): Promise<AccessPolicy> {
  const body = await apiFetch<unknown>(
    `/management/access/roles/${enc(role)}/pages/${enc(pageId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ visivel: visible }),
      fallbackError: 'Não foi possível salvar a visualização.',
    }
  );
  return policySchema.parse(body);
}

export async function restoreRole(role: string): Promise<AccessPolicy> {
  const body = await apiFetch<unknown>(`/management/access/roles/${enc(role)}`, {
    method: 'DELETE',
    fallbackError: 'Não foi possível restaurar o padrão do papel.',
  });
  return policySchema.parse(body);
}

export async function getPersonAccess(userId: string): Promise<PersonAccess> {
  const body = await apiFetch<unknown>(`/management/access/users/${enc(userId)}`, {
    fallbackError: 'Não foi possível carregar as permissões da pessoa.',
  });
  return personAccessSchema.parse(body);
}

export async function openException(userId: string, form: ExceptionForm): Promise<PersonAccess> {
  const valid = exceptionFormSchema.parse(form);
  const body = await apiFetch<unknown>(
    `/management/access/users/${enc(userId)}/capabilities/${enc(valid.capacidade)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ concedida: valid.concedida, motivo: valid.motivo }),
      fallbackError: 'Não foi possível registrar a exceção.',
    }
  );
  return personAccessSchema.parse(body);
}

export async function closeException(userId: string, capability: string): Promise<PersonAccess> {
  const body = await apiFetch<unknown>(
    `/management/access/users/${enc(userId)}/capabilities/${enc(capability)}`,
    { method: 'DELETE', fallbackError: 'Não foi possível encerrar a exceção.' }
  );
  return personAccessSchema.parse(body);
}
