/**
 * O motor de crédito das CCIs (pacote gestao-de-ccis, etapa 2): grava a versão inicial da
 * metodologia e roda o motor de rating, provisão e indicadores sobre as CCIs que o sistema conhece,
 * gravando a execução (entradas, versão da metodologia e saída; ADR 0008).
 *
 * Sem flag, só mostra o estado: a versão vigente e a última execução. Com `--semear`, grava a
 * versão 1.0 (padrão de fábrica do painel de origem, com a régua de HIGH REALTY sem PDD que estava
 * em uso), se ainda não há versão vigente. Com `--executar`, roda o motor e grava a execução; rodar
 * de novo sobre o mesmo dado devolve a execução que já existe.
 *
 * Uso (com o banco no ar):
 *   npm run investment:run-credit-assessment
 *   npm run investment:run-credit-assessment -- --semear
 *   npm run investment:run-credit-assessment -- --executar [--referencia=AAAA-MM-DD]
 */
import { prisma } from '../../src/shared/database/prisma';
import { creditAssessmentService } from '../../src/modules/investment/underlyings/services/creditAssessmentService';

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (value: number | null) => (value === null ? '—' : `${value.toFixed(2)}%`);

async function main(): Promise<void> {
  const flags = process.argv.slice(2);

  if (flags.includes('--semear')) {
    const seeded = await creditAssessmentService.seedInitial(null);
    console.log(
      seeded.created
        ? `Metodologia 1.0 gravada (${seeded.id}).`
        : `Já há metodologia vigente (${seeded.id}): nada mudou.`,
    );
  }

  if (flags.includes('--executar')) {
    const referenceDate = flags.find((f) => f.startsWith('--referencia='))?.split('=')[1];
    const { run, existed } = await creditAssessmentService.run(null, { referenceDate });
    const s = run.summary;
    console.log(
      existed
        ? `Já existe execução para estas entradas (${run.id}, de ${run.createdAt}): nada gravado.`
        : `Execução ${run.id} gravada (metodologia ${run.methodologyLabel}).`,
    );
    console.log(
      `${s.kpis.count} CCIs, saldo ${brl(s.kpis.balance)}, provisão ${brl(s.provision.provision)} ` +
        `(${pct(s.provision.pct)}), arrasto ${brl(s.provision.dragEffect)} em ${s.provision.dragged} CCIs.`,
    );
    console.log(
      `LTV ${pct(s.kpis.ltv)} (${pct(s.kpis.ltvCovered)} só das com garantia); ` +
        `${s.preliminaryCount} de ${s.kpis.count} ratings preliminares (cobertura abaixo do mínimo).`,
    );
    console.log('Distribuição de rating:', JSON.stringify(s.ratingDistribution));
    return;
  }

  try {
    const methodology = await creditAssessmentService.methodology(new Date());
    console.log(`Metodologia vigente: ${methodology.label} (${methodology.source}).`);
  } catch (error) {
    console.log(error instanceof Error ? error.message : error);
  }
  const latest = await creditAssessmentService.latest();
  console.log(
    latest
      ? `Última execução: ${latest.id}, de ${latest.createdAt}, ${latest.summary.kpis.count} CCIs.`
      : 'Nenhuma execução gravada. Use --executar.',
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
