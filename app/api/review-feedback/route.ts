import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';

// log对象定义
const log = {
  info: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[REVIEW-FEEDBACK] ${formatted}\n`;
    process.stdout.write(message, 'utf8', () => {
      // 回调确保写入完成
      process.stdout.uncork(); // 强制刷新缓冲区
    });
  },
  error: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[REVIEW-FEEDBACK] ERROR: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork(); // 强制刷新缓冲区
    });
  },
  warn: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[REVIEW-FEEDBACK] WARN: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork(); // 强制刷新缓冲区
    });
  }
};

const execPromise = util.promisify(exec);

export async function POST(req: Request) {
  if (req.method === 'POST') {
    try {
      // 确保 Prisma 客户端已连接
      await prisma.$connect();

      const { repoName, commitId, filePath, functionLocation, functionName, reviewComments, feedback, additionalComment, feedbackDate } = await req.json()

      // 验证必需的参数
      if (!repoName || !commitId || !filePath || !functionLocation) {
        return NextResponse.json({
          success: false,
          error: 'Missing required parameters: repoName, commitId, filePath, or functionLocation'
        }, { status: 400 });
      }

      const existingReview = await prisma.review.findUnique({
        where: {
          review_unique_constraint: {
            repoName,
            commitId
          }
        }
      });

      if (!existingReview) {
        return NextResponse.json({ message: 'Record does not exist, no action taken' }, { status: 400 });
      }

      const commitMessage = existingReview.commitMessage || '';
      // 支持 %FID=xxx 或 %PR=xxx 作为 featureId
      const fidMatch = commitMessage.match(/%FID=([\w-]+)/);
      const prMatch = commitMessage.match(/%PR=(\w+)/);
      const featureId = fidMatch ? fidMatch[1] : (prMatch ? prMatch[1] : null);

      const existingFeedback = await prisma.reviewFeedback.findUnique({
        where: {
          review_feedback_unique_constraint: {
            repoName: repoName,
            commitId: commitId,
            filePath: filePath,
            functionLocation: functionLocation
          }
        }
      });

      let newFeedback;

      if (existingFeedback) {
        // 记录存在，直接更新
        newFeedback = await prisma.reviewFeedback.update({
          where: {
            review_feedback_unique_constraint: {
              repoName: repoName,
              commitId: commitId,
              filePath: filePath,
              functionLocation: functionLocation
            }
          },
          data: {
            feedback,
            additionalComment,
            feedbackDate
          }
        });
      } else {
        // 记录不存在，需要创建
        if (!functionName || !reviewComments) {
          return NextResponse.json({
            success: false,
            error: 'Missing required fields for creation: functionName or reviewComments'
          }, { status: 400 });
        }

        newFeedback = await prisma.reviewFeedback.create({
          data: {
            repoName: repoName,
            commitId: commitId,
            filePath: filePath,
            functionLocation: functionLocation,
            functionName: functionName,
            reviewComments: reviewComments,
            feedback,
            additionalComment,
            feedbackDate
          }
        });
      }
      log.info('Review feedback update successfully')

      if (featureId && feedback) {
        const currentDir = path.dirname(fileURLToPath(import.meta.url));
        const pythonScript = path.join(currentDir, 'update_confluence_feedback.py');

        // 获取 changeId（如果存在的话）
        const changeId = existingReview.changeId || commitId;

        // 准备feedback数据，只包含需要更新的字段
        // 注意：不需要解码HTML实体，Confluence会自动处理
        const feedbackData = {
          feedback: feedback || '',
          additionalComment: additionalComment || '',
          feedbackDate: feedbackDate || ''
        };

        // 使用 Base64 编码来安全传递 JSON 数据，避免 shell 转义问题
        const feedbackDataJson = JSON.stringify(feedbackData);
        const feedbackDataBase64 = Buffer.from(feedbackDataJson).toString('base64');
        const pythonCommand = `python3 "${pythonScript}" -f "${featureId}" -p "${repoName}" -c "${changeId}" -i "${commitId}" --file_path "${filePath}" --function_location "${functionLocation}" --feedback_data_base64 "${feedbackDataBase64}"`;

        // 记录要执行的命令用于调试（不记录完整的 base64 以保持日志简洁）
        log.info('Executing Python command for commit:', commitId, 'feature:', featureId);

        // 异步执行 Python 脚本，不阻塞主流程
        execPromise(pythonCommand)
          .then(({ stdout, stderr }) => {
            if (stderr) {
              log.error('Python script stderr:', stderr);
              // 对于Confluence更新失败，我们需要特别记录
              log.error(`⚠️ Confluence update may have failed for commit ${commitId} in feature ${featureId}`);
              return stderr;
            }
            if (stdout) {
              log.info('Python script stdout:', stdout);
              log.info(`✅ Confluence update successful for commit ${commitId} in feature ${featureId}`);
              return stdout;
            }
            log.warn(`🤔 Python script executed but no output for commit ${commitId} in feature ${featureId}`);
            return null;  // [Fix building error] `then` statement block have to return a value
          })
          .catch((error) => {
            log.error('Failed to execute Python script:', (error as Error).message);
            log.error(`❌ Critical: Confluence update completely failed for commit ${commitId} in feature ${featureId}`);
            log.error('Command was:', pythonCommand);
          });
      } else {
        log.info('Feature ID:', featureId);
        log.info('Feedback:', feedback);
        log.info('No feature ID found or feedback provided, skipping Python script execution');
      }

      return NextResponse.json({ message: 'Review feedback update successfully', newFeedback }, { status: 200 })
    } catch (error) {
      log.error('Review feedback update failed: ', (error as Error).message)
      return NextResponse.json({ error: 'Failed to update review feedback' }, { status: 500 })
    } finally {
      await prisma.$disconnect();
    }
  } else {
    const response = NextResponse.json({ message: 'GET method not allowed' }, { status: 405 })
    response.headers.set('Allow', 'POST')
    response.headers.set('Content-Type', 'application/json')
    return response
  }
}
