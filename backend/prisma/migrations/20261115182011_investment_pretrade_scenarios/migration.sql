-- CreateTable
CREATE TABLE "pretrade_scenarios" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "trades" JSONB NOT NULL,
    "flows" JSONB NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "archived_by" TEXT,

    CONSTRAINT "pretrade_scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pretrade_scenarios_class_id_archived_at_idx" ON "pretrade_scenarios"("class_id", "archived_at");

-- AddForeignKey
ALTER TABLE "pretrade_scenarios" ADD CONSTRAINT "pretrade_scenarios_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pretrade_scenarios" ADD CONSTRAINT "pretrade_scenarios_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
