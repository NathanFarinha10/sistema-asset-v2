/**
 * Sugere o condomínio (aberto ou fechado) dos fundos que ainda não o têm no Cadastro (pedido do
 * usuário de 26/11/2026). A captação registrada depende dele: o fundo fechado só capta em nova
 * oferta, e o aberto, em aplicação e resgate. Só preenche o que está vazio; nunca troca um valor já
 * classificado.
 *
 * A sugestão sai do perfil do fundo (o configurado no Enquadramento ou o do tipo ANBIMA): FII,
 * FIAGRO, FIDC e FIP, fechado; multimercado, aberto; "outro", sem sugestão. É um ponto de partida,
 * a pessoa confere em Cadastro › Fundos.
 *
 * Uso (com o banco no ar):
 *   npm run registration:classify-condominium            # simula
 *   npm run registration:classify-condominium -- --aplicar
 */
import { prisma } from '../../src/shared/database/prisma';
import { suggestCondominium } from '../../src/shared/domain/capitalFlows';
import { profileOfType, PROFILES, type Profile } from '../../src/shared/domain/compliance/policy';
import { fundWriteService } from '../../src/modules/registration/fund-structures/services/fundWriteService';

async function main(): Promise<void> {
  const apply = process.argv.includes('--aplicar');
  const [versions, settings] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { fundId: true, name: true, anbimaTypeCode: true, condominium: true },
      orderBy: { name: 'asc' },
    }),
    prisma.complianceSetting.findMany({
      where: { validTo: null },
      select: { fundId: true, profile: true },
    }),
  ]);
  const configured = new Map(settings.map((s) => [s.fundId, s.profile]));

  let changed = 0;
  let withoutSuggestion = 0;
  for (const v of versions) {
    if (v.condominium) {
      console.log(`= ${v.name}: já é ${v.condominium}`);
      continue;
    }
    const raw = configured.get(v.fundId);
    const profile: Profile =
      raw && (PROFILES as readonly string[]).includes(raw)
        ? (raw as Profile)
        : profileOfType(v.anbimaTypeCode);
    const suggestion = suggestCondominium(profile);
    if (!suggestion) {
      withoutSuggestion += 1;
      console.log(`? ${v.name}: perfil "${profile}" sem sugestão; classifique à mão.`);
      continue;
    }
    console.log(`${apply ? '+' : '~'} ${v.name}: ${suggestion} (perfil ${profile})`);
    if (apply) {
      await fundWriteService.update(v.fundId, { condominium: suggestion }, [], null, null);
      changed += 1;
    }
  }
  console.log(
    apply
      ? `Gravado em ${changed} fundo(s); ${withoutSuggestion} sem sugestão.`
      : `Simulação: nada foi gravado (${withoutSuggestion} sem sugestão). Use --aplicar.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
