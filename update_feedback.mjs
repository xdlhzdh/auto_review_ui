import { Command } from 'commander'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const program = new Command()
program
  .requiredOption('--repo-name <repo-name>', 'repo name')
  .requiredOption('--commit-id <commit-id>', 'commit id')

program.parse(process.argv)

const options = program.opts()
console.log('Options:', options)

async function clearReviewFeedback() {
  try {
    const result = await prisma.reviewFeedback.deleteMany({
      where: {
        repoName: options.repoName,
        commitId: options.commitId
      }
    })
    console.log(`Cleared ${result.count} review feedback records for repo '${options.repoName}' with commit '${options.commitId}'.`)
  } catch (error) {
    throw new Error(`Failed to clear review feedback: ${error.message || error}`)
  } finally {
    await prisma.$disconnect()
  }
}

clearReviewFeedback().catch((e) => {
  console.error(e)
  process.exit(1)
})
