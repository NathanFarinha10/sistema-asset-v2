-- AlterTable
ALTER TABLE "issuer_versions" ADD COLUMN     "group_id" TEXT,
ADD COLUMN     "public_rating" TEXT,
ADD COLUMN     "rating_agency" TEXT,
ADD COLUMN     "rating_date" DATE,
ADD COLUMN     "sector_node_id" TEXT;

-- CreateTable
CREATE TABLE "economic_groups" (
    "id" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "economic_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "economic_group_versions" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "economic_group_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "economic_group_versions_group_id_known_to_valid_from_idx" ON "economic_group_versions"("group_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "issuer_versions_group_id_known_to_idx" ON "issuer_versions"("group_id", "known_to");

-- AddForeignKey
ALTER TABLE "economic_group_versions" ADD CONSTRAINT "economic_group_versions_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "economic_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issuer_versions" ADD CONSTRAINT "issuer_versions_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "economic_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issuer_versions" ADD CONSTRAINT "issuer_versions_sector_node_id_fkey" FOREIGN KEY ("sector_node_id") REFERENCES "taxonomy_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
