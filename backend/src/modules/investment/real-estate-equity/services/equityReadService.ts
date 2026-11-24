import * as repository from '../repositories/equityDataRepository';
import { buildEquityDashboard, type EquityDashboard, type EquityProject } from '../utils/dashboard';

/**
 * A leitura do Real Estate Equity: monta o dashboard a partir do que o sistema sabe. `asOf` é a data
 * de referência dos números (onde o NAV entra como valor terminal) e `knownAt`, quando o sistema
 * sabia ("como sabíamos em"): reimportar uma planilha nova não muda o que se via antes dela.
 */
export const equityReadService = {
  async dashboard(asOf: string, knownAt = new Date()): Promise<EquityDashboard> {
    const list = await repository.projectsWithData(knownAt);
    const projects: EquityProject[] = [];
    for (const item of list) {
      const data = await repository.readProjectData(item.instrumentId, knownAt);
      projects.push({
        id: item.instrumentId,
        name: item.name,
        facts: data.facts,
        flowRows: data.flowRows,
        movements: data.movements,
        valuations: data.valuations,
      });
    }
    return buildEquityDashboard(projects, asOf);
  },
};
