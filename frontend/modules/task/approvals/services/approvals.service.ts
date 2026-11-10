import { apiFetch } from '@/shared/lib/api';

import {
  approvalListSchema,
  type ApprovalDecision,
  type ApprovalList,
  type ApprovalView,
} from '../schemas/approvals.schemas';

const BASE = '/task/approvals';

export async function listApprovals(view: ApprovalView): Promise<ApprovalList> {
  const body = await apiFetch<unknown>(`${BASE}?visao=${view}`, {
    fallbackError: 'Não foi possível carregar os pedidos.',
  });
  return approvalListSchema.parse(body);
}

export async function decideApproval(
  id: string,
  decisao: ApprovalDecision,
  observacao: string | null
): Promise<void> {
  await apiFetch<unknown>(`${BASE}/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decisao, observacao }),
    fallbackError: 'Não foi possível registrar a decisão.',
  });
}
