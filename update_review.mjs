import { Command } from 'commander'
import { PrismaClient } from '@prisma/client'
import fs from 'fs'
import { exec } from 'child_process'
import { promisify } from 'util'
import path from 'path'

const execAsync = promisify(exec)
const prisma = new PrismaClient()

const program = new Command()
program
  .requiredOption('--repo-name <repo-name>', 'repo name')
  .requiredOption('--commit-id <commit-id>', 'commit id')
  .requiredOption('--author-name <author-name>', 'author name')
  .requiredOption('--author-email <author-email>', 'author email')
  .requiredOption('--commit-message <commit-message>', 'commit message')
  .requiredOption('--commit-date <commit-date>', 'commit date')
  .requiredOption('--review-report <review-report>', 'review report file')
  .requiredOption('--comments-json <json>', 'comments json file')
  .option('--change-id <change-id>', 'change id (defaults to commit-id if not provided)')
  .option('--update-last-commit', 'update last commit')
  .option('--ref <ref>', 'Gerrit Ref (optional, if not provided, upload to Confluence will be skipped)')

program.parse(process.argv)

const options = program.opts()
console.log('Options:', options)

function parseComments(commentsFile) {
  if (!commentsFile || !fs.existsSync(commentsFile)) {
    console.log(`Comments json file not found: ${commentsFile}`)
    return null
  }

  try {
    const comments = fs.readFileSync(commentsFile, 'utf-8')
    const parsedData = JSON.parse(comments)

    // Verify that parsed data is an array
    if (!Array.isArray(parsedData)) {
      throw new Error(`Invalid comments format: expected an array but got ${typeof parsedData}`)
    }

    return parsedData
  } catch (error) {
    console.error('Failed to parse comments:', error)
    throw error // Re-throw to terminate program
  }
}

async function updateReview() {
  try {
    const commentsJson = parseComments(options.commentsJson);
    // Check if there are any comments and update the ReviewStatus accordingly
    const reviewStatus = Array.isArray(commentsJson) && commentsJson.length === 0 ? 'Passed' : 'Risky';
    const reviewReportContent = fs.readFileSync(options.reviewReport, 'utf-8');
    const commitDate = new Date(options.commitDate);
    // Use changeId if provided, otherwise default to commitId
    const changeId = options.changeId || options.commitId;

    const commonData = {
      commitDate: commitDate,
      authorName: options.authorName,
      authorEmail: options.authorEmail,
      commitMessage: options.commitMessage,
      reviewStatus: reviewStatus,
      reviewReport: reviewReportContent,
      reviewCommentsJson: commentsJson,
      totalCommentsNum: Array.isArray(commentsJson) ? commentsJson.length : 0,
      validCommentsNum: null, // This will be updated by user feedback
      changeId: changeId,
    };
    await prisma.$transaction([
      prisma.review.upsert({
        where: {
          review_unique_constraint: {
            repoName: options.repoName,
            commitId: options.commitId
          }
        },
        update: {
          ...commonData,
          reviewFeedbacks: {
            deleteMany: {},
          },
        },
        create: {
          repoName: options.repoName,
          commitId: options.commitId,
          ...commonData,
        }
      }),
      options.updateLastCommit && prisma.lastCommit.upsert({
        where: { repoName: options.repoName },
        update: { commitId: options.commitId },
        create: { repoName: options.repoName, commitId: options.commitId }
      })
    ].filter(Boolean));
    console.log(`Review updated for repo '${options.repoName}' commit '${options.commitId}' with status '${reviewStatus}'`);

    // 检查是否需要上传到 Confluence
    await uploadToConfluenceIfNeeded(reviewStatus, options.commitMessage, changeId, options.commitId, options.repoName, commentsJson, reviewReportContent);

  } catch (error) {
    throw new Error(`Failed to update DB: ${error.message || error}`)
  } finally {
    await prisma.$disconnect()
  }
}

async function uploadToConfluenceIfNeeded(reviewStatus, commitMessage, changeId, commitId, repoName, commentsJson, reviewReportContent) {
  try {
    // 条件1: 没有被跳过 (reviewStatus !== 'Skipped')
    if (reviewStatus === 'Skipped') {
      console.log('Review was skipped, no Confluence upload needed');
      return;
    }

    // 条件2: 检查是否存在 featureId (%FID=xxx)
    const fidMatch = commitMessage.match(/%FID=([\w-]+)/);
    const prMatch = commitMessage.match(/%PR=(\w+)/);
    const featureId = fidMatch ? fidMatch[1] : (prMatch ? prMatch[1] : null);

    if (!featureId) {
      console.log('No feature ID found in commit message, skipping Confluence upload');
      return;
    }

    // 条件3: 检查是否提供了 ref 参数
    if (!options.ref) {
      console.log('No ref provided, skipping Confluence upload');
      return;
    }

    console.log(`Feature ID found: ${featureId}, uploading to Confluence...`);

    // 准备上传到 Confluence 的数据 - 传递整个 commentsJson 数组
    try {
      // 调用 Python 脚本上传到 Confluence
      const pythonScript = path.join(process.cwd(), 'app/api/review-feedback/upload_confluence_page.py');

      // 将 commentsJson 数组写入临时文件，避免命令行参数中的特殊字符问题
      const tempCommentsFile = path.join('/tmp', `comments_${commitId}_${Date.now()}.json`);
      fs.writeFileSync(tempCommentsFile, JSON.stringify(commentsJson, null, 2));

      // 将 reviewReportContent 写入临时文件，避免命令行参数过长的问题
      const tempReviewFile = path.join('/tmp', `review_${commitId}_${Date.now()}.html`);
      fs.writeFileSync(tempReviewFile, reviewReportContent);

      // 从 ref 中提取 patch_set (ref 格式通常是 refs/changes/xx/xxxx/patch_set_number)
      const patchSetMatch = options.ref.match(/\/(\d+)$/);
      const patchSet = patchSetMatch ? patchSetMatch[1] : null;

      const pythonCommand = `python3 "${pythonScript}" -f "${featureId}" -p "${repoName}" -t "${changeId}" -i "${commitId}" -c "${tempCommentsFile}" -r "${tempReviewFile}" ${patchSet ? `-s "${patchSet}"` : ''}`;

      console.log(`Uploading comments to Confluence for commit ${commitId}...`);
      console.log(`Command: ${pythonCommand}`);

      const { stdout, stderr } = await execAsync(pythonCommand);

      if (stderr) {
        console.error('Confluence upload stderr:', stderr);
      }
      if (stdout) {
        console.log('Confluence upload stdout:', stdout);
      }

      console.log(`Successfully uploaded all comments to Confluence for commit ${commitId}`);

    } catch (uploadError) {
      console.error(`Failed to upload comments to Confluence for commit ${commitId}:`, uploadError.message);
      // 不中断整个流程
    }

  } catch (error) {
    console.error('Error in Confluence upload process:', error.message);
    // 不抛出错误，避免中断主要的数据库更新流程
  }
}

updateReview().catch((e) => {
  console.error(e)
  process.exit(1)
})
