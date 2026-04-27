-- Add new columns for delegated access token, ID token, and last login
ALTER TABLE "User" ADD COLUMN "delegatedAccessToken" TEXT;
ALTER TABLE "User" ADD COLUMN "delegatedAccessTokenExpiredOn" TIMESTAMP(0);
ALTER TABLE "User" ADD COLUMN "delegatedIdToken" TEXT;
ALTER TABLE "User" ADD COLUMN "lastLoginAt" TIMESTAMP(0) DEFAULT CURRENT_TIMESTAMP;