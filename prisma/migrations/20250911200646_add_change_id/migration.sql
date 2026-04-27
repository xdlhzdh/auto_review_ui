-- AlterTable
ALTER TABLE "Review" ADD COLUMN "changeId" TEXT;

-- 为现有数据设置 changeId 为 commitId 的值
UPDATE "Review" SET "changeId" = "commitId" WHERE "changeId" IS NULL;

-- 设置字段为非空
ALTER TABLE "Review" ALTER COLUMN "changeId" SET NOT NULL;
