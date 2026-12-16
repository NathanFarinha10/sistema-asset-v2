import { PENDENCY_KINDS, type PendencyKind } from '../types/dataPendency.types';

import type { PendencyDraft } from './fromLoadReports';

/**
 * Um achado da ingestão, no formato em que a execução o grava (contrato da fila: este
 * módulo não importa a ingestão, recebe o achado como dado).
 */
export interface IngestionFindingInput {
  file: { id: string; sha256: string; name: string };
  /** A carteira do `<fundo>`; ausente quando o achado é do arquivo inteiro. */
  position?: {
    id: string;
    fundId: string | null;
    fundCnpj: string;
    positionDate: string;
    fundLabel: string;
  };
  /** A execução terminou recusada ou em falha técnica. */
  refused?: boolean;
  finding: {
    code: string;
    severity: 'erro' | 'aviso';
    path: string;
    message: string;
    value?: string;
    details?: Record<string, unknown>;
  };
}

/** O caminho sem os índices (`fundo[1]/acoes[3]/novocampo` → `acoes/novocampo`). */
const layoutPath = (path: string): string =>
  path
    .split('/')
    .filter((part) => !/^fundo\[\d+\]$/.test(part))
    .map((part) => part.replace(/\[\d+\]$/, ''))
    .join('/');

/**
 * Converte os achados da ingestão em itens da fila (função pura). O mesmo problema visto em
 * muitos arquivos abre **uma** pendência: o papel sem cadastro, pela identidade; o campo
 * fora do leiaute, pelo caminho; o fundo e a subclasse, pelo CNPJ e pelo ISIN do header.
 */
export function pendenciesFromIngestion(
  inputs: IngestionFindingInput[],
  options: {
    areaOf: (family: 'cadastro' | 'ingestao' | 'reconciliacao') => string;
    origin: string;
  },
): PendencyDraft[] {
  const drafts = new Map<string, PendencyDraft>();

  for (const { file, position, refused, finding } of inputs) {
    let kind: PendencyKind;
    let discriminator: string;
    let subject: { id: string | null; label: string };
    let fundId: string | null = position?.fundId ?? null;

    if (refused) {
      kind = 'arquivo_recusado';
      discriminator = file.sha256;
      subject = { id: file.id, label: file.name };
    } else if (finding.code === 'fundo_sem_cadastro' && position) {
      kind = 'fundo_sem_cadastro';
      discriminator = position.fundCnpj;
      subject = { id: null, label: position.fundLabel };
    } else if (finding.code === 'classe_nao_casada' && position) {
      kind = 'classe_nao_casada';
      discriminator = `${position.fundCnpj}|${finding.value ?? ''}`;
      subject = { id: position.fundId, label: position.fundLabel };
    } else if (finding.code === 'linha_sem_par' || finding.code === 'linha_em_conflito') {
      kind = finding.code;
      const identity = JSON.stringify(finding.details ?? {});
      discriminator = identity === '{}' ? finding.message : identity;
      subject = { id: position?.id ?? null, label: position?.fundLabel ?? file.name };
    } else if (finding.severity === 'aviso') {
      kind = 'leiaute_a_atualizar';
      discriminator = `${finding.code}|${layoutPath(finding.path)}`;
      subject = { id: file.id, label: file.name };
      fundId = null;
    } else {
      kind = 'leitura_com_erro';
      discriminator = `${file.sha256}|${finding.path}`;
      subject = position
        ? { id: position.id, label: `${position.fundLabel} · ${position.positionDate}` }
        : { id: file.id, label: file.name };
    }

    const dedupeKey = `${kind}|${discriminator}`;
    const existing = drafts.get(dedupeKey);
    if (existing) {
      const seen = existing.details.arquivos as string[];
      if (!seen.includes(file.name)) seen.push(file.name);
      continue;
    }
    const spec = PENDENCY_KINDS[kind];
    drafts.set(dedupeKey, {
      kind,
      subjectType: spec.subjectType,
      subjectId: subject.id,
      subjectLabel: subject.label,
      fundId,
      details: {
        mensagem: finding.message,
        caminho: finding.path,
        ...(finding.value === undefined ? {} : { valor: finding.value }),
        ...(finding.details ?? {}),
        arquivos: [file.name],
      },
      area: options.areaOf(spec.family),
      dedupeKey,
      origin: options.origin,
    });
  }
  return [...drafts.values()];
}
