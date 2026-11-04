-- CreateEnum
CREATE TYPE "QueueItemStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CANCELED');

-- CreateEnum
CREATE TYPE "QueuePriority" AS ENUM ('URGENT', 'HIGH', 'MEDIUM', 'LOW');

-- DropIndex
DROP INDEX "user_areas_area_slug_idx";

-- AlterTable
ALTER TABLE "user_areas" DROP CONSTRAINT "user_areas_pkey",
ADD COLUMN     "assigned_by" TEXT,
ADD COLUMN     "id" TEXT NOT NULL,
ADD COLUMN     "left_at" TIMESTAMP(3),
ADD COLUMN     "left_by" TEXT,
ADD CONSTRAINT "user_areas_pkey" PRIMARY KEY ("id");

-- CreateTable
CREATE TABLE "queue_items" (
    "id" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area_slug" TEXT,
    "assignee_id" TEXT,
    "status" "QueueItemStatus" NOT NULL DEFAULT 'OPEN',
    "priority" "QueuePriority" NOT NULL DEFAULT 'MEDIUM',
    "due_date" DATE,
    "queued_at" TIMESTAMP(3),
    "claimed_at" TIMESTAMP(3),
    "subject_type" TEXT,
    "subject_id" TEXT,
    "subject_label" TEXT,
    "fund_id" TEXT,
    "details" JSONB NOT NULL,
    "source_ref" JSONB,
    "dedupe_key" TEXT,
    "open_dedupe_key" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "queue_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_item_events" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "from_value" TEXT,
    "to_value" TEXT,
    "comment" TEXT,
    "actor_id" TEXT,
    "data" JSONB,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "queue_item_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "queue_items_open_dedupe_key_key" ON "queue_items"("open_dedupe_key");

-- CreateIndex
CREATE INDEX "queue_items_area_slug_status_idx" ON "queue_items"("area_slug", "status");

-- CreateIndex
CREATE INDEX "queue_items_assignee_id_status_idx" ON "queue_items"("assignee_id", "status");

-- CreateIndex
CREATE INDEX "queue_items_origin_kind_status_idx" ON "queue_items"("origin", "kind", "status");

-- CreateIndex
CREATE INDEX "queue_items_fund_id_idx" ON "queue_items"("fund_id");

-- CreateIndex
CREATE INDEX "queue_items_dedupe_key_idx" ON "queue_items"("dedupe_key");

-- CreateIndex
CREATE INDEX "queue_item_events_item_id_at_idx" ON "queue_item_events"("item_id", "at");

-- CreateIndex
CREATE INDEX "user_areas_user_id_left_at_idx" ON "user_areas"("user_id", "left_at");

-- CreateIndex
CREATE INDEX "user_areas_area_slug_left_at_idx" ON "user_areas"("area_slug", "left_at");

-- AddForeignKey
ALTER TABLE "queue_items" ADD CONSTRAINT "queue_items_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_items" ADD CONSTRAINT "queue_items_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_item_events" ADD CONSTRAINT "queue_item_events_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "queue_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_item_events" ADD CONSTRAINT "queue_item_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
