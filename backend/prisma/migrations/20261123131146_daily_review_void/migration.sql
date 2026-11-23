-- AlterTable
ALTER TABLE "daily_portfolio_reviews" ADD COLUMN     "void_reason" TEXT,
ADD COLUMN     "voided_at" TIMESTAMP(3),
ADD COLUMN     "voided_by" TEXT;
