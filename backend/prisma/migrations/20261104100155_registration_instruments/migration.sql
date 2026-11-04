-- CreateEnum
CREATE TYPE "UnionProposalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "UnionMemberRole" AS ENUM ('MEMBER', 'CANDIDATE');

-- CreateTable
CREATE TABLE "instruments" (
    "id" TEXT NOT NULL,
    "legacy_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instruments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instrument_versions" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "mold" TEXT NOT NULL,
    "desk" TEXT NOT NULL,
    "issuer_cnpj" VARCHAR(14),
    "notes" TEXT,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "instrument_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instrument_identifiers" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "first_seen_on" DATE,
    "last_seen_on" DATE,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "instrument_identifiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instrument_union_proposals" (
    "id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "target_instrument_id" TEXT,
    "status" "UnionProposalStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instrument_union_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instrument_union_members" (
    "proposal_id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "role" "UnionMemberRole" NOT NULL,

    CONSTRAINT "instrument_union_members_pkey" PRIMARY KEY ("proposal_id","instrument_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instruments_legacy_id_key" ON "instruments"("legacy_id");

-- CreateIndex
CREATE INDEX "instrument_versions_instrument_id_known_to_valid_from_idx" ON "instrument_versions"("instrument_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "instrument_versions_category_known_to_idx" ON "instrument_versions"("category", "known_to");

-- CreateIndex
CREATE INDEX "instrument_versions_desk_known_to_idx" ON "instrument_versions"("desk", "known_to");

-- CreateIndex
CREATE INDEX "instrument_versions_issuer_cnpj_idx" ON "instrument_versions"("issuer_cnpj");

-- CreateIndex
CREATE INDEX "instrument_identifiers_kind_value_known_to_idx" ON "instrument_identifiers"("kind", "value", "known_to");

-- CreateIndex
CREATE INDEX "instrument_identifiers_instrument_id_known_to_idx" ON "instrument_identifiers"("instrument_id", "known_to");

-- CreateIndex
CREATE INDEX "instrument_union_proposals_status_idx" ON "instrument_union_proposals"("status");

-- CreateIndex
CREATE INDEX "instrument_union_proposals_target_instrument_id_idx" ON "instrument_union_proposals"("target_instrument_id");

-- CreateIndex
CREATE INDEX "instrument_union_members_instrument_id_idx" ON "instrument_union_members"("instrument_id");

-- AddForeignKey
ALTER TABLE "instrument_versions" ADD CONSTRAINT "instrument_versions_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_identifiers" ADD CONSTRAINT "instrument_identifiers_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_union_proposals" ADD CONSTRAINT "instrument_union_proposals_target_instrument_id_fkey" FOREIGN KEY ("target_instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_union_members" ADD CONSTRAINT "instrument_union_members_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "instrument_union_proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_union_members" ADD CONSTRAINT "instrument_union_members_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
