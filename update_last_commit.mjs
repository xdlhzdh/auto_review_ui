// update_last_commit.mjs
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function updateLastCommit (repoName, commitId) {
  try {
    if (commitId === '--delete') {
      await prisma.lastCommit.delete({
        where: { repoName }
      })
      console.log(`Last commit record deleted successfully for repo '${repoName}'.`)
    } else {
      await prisma.lastCommit.upsert({
        where: { repoName },
        update: { commitId },
        create: { repoName, commitId }
      })
      console.log(`Last commit record updated successfully for repo '${repoName}' with commit ID '${commitId}'.`)
    }
  } catch (error) {
    throw new Error(`Error updating last commit record: ${error.message || error}`)
  } finally {
    await prisma.$disconnect()
  }
}

// 从命令行参数获取 repoName 和 commitId
const [repoName, commitId] = process.argv.slice(2)

if (!repoName || !commitId) {
  console.error('Usage: ts-node update_last_commit.mjs <REPO_NAME> <COMMIT_ID|--delete>')
  throw new Error('Missing required arguments: <REPO_NAME> and <COMMIT_ID|--delete>')
}

updateLastCommit(repoName, commitId).catch((e) => {
  console.error(e)
  process.exit(1)
})
