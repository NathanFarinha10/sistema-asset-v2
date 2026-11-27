-- CreateTable
CREATE TABLE "fund_extra_providers" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,
    "name" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "fund_extra_providers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fund_extra_providers_fund_id_valid_to_idx" ON "fund_extra_providers"("fund_id", "valid_to");

-- AddForeignKey
ALTER TABLE "fund_extra_providers" ADD CONSTRAINT "fund_extra_providers_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
