# 现有索引分析报告

## 🔍 Schema 中的自动索引

### Review 表
```sql
-- 来自 @@unique([repoName, commitId]) 约束
"review_unique_constraint" UNIQUE (repoName, commitId)
```

### ReviewFeedback 表  
```sql
-- 来自 @@unique([repoName, commitId, filePath, functionLocation]) 约束
"review_feedback_unique_constraint" UNIQUE (repoName, commitId, filePath, functionLocation)
```

### User 表
```sql
-- 来自 @unique email 约束
"User_email_key" UNIQUE (email)
```

## 📊 查询模式 vs 现有索引匹配度

### 当前 API 查询模式分析：

1. **主查询模式**：
   ```sql
   WHERE repoName = ? AND commitDate >= ? AND commitDate <= ?
   ORDER BY commitDate DESC
   ```
   - 现有索引：`(repoName, commitId)` ❌ **不匹配** - 缺少 commitDate
   - 需要新索引：`(repoName, commitDate DESC)` ✅

2. **按作者过滤**：
   ```sql  
   WHERE authorEmail = ? AND commitDate >= ? AND commitDate <= ?
   ORDER BY commitDate DESC
   ```
   - 现有索引：无 ❌ **不匹配**
   - 需要新索引：`(authorEmail, commitDate DESC)` ✅

3. **按状态过滤**：
   ```sql
   WHERE reviewStatus = ? AND commitDate >= ? AND commitDate <= ?  
   ORDER BY commitDate DESC
   ```
   - 现有索引：无 ❌ **不匹配**
   - 需要新索引：`(reviewStatus, commitDate DESC)` ✅

4. **通用时间排序**：
   ```sql
   ORDER BY commitDate DESC LIMIT ?
   ```
   - 现有索引：无 ❌ **不匹配**
   - 需要新索引：`(commitDate DESC)` ✅

## 🎯 优化后的索引策略

### 保留的现有索引：
- ✅ `(repoName, commitId)` - 用于数据完整性和精确查找
- ✅ `(repoName, commitId, filePath, functionLocation)` - 用于反馈完整性
- ✅ `(email)` - 用户唯一性

### 新增的性能索引：
- ✅ `(commitDate DESC)` - 通用时间排序
- ✅ `(repoName, commitDate DESC)` - 项目+时间查询
- ✅ `(authorEmail, commitDate DESC)` - 作者+时间查询  
- ✅ `(reviewStatus, commitDate DESC)` - 状态+时间查询
- ✅ `(validCommentsNum)` WHERE > 0 - 评论数量过滤（主要字段）
- ❌ `(totalCommentsNum)` - **不建议创建**：选择性低(17.3%)，数值范围小(0-3)，主要作为备选值使用
- ✅ `(feedback)` WHERE NOT NULL - 反馈统计

## 💡 关键洞察

1. **互补而非重复**：
   - 现有的 `(repoName, commitId)` 主要用于唯一性约束
   - 新的 `(repoName, commitDate DESC)` 优化查询性能
   - 两者服务不同目的，都有存在价值

2. **索引顺序很重要**：
   - `(repoName, commitId)` ≠ `(repoName, commitDate)`
   - 查询优化器会根据 WHERE 条件和 ORDER BY 选择最适合的索引

3. **部分索引优化**：
   - 使用 WHERE 条件创建部分索引，减少存储空间
   - 只为实际需要的数据行创建索引

## 📈 预期性能提升

### 查询类型 | 现有性能 | 优化后性能 | 提升倍数
- 按项目+时间过滤 | 全表扫描 | 索引扫描 | 10-50x
- 按作者+时间过滤 | 全表扫描 | 索引扫描 | 10-50x  
- 按状态+时间过滤 | 全表扫描 | 索引扫描 | 10-50x
- 时间范围+排序 | 排序操作 | 索引顺序 | 5-20x
