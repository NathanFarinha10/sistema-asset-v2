-- AlterTable
ALTER TABLE "queue_items" ADD COLUMN     "desk_slugs" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "task_recurrences" ADD COLUMN     "desk_slugs" TEXT[] DEFAULT ARRAY[]::TEXT[];
