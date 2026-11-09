/**
 * Carrega as atas do comitê do sistema anterior como histórico (pacote esteira-e-comite;
 * decisão do usuário de 09/11/2026 sobre a ata DAMA de 06/07/2026). A ata entra fechada,
 * marcada como do sistema anterior, sem quórum registrado, e não aprova operação nova.
 * Carregar duas vezes não duplica.
 *
 * Os itens vêm das operações simuladas da ata, sem ativo do cadastro: "FII HIGH" não diz qual
 * dos FIIs HIGH era (a execução foi o HIGH FII SRV; pacote, seção 5.3), e o nome não identifica.
 *
 * Uso (com o banco no ar):
 *   npm run trading:load-legacy-minutes -- ../docs/migracao/pacotes/esteira-e-comite/exportacao/atas.json
 */
import { readFileSync } from 'node:fs';

import { z } from 'zod';

import * as committees from '../../src/modules/investment/trading/repositories/committeeRepository';
import { normalizeEsg } from '../../src/modules/investment/trading/utils/committee';
import { prisma } from '../../src/shared/database/prisma';

const legacyMinuteSchema = z.object({
  id_sistema_anterior: z.string().min(1),
  fundo_cnpj: z.string().regex(/^\d{14}$/),
  titulo: z.string().min(1),
  data_reuniao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tipo_operacao: z.string().nullable(),
  justificativa: z.string().nullable(),
  decisao: z.enum(['aprovado', 'aprovado_ressalvas', 'reprovado', 'pendente']),
  condicoes: z.string().nullable(),
  notas: z.string().nullable(),
  participantes_texto: z.string().nullable(),
  operacoes_simuladas: z
    .array(
      z.object({
        side: z.enum(['comprar', 'vender']),
        value: z.number().positive(),
        description: z.string(),
      }),
    )
    .nullable(),
  esg: z.unknown(),
  criada_em: z.string(),
});

async function main(): Promise<void> {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error('Uso: <caminho do atas.json>');
  const minutes = z
    .array(z.record(z.string(), z.unknown()))
    .parse(JSON.parse(readFileSync(path, 'utf8')));

  for (const raw of minutes) {
    const minute = legacyMinuteSchema.parse(raw);
    if (minute.decisao === 'pendente') {
      console.log(
        `- ${minute.id_sistema_anterior}: decisão pendente, não é ata fechada; ficou de fora.`,
      );
      continue;
    }
    const fundId = await committees.fundIdByCnpj(minute.fundo_cnpj);
    if (!fundId) {
      console.log(
        `✗ ${minute.id_sistema_anterior}: fundo ${minute.fundo_cnpj} não está no cadastro.`,
      );
      continue;
    }
    const agenda = [
      minute.tipo_operacao ? `Tipo de operação (sistema anterior): ${minute.tipo_operacao}.` : null,
      minute.justificativa,
    ]
      .filter(Boolean)
      .join(' ');
    const result = await committees.upsertLegacyMinute({
      legacyId: minute.id_sistema_anterior,
      fundId,
      meetingDate: minute.data_reuniao,
      title: minute.titulo,
      agenda: agenda || null,
      decision: minute.decisao,
      conditions: minute.condicoes || null,
      notes:
        [
          minute.notas || null,
          minute.participantes_texto
            ? `Participantes (texto do sistema anterior): ${minute.participantes_texto}`
            : 'Participantes não registrados no sistema anterior.',
        ]
          .filter(Boolean)
          .join(' ') || null,
      esg: JSON.parse(JSON.stringify(normalizeEsg(minute.esg))),
      legacyRef: JSON.parse(JSON.stringify(raw)),
      createdAt: new Date(minute.criada_em),
      items: (minute.operacoes_simuladas ?? []).map((op) => ({
        side: op.side === 'comprar' ? 'compra' : 'venda',
        instrumentId: null,
        assetLabel: op.description,
        maxAmount: op.value,
      })),
    });
    console.log(
      `${result.created ? '✓ Carregada' : '= Já estava'}: ${minute.titulo} (${minute.data_reuniao})`,
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
