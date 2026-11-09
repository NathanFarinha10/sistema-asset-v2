-- CreateTable
CREATE TABLE "dashboard_panels" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "owner_id" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'privado',
    "copied_from_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "dashboard_panels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dashboard_panel_cards" (
    "id" TEXT NOT NULL,
    "panel_id" TEXT NOT NULL,
    "metric_id" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "dashboard_panel_cards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dashboard_panels_owner_id_archived_at_idx" ON "dashboard_panels"("owner_id", "archived_at");

-- CreateIndex
CREATE INDEX "dashboard_panels_visibility_archived_at_idx" ON "dashboard_panels"("visibility", "archived_at");

-- CreateIndex
CREATE INDEX "dashboard_panel_cards_panel_id_position_idx" ON "dashboard_panel_cards"("panel_id", "position");

-- AddForeignKey
ALTER TABLE "dashboard_panels" ADD CONSTRAINT "dashboard_panels_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dashboard_panel_cards" ADD CONSTRAINT "dashboard_panel_cards_panel_id_fkey" FOREIGN KEY ("panel_id") REFERENCES "dashboard_panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
