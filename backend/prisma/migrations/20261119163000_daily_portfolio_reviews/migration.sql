CREATE TABLE "daily_portfolio_reviews" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "position_date" DATE NOT NULL,
    "run_id" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_by" TEXT NOT NULL,
    "published_position_id" TEXT,
    "published_at" TIMESTAMP(3),
    "published_by" TEXT,
    CONSTRAINT "daily_portfolio_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "daily_portfolio_reviews_run_id_key" ON "daily_portfolio_reviews"("run_id");
CREATE UNIQUE INDEX "daily_portfolio_reviews_published_position_id_key" ON "daily_portfolio_reviews"("published_position_id");
CREATE INDEX "daily_portfolio_reviews_class_id_position_date_received_at_idx" ON "daily_portfolio_reviews"("class_id", "position_date", "received_at");

ALTER TABLE "daily_portfolio_reviews" ADD CONSTRAINT "daily_portfolio_reviews_fund_id_fkey"
    FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "daily_portfolio_reviews" ADD CONSTRAINT "daily_portfolio_reviews_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "daily_portfolio_reviews" ADD CONSTRAINT "daily_portfolio_reviews_run_id_fkey"
    FOREIGN KEY ("run_id") REFERENCES "ingestion_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "daily_portfolio_reviews" ADD CONSTRAINT "daily_portfolio_reviews_published_position_id_fkey"
    FOREIGN KEY ("published_position_id") REFERENCES "admin_positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
