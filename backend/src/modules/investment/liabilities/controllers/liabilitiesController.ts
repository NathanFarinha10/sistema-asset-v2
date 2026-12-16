import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import { env } from '@shared/config/env';
import { hasCapability } from '@shared/domain/capabilities';
import { formatCnpj } from '@shared/domain/cnpj';
import { formatCpf, maskCpf } from '@shared/domain/cpf';

import type { AnnulBody, DateQuery, MovementBody } from '../schemas/liabilitiesSchemas';
import { liabilitiesService } from '../services/liabilitiesService';
import {
  FULL_COVERAGE_PCT,
  LIABILITIES_METHOD_VERSION,
  MOVEMENT_KIND_LABELS,
  MOVEMENT_KINDS,
  type MovementKind,
} from '../utils/liabilities';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const can = (req: Req, capability: 'ver_passivo' | 'editar_cadastro') =>
  env.authDisabled || hasCapability(req.auth?.permissions ?? [], capability, req.auth?.userId);
const round = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

/** O documento: inteiro só para quem edita o cadastro (como em Pessoas). */
function documentOut(kind: string, document: string | null, full: boolean) {
  if (!document) return null;
  if (kind === 'pj') return formatCnpj(document);
  return full ? formatCpf(document) : maskCpf(document);
}

type Summary = Awaited<ReturnType<typeof liabilitiesService.overview>>['rows'][number];

const summaryOut = (r: Summary) => ({
  classe_id: r.cls.classId,
  classe: r.cls.className,
  fundo_id: r.cls.fundId,
  fundo: r.cls.fundName,
  carteira: r.portfolio
    ? {
        data: r.portfolio.date,
        fonte: r.portfolio.source,
        cotas: r.portfolio.quotaCount,
        cota: r.portfolio.quotaValue,
        pl: r.portfolio.netAssets,
      }
    : null,
  cotistas_com_papel: r.openRoles.length,
  cotistas_com_posicao: r.conc.holders.length,
  cotas_lancadas: round(r.conc.registeredQuotas, 6),
  cobertura_pct: r.conc.coveragePct === null ? null : round(r.conc.coveragePct),
  cadastro_completo: r.conc.complete,
  maior_pct: round(r.conc.largestPct),
  top5_pct: round(r.conc.top5Pct),
  hhi: round(r.conc.hhi, 6),
  movimentacoes: r.movements.filter((m) => !m.annulled).length,
});

export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as DateQuery;
    const r = await liabilitiesService.overview(await getManagerScope(req), q.data ?? null);
    res.json({
      passivo: {
        versao: LIABILITIES_METHOD_VERSION,
        data: r.date,
        cobertura_completa_pct: FULL_COVERAGE_PCT,
        ve_nomes: can(req, 'ver_passivo'),
        tipos: MOVEMENT_KINDS.map((id) => ({ id, nome: MOVEMENT_KIND_LABELS[id] })),
        classes: r.rows.map(summaryOut),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getClass: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const q = req.query as unknown as DateQuery;
    const names = can(req, 'ver_passivo');
    const fullDoc = can(req, 'editar_cadastro');
    const d = await liabilitiesService.classDetail(
      await getManagerScope(req),
      req.params.id,
      q.data ?? null,
      names,
    );
    const quotaValue = d.portfolio?.quotaValue ?? null;
    const pctOf = new Map(d.conc.holders.map((h) => [h.roleId, h.pct]));
    const roleOut = (roleId: string, index: number) => {
      const role = d.roles.find((r) => r.roleId === roleId);
      const person = role ? d.people.get(role.personId) : undefined;
      const distributor = role?.distributorId ? d.people.get(role.distributorId) : undefined;
      return names && role
        ? {
            papel_id: roleId,
            pessoa_id: role.personId,
            nome: person?.name ?? '—',
            documento: person ? documentOut(person.kind, person.document, fullDoc) : null,
            distribuidor: distributor?.name ?? null,
            conta: role.accountRef,
            perfil_investidor: role.investorProfile,
            suitability: role.suitability,
            papel_desde: role.validFrom,
            papel_ate: role.validTo,
          }
        : { papel_id: names ? roleId : null, nome: `Cotista ${index + 1}` };
    };
    res.json({
      classe: {
        ...summaryOut(d),
        data: d.date,
        ve_nomes: names,
        cotistas: d.conc.holders.map((h, index) => {
          const p = d.positions.get(h.roleId);
          return {
            ...roleOut(h.roleId, index),
            cotas: round(h.quotas, 6),
            valor: quotaValue === null ? null : round(h.quotas * quotaValue, 2),
            pct: round(pctOf.get(h.roleId) ?? 0),
            aplicado: p ? round(p.applied, 2) : 0,
            resgatado: p ? round(p.redeemed, 2) : 0,
            come_cotas: p ? round(p.taxed, 2) : 0,
            primeira: p?.firstDate ?? null,
            ultima: p?.lastDate ?? null,
          };
        }),
        papeis_sem_posicao: names
          ? d.roles
              .filter(
                (r) =>
                  (r.validTo === null || r.validTo >= d.date) &&
                  !d.conc.holders.some((h) => h.roleId === r.roleId),
              )
              .map((r, index) => roleOut(r.roleId, index))
          : [],
        movimentacoes: names
          ? d.movements.map((m) => {
              const role = d.roles.find((r) => r.roleId === m.roleId);
              return {
                id: m.id,
                papel_id: m.roleId,
                cotista: role ? (d.people.get(role.personId)?.name ?? '—') : '—',
                tipo: m.kind,
                tipo_nome: MOVEMENT_KIND_LABELS[m.kind as MovementKind] ?? m.kind,
                data_de_cotizacao: m.quotationDate,
                data_de_liquidacao: m.settlementDate,
                cotas: m.quotas,
                valor: m.amount,
                cota: m.quotaValue,
                fonte: m.source,
                observacao: m.note,
                lancada_por: m.createdBy ? (d.users.get(m.createdBy) ?? null) : null,
                lancada_em: m.createdAt.toISOString(),
                anulada: m.annulled,
                anulada_em: m.annulledAt?.toISOString() ?? null,
                anulada_por: m.annulledBy ? (d.users.get(m.annulledBy) ?? null) : null,
                motivo_da_anulacao: m.annulReason,
              };
            })
          : [],
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postMovement: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as MovementBody;
    const id = await liabilitiesService.createMovement(
      await getManagerScope(req),
      {
        roleId: b.papel_id,
        kind: b.tipo,
        quotationDate: b.data_de_cotizacao,
        settlementDate: b.data_de_liquidacao,
        quotas: b.cotas,
        amount: b.valor,
        quotaValue: b.cota,
        note: b.observacao,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postAnnul: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as AnnulBody;
    await liabilitiesService.annulMovement(
      await getManagerScope(req),
      req.params.id,
      b.motivo,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
