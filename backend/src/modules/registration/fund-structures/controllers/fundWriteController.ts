import type { RequestHandler } from 'express';

import { domainEvents } from '@shared/events/domainEvents';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  ClassKindBody,
  CreateAccountBody,
  CreateClassBody,
  CreateFundBody,
  LabelBody,
  UpdateAccountBody,
  UpdateClassBody,
  UpdateFundBody,
} from '../schemas/fundSchemas';
import { accountService } from '../services/accountService';
import { fundScopeService } from '../services/fundScopeService';
import { fundWriteService } from '../services/fundWriteService';
import type { ClassPatch, FundPatch, Provider } from '../utils/fundEdit';

import {
  toAccountFields,
  toAccountPatch,
  toClassSheetPatch,
  toFundSheetPatch,
} from './sheetContract';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);
const num = (value: { toNumber(): number } | null): number | null =>
  value === null ? null : value.toNumber();

type ProviderBody = { cnpj: string | null; nome: string | null } | null | undefined;

/** Do contrato para a edição: ausente continua ausente; `null` limpa o prestador inteiro. */
const toProvider = (body: ProviderBody): Provider | undefined =>
  body === undefined
    ? undefined
    : body === null
      ? { cnpj: null, name: null }
      : { cnpj: body.cnpj, name: body.nome };

const toFundPatch = (body: Omit<UpdateFundBody, 'confirmar'>): FundPatch => ({
  name: body.nome,
  anbimaTypeCode: body.tipo_anbima,
  manager: toProvider(body.gestora),
  administrator: toProvider(body.administrador),
  custodian: toProvider(body.custodiante),
  auditor: toProvider(body.auditor),
  registrar: toProvider(body.escriturador),
  distributor: toProvider(body.distribuidor),
  listed: body.listado,
  listingVenue: body.listagem,
  ticker: body.ticker,
  portfolioManagerUserId: body.gestor_usuario_id,
  condominium: body.condominio,
  managementFee: body.taxas?.gestao,
  administrationFee: body.taxas?.administracao,
  custodyFee: body.taxas?.custodia,
  applicationQuotaDays: body.prazos?.aplicacao_cotizacao,
  applicationSettlementDays: body.prazos?.aplicacao_liquidacao,
  redemptionQuotaDays: body.prazos?.resgate_cotizacao,
  redemptionSettlementDays: body.prazos?.resgate_liquidacao,
  termsDayCount: body.prazos?.contagem,
  sheet: toFundSheetPatch(body.ficha),
});

const toClassFees = (
  fees: CreateClassBody['taxas'],
): Pick<ClassPatch, 'managementFee' | 'administrationFee' | 'custodyFee'> => ({
  managementFee: fees?.gestao,
  administrationFee: fees?.administracao,
  custodyFee: fees?.custodia,
});

export const createFund: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateFundBody;
    // Quem não vê todas as gestoras só cria fundo numa gestora de que faz parte.
    fundScopeService.assertManagerChoice(
      await getManagerScope(req),
      body.gestora ? body.gestora.cnpj : null,
    );
    const id = await fundWriteService.create(
      {
        cnpj: body.cnpj,
        patch: { ...toFundPatch(body), name: body.nome },
        singleClass: body.classe_unica,
        validFrom: body.vigente_desde ?? null,
      },
      actor(req),
    );
    if (body.estruturacao_id) {
      await domainEvents.emit('cadastro.fundo_criado_da_estruturacao', {
        fundId: id,
        structuringId: body.estruturacao_id,
      });
    }
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updateFund: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateFundBody;
    // Trocar ou limpar a gestora também respeita o escopo (ausente não muda).
    fundScopeService.assertManagerChoice(
      await getManagerScope(req),
      body.gestora === undefined ? undefined : (body.gestora?.cnpj ?? null),
    );
    const result = await fundWriteService.update(
      req.params.id,
      toFundPatch(body),
      body.confirmar,
      body.vigente_desde ?? null,
      actor(req),
    );
    res.json({ grupos_alterados: result.changed });
  } catch (error) {
    next(error);
  }
};

export const getFundHistory: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const h = await fundWriteService.history(req.params.id);
    const who = (id: string | null) => (id ? (h.people.get(id) ?? null) : null);
    const span = (v: {
      validFrom: Date;
      validTo: Date | null;
      knownFrom: Date;
      knownTo: Date | null;
      recordedBy: string | null;
    }) => ({
      vigente_desde: day(v.validFrom),
      vigente_ate: day(v.validTo),
      conhecido_desde: v.knownFrom.toISOString(),
      conhecido_ate: v.knownTo?.toISOString() ?? null,
      por: who(v.recordedBy),
    });
    res.json({
      criado_a_mao: h.manual,
      historico: h.versions.map((v) => ({
        nome: v.name,
        gestora: v.managerName ?? v.managerCnpj,
        administrador: v.administratorName ?? v.administratorCnpj,
        taxas: {
          gestao: num(v.managementFee),
          administracao: num(v.administrationFee),
          custodia: num(v.custodyFee),
        },
        ...span(v),
      })),
      historico_classes: h.classes.map((v) => ({
        classe_id: v.classId,
        nome: v.name,
        tipo: v.kind,
        origem_do_tipo: v.kindSource,
        ...span(v),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const createClass: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CreateClassBody;
    const id = await fundWriteService.createClass(
      req.params.id,
      {
        name: body.nome,
        kind: body.tipo,
        isin: body.isin ?? null,
        validFrom: body.vigente_desde ?? null,
        fees: toClassFees(body.taxas),
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updateClass: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateClassBody;
    const result = await fundWriteService.updateClass(
      req.params.id,
      { name: body.nome, ...toClassFees(body.taxas), sheet: toClassSheetPatch(body.ficha) },
      body.isin ?? null,
      actor(req),
    );
    res.json({ campos_alterados: result.changed });
  } catch (error) {
    next(error);
  }
};

export const endClass: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as { encerrada_em: string };
    await fundWriteService.endClass(req.params.id, body.encerrada_em, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const requestClassKind: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as ClassKindBody;
    const r = await fundWriteService.requestKindChange(
      req.params.id,
      body.tipo,
      body.motivo,
      actor(req),
    );
    res.status(202).json({ pedido: { id: r.requestId } });
  } catch (error) {
    next(error);
  }
};

export const endFund: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await fundWriteService.end(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const addFundLabel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as LabelBody;
    const id = await fundWriteService.addFundLabel(
      req.params.id,
      body.valor,
      body.fonte,
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const addClassLabel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as LabelBody;
    const id = await fundWriteService.addClassLabel(
      req.params.id,
      body.valor,
      body.fonte,
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const endFundIdentifier: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await fundWriteService.endIdentifier('fundo', req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const endClassIdentifier: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await fundWriteService.endIdentifier('classe', req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------ contas ------------------------------------ */

export const createAccount: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CreateAccountBody;
    const id = await accountService.create(req.params.id, toAccountFields(body), actor(req));
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updateAccount: RequestHandler<{ id: string; contaId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const body = req.body as UpdateAccountBody;
    const result = await accountService.update(
      req.params.id,
      req.params.contaId,
      toAccountPatch(body),
      actor(req),
    );
    res.json({ campos_alterados: result.changed });
  } catch (error) {
    next(error);
  }
};

export const endAccount: RequestHandler<{ id: string; contaId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const body = req.body as { encerrada_em: string };
    await accountService.end(req.params.id, req.params.contaId, body.encerrada_em);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
