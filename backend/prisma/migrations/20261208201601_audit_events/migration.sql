-- CreateTable
CREATE TABLE "audit_events" (
    "id" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "user_id" TEXT,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "area" TEXT,
    "entity" TEXT,
    "entity_id" TEXT,
    "status_code" INTEGER,
    "outcome" TEXT NOT NULL,
    "ip" TEXT,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_events_occurred_at_idx" ON "audit_events"("occurred_at");

-- CreateIndex
CREATE INDEX "audit_events_user_id_occurred_at_idx" ON "audit_events"("user_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_events_area_entity_idx" ON "audit_events"("area", "entity");

-- CreateIndex
CREATE INDEX "audit_events_kind_occurred_at_idx" ON "audit_events"("kind", "occurred_at");
