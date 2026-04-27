# 数据库性能监控脚本

## 脚本说明

### `comprehensive_performance_benchmark.sql`
**作用**: 完整的数据库性能基准测试，包含详细技术分析和可视化报告  
**执行时间**: 30-60秒  
**用法**:
```bash
psql $DATABASE_URL -f comprehensive_performance_benchmark.sql
```

### `quick_performance_benchmark.sql`
**作用**: 快速性能状态检查，基于实时统计数据生成中文报告  
**执行时间**: 5-10秒  
**用法**:
```bash
psql $DATABASE_URL -f quick_performance_benchmark.sql
```

## 使用建议

- **日常监控**: 使用 `quick_performance_benchmark.sql`
- **深度分析**: 使用 `comprehensive_performance_benchmark.sql`
- **优化验证**: 在数据库优化前后运行 `comprehensive_performance_benchmark.sql`

## 输出示例

### comprehensive 输出
- 技术执行计划分析
- 有/无索引性能对比测试
- 可视化性能提升报告
- 系统健康度评分
- 优化建议

### quick 输出  
- 性能优化效果分析
- 系统状态概览
- 索引使用统计
- 简洁的中文报告

## 监控命令

```bash
# 日常检查
psql $DATABASE_URL -f quick_performance_benchmark.sql

# 月度分析
psql $DATABASE_URL -f comprehensive_performance_benchmark.sql

# 保存报告
psql $DATABASE_URL -f quick_performance_benchmark.sql > performance_$(date +%Y%m%d).log
```



## 📋 监控指南 / Monitoring Guide

### 定期监控计划 / Regular Monitoring Schedule

```bash
# 每日快速检查 / Daily Quick Check
0 9 * * * psql $DATABASE_URL -f /path/to/quick_performance_benchmark.sql > /var/log/daily_db_check.log

# 每周详细报告 / Weekly Detailed Report  
0 9 * * 1 psql $DATABASE_URL -f /path/to/comprehensive_performance_benchmark.sql > /var/log/weekly_db_analysis.log

# 月度深度分析 / Monthly Deep Analysis
0 9 1 * * psql $DATABASE_URL -f /path/to/comprehensive_performance_benchmark.sql > /var/log/monthly_db_report_$(date +%Y%m).log
```

### 关键指标监控查询 / Key Monitoring Queries
```sql
-- 检查索引使用情况 / Check index usage
SELECT relname, idx_scan, seq_scan, 
       ROUND(100.0 * idx_scan / NULLIF(idx_scan + seq_scan, 0), 1) || '%' as index_usage_rate
FROM pg_stat_user_tables WHERE relname = 'Review';

-- 检查索引效率 / Check index efficiency  
SELECT indexrelname, idx_tup_read, idx_tup_fetch,
       CASE WHEN idx_tup_read > 10000 THEN '🔥 高频使用'
            WHEN idx_tup_read > 1000 THEN '⚡ 常用'  
            WHEN idx_tup_read > 0 THEN '✅ 活跃'
            ELSE '❌ 未使用' END as usage_status
FROM pg_stat_user_indexes WHERE relname = 'Review'
ORDER BY idx_tup_read DESC;

-- 检查缓存命中率 / Check cache hit ratio
SELECT ROUND(100.0 * sum(blks_hit) / NULLIF(sum(blks_hit) + sum(blks_read), 0), 2) || '%' as cache_hit_ratio
FROM pg_stat_database WHERE datname = current_database();
```

### 警报阈值 / Alert Thresholds

| 指标 / Metric | 优秀 / Excellent | 良好 / Good | 需关注 / Attention | 警报 / Alert |
|---------------|------------------|-------------|------------------|--------------|
| 🎯 缓存命中率 / Cache Hit | ≥95% | ≥90% | 80-90% | <80% |
| 📈 索引使用率 / Index Usage | ≥50% | ≥25% | 10-25% | <10% |
| ⚡ 查询性能提升 / Query Improvement | ≥5倍 | ≥2倍 | 1.2-2倍 | <1.2倍 |

## 🔧 自定义和扩展 / Customization and Extension

### 更新性能基准数据 / Update Performance Baseline

快速报告脚本中的性能数据需要定期更新以反映实际情况：
Performance data in quick report script should be updated periodically to reflect actual conditions:

