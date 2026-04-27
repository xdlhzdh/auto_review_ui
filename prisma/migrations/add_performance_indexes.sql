-- 优化后的数据库性能索引创建脚本
-- 与实际数据库索引保持一致

-- 现有索引（由 @@unique 约束自动创建）:
-- 1. Review: (repoName, commitId) 
-- 2. ReviewFeedback: (repoName, commitId, filePath, functionLocation)
-- 3. User: (email)

-- 检查现有索引
-- SELECT indexname, indexdef FROM pg_indexes WHERE tablename IN ('Review', 'ReviewFeedback');

-- Review 表的查询优化索引
-- 注意：(repoName, commitId) 索引已存在，但查询模式需要 commitDate 排序

-- 1. 按时间排序的主要索引（最重要）
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_commitDate_desc_idx" 
ON "Review"("commitDate" DESC);

-- 2. 按项目+时间的复合索引（为 repoName 过滤 + commitDate 排序优化）
-- 虽然 (repoName, commitId) 已存在，但查询需要 commitDate 排序
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_repoName_commitDate_desc_idx" 
ON "Review"("repoName", "commitDate" DESC);

-- 3. 按作者+时间的复合索引
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_authorEmail_commitDate_desc_idx" 
ON "Review"("authorEmail", "commitDate" DESC);

-- 4. 按状态+时间的复合索引
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_reviewStatus_commitDate_desc_idx" 
ON "Review"("reviewStatus", "commitDate" DESC);

-- 5. 用于评论数量过滤的部分索引（仅为有评论的记录）
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_validCommentsNum_partial_idx" 
ON "Review"("validCommentsNum") 
WHERE "validCommentsNum" > 0;

-- ReviewFeedback 表索引
-- 注意：(repoName, commitId, filePath, functionLocation) 索引已存在

-- 6. 按反馈类型的索引（用于统计不同反馈类型）
CREATE INDEX CONCURRENTLY IF NOT EXISTS "ReviewFeedback_feedback_idx" 
ON "ReviewFeedback"("feedback") 
WHERE "feedback" IS NOT NULL;

-- 验证索引创建结果
-- SELECT 
--   indexname,
--   indexdef
-- FROM pg_indexes 
-- WHERE tablename IN ('Review', 'ReviewFeedback') 
--   AND indexname LIKE '%_idx'
-- ORDER BY indexname; 
-- WHERE tablename IN ('Review', 'ReviewFeedback')
-- ORDER BY tablename, indexname;
