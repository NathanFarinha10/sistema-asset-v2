-- CreateTable
CREATE TABLE "manual_prices" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "price_date" DATE NOT NULL,
    "price" DECIMAL(30,10) NOT NULL,
    "reason" TEXT NOT NULL,
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "manual_prices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "manual_prices_instrument_id_price_date_idx" ON "manual_prices"("instrument_id", "price_date");

-- AddForeignKey
ALTER TABLE "manual_prices" ADD CONSTRAINT "manual_prices_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
