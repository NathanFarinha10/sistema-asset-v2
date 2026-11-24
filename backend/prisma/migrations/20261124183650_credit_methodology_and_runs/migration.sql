-- CreateTable
CREATE TABLE "credit_methodology_versions" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "payload" JSONB NOT NULL,
    "origin_id" TEXT,
    "source" TEXT NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "credit_methodology_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_assessment_runs" (
    "id" TEXT NOT NULL,
    "methodology_version_id" TEXT NOT NULL,
    "reference_date" DATE NOT NULL,
    "known_at" TIMESTAMP(3) NOT NULL,
    "engine_versions" JSONB NOT NULL,
    "inputs_hash" CHAR(64) NOT NULL,
    "inputs" JSONB NOT NULL,
    "results" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,

    CONSTRAINT "credit_assessment_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "credit_methodology_versions_known_to_valid_from_idx" ON "credit_methodology_versions"("known_to", "valid_from");

-- CreateIndex
CREATE INDEX "credit_assessment_runs_reference_date_created_at_idx" ON "credit_assessment_runs"("reference_date", "created_at");

-- CreateIndex
CREATE INDEX "credit_assessment_runs_inputs_hash_idx" ON "credit_assessment_runs"("inputs_hash");

-- AddForeignKey
ALTER TABLE "credit_assessment_runs" ADD CONSTRAINT "credit_assessment_runs_methodology_version_id_fkey" FOREIGN KEY ("methodology_version_id") REFERENCES "credit_methodology_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
