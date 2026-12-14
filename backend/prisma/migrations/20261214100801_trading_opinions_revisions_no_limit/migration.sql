-- AlterTable
ALTER TABLE "trade_operations" ALTER COLUMN "approval_limit_pct" DROP NOT NULL;

-- CreateTable
CREATE TABLE "boleta_revisions" (
    "id" TEXT NOT NULL,
    "boleta_id" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "revised_by" TEXT,
    "revised_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boleta_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manager_opinions" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'solicitado',
    "request_note" TEXT,
    "content" TEXT,
    "boleta_id" TEXT,
    "operation_id" TEXT,
    "requested_by" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),
    "signed_by" TEXT,
    "signed_at" TIMESTAMP(3),
    "cancelled_by" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,

    CONSTRAINT "manager_opinions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "boleta_revisions_boleta_id_revised_at_idx" ON "boleta_revisions"("boleta_id", "revised_at");

-- CreateIndex
CREATE INDEX "manager_opinions_fund_id_requested_at_idx" ON "manager_opinions"("fund_id", "requested_at");

-- CreateIndex
CREATE INDEX "manager_opinions_status_idx" ON "manager_opinions"("status");

-- CreateIndex
CREATE INDEX "manager_opinions_boleta_id_idx" ON "manager_opinions"("boleta_id");

-- CreateIndex
CREATE INDEX "manager_opinions_operation_id_idx" ON "manager_opinions"("operation_id");

-- AddForeignKey
ALTER TABLE "boleta_revisions" ADD CONSTRAINT "boleta_revisions_boleta_id_fkey" FOREIGN KEY ("boleta_id") REFERENCES "boletas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_opinions" ADD CONSTRAINT "manager_opinions_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_opinions" ADD CONSTRAINT "manager_opinions_boleta_id_fkey" FOREIGN KEY ("boleta_id") REFERENCES "boletas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_opinions" ADD CONSTRAINT "manager_opinions_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "trade_operations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
