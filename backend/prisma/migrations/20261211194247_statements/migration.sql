-- CreateTable
CREATE TABLE "statement_templates" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "statement_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statement_template_lines" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "code" TEXT,
    "label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sign" INTEGER NOT NULL,
    "auto_source" TEXT,
    "position" INTEGER NOT NULL,

    CONSTRAINT "statement_template_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statement_assignments" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "statement_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statement_entries" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "template_id" TEXT,
    "template_name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "legacy_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_by" TEXT,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "statement_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statement_entry_lines" (
    "id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "code" TEXT,
    "label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sign" INTEGER NOT NULL,
    "auto_source" TEXT,
    "position" INTEGER NOT NULL,
    "auto_value" DECIMAL(30,2),
    "value" DECIMAL(30,2) NOT NULL DEFAULT 0,
    "edited" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,

    CONSTRAINT "statement_entry_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statement_entry_events" (
    "id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "statement_entry_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "statement_templates_ended_at_idx" ON "statement_templates"("ended_at");

-- CreateIndex
CREATE UNIQUE INDEX "statement_templates_key_version_key" ON "statement_templates"("key", "version");

-- CreateIndex
CREATE INDEX "statement_template_lines_template_id_position_idx" ON "statement_template_lines"("template_id", "position");

-- CreateIndex
CREATE INDEX "statement_assignments_class_id_ended_at_idx" ON "statement_assignments"("class_id", "ended_at");

-- CreateIndex
CREATE INDEX "statement_assignments_template_id_idx" ON "statement_assignments"("template_id");

-- CreateIndex
CREATE UNIQUE INDEX "statement_entries_legacy_id_key" ON "statement_entries"("legacy_id");

-- CreateIndex
CREATE INDEX "statement_entries_fund_id_period_idx" ON "statement_entries"("fund_id", "period");

-- CreateIndex
CREATE INDEX "statement_entries_template_id_idx" ON "statement_entries"("template_id");

-- CreateIndex
CREATE UNIQUE INDEX "statement_entries_class_id_period_key" ON "statement_entries"("class_id", "period");

-- CreateIndex
CREATE INDEX "statement_entry_lines_entry_id_position_idx" ON "statement_entry_lines"("entry_id", "position");

-- CreateIndex
CREATE INDEX "statement_entry_events_entry_id_at_idx" ON "statement_entry_events"("entry_id", "at");

-- AddForeignKey
ALTER TABLE "statement_template_lines" ADD CONSTRAINT "statement_template_lines_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "statement_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_assignments" ADD CONSTRAINT "statement_assignments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_assignments" ADD CONSTRAINT "statement_assignments_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "statement_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_entries" ADD CONSTRAINT "statement_entries_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_entries" ADD CONSTRAINT "statement_entries_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_entries" ADD CONSTRAINT "statement_entries_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "statement_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_entry_lines" ADD CONSTRAINT "statement_entry_lines_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "statement_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_entry_events" ADD CONSTRAINT "statement_entry_events_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "statement_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
