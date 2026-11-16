-- CreateTable
CREATE TABLE "instrument_profiles" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "fields" JSONB NOT NULL,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "instrument_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instrument_documents" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ref_date" DATE NOT NULL,
    "valid_to" DATE,
    "file_name" TEXT NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_type" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,
    "withdraw_reason" TEXT,

    CONSTRAINT "instrument_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instrument_profiles_instrument_id_known_to_valid_from_idx" ON "instrument_profiles"("instrument_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "instrument_documents_instrument_id_idx" ON "instrument_documents"("instrument_id");

-- AddForeignKey
ALTER TABLE "instrument_profiles" ADD CONSTRAINT "instrument_profiles_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_documents" ADD CONSTRAINT "instrument_documents_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
