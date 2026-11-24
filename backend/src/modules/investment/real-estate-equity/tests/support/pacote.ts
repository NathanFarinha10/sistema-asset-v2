import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { EquityProject } from '../../utils/dashboard';
import { parseLegacyExport } from '../../utils/legacyExportReader';
import { planEquityImport } from '../../utils/legacyImport';

/**
 * Os 29 empreendimentos reais do pacote real-estate-equity, prontos para os testes de aceitação:
 * a exportação inteira do sistema anterior passa pelo planejador da importação (que descarta o
 * ruído e confere as rubricas) e vira `EquityProject`. O `npm test` roda de `backend/`; o pacote
 * mora na raiz do repositório, ao lado.
 */
const folder = resolve(process.cwd(), '..', 'docs/migracao/pacotes/real-estate-equity/exportacao');

export const readPacoteFile = (name: string): string => readFileSync(join(folder, name), 'utf8');

const exported = parseLegacyExport(readPacoteFile);
export const pacotePlan = planEquityImport(exported);
export const pacoteReferenceDate = pacotePlan.referenceDate;

export const pacoteProjects: (EquityProject & {
  code: string;
  measurements: (typeof pacotePlan.projects)[number]['measurements'];
})[] = pacotePlan.projects.map((dataset) => ({
  id: dataset.code,
  code: dataset.code,
  name: dataset.name,
  facts: dataset.facts,
  flowRows: dataset.flowRows,
  movements: dataset.movements,
  valuations: dataset.valuations,
  measurements: dataset.measurements,
}));

export const projectNamed = (name: string) => {
  const found = pacoteProjects.find((p) => p.name === name);
  if (!found) throw new Error(`Projeto ${name} não está no pacote.`);
  return found;
};
