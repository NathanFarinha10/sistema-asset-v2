-- CreateTable
CREATE TABLE "fund_fee_steps" (
    "id" TEXT NOT NULL,
    "fee_id" TEXT NOT NULL,
    "up_to_month" INTEGER NOT NULL,
    "rate" DECIMAL(9,6),
    "min_monthly" DECIMAL(20,2),

    CONSTRAINT "fund_fee_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fund_fee_steps_fee_id_up_to_month_key" ON "fund_fee_steps"("fee_id", "up_to_month");

-- AddForeignKey
ALTER TABLE "fund_fee_steps" ADD CONSTRAINT "fund_fee_steps_fee_id_fkey" FOREIGN KEY ("fee_id") REFERENCES "fund_fees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A condição inicial de um degrau só, que já existia em fund_fees, vira o primeiro degrau.
-- As colunas initial_* ficam como estão (preteridas): nada se apaga.
INSERT INTO "fund_fee_steps" ("id", "fee_id", "up_to_month", "rate", "min_monthly")
SELECT gen_random_uuid()::text, "id", "initial_months", "initial_rate", "initial_min_monthly"
FROM "fund_fees"
WHERE "initial_months" IS NOT NULL
  AND ("initial_rate" IS NOT NULL OR "initial_min_monthly" IS NOT NULL);
