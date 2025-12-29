/*
  Warnings:

  - A unique constraint covering the columns `[confirmationToken]` on the table `Profile` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "confirmationToken" TEXT,
ADD COLUMN     "emailConfirmed" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "Profile_confirmationToken_key" ON "Profile"("confirmationToken");

-- CreateIndex
CREATE INDEX "Profile_confirmationToken_idx" ON "Profile"("confirmationToken");
