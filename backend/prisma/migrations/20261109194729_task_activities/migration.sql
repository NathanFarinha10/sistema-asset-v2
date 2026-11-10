-- AlterTable
ALTER TABLE "queue_items" ADD COLUMN     "recurrence_id" TEXT;

-- CreateTable
CREATE TABLE "obligation_series" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "area_slug" TEXT NOT NULL,
    "rule" JSONB NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "lead_days" INTEGER NOT NULL DEFAULT 10,
    "notes" TEXT,
    "template_key" TEXT,
    "legacy_ref" JSONB,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stopped_at" TIMESTAMP(3),
    "stopped_by" TEXT,
    "stop_reason" TEXT,

    CONSTRAINT "obligation_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obligation_occurrences" (
    "id" TEXT NOT NULL,
    "series_id" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "closed_at" TIMESTAMP(3),
    "closed_by" TEXT,
    "close_note" TEXT,
    "queue_item_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "obligation_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_documents" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "group" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ref_date" DATE NOT NULL,
    "summary" TEXT,
    "counterparty" TEXT,
    "valid_from" DATE,
    "valid_to" DATE,
    "protocol" TEXT,
    "occurrence_id" TEXT,
    "file_name" TEXT,
    "file_sha256" CHAR(64),
    "file_size" INTEGER,
    "file_type" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,
    "withdraw_reason" TEXT,

    CONSTRAINT "fund_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subject_type" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "subject_label" TEXT NOT NULL,
    "fund_id" TEXT,
    "payload" JSONB NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "requested_by" TEXT NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "result" JSONB,
    "open_key" TEXT,

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_requests" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "requester_kind" TEXT NOT NULL,
    "requester_name" TEXT NOT NULL,
    "requester_user_id" TEXT,
    "channel" TEXT NOT NULL,
    "fund_id" TEXT,
    "received_on" DATE NOT NULL,
    "due_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'nova',
    "area_slug" TEXT,
    "queue_item_id" TEXT,
    "close_note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "closed_by" TEXT,

    CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_recurrences" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area_slug" TEXT,
    "assignee_id" TEXT,
    "priority" TEXT NOT NULL,
    "fund_id" TEXT,
    "rule" JSONB NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stopped_at" TIMESTAMP(3),
    "stopped_by" TEXT,

    CONSTRAINT "task_recurrences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "obligation_series_fund_id_idx" ON "obligation_series"("fund_id");

-- CreateIndex
CREATE INDEX "obligation_series_area_slug_idx" ON "obligation_series"("area_slug");

-- CreateIndex
CREATE INDEX "obligation_occurrences_due_date_status_idx" ON "obligation_occurrences"("due_date", "status");

-- CreateIndex
CREATE UNIQUE INDEX "obligation_occurrences_series_id_due_date_key" ON "obligation_occurrences"("series_id", "due_date");

-- CreateIndex
CREATE INDEX "fund_documents_fund_id_group_idx" ON "fund_documents"("fund_id", "group");

-- CreateIndex
CREATE INDEX "fund_documents_type_valid_to_idx" ON "fund_documents"("type", "valid_to");

-- CreateIndex
CREATE UNIQUE INDEX "approval_requests_open_key_key" ON "approval_requests"("open_key");

-- CreateIndex
CREATE INDEX "approval_requests_status_kind_idx" ON "approval_requests"("status", "kind");

-- CreateIndex
CREATE INDEX "approval_requests_requested_by_idx" ON "approval_requests"("requested_by");

-- CreateIndex
CREATE INDEX "service_requests_status_idx" ON "service_requests"("status");

-- AddForeignKey
ALTER TABLE "queue_items" ADD CONSTRAINT "queue_items_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "task_recurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_series" ADD CONSTRAINT "obligation_series_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_series" ADD CONSTRAINT "obligation_series_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_occurrences" ADD CONSTRAINT "obligation_occurrences_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "obligation_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_documents" ADD CONSTRAINT "fund_documents_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_documents" ADD CONSTRAINT "fund_documents_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_documents" ADD CONSTRAINT "fund_documents_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "obligation_occurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;
