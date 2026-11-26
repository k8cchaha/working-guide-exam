CREATE TABLE "SurveyBank" (
    "id" TEXT NOT NULL,
    "adminUsername" TEXT NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "sections" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SurveyBank_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SurveyBank_ownerKey_name_key" ON "SurveyBank"("ownerKey", "name");
