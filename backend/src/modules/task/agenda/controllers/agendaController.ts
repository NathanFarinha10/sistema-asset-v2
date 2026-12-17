import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { areaLabel, WORK_AREAS } from '@shared/domain/areas';
import { CAPABILITY_LABELS, hasCapability } from '@shared/domain/capabilities';
import { AppError } from '@shared/errors';
import type { ManagerScope } from '@shared/domain/managerScope';
import { ruleOut, type RecurrenceRule } from '@shared/domain/recurrence';

import type { CreateDocumentBody, CreateSeriesBody, OverviewQuery } from '../schemas/agendaSchemas';
import { agendaService, subjectName, type SubjectNames } from '../services/agendaService';
import {
  AGENDA_VERSION,
  DOCUMENT_TYPE_LABELS,
  OBLIGATION_CATEGORIES,
  OBLIGATION_CATEGORY_LABELS,
  OBLIGATION_TEMPLATES,
  DOCUMENT_TYPES,
  DEFAULT_AREA_BY_CATEGORY,
  DEFAULT_LEAD_DAYS,
  EVIDENCE_BY_CATEGORY,
  opensOn,
  type DocumentType,
  type ObligationCategory,
} from '../utils/governance';
import { subjectOf, subjectOfSeries, type Subject, type SubjectIds } from '../utils/subject';
import { DOCUMENT_TYPES_BY_SUBJECT, documentTypeLabel } from '../utils/subjectDocuments';

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Baixar o arquivo da gestora: `editar_cadastro` (como no Cadastro) ou `gerir_agenda`. */
const mayOpenManagerFiles = (req: Parameters<RequestHandler>[0]) =>
  env.authDisabled ||
  (['editar_cadastro', 'gerir_agenda'] as const).some((capability) =>
    hasCapability(req.auth?.permissions ?? [], capability, req.auth?.userId),
  );

/** O sujeito do corpo (a borda já garantiu exatamente um). */
function bodySubject(b: SubjectIds): Subject {
  const subject = subjectOf(b);
  if (!subject) throw new AppError('Informe o fundo, a gestora ou o ativo.', 400);
  return subject;
}
const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

/** Sem o middleware `attachManagerScope`, o escopo é vazio: não enxerga gestora nenhuma. */
const scopeOf = (req: Parameters<RequestHandler>[0]): ManagerScope =>
  req.managerScope ?? { userId: req.auth?.userId ?? '', all: false, managerCnpjs: [] };

function seriesOut(
  s: {
    id: string;
    fundId: string | null;
    managerUnitId: string | null;
    instrumentId: string | null;
    classId: string | null;
    title: string;
    category: string;
    areaSlug: string;
    rule: unknown;
    startsOn: Date;
    endsOn: Date | null;
    leadDays: number;
    notes: string | null;
    templateKey: string | null;
    legacyRef: unknown;
    stoppedAt: Date | null;
  },
  names: SubjectNames,
) {
  const subject = subjectOfSeries(s);
  return {
    id: s.id,
    sujeito: { tipo: subject.kind, id: subject.id, nome: subjectName(names, s) },
    fundo_id: s.fundId,
    fundo_nome: s.fundId ? (names.funds.get(s.fundId)?.name ?? null) : null,
    classe_id: s.classId,
    titulo: s.title,
    categoria: s.category,
    categoria_nome: OBLIGATION_CATEGORY_LABELS[s.category as ObligationCategory] ?? s.category,
    area: s.areaSlug,
    area_nome: areaLabel(s.areaSlug),
    regra: ruleOut(s.rule as RecurrenceRule),
    inicio: iso(s.startsOn),
    fim: iso(s.endsOn),
    antecedencia_dias_uteis: s.leadDays,
    observacoes: s.notes,
    modelo: s.templateKey,
    origem: s.legacyRef ? 'sistema_anterior' : 'plataforma',
    encerrada_em: s.stoppedAt?.toISOString() ?? null,
  };
}

function documentOut(
  d: Awaited<ReturnType<typeof agendaService.documents>>['rows'][number],
  names: Map<string, { name: string }>,
  people: Map<string, string>,
) {
  return {
    id: d.id,
    fundo_id: d.fundId,
    fundo_nome: names.get(d.fundId)?.name ?? null,
    classe_id: d.classId,
    grupo: d.group,
    tipo: d.type,
    tipo_nome: DOCUMENT_TYPE_LABELS[d.type as DocumentType] ?? d.type,
    titulo: d.title,
    data_ref: iso(d.refDate),
    resumo: d.summary,
    contraparte: d.counterparty,
    vigencia_inicio: iso(d.validFrom),
    vigencia_fim: iso(d.validTo),
    protocolo: d.protocol,
    ocorrencia_id: d.occurrenceId,
    arquivo: d.fileSha256
      ? { nome: d.fileName, tamanho: d.fileSize, tipo: d.fileType, sha256: d.fileSha256 }
      : null,
    guardado_por: d.createdBy ? (people.get(d.createdBy) ?? null) : null,
    guardado_em: d.createdAt.toISOString(),
    retirado_em: d.withdrawnAt?.toISOString() ?? null,
    motivo_retirada: d.withdrawReason,
  };
}

