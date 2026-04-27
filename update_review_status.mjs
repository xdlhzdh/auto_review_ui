import { Command } from 'commander'
import { PrismaClient } from '@prisma/client'

/**
 * ReviewStatus 更新脚本
 * 
 * 重要使用说明：
 * 1. 此脚本仅应用于更新 "Skipped" 状态
 * 2. "Passed" 和 "Risky" 等其他状态必须与 Review 表在同一事务中同时更新
 * 3. 不遵循此原则可能导致数据不一致问题
 * 
 * 状态更新规则：
 * - Skipped: 可以使用此脚本单独更新
 * - Passed/Risky: 必须在处理 Review 表的同一事务中更新，不应使用此脚本
 */

const prisma = new PrismaClient()

const program = new Command()
program
  .requiredOption('--repo-name <repo-name>', 'repository name')
  .requiredOption('--commit-id <commit-id>', 'commit ID')
  .requiredOption('--status <status>', 'review status (Skipped, Passed, Risky)')
  .requiredOption('--commit-date <commit-date>', 'commit date in ISO format')
  .requiredOption('--author-name <author-name>', 'commit author name')
  .requiredOption('--author-email <author-email>', 'commit author email')
  .requiredOption('--commit-message <commit-message>', 'commit message')
  .option('--change-id <change-id>', 'change id (defaults to commit-id if not provided)')

program.parse(process.argv)

const options = program.opts()
console.log('Options:', options)

// Validate status value
const validStatuses = ['Skipped', 'Passed', 'Risky']
if (!validStatuses.includes(options.status)) {
  console.error(`Error: Status must be one of ${validStatuses.join(', ')}`)
  process.exit(1)
}

async function updateReviewStatus() {
  try {
    // 安全检查：给出警告，如果状态不是 Skipped
    if (options.status !== 'Skipped') {
      console.warn(`警告: 此脚本仅推荐用于更新 'Skipped' 状态。其他状态('${options.status}')应在与 Review 表相同的事务中更新，以避免数据不一致。`)
      console.warn(`继续执行可能导致数据不一致问题...`)
      process.exit(1)
    }

    // Use changeId if provided, otherwise default to commitId
    const changeId = options.changeId || options.commitId;

    // Prepare create and update data with the required fields
    const createData = {
      repoName: options.repoName,
      commitId: options.commitId,
      commitDate: new Date(options.commitDate),
      authorName: options.authorName,
      authorEmail: options.authorEmail,
      commitMessage: options.commitMessage,
      reviewStatus: options.status,
      changeId: changeId
    }

    const updateData = {
      commitDate: new Date(options.commitDate),
      authorName: options.authorName,
      authorEmail: options.authorEmail,
      commitMessage: options.commitMessage,
      reviewStatus: options.status,
      changeId: changeId
    }

    // Use upsert to create or update in a single operation
    await prisma.review.upsert({
      where: {
        review_unique_constraint: {
          repoName: options.repoName,
          commitId: options.commitId
        }
      },
      update: updateData,
      create: createData
    })

    console.log(`Created review status '${options.status}' for repository '${options.repoName}' with commit '${options.commitId}'.`)
  } catch (error) {
    throw new Error(`Failed to update review status: ${error.message || error}`)
  } finally {
    await prisma.$disconnect()
  }
}

updateReviewStatus().catch((e) => {
  console.error(e)
  process.exit(1)
})
