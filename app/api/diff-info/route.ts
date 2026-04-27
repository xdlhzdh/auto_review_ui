import { ReviewFeedback as PrismaReviewFeedback, PrismaClient } from '@prisma/client'
import { NextResponse } from 'next/server'
import { exec } from 'child_process'
import { promisify } from 'util'

// log对象定义
const log = {
  info: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[DIFF-INFO] ${formatted}\n`;
    process.stdout.write(message, 'utf8', () => {
      // 回调确保写入完成
      process.stdout.uncork(); // 强制刷新缓冲区
    });
  },
  error: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[DIFF-INFO] ERROR: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork(); // 强制刷新缓冲区
    });
  },
  warn: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[DIFF-INFO] WARN: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork(); // 强制刷新缓冲区
    });
  }
};

const execPromise = promisify(exec)

interface ReviewFeedback {
  filePath: string;
  functionLocation: string;
  functionName: string;
  reviewComments: string;
  feedback: string | null;
  additionalComment: string | null;
  feedbackDate: Date | null;
}

export async function GET(req: Request) {
  // 每次请求都创建新的 Prisma 客户端
  const prisma = new PrismaClient({
    log: ['error'],
    datasources: {
      db: {
        url: process.env.DATABASE_URL,
      },
    },
  });

  try {
    // 确保 Prisma 客户端已连接
    await prisma.$connect();

    const { searchParams } = new URL(req.url)
    const repo = searchParams.get('repo')
    const commit = searchParams.get('commit')
    if (!repo || !commit) {
      return NextResponse.json({ error: 'Missing repo or commit parameter' }, { status: 400 })
    }

    const excludedPaths = ['**/test/**', '**/tests/**', '**/3rdparty/**', '**/third_party/**', '**/benchmark/**'];
    const repoPath = `../repos/${repo}`;
    const gitShowCmd = `git -C ${repoPath} show ${commit} --function-context -- '*.c' '*.cpp' '*.cxx' '*.h' '*.hpp' '*.cc' '*.hxx' ${excludedPaths.map(path => `':(glob,exclude)${path}'`).join(' ')}`;

    const { stdout } = await execPromise(gitShowCmd, { maxBuffer: 10 * 1024 * 1024 }); // 增加 maxBuffer 到 10MB
    if (stdout.includes('fatal: bad object')) {
      return NextResponse.json({ error: 'Invalid commit' }, { status: 400 })
    }
    const review = await prisma.review.findUnique({
      where: {
        review_unique_constraint: {
          repoName: repo,
          commitId: commit
        }
      }
    })

    // get updated review feedback
    const prismaReviewFeedback: PrismaReviewFeedback[] = (await prisma.reviewFeedback.findMany({
      where: {
        repoName: repo,
        commitId: commit
      }
    }))

    const reviewFeedback: ReviewFeedback[] = prismaReviewFeedback.map((feedback) => ({
      filePath: feedback.filePath,
      functionLocation: feedback.functionLocation,
      functionName: feedback.functionName,
      reviewComments: feedback.reviewComments,
      feedback: feedback.feedback,
      additionalComment: feedback.additionalComment,
      feedbackDate: feedback.feedbackDate
    }))

    if (review && review.reviewReport && review.reviewCommentsJson) {
      // log.info('Review report:', review.reviewReport)
      // log.info('Review comments JSON:', review.reviewCommentsJson)
      // log.info('Review feedback:', reviewFeedback)
      return NextResponse.json({
        diff: stdout,
        reviewReport: review.reviewReport,
        reviewCommentsJson: review.reviewCommentsJson,
        reviewFeedback
      }, { status: 200 })
    } else {
      return NextResponse.json({ error: 'No GPT review comments available' }, { status: 400 })
    }
  } catch (error) {
    if (error instanceof Error) {
      log.error(error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ error: 'Unknown error' }, { status: 500 })
  } finally {
    // 确保断开连接，释放资源
    await prisma.$disconnect();
  }
}