```sql
-- 在 quick_performance_benchmark.sql 中更新 / Update in quick_performance_benchmark.sql
WITH performance_metrics AS (
    SELECT 
        '时间排序查询' as test_name,
        0.112 as with_index_ms,    -- 从完整测试中获取实际数据 / Get actual data from full test
        0.573 as without_index_ms  -- 从完整测试中获取实际数据 / Get actual data from full test
    -- ... 更新其他测试用例 / Update other test cases
)
```

### 添加自定义测试 / Add Custom Tests

```sql
-- 在 comprehensive_performance_benchmark.sql 中添加测试用例 / Add test case in comprehensive script
\echo '--- Test Case 7: Your Custom Test ---'
\echo 'Query: Your custom query description'
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
-- 你的自定义查询 / Your custom query here
SELECT ...;
```

## ⚠️ 注意事项 / Important Notes

### 🔐 权限要求 / Permission Requirements

运行脚本需要以下数据库权限：
Scripts require the following database permissions:
- `SELECT` on `Review`, `ReviewFeedback` 表 / tables
- `SELECT` on `pg_stat_*` 系统视图 / system views  
- `SELECT` on `pg_indexes` 系统表 / system table

### 🚨 生产环境使用 / Production Environment Usage

- ✅ **安全性** / Safety: 两个脚本都是只读查询，不会修改数据 / Both scripts are read-only, no data modification
- ✅ **兼容性** / Compatibility: 适用于PostgreSQL 16.2，向下兼容 / Works with PostgreSQL 16.2, backward compatible
- ⚠️ **负载影响** / Load Impact: `comprehensive_performance_benchmark.sql` 会临时禁用索引进行测试 / Temporarily disables indexes for testing
- ⚠️ **执行时机** / Timing: 避免在高负载时段运行完整基准测试 / Avoid running full benchmark during high-load periods

### 📊 输出解读 / Output Interpretation

**性能提升计算公式 / Performance Improvement Formula**:
```
性能提升倍数 = 无索引执行时间 / 有索引执行时间
Performance Gain = Execution Time Without Index / Execution Time With Index
```

**改善等级划分 / Improvement Rating Scale**:
- 🚀 优秀 / Excellent: ≥5倍提升 / ≥5x improvement
- ⚡ 良好 / Good: ≥2倍提升 / ≥2x improvement
- ✅ 一般 / Moderate: ≥1.2倍提升 / ≥1.2x improvement  
- 📊 轻微 / Marginal: <1.2倍提升 / <1.2x improvement

## 📝 更新日志 / Changelog

### v1.3 (2025-08-21)
- ✅ 创建双语README文档 / Created bilingual README documentation
- ✅ 完善脚本关系说明 / Enhanced script relationship explanation
- ✅ 添加监控指南和警报阈值 / Added monitoring guide and alert thresholds
- ✅ 提供自定义扩展方法 / Provided customization and extension methods

### v1.2 (2025-08-21)  
- ✅ 添加自动化性能对比报告 / Added automated performance comparison report
- ✅ 修复索引大小查询语法错误 / Fixed index size query syntax error
- ✅ 创建快速性能报告脚本 / Created quick performance report script
- ✅ 添加中文友好界面 / Added Chinese-friendly interface

### v1.1 (2025-08-21)
- ✅ 创建综合性能基准测试脚本 / Created comprehensive performance benchmark script  
- ✅ 实现6个核心测试用例 / Implemented 6 core test cases
- ✅ 添加索引使用统计分析 / Added index usage statistics analysis

### v1.0 (2025-08-21)
- ✅ 初始版本发布 / Initial version release
- ✅ 基础性能测试功能 / Basic performance testing functionality

## 🤝 贡献指南 / Contributing Guidelines

如需修改或扩展脚本功能，请遵循以下原则：
When modifying or extending script functionality, please follow these principles:

1. 🔒 保持脚本的只读特性 / Maintain read-only nature of scripts
2. 📝 添加适当的注释和说明 / Add appropriate comments and documentation  
3. 🧪 测试新功能不影响现有输出格式 / Test that new features don't affect existing output format
4. 📚 更新相应的文档说明 / Update corresponding documentation
5. 🌐 保持双语支持 / Maintain bilingual support

---

**📞 技术支持 / Technical Support**: 如有问题或建议，请联系数据库运维团队 / For questions or suggestions, please contact the database operations team.

**🔗 相关文档 / Related Documentation**: 
- [数据库优化最佳实践 / Database Optimization Best Practices]
- [PostgreSQL性能调优指南 / PostgreSQL Performance Tuning Guide]  
- [索引策略设计文档 / Index Strategy Design Documentation]
