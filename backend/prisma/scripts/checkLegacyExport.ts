/**
 * Confere a exportação do sistema anterior (`sistema-asset.carteiras` v1) contra o próprio
 * gabarito, sem gravar nada: cada arquivo contra o sha256 do `manifesto.json`, e por fundo
 * o número de carteiras e a soma de controle do PL contra o `resumo.json` (pacote
 * carteiras-reconstrucao, seção 5).
 *
 * Uso:
 *   npm run investment:check-legacy-export -- <pasta exportacao>
 *
 * A pasta é a `exportacao/` do zip de dados (com `carteiras/`, `manifesto.json` e
 * `resumo.json`). A soma é feita em centavos inteiros, sem ponto flutuante.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseLegacyExport } from '../../src/modules/investment/ingestion/utils/legacy/legacyExport';

const toCents = (decimal: string): bigint => {
  const negative = decimal.startsWith('-');
  const [int, frac = ''] = decimal.replace('-', '').split('.');
  const cents = BigInt(int) * 100n + BigInt((frac + '00').slice(0, 2));
  return negative ? -cents : cents;
};
const fromCents = (cents: bigint): string => {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  return `${negative ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
};

interface Manifest {
  arquivos: { arquivo: string; sha256: string; linhas: number }[];
}
interface Summary {
  por_fundo: { fundo_cnpj: string; carteiras: number; soma_pl: string }[];
}

function main(): void {
  const dir = process.argv[2];
  if (!dir) throw new Error('Informe a pasta exportacao/ do zip de dados.');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifesto.json'), 'utf8')) as Manifest;
  const summary = JSON.parse(readFileSync(join(dir, 'resumo.json'), 'utf8')) as Summary;

  let failures = 0;
  let portfolios = 0;
  let lines = 0;
  for (const expected of summary.por_fundo) {
    const name = `carteiras/${expected.fundo_cnpj}.jsonl`;
    const bytes = readFileSync(join(dir, name));
    const sha = createHash('sha256').update(bytes).digest('hex');
    const listed = manifest.arquivos.find((a) => a.arquivo === name);
    const result = parseLegacyExport(bytes.toString('utf8'));
    if (result.status !== 'lido') {
      console.log(`✗ ${name}: recusado — ${result.findings[0]?.message}`);
      failures += 1;
      continue;
    }
    const sum = result.portfolios.reduce((total, p) => total + toCents(p.header.pl), 0n);
    portfolios += result.portfolios.length;
    lines += result.portfolios.reduce((n, p) => n + p.linhas.length, 0);
    const ok =
      listed?.sha256 === sha &&
      result.findings.length === 0 &&
      result.portfolios.length === expected.carteiras &&
      fromCents(sum) === expected.soma_pl;
    if (!ok) failures += 1;
    console.log(
      `${ok ? '✓' : '✗'} ${expected.fundo_cnpj}: ${result.portfolios.length}/${expected.carteiras} carteiras · ` +
        `soma ${fromCents(sum)} / ${expected.soma_pl} · sha ${listed?.sha256 === sha ? 'confere' : 'DIVERGE'} · ` +
        `${result.findings.length} achados`,
    );
  }
  console.log(JSON.stringify({ carteiras: portfolios, linhas: lines, falhas: failures }));
  if (failures > 0) process.exitCode = 1;
}

main();
