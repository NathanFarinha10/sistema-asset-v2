-- CreateTable
CREATE TABLE "class_benchmarks" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "index_code" TEXT NOT NULL,
    "percent" DECIMAL(12,6),
    "spread" DECIMAL(12,6),
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "note" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "class_benchmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "class_benchmarks_class_id_valid_to_idx" ON "class_benchmarks"("class_id", "valid_to");

-- AddForeignKey
ALTER TABLE "class_benchmarks" ADD CONSTRAINT "class_benchmarks_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
