-- CreateTable
CREATE TABLE "queue_item_documents" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_type" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,
    "withdraw_reason" TEXT,

    CONSTRAINT "queue_item_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "queue_item_documents_item_id_created_at_idx" ON "queue_item_documents"("item_id", "created_at");

-- AddForeignKey
ALTER TABLE "queue_item_documents" ADD CONSTRAINT "queue_item_documents_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "queue_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
