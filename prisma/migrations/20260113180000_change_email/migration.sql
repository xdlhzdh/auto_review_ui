BEGIN;

SET client_min_messages TO WARNING;  -- 减少 NOTICE 噪音，可选

-- =========================================================================
-- 1. 先更新主表 User（最重要，子表才能引用到新值）
-- =========================================================================
UPDATE "User"
SET email = REPLACE(email, '@company.example.com', '@company.example.com')
WHERE email LIKE '%@company.example.com';

-- =========================================================================
-- 2. 更新子表
-- =========================================================================
UPDATE "CopilotUser"
SET email = REPLACE(email, '@company.example.com', '@company.example.com')
WHERE email LIKE '%@company.example.com';

UPDATE "Settings"
SET email = REPLACE(email, '@company.example.com', '@company.example.com')
WHERE email LIKE '%@company.example.com';

-- =========================================================================
-- 3. 更新 Review（无依赖，可放任何位置）
-- =========================================================================
UPDATE "Review"
SET "authorEmail" = REPLACE("authorEmail", '@company.example.com', '@company.example.com')
WHERE "authorEmail" LIKE '%@company.example.com';

-- =========================================================================
-- 4. 修复唯一约束 - 只在必要时 drop + add（幂等处理）
-- =========================================================================

-- CopilotUser
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM pg_constraint 
        WHERE conname = 'CopilotUser_email_key' 
          AND conrelid = '"CopilotUser"'::regclass
    ) THEN
        -- 先 drop 掉旧的（如果存在）
        EXECUTE 'ALTER TABLE "CopilotUser" DROP CONSTRAINT "CopilotUser_email_key"';
    END IF;
    
    -- 无论之前是否存在，都安全地创建新的
    -- （因为上面已经 drop 了，所以不会报 already exists）
    EXECUTE 'ALTER TABLE "CopilotUser" ADD CONSTRAINT "CopilotUser_email_key" UNIQUE (email)';
EXCEPTION WHEN others THEN
    -- 如果任何意外，打印信息但不中断事务
    RAISE NOTICE 'CopilotUser unique constraint handling skipped: %', SQLERRM;
END $$;

-- Settings（同上逻辑）
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM pg_constraint 
        WHERE conname = 'Settings_email_key' 
          AND conrelid = '"Settings"'::regclass
    ) THEN
        EXECUTE 'ALTER TABLE "Settings" DROP CONSTRAINT "Settings_email_key"';
    END IF;
    
    EXECUTE 'ALTER TABLE "Settings" ADD CONSTRAINT "Settings_email_key" UNIQUE (email)';
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Settings unique constraint handling skipped: %', SQLERRM;
END $$;

-- User（同理，名字可能不同，按实际情况调整）
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM pg_constraint 
        WHERE conname = 'User_email_key' 
          AND conrelid = '"User"'::regclass
    ) THEN
        EXECUTE 'ALTER TABLE "User" DROP CONSTRAINT "User_email_key"';
    END IF;
    
    EXECUTE 'ALTER TABLE "User" ADD CONSTRAINT "User_email_key" UNIQUE (email)';
EXCEPTION WHEN others THEN
    RAISE NOTICE 'User unique constraint handling skipped: %', SQLERRM;
END $$;

COMMIT;