/** As opções da tela (categorias, tipos de documento, modelos), para ela não repetir listas. */
export const getOptions: RequestHandler = async (req, res, next) => {
  try {
    const scope = scopeOf(req);
    const [funds, others] = await Promise.all([
      agendaService.funds(scope),
      agendaService.filterSubjects(scope),
    ]);
    res.json({
      fundos: funds.map((f) => ({ id: f.fundId, nome: f.name })),
      // Para o filtro da Agenda da casa: as gestoras e os ativos que têm evento.
      gestoras: others.managers.map((m) => ({ id: m.id, nome: m.name })),
      ativos_com_evento: others.assets.map((a) => ({ id: a.id, nome: a.name })),
      areas: WORK_AREAS.map((a) => ({ area: a.slug, nome: areaLabel(a.slug) })),
      versao: AGENDA_VERSION,
      antecedencia_padrao: DEFAULT_LEAD_DAYS,
      categorias: OBLIGATION_CATEGORIES.map((c) => ({
        codigo: c,
        nome: OBLIGATION_CATEGORY_LABELS[c],
        area_padrao: DEFAULT_AREA_BY_CATEGORY[c],
        evidencia: EVIDENCE_BY_CATEGORY[c],
      })),
      tipos_documento: DOCUMENT_TYPES.map((t) => ({
        codigo: t,
        nome: DOCUMENT_TYPE_LABELS[t],
        contrato: t.startsWith('contrato_'),
      })),
      // Gestora e ativo: sem contrato (a validade vale para qualquer tipo) e sempre com arquivo.
      tipos_documento_gestora: DOCUMENT_TYPES_BY_SUBJECT.gestora.map((t) => ({
        codigo: t,
        nome: documentTypeLabel('gestora', t),
      })),
      tipos_documento_ativo: DOCUMENT_TYPES_BY_SUBJECT.ativo.map((t) => ({
        codigo: t,
        nome: documentTypeLabel('ativo', t),
      })),
      modelos: OBLIGATION_TEMPLATES.length,
    });
  } catch (error) {
    next(error);
  }
};

