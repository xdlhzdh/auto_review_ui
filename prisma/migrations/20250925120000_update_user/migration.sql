-- AlterTable
ALTER TABLE "User" DROP COLUMN "password", DROP COLUMN "createdAt";

-- Add new columns
ALTER TABLE "User" ADD COLUMN "isAuthenticated" BOOLEAN DEFAULT false;
ALTER TABLE "User" ADD COLUMN "accessToken" TEXT;
ALTER TABLE "User" ADD COLUMN "accessTokenExpiredOn" TIMESTAMP(0);