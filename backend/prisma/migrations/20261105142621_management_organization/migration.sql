-- CreateTable
CREATE TABLE "org_units" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_unit_versions" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" TEXT,
    "cnpj" VARCHAR(14),
    "area_kind" TEXT,
    "specialty" TEXT,
    "manager_unit_id" TEXT,
    "description" TEXT,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "org_unit_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_titles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "area_kind" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_titles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_memberships" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "job_title_id" TEXT NOT NULL,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desk_fund_assignments" (
    "id" TEXT NOT NULL,
    "desk_id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "role" TEXT NOT NULL,
    "share_pct" DECIMAL(9,6),
    "note" TEXT,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "desk_fund_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "org_units_slug_key" ON "org_units"("slug");

-- CreateIndex
CREATE INDEX "org_units_kind_idx" ON "org_units"("kind");

-- CreateIndex
CREATE INDEX "org_unit_versions_unit_id_known_to_valid_from_idx" ON "org_unit_versions"("unit_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "org_unit_versions_parent_id_idx" ON "org_unit_versions"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_titles_name_key" ON "job_titles"("name");

-- CreateIndex
CREATE INDEX "org_memberships_user_id_ended_on_idx" ON "org_memberships"("user_id", "ended_on");

-- CreateIndex
CREATE INDEX "org_memberships_unit_id_ended_on_idx" ON "org_memberships"("unit_id", "ended_on");

-- CreateIndex
CREATE INDEX "desk_fund_assignments_desk_id_ended_on_idx" ON "desk_fund_assignments"("desk_id", "ended_on");

-- CreateIndex
CREATE INDEX "desk_fund_assignments_fund_id_ended_on_idx" ON "desk_fund_assignments"("fund_id", "ended_on");

-- AddForeignKey
ALTER TABLE "org_unit_versions" ADD CONSTRAINT "org_unit_versions_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "org_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_unit_versions" ADD CONSTRAINT "org_unit_versions_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_unit_versions" ADD CONSTRAINT "org_unit_versions_manager_unit_id_fkey" FOREIGN KEY ("manager_unit_id") REFERENCES "org_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_memberships" ADD CONSTRAINT "org_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_memberships" ADD CONSTRAINT "org_memberships_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_memberships" ADD CONSTRAINT "org_memberships_job_title_id_fkey" FOREIGN KEY ("job_title_id") REFERENCES "job_titles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_fund_assignments" ADD CONSTRAINT "desk_fund_assignments_desk_id_fkey" FOREIGN KEY ("desk_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_fund_assignments" ADD CONSTRAINT "desk_fund_assignments_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_fund_assignments" ADD CONSTRAINT "desk_fund_assignments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
