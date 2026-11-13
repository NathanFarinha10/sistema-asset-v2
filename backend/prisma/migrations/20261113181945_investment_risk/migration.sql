-- CreateTable
CREATE TABLE "stress_scenarios" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "shocks" JSONB NOT NULL,
    "owner" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "stress_scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_runs" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "base_date" DATE NOT NULL,
    "net_assets" DECIMAL(30,10) NOT NULL,
    "method_version" TEXT NOT NULL,
    "inputs" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "run_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "run_by" TEXT,

    CONSTRAINT "risk_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stress_scenarios_valid_to_idx" ON "stress_scenarios"("valid_to");

-- CreateIndex
CREATE INDEX "risk_runs_fund_id_run_at_idx" ON "risk_runs"("fund_id", "run_at");

-- AddForeignKey
ALTER TABLE "risk_runs" ADD CONSTRAINT "risk_runs_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
