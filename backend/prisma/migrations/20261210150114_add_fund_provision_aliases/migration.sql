-- CreateTable
CREATE TABLE "fund_provision_aliases" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "fund_provision_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fund_provision_aliases_fund_id_code_ended_at_idx" ON "fund_provision_aliases"("fund_id", "code", "ended_at");

-- AddForeignKey
ALTER TABLE "fund_provision_aliases" ADD CONSTRAINT "fund_provision_aliases_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
