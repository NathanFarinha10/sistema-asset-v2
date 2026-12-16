-- CreateTable
CREATE TABLE "queue_item_reminders" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "business_days_before" INTEGER,
    "fixed_on" DATE,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceled_at" TIMESTAMP(3),
    "canceled_by" TEXT,

    CONSTRAINT "queue_item_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_item_reminder_states" (
    "id" TEXT NOT NULL,
    "reminder_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "dismissed_at" TIMESTAMP(3),
    "snoozed_until" DATE,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "queue_item_reminder_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "queue_item_reminders_item_id_canceled_at_idx" ON "queue_item_reminders"("item_id", "canceled_at");

-- CreateIndex
CREATE INDEX "queue_item_reminder_states_user_id_idx" ON "queue_item_reminder_states"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "queue_item_reminder_states_reminder_id_user_id_key" ON "queue_item_reminder_states"("reminder_id", "user_id");

-- AddForeignKey
ALTER TABLE "queue_item_reminders" ADD CONSTRAINT "queue_item_reminders_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "queue_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_item_reminder_states" ADD CONSTRAINT "queue_item_reminder_states_reminder_id_fkey" FOREIGN KEY ("reminder_id") REFERENCES "queue_item_reminders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_item_reminder_states" ADD CONSTRAINT "queue_item_reminder_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
