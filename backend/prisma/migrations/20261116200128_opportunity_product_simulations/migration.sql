-- CreateTable
CREATE TABLE "product_simulations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fund_type" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(3),
    "archived_by" TEXT,
    "legacy_id" TEXT,
    "legacy_author" TEXT,

    CONSTRAINT "product_simulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_simulation_versions" (
    "id" TEXT NOT NULL,
    "simulation_id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "methodology" TEXT NOT NULL,
    "assumptions" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "note" TEXT,
    "recorded_by" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_simulation_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_simulations_legacy_id_key" ON "product_simulations"("legacy_id");

-- CreateIndex
CREATE INDEX "product_simulations_archived_at_created_at_idx" ON "product_simulations"("archived_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "product_simulation_versions_simulation_id_number_key" ON "product_simulation_versions"("simulation_id", "number");

-- AddForeignKey
ALTER TABLE "product_simulation_versions" ADD CONSTRAINT "product_simulation_versions_simulation_id_fkey" FOREIGN KEY ("simulation_id") REFERENCES "product_simulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
