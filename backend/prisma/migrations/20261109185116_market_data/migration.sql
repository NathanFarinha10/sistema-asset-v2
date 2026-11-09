-- CreateTable
CREATE TABLE "market_series" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "provider_code" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_quotes" (
    "id" TEXT NOT NULL,
    "series_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "value" DECIMAL(24,10) NOT NULL,
    "collection_id" TEXT,
    "collected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "focus_expectations" (
    "id" TEXT NOT NULL,
    "indicator" TEXT NOT NULL,
    "reference_year" INTEGER NOT NULL,
    "survey_date" DATE NOT NULL,
    "median" DECIMAL(20,8) NOT NULL,
    "mean" DECIMAL(20,8),
    "std_dev" DECIMAL(20,8),
    "minimum" DECIMAL(20,8),
    "maximum" DECIMAL(20,8),
    "respondents" INTEGER,
    "collection_id" TEXT,
    "collected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "focus_expectations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "yield_curves" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "curve_date" DATE NOT NULL,
    "parameters" JSONB NOT NULL,
    "collection_id" TEXT,
    "collected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "yield_curves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "yield_curve_points" (
    "id" TEXT NOT NULL,
    "curve_id" TEXT NOT NULL,
    "business_days" INTEGER NOT NULL,
    "prefixed" DECIMAL(12,6),
    "real" DECIMAL(12,6),
    "implied_inflation" DECIMAL(12,6),

    CONSTRAINT "yield_curve_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_collections" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "requested_by" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "results" JSONB NOT NULL,

    CONSTRAINT "market_collections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "market_series_code_key" ON "market_series"("code");

-- CreateIndex
CREATE INDEX "market_quotes_series_id_date_idx" ON "market_quotes"("series_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "market_quotes_series_id_date_key" ON "market_quotes"("series_id", "date");

-- CreateIndex
CREATE INDEX "focus_expectations_indicator_survey_date_idx" ON "focus_expectations"("indicator", "survey_date");

-- CreateIndex
CREATE UNIQUE INDEX "focus_expectations_indicator_reference_year_survey_date_key" ON "focus_expectations"("indicator", "reference_year", "survey_date");

-- CreateIndex
CREATE UNIQUE INDEX "yield_curves_source_curve_date_key" ON "yield_curves"("source", "curve_date");

-- CreateIndex
CREATE UNIQUE INDEX "yield_curve_points_curve_id_business_days_key" ON "yield_curve_points"("curve_id", "business_days");

-- CreateIndex
CREATE INDEX "market_collections_started_at_idx" ON "market_collections"("started_at");

-- AddForeignKey
ALTER TABLE "market_quotes" ADD CONSTRAINT "market_quotes_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "market_series"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_quotes" ADD CONSTRAINT "market_quotes_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "market_collections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "focus_expectations" ADD CONSTRAINT "focus_expectations_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "market_collections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yield_curves" ADD CONSTRAINT "yield_curves_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "market_collections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yield_curve_points" ADD CONSTRAINT "yield_curve_points_curve_id_fkey" FOREIGN KEY ("curve_id") REFERENCES "yield_curves"("id") ON DELETE CASCADE ON UPDATE CASCADE;
