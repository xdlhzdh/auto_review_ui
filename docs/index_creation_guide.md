# 数据库索引创建指南

## 🔍 执行前检查

### 1. 检查当前数据量
```sql
-- 检查表大小
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(tablename::regclass)) as size,
    pg_stat_get_tuples_returned(c.oid) as row_count
FROM pg_tables pt
JOIN pg_class c ON c.relname = pt.tablename
WHERE tablename IN ('Review', 'ReviewFeedback');

-- 检查具体行数
SELECT 
    'Review' as table_name,
    COUNT(*) as row_count,
    MIN("commitDate") as earliest_date,
    MAX("commitDate") as latest_date
FROM "Review"
UNION ALL
SELECT 
    'ReviewFeedback' as table_name,
    COUNT(*) as row_count,
    MIN("feedbackDate") as earliest_date,
    MAX("feedbackDate") as latest_date
FROM "ReviewFeedback";
```

### 2. 检查现有索引
```sql
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE tablename IN ('Review', 'ReviewFeedback')
ORDER BY tablename, indexname;
```

## ⚠️ 执行建议

### 时间安排
- **最佳时间**: 业务低峰期（如凌晨2-4点）
- **预估时间**: 
  - < 10万行：1-5分钟
  - 10-100万行：5-30分钟  
  - > 100万行：30分钟以上

### 监控指标
```sql
-- 监控索引创建进度（另开终端执行）
SELECT 
    pid,
    state,
    query_start,
    now() - query_start as duration,
    query
FROM pg_stat_activity 
WHERE query LIKE '%CREATE INDEX%'
   OR query LIKE '%CONCURRENTLY%';
```

### 磁盘空间检查
```sql
-- 检查可用磁盘空间
SELECT 
    pg_size_pretty(
        sum(pg_database_size(datname))
    ) as total_db_size
FROM pg_database;
```

## 🚀 执行步骤

### 1. 备份重要数据（可选，但推荐）
```bash
# 仅备份schema（快速）
pg_dump -h localhost -U your_user -d your_db --schema-only > schema_backup.sql

# 或者完整备份（如果数据量不大）
pg_dump -h localhost -U your_user -d your_db > full_backup.sql
```

### 2. 执行索引创建
```bash
# 连接到数据库
psql -h localhost -U your_user -d your_db

# 执行索引创建脚本
\i /path/to/add_performance_indexes.sql
```

### 3. 验证索引效果
```sql
-- 检查索引是否创建成功
SELECT 
    indexname,
    indexdef
FROM pg_indexes 
WHERE tablename = 'Review'
  AND indexname LIKE '%_idx';

-- 检查查询执行计划
EXPLAIN (ANALYZE, BUFFERS) 
SELECT * FROM "Review" 
WHERE "repoName" = 'your_repo_name'
  AND "commitDate" >= NOW() - INTERVAL '1 month'
ORDER BY "commitDate" DESC 
LIMIT 10;
```

## ⚡ 预期效果

### 创建过程中
- ✅ 数据保持完整，可正常查询
- ⚠️ 创建期间可能会有轻微性能影响
- ⚠️ 磁盘空间会增加（索引大小约为表大小的10-30%）

### 创建完成后  
- 🚀 查询性能显著提升（2-50倍加速）
- 🚀 页面响应时间明显改善
- 🚀 数据库CPU使用率降低

## 🆘 应急处理

### 如果索引创建失败
```sql
-- 清理失败的索引（如果存在）
DROP INDEX IF EXISTS "Review_repoName_commitDate_idx";
-- 重新创建
```

### 如果需要回滚
```sql
-- 删除所有新建的索引
DROP INDEX IF EXISTS "Review_repoName_commitDate_idx";
DROP INDEX IF EXISTS "Review_authorEmail_commitDate_idx";
-- ... 其他索引
```
