-- CreateTable
CREATE TABLE "access_role_capabilities" (
    "role" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_role_capabilities_pkey" PRIMARY KEY ("role","capability")
);

-- CreateTable
CREATE TABLE "access_role_pages" (
    "role" TEXT NOT NULL,
    "page_id" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_role_pages_pkey" PRIMARY KEY ("role","page_id")
);

-- CreateTable
CREATE TABLE "access_user_capabilities" (
    "user_id" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "access_user_capabilities_pkey" PRIMARY KEY ("user_id","capability")
);

-- CreateIndex
CREATE INDEX "access_user_capabilities_capability_idx" ON "access_user_capabilities"("capability");

-- AddForeignKey
ALTER TABLE "access_user_capabilities" ADD CONSTRAINT "access_user_capabilities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;