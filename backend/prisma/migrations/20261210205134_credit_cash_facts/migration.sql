-- CreateTable
CREATE TABLE "credit_cash_facts" (
    "id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "received" DECIMAL(18,2),
    "vintage_paid" DECIMAL(18,2),
    "vintage_overdue" DECIMAL(18,2),
    "as_of" DATE,
    "source" TEXT NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "credit_cash_facts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "credit_cash_facts_vehicle_id_known_to_month_idx" ON "credit_cash_facts"("vehicle_id", "known_to", "month");

-- CreateIndex
CREATE INDEX "credit_cash_facts_batch_id_idx" ON "credit_cash_facts"("batch_id");

-- AddForeignKey
ALTER TABLE "credit_cash_facts" ADD CONSTRAINT "credit_cash_facts_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "credit_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_cash_facts" ADD CONSTRAINT "credit_cash_facts_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "credit_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
