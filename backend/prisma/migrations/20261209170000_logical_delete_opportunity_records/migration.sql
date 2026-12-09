-- Exclusão lógica de cadastros duplicados ou lançados por engano (9/12/2026): oportunidades de
-- Investment Solutions e Fundos Discricionários, ativos em análise (Novos Ativos) e relações com
-- investidores. A linha fica, com quem excluiu, quando e o motivo; nada é apagado.

-- AlterTable
ALTER TABLE "opportunities" ADD COLUMN "deleted_at" TIMESTAMP(3),
ADD COLUMN "deleted_by" TEXT,
ADD COLUMN "delete_reason" TEXT;

-- AlterTable
ALTER TABLE "asset_prospects" ADD COLUMN "deleted_at" TIMESTAMP(3),
ADD COLUMN "deleted_by" TEXT,
ADD COLUMN "delete_reason" TEXT;

-- AlterTable
ALTER TABLE "ir_parties" ADD COLUMN "deleted_at" TIMESTAMP(3),
ADD COLUMN "deleted_by" TEXT,
ADD COLUMN "delete_reason" TEXT;