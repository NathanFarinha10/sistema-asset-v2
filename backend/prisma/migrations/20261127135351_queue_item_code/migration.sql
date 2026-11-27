-- AlterTable
-- O código é um número sequencial único. É o mesmo que o Prisma gera para `autoincrement()`
-- (sequência, padrão `nextval`, NOT NULL e dona da coluna), com um passo a mais: os itens que já
-- existem recebem o número na ordem em que foram criados, e não na ordem física da tabela.
CREATE SEQUENCE "queue_items_code_seq";

ALTER TABLE "queue_items" ADD COLUMN "code" INTEGER;

UPDATE "queue_items" AS q
SET "code" = n."seq"
FROM (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id") AS "seq"
  FROM "queue_items"
) AS n
WHERE q."id" = n."id";

SELECT setval('"queue_items_code_seq"', COALESCE((SELECT MAX("code") FROM "queue_items"), 0) + 1, false);

ALTER TABLE "queue_items" ALTER COLUMN "code" SET DEFAULT nextval('"queue_items_code_seq"');
ALTER TABLE "queue_items" ALTER COLUMN "code" SET NOT NULL;
ALTER SEQUENCE "queue_items_code_seq" OWNED BY "queue_items"."code";

-- CreateIndex
CREATE UNIQUE INDEX "queue_items_code_key" ON "queue_items"("code");
