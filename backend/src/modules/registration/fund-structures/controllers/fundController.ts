import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import { getManagerScope } from '../../../../api/middlewares';
import type { FundSnapshot } from '../repositories/fundReadRepository';
import { structuringDraftSource } from '../repositories/structuringDraftRepository';
import type { FundDetailQuery, ListFundsQuery } from '../schemas/fundSchemas';
import { fundService } from '../services/fundService';
import { isClassClosed, type FundIssue } from '../utils/fundCatalog';
import { venueOf } from '../utils/fundEdit';
import { draftFromStructuring } from '../utils/structuringDraft';

import {
  presentAccount,
  presentClassSheet,
  presentEffectiveSheet,
  presentFundSheet,
} from './sheetContract';

/** O rascunho do Novo fundo a partir de um fundo em estruturação de Oportunidades. */
export const getFundDraft: RequestHandler = async (req, res, next) => {
  try {
    const { estruturacao } = req.query as unknown as { estruturacao: string };
    const source = await structuringDraftSource(estruturacao);
    if (!source) {
      throw new AppError('Fundo em estruturação não encontrado.', 404, {
        code: 'ESTRUTURACAO_NAO_ENCONTRADA',
      });
    }
    if (source.fundId) {
      throw new AppError('Este fundo em estruturação já tem fundo no Cadastro.', 409, {
        code: 'ESTRUTURACAO_COM_FUNDO',
      });
    }
    const draft = draftFromStructuring(source);
    res.json({
      estruturacao_id: draft.structuringId,
      nome: draft.name,
      taxa_gestao: draft.managementFee,
      prestadores: Object.fromEntries(
        Object.entries(draft.providers).map(([role, p]) => [role, { cnpj: p.cnpj, nome: p.name }]),
      ),
    });
  } catch (error) {
    next(error);
  }
};

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

const toClass = (fundClass: FundSnapshot['classes'][number], validAt: Date) => ({
  id: fundClass.id,
  nome: fundClass.name,
  tipo: fundClass.kind,
  origem_do_tipo: fundClass.kindSource,
  encerrada: isClassClosed(fundClass, validAt),
  vigente_desde: day(fundClass.validFrom),
  vigente_ate: day(fundClass.validTo),
  taxas: {
    gestao: fundClass.managementFee,
    administracao: fundClass.administrationFee,
    custodia: fundClass.custodyFee,
  },
  ficha: presentClassSheet(fundClass.sheet),
  identificadores: fundClass.identifiers.map((i) => ({
    tipo: i.kind,
    valor: i.value,
    fonte: i.source,
  })),
});

const toListItem = (fund: FundSnapshot & { issues: FundIssue[] }, validAt: Date) => ({
  id: fund.id,
  cnpj: fund.cnpj,
  nome: fund.name,
  tipo_anbima: fund.anbimaTypeCode,
  // O tipo do fundo na lista (FII, Multimercado...): a classe ANBIMA da ficha, sem inferir do código.
  classe_anbima: fund.sheet.anbimaClass,
  gestora: fund.managerCnpj ? { cnpj: fund.managerCnpj, nome: fund.managerName } : null,
  administrador:
    fund.administratorName || fund.administratorCnpj
      ? { cnpj: fund.administratorCnpj, nome: fund.administratorName }
      : null,
  classes_ativas: fund.classes.filter((c) => !isClassClosed(c, validAt)).length,
  classes_encerradas: fund.classes.filter((c) => isClassClosed(c, validAt)).length,
  pendencias: fund.issues,
});

export const listFunds: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListFundsQuery;
    const result = await fundService.list(query, new Date(), await getManagerScope(req));
    res.json({
      fundos: result.items.map((fund) => toListItem(fund, result.validAt)),
      pendencias: result.issueCounts,
    });
  } catch (error) {
    next(error);
  }
};

/** Os usuários que se pode escolher como gestor do fundo (a lista do seletor da ficha). */
export const listFundUsers: RequestHandler = async (_req, res, next) => {
  try {
    const users = await fundService.users();
    res.json({ usuarios: users.map((u) => ({ id: u.id, nome: u.name })) });
  } catch (error) {
    next(error);
  }
};

export const getFund: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundDetailQuery;
    const fund = await fundService.detail(req.params.id, query, new Date());
    res.json({
      fundo: {
        ...toListItem(fund, fund.validAt),
        custodiante:
          fund.custodianName || fund.custodianCnpj
            ? { cnpj: fund.custodianCnpj, nome: fund.custodianName }
            : null,
        auditor: fund.auditorCnpj ? { cnpj: fund.auditorCnpj, nome: fund.auditorName } : null,
        escriturador: fund.registrarCnpj
          ? { cnpj: fund.registrarCnpj, nome: fund.registrarName }
          : null,
        distribuidor: fund.distributorCnpj
          ? { cnpj: fund.distributorCnpj, nome: fund.distributorName }
          : null,
        prazos: {
          aplicacao_cotizacao: fund.applicationQuotaDays,
          aplicacao_liquidacao: fund.applicationSettlementDays,
          resgate_cotizacao: fund.redemptionQuotaDays,
          resgate_liquidacao: fund.redemptionSettlementDays,
          contagem: fund.termsDayCount,
        },
        listado: fund.listed,
        listagem: venueOf(fund.listed, fund.listingVenue),
        gestor_usuario: fund.portfolioManager
          ? { id: fund.portfolioManager.id, nome: fund.portfolioManager.name }
          : null,
        ticker: fund.ticker,
        condominio: fund.condominium,
        taxas: {
          gestao: fund.managementFee,
          administracao: fund.administrationFee,
          custodia: fund.custodyFee,
        },
        ficha: presentFundSheet(fund.sheet),
        contas: fund.accounts.map(presentAccount),
        vigente_desde: day(fund.validFrom),
        conhecido_desde: fund.knownFrom.toISOString(),
        fontes_dos_campos: fund.fieldSources,
        nomes_por_fonte: fund.labels.map((l) => ({
          nome: l.value,
          fonte: l.source,
          visto_desde: day(l.firstSeenOn),
          visto_ate: day(l.lastSeenOn),
        })),
        classes: fund.classes.map((c) => ({
          ...toClass(c, fund.validAt),
          ficha_efetiva: presentEffectiveSheet(
            {
              managementFee: fund.managementFee,
              administrationFee: fund.administrationFee,
              custodyFee: fund.custodyFee,
              terms: {
                applicationQuotaDays: fund.applicationQuotaDays,
                applicationSettlementDays: fund.applicationSettlementDays,
                redemptionQuotaDays: fund.redemptionQuotaDays,
                redemptionSettlementDays: fund.redemptionSettlementDays,
                termsDayCount: fund.termsDayCount,
              },
              sheet: fund.sheet,
            },
            {
              managementFee: c.managementFee,
              administrationFee: c.administrationFee,
              custodyFee: c.custodyFee,
              sheet: c.sheet,
            },
          ),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
