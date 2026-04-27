# 数据库索引性能对比

## 查询示例：按时间范围和项目过滤评审数据

```sql
SELECT * FROM "Review" 
WHERE "repoName" = 'asm' 
  AND "commitDate" >= '2024-01-01' 
  AND "commitDate" <= '2024-12-31'
ORDER BY "commitDate" DESC;
```

## 无索引情况（影响数据库服务器）
- **执行计划**: Sequential Scan (全表扫描)
- **扫描行数**: 全部数据行 (例如: 100,000 行)
- **执行时间**: ~2000ms
- **磁盘I/O**: 高 - 需要读取整个表
- **CPU使用**: 高 - 需要检查每一行数据

```
Seq Scan on "Review"  (cost=0.00..2445.00 rows=1000 width=100) (actual time=0.123..1987.456 rows=1000 loops=1)
  Filter: (("repoName" = 'asm') AND ("commitDate" >= '2024-01-01') AND ("commitDate" <= '2024-12-31'))
  Rows Removed by Filter: 99000
```

## 有索引情况（影响数据库服务器）
- **执行计划**: Index Scan (索引扫描)
- **扫描行数**: 仅匹配的行 (例如: 1,000 行)
- **执行时间**: ~50ms
- **磁盘I/O**: 低 - 只读取相关数据页
- **CPU使用**: 低 - 直接定位目标数据

```
Index Scan using "Review_repoName_commitDate_idx" on "Review"  (cost=0.29..45.23 rows=1000 width=100) (actual time=0.015..48.234 rows=1000 loops=1)
  Index Cond: (("repoName" = 'asm') AND ("commitDate" >= '2024-01-01') AND ("commitDate" <= '2024-12-31'))
```

## 客户端代码对比

### Prisma 查询代码（完全相同）
```typescript
// 无论有没有索引，客户端代码都一样
const reviews = await prisma.review.findMany({
    where: {
        repoName: 'asm',
        commitDate: {
            gte: new Date('2024-01-01'),
            lte: new Date('2024-12-31')
        }
    },
    orderBy: { commitDate: 'desc' }
});
```

### 性能感知差异
```typescript
// 无索引：客户端等待 2000ms
console.time('query');
const result = await fetchReviewStats(filters);
console.timeEnd('query'); // query: 2000ms

// 有索引：客户端等待 50ms  
console.time('query');
const result = await fetchReviewStats(filters);
console.timeEnd('query'); // query: 50ms
```

## 总结

**数据库服务器端影响**：
- ✅ 查询执行计划优化
- ✅ 物理I/O大幅减少
- ✅ CPU使用率降低
- ✅ 并发处理能力提升

**客户端影响**：
- ✅ 响应时间更快（间接受益）
- ✅ 连接池资源释放更快
- ⚪ 代码逻辑完全不变
- ⚪ 查询语法完全不变
