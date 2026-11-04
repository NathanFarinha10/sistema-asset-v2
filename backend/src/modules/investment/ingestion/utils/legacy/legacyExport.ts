import { z } from 'zod';

import type { IngestionFinding } from '../../types/finding.types';

/**
 * Leitor da exportação do sistema anterior, formato `sistema-asset.carteiras` versão 1
 * (pacote carteiras-reconstrucao). Um arquivo por fundo, JSON Lines: a primeira linha é o
 * cabeçalho do formato; cada linha seguinte é uma carteira, de qualquer origem (XML,
 * memória de cálculo, manual), com o header, todas as linhas e as provisões.
 *
 * Decimais chegam como texto, exatamente como estavam no banco; o leitor confere que são
 * números e os mantém como texto até a gravação.
 */

export const LEGACY_SOURCE = 'sistema_anterior';
export const LEGACY_LAYOUT = 'sistema-asset.carteiras';
export const LEGACY_LAYOUT_VERSION = 1;
export const LEGACY_PARSER_VERSION = '1.0.0';

// O banco anterior serializa valores muito pequenos em notação científica ("2e-8", PU de
// opção quase sem valor): é número, e fica como texto até a gravação.
const decimal = z.string().regex(/^-?\d+(\.\d+)?(e-?\d+)?$/i, 'decimal em texto');
const optionalDecimal = decimal.nullable();
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const party = z.object({ nome: z.string().nullable(), cnpj: z.string().nullable() }).nullable();

const headerLine = z.object({
  tipo: z.literal('cabecalho'),
  formato: z.string(),
  versao: z.number(),
  gerado_em: z.string(),
  fundo_cnpj: z.string().regex(/^\d{14}$/),
  decimais: z.literal('texto'),
});

const lineSchema = z.object({
  ordem: z.number().int(),
  bloco: z.string(),
  segmento: z.string().nullable().optional(),
  codigo: z.string().nullable(),
  isin: z.string().nullable(),
  descricao: z.string(),
  emissor: z.string().nullable(),
  indexador: z.string().nullable(),
  vencimento: isoDay.nullable(),
  quantidade: optionalDecimal,
  pu: optionalDecimal,
  valor: decimal,
  operacao: z.enum(['C', 'V', 'T']).nullable(),
  nocional: optionalDecimal,
  pdd_pct: optionalDecimal,
  nivel_risco: z.string().nullable(),
  raw: z.record(z.string(), z.unknown()).nullable(),
});

const portfolioLine = z.object({
  tipo: z.literal('carteira'),
  id_sistema_anterior: z.string(),
  fundo_cnpj: z.string().regex(/^\d{14}$/),
  classe_chave: z.string(),
  classe_chave_provisoria: z.boolean(),
  isin_header: z.string().nullable(),
  data: isoDay,
  origem: z.enum(['xml', 'memoria', 'manual']),
  arquivo_fonte: z.string().nullable(),
  gerador: z.string().nullable(),
  importada_em: z.string(),
  alterada_em: z.string().nullable(),
  importada_por: z.object({ id: z.string().nullable(), nome: z.string().nullable() }).nullable(),
  substituida_inferido: z.boolean(),
  na_borda_entre_origens: z.boolean(),
  conciliada: z.boolean(),
  // O pacote documenta `por` como texto; a exportação traz `{ id, nome }`. Os dois valem.
  validada: z
    .object({
      por: z
        .union([z.string(), z.object({ id: z.string().nullable(), nome: z.string().nullable() })])
        .nullable(),
      em: z.string().nullable(),
    })
    .nullable(),
  manual: z.unknown().nullable(),
  header: z.object({
    nome_no_arquivo: z.string().nullable(),
    tipo_fundo: z.string().nullable(),
    administrador: party,
    gestor: party,
    custodiante: party,
    cota: decimal,
    quantidade_cotas: decimal,
    pl: decimal,
    ativos: decimal,
    a_receber: optionalDecimal,
    a_pagar: optionalDecimal,
    despesas: z.record(z.string(), z.unknown()).nullable(),
  }),
  linhas: z.array(lineSchema),
  provisoes: z.array(
    z.object({
      ordem: z.number().int(),
      codigo: z.string().nullable(),
      credeb: z.enum(['C', 'D']).nullable(),
      data: isoDay.nullable(),
      valor: optionalDecimal,
    }),
  ),
});

export type LegacyPortfolio = z.infer<typeof portfolioLine>;
export type LegacyLine = LegacyPortfolio['linhas'][number];

export type LegacyParseResult =
  | { status: 'recusado'; findings: IngestionFinding[] }
  | {
      status: 'lido';
      fundCnpj: string;
      generatedAt: string;
      portfolios: LegacyPortfolio[];
      findings: IngestionFinding[];
    };

const zodMessage = (error: z.ZodError) =>
  error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join('.') || 'linha'}: ${issue.message}`)
    .join('; ');

/**
 * Lê um arquivo da exportação. Formato ou versão desconhecidos recusam o arquivo; uma
 * linha de carteira inválida vira achado de erro e fica de fora (as demais entram), nunca
 * dado errado em silêncio.
 */
export function parseLegacyExport(text: string): LegacyParseResult {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const refuse = (message: string): LegacyParseResult => ({
    status: 'recusado',
    findings: [{ code: 'leiaute_desconhecido', severity: 'erro', path: 'linha[1]', message }],
  });
  if (lines.length === 0) return refuse('O arquivo está vazio.');

  let header: z.infer<typeof headerLine>;
  try {
    const parsed = headerLine.safeParse(JSON.parse(lines[0]));
    if (!parsed.success)
      return refuse(`O cabeçalho não é do formato esperado (${zodMessage(parsed.error)}).`);
    header = parsed.data;
  } catch {
    return refuse('A primeira linha não é JSON.');
  }
  if (header.formato !== LEGACY_LAYOUT || header.versao !== LEGACY_LAYOUT_VERSION) {
    return refuse(
      `Formato ${header.formato} versão ${header.versao}; este leitor conhece ${LEGACY_LAYOUT} versão ${LEGACY_LAYOUT_VERSION}.`,
    );
  }

  const portfolios: LegacyPortfolio[] = [];
  const findings: IngestionFinding[] = [];
  lines.slice(1).forEach((line, i) => {
    const path = `linha[${i + 2}]`;
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch {
      findings.push({
        code: 'xml_malformado',
        severity: 'erro',
        path,
        message: 'A linha não é JSON.',
      });
      return;
    }
    const parsed = portfolioLine.safeParse(json);
    if (!parsed.success) {
      findings.push({
        code: 'campo_obrigatorio_ausente',
        severity: 'erro',
        path,
        message: `A carteira não segue o formato (${zodMessage(parsed.error)}).`,
      });
      return;
    }
    if (parsed.data.fundo_cnpj !== header.fundo_cnpj) {
      findings.push({
        code: 'campo_obrigatorio_ausente',
        severity: 'erro',
        path,
        message: `A carteira é do fundo ${parsed.data.fundo_cnpj}, mas o arquivo é do ${header.fundo_cnpj}.`,
      });
      return;
    }
    portfolios.push(parsed.data);
  });

  return {
    status: 'lido',
    fundCnpj: header.fundo_cnpj,
    generatedAt: header.gerado_em,
    portfolios,
    findings,
  };
}
