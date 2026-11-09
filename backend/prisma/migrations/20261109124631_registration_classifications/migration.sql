-- CreateTable
CREATE TABLE "taxonomy_nodes" (
    "id" TEXT NOT NULL,
    "axis" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "taxonomy_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxonomy_node_versions" (
    "id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" TEXT,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "taxonomy_node_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxonomy_category_defaults" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "taxonomy_category_defaults_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instrument_classifications" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "axis" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "note" TEXT,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instrument_classifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_classifications" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "axis" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fund_classifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desk_asset_class_rules" (
    "id" TEXT NOT NULL,
    "desk_id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "desk_asset_class_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desk_position_overrides" (
    "id" TEXT NOT NULL,
    "desk_id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "note" TEXT,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "assigned_by" TEXT,
    "ended_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "desk_position_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "taxonomy_nodes_code_key" ON "taxonomy_nodes"("code");

-- CreateIndex
CREATE INDEX "taxonomy_nodes_axis_idx" ON "taxonomy_nodes"("axis");

-- CreateIndex
CREATE INDEX "taxonomy_node_versions_node_id_known_to_valid_from_idx" ON "taxonomy_node_versions"("node_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "taxonomy_node_versions_parent_id_idx" ON "taxonomy_node_versions"("parent_id");

-- CreateIndex
CREATE INDEX "taxonomy_category_defaults_category_ended_on_idx" ON "taxonomy_category_defaults"("category", "ended_on");

-- CreateIndex
CREATE INDEX "instrument_classifications_instrument_id_ended_on_idx" ON "instrument_classifications"("instrument_id", "ended_on");

-- CreateIndex
CREATE INDEX "instrument_classifications_node_id_idx" ON "instrument_classifications"("node_id");

-- CreateIndex
CREATE INDEX "fund_classifications_fund_id_ended_on_idx" ON "fund_classifications"("fund_id", "ended_on");

-- CreateIndex
CREATE INDEX "desk_asset_class_rules_node_id_ended_on_idx" ON "desk_asset_class_rules"("node_id", "ended_on");

-- CreateIndex
CREATE INDEX "desk_asset_class_rules_desk_id_ended_on_idx" ON "desk_asset_class_rules"("desk_id", "ended_on");

-- CreateIndex
CREATE INDEX "desk_position_overrides_fund_id_instrument_id_ended_on_idx" ON "desk_position_overrides"("fund_id", "instrument_id", "ended_on");

-- CreateIndex
CREATE INDEX "desk_position_overrides_desk_id_ended_on_idx" ON "desk_position_overrides"("desk_id", "ended_on");

-- AddForeignKey
ALTER TABLE "taxonomy_node_versions" ADD CONSTRAINT "taxonomy_node_versions_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "taxonomy_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taxonomy_node_versions" ADD CONSTRAINT "taxonomy_node_versions_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "taxonomy_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taxonomy_category_defaults" ADD CONSTRAINT "taxonomy_category_defaults_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "taxonomy_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_classifications" ADD CONSTRAINT "instrument_classifications_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_classifications" ADD CONSTRAINT "instrument_classifications_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "taxonomy_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_classifications" ADD CONSTRAINT "fund_classifications_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_classifications" ADD CONSTRAINT "fund_classifications_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_classifications" ADD CONSTRAINT "fund_classifications_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "taxonomy_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_asset_class_rules" ADD CONSTRAINT "desk_asset_class_rules_desk_id_fkey" FOREIGN KEY ("desk_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_asset_class_rules" ADD CONSTRAINT "desk_asset_class_rules_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "taxonomy_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_position_overrides" ADD CONSTRAINT "desk_position_overrides_desk_id_fkey" FOREIGN KEY ("desk_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_position_overrides" ADD CONSTRAINT "desk_position_overrides_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_position_overrides" ADD CONSTRAINT "desk_position_overrides_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
