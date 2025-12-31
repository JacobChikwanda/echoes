-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "targetPersonaId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "signal" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Message_targetPersonaId_idx" ON "Message"("targetPersonaId");

-- CreateIndex
CREATE INDEX "Message_createdAt_idx" ON "Message"("createdAt");

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_targetPersonaId_fkey" FOREIGN KEY ("targetPersonaId") REFERENCES "TargetPersona"("id") ON DELETE CASCADE ON UPDATE CASCADE;