/** Atividades › Agenda: o que vence na janela, com o atrasado na frente. */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as OverviewQuery;
    const o = await agendaService.overview({
      from: q.de,
      to: q.ate,
      subject: subjectOf(q),
      now: new Date(),
      scope: scopeOf(req),
    });
    const people = await agendaService.userNames(o.occurrences.map((x) => x.closedBy));
    res.json({
      agenda: {
        hoje: o.today,
        de: q.de,
        ate: q.ate,
        ocorrencias: o.occurrences.map((x) => {
          const due = iso(x.dueDate) as string;
          return {
            id: x.id,
            vencimento: due,
            abre_na_fila_em: opensOn(due, x.series.leadDays),
            situacao: x.status,
            atrasada: x.status === 'pendente' && due < o.today,
            item_fila_id: x.queueItemId,
            fechada_em: x.closedAt?.toISOString() ?? null,
            fechada_por: x.closedBy ? (people.get(x.closedBy) ?? null) : null,
            observacao: x.closeNote,
            evidencias: [...x.evidence, ...x.managerEvidence, ...x.instrumentEvidence].map((e) => ({
              id: e.id,
              titulo: e.title,
              tipo: e.type,
              arquivo: e.fileName,
            })),
            obrigacao: seriesOut(x.series, o.names),
          };
        }),
        contratos: o.contracts.map((c) => ({
          id: c.id,
          fundo_id: c.fundId,
          fundo_nome: o.names.funds.get(c.fundId)?.name ?? null,
          titulo: c.title,
          tipo_nome: DOCUMENT_TYPE_LABELS[c.type as DocumentType] ?? c.type,
          contraparte: c.counterparty,
          vigencia_fim: iso(c.validTo),
          situacao: c.validity.status,
          dias: c.validity.days,
        })),
        liquidacoes: o.settlements.map((s) => ({
          id: s.id,
          fundo_id: s.fundId,
          fundo_nome: s.fundId ? (o.names.funds.get(s.fundId)?.name ?? null) : null,
          tipo: s.kind,
          data: s.date,
          descricao: s.description,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Governança › Histórico (fundo, gestora ou ativo): tudo que já aconteceu na agenda e nos documentos. */
export const getHistory: RequestHandler = async (req, res, next) => {
  try {
    const subject = subjectOf(req.query as SubjectIds);
    if (!subject) throw new AppError('Informe o fundo, a gestora ou o ativo.', 400);
    const entries = await agendaService.history(subject, scopeOf(req));
    res.json({
      historico: entries.map((e) => ({
        id: e.id,
        tipo: e.kind,
        data: e.date,
        titulo: e.title,
        detalhe: e.detail,
        situacao: e.status,
        grupo: e.group,
        responsavel: e.actor,
        registrado_em: e.recordedAt,
        observacao: e.note,
        arquivo: e.hasFile ? { nome: e.fileName } : null,
        validade: e.validUntil,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getSeries: RequestHandler = async (req, res, next) => {
  try {
    const { rows, names } = await agendaService.series(
      subjectOf(req.query as SubjectIds),
      scopeOf(req),
    );
    res.json({
      obrigacoes: rows.map((s) => ({ ...seriesOut(s, names), pendentes: s._count.occurrences })),
    });
  } catch (error) {
    next(error);
  }
};

export const postSeries: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateSeriesBody;
    const s = await agendaService.createSeries(
      {
        subject: bodySubject(b),
        classId: b.classe_id,
        title: b.titulo,
        category: b.categoria,
        areaSlug: b.area,
        rule: b.regra,
        startsOn: b.inicio,
        endsOn: b.fim,
        leadDays: b.antecedencia_dias_uteis,
        notes: b.observacoes,
        templateKey: b.modelo,
      },
      actor(req),
      scopeOf(req),
    );
    res.status(201).json({ id: s.id });
  } catch (error) {
    next(error);
  }
};

export const postStopSeries: RequestHandler = async (req, res, next) => {
  try {
    const canceled = await agendaService.stopSeries(
      String(req.params.id),
      (req.body as { motivo: string }).motivo,
      actor(req),
      scopeOf(req),
    );
    res.json({ ocorrencias_canceladas: canceled });
  } catch (error) {
    next(error);
  }
};

export const postCloseOccurrence: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as { situacao: 'cumprida' | 'cancelada'; observacao: string | null };
    await agendaService.closeOccurrence(
      String(req.params.id),
      b.situacao,
      b.observacao,
      actor(req),
      scopeOf(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const getTemplates: RequestHandler = async (req, res, next) => {
  try {
    const fundId = (req.query as { fundo_id: string }).fundo_id;
    const t = await agendaService.templates(fundId, scopeOf(req));
    res.json({
      perfil: t.profile,
      aviso: 'Sugestão do sistema anterior, a confirmar pelo compliance.',
      modelos: t.templates.map((m) => ({
        codigo: m.key,
        titulo: m.title,
        categoria: m.category,
        categoria_nome: OBLIGATION_CATEGORY_LABELS[m.category],
        area_padrao: DEFAULT_AREA_BY_CATEGORY[m.category],
        regra: ruleOut(m.rule),
        dica: m.hint,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postSync: RequestHandler = async (_req, res, next) => {
  try {
    const r = await agendaService.sync();
    res.json({ ocorrencias_criadas: r.created, itens_abertos: r.opened });
  } catch (error) {
    next(error);
  }
};

export const getDocuments: RequestHandler = async (req, res, next) => {
  try {
    const fundId = (req.query as { fundo_id?: string }).fundo_id;
    const { rows, names } = await agendaService.documents(fundId, scopeOf(req));
    const people = await agendaService.userNames(rows.map((d) => d.createdBy));
    res.json({ documentos: rows.map((d) => documentOut(d, names, people)) });
  } catch (error) {
    next(error);
  }
};

export const postDocument: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateDocumentBody;
    const file = req.file
      ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
      : null;
    const d = await agendaService.createDocument(
      {
        subject: bodySubject(b),
        classId: b.classe_id,
        type: b.tipo,
        title: b.titulo,
        refDate: b.data_ref,
        summary: b.resumo,
        counterparty: b.contraparte,
        validFrom: b.vigencia_inicio,
        validTo: b.vigencia_fim,
        protocol: b.protocolo,
        occurrenceId: b.ocorrencia_id,
      },
      file,
      actor(req),
      scopeOf(req),
    );
    res.status(201).json({ id: d.id });
  } catch (error) {
    next(error);
  }
};

export const getDocumentFile: RequestHandler = async (req, res, next) => {
  try {
    const f = await agendaService.documentFile(String(req.params.id), scopeOf(req));
    // O arquivo da gestora segue a regra do Cadastro: só quem edita o cadastro ou gere a agenda.
    if (f.kind === 'gestora' && !mayOpenManagerFiles(req)) {
      throw new AppError(
        `Seu papel não permite ${CAPABILITY_LABELS.editar_cadastro}. Fale com o Administrador.`,
        403,
        { code: 'SEM_PERMISSAO' },
      );
    }
    res.setHeader('Content-Type', f.type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    );
    res.send(f.bytes);
  } catch (error) {
    next(error);
  }
};

export const postWithdrawDocument: RequestHandler = async (req, res, next) => {
  try {
    await agendaService.withdrawDocument(
      String(req.params.id),
      (req.body as { motivo: string }).motivo,
      actor(req),
      scopeOf(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
