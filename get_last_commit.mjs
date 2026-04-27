// get_last_commit.ts
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function getLastCommit (repoName) {
  const lastCommit = await prisma.lastCommit.findUnique({
    where: { repoName }
  })
  await prisma.$disconnect()
  console.log(lastCommit ? lastCommit.commitId : '')
}

// 从命令行参数获取 repoName
const repoName = process.argv[2]
getLastCommit(repoName).catch((e) => {
  console.error(e)
  process.exit(1)
})
