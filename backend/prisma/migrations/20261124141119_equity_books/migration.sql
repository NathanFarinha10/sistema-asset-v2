-- CreateTable
CREATE TABLE "equity_books" (
    "id" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equity_books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_book_versions" (
    "id" TEXT NOT NULL,
    "book_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "allocations" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "equity_book_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equity_book_versions_book_id_known_to_valid_from_idx" ON "equity_book_versions"("book_id", "known_to", "valid_from");

-- AddForeignKey
ALTER TABLE "equity_book_versions" ADD CONSTRAINT "equity_book_versions_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "equity_books"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
