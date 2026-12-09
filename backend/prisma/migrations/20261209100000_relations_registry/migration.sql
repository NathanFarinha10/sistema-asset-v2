-- Relações com Investidores (9/12/2026): o cadastro se divide em Investidores e Parceiros, e a
-- prospecção vira um funil que, ao ganhar, leva a relação ao cadastro do seu tipo.
-- Nada é apagado: a etapa do funil passa a ser opcional (quem entra direto no cadastro não
-- passa por ele) e o cadastro ganha a data de entrada e a situação (ativo ou inativo).

-- AlterTable
ALTER TABLE "ir_parties" ALTER COLUMN "stage" DROP NOT NULL;
ALTER TABLE "ir_parties" ADD COLUMN     "registered_at" TIMESTAMP(3);
ALTER TABLE "ir_parties" ADD COLUMN     "relationship_status" TEXT;
ALTER TABLE "ir_parties" ADD COLUMN     "inactive_reason" TEXT;

-- CreateIndex
CREATE INDEX "ir_parties_registered_at_idx" ON "ir_parties"("registered_at");

-- Quem já estava Fechada entra no cadastro como ativa, na data do fechamento.
UPDATE "ir_parties"
   SET "registered_at" = COALESCE("closed_at", "updated_at"),
       "relationship_status" = 'ativo'
 WHERE "stage" = 'fechada';

-- A aba Tarefas deixa de existir: os itens de Atividades que ela abriu e ainda estão abertos são
-- cancelados, com o motivo. As tarefas em si ficam guardadas em ir_tasks.
INSERT INTO "queue_item_events" ("id", "item_id", "kind", "from_value", "to_value", "comment", "actor_id", "at")
SELECT gen_random_uuid()::text, "id", 'cancelado', "status"::text, 'CANCELED',
       'A aba Tarefas de Relações com Investidores foi retirada; o acompanhamento segue na Prospecção.',
       NULL, CURRENT_TIMESTAMP
  FROM "queue_items"
 WHERE "origin" = 'relacionamento'
   AND "status" IN ('OPEN', 'IN_PROGRESS', 'WAITING');

UPDATE "queue_items"
   SET "status" = 'CANCELED', "closed_at" = CURRENT_TIMESTAMP, "open_dedupe_key" = NULL
 WHERE "origin" = 'relacionamento'
   AND "status" IN ('OPEN', 'IN_PROGRESS', 'WAITING');