-- AlterTable
ALTER TABLE "opportunities" ADD COLUMN     "party_id" TEXT;

-- CreateTable
CREATE TABLE "ir_parties" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document" TEXT,
    "person_id" TEXT,
    "player_type" TEXT NOT NULL,
    "institution_types" TEXT[],
    "areas" TEXT[],
    "classification" TEXT,
    "source" TEXT,
    "website" TEXT,
    "city" TEXT,
    "estimated_ticket" DECIMAL(20,2),
    "stage" TEXT NOT NULL,
    "lost_reason" TEXT,
    "notes" TEXT,
    "owner_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "ir_parties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ir_contacts" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "ended_at" TIMESTAMP(3),
    "ended_by" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ir_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ir_interactions" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "contact_id" TEXT,
    "kind" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ir_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ir_tasks" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "contact_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "column" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "due_date" DATE,
    "assignee_id" TEXT NOT NULL,
    "done_at" TIMESTAMP(3),
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ir_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ir_party_stage_events" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "from_stage" TEXT,
    "to_stage" TEXT NOT NULL,
    "note" TEXT,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ir_party_stage_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ir_parties_stage_idx" ON "ir_parties"("stage");

-- CreateIndex
CREATE INDEX "ir_parties_player_type_idx" ON "ir_parties"("player_type");

-- CreateIndex
CREATE INDEX "ir_contacts_party_id_idx" ON "ir_contacts"("party_id");

-- CreateIndex
CREATE INDEX "ir_interactions_party_id_occurred_at_idx" ON "ir_interactions"("party_id", "occurred_at");

-- CreateIndex
CREATE INDEX "ir_tasks_column_due_date_idx" ON "ir_tasks"("column", "due_date");

-- CreateIndex
CREATE INDEX "ir_tasks_party_id_idx" ON "ir_tasks"("party_id");

-- CreateIndex
CREATE INDEX "ir_party_stage_events_party_id_at_idx" ON "ir_party_stage_events"("party_id", "at");

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "ir_parties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_parties" ADD CONSTRAINT "ir_parties_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_contacts" ADD CONSTRAINT "ir_contacts_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "ir_parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_interactions" ADD CONSTRAINT "ir_interactions_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "ir_parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_interactions" ADD CONSTRAINT "ir_interactions_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "ir_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_tasks" ADD CONSTRAINT "ir_tasks_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "ir_parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_tasks" ADD CONSTRAINT "ir_tasks_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "ir_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_party_stage_events" ADD CONSTRAINT "ir_party_stage_events_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "ir_parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
