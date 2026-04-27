import { Prisma, ReviewStatusEnum } from '@prisma/client'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// log对象定义
const log = {
  info: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[VALIDATE-COMMENTS] ${formatted}\n`;
    process.stdout.write(message, 'utf8', () => {
      // 回调确保写入完成
      process.stdout.uncork(); // 强制刷新缓冲区
    });
  },
  error: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[VALIDATE-COMMENTS] ERROR: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork(); // 强制刷新缓冲区
    });
  },
  warn: (...messages: any[]) => {
    const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
    const message = `[VALIDATE-COMMENTS] WARN: ${formatted}\n`;
    process.stderr.write(message, 'utf8', () => {
      process.stderr.uncork(); // 强制刷新缓冲区
    });
  }
};

export async function POST(request: Request) {
  try {
    // 确保 Prisma 客户端已连接
    await prisma.$connect();

    const { repoName, commitId, totalCommentsNum, validCommentsNum } = await request.json()

    // 验证必需的参数
    if (!repoName || !commitId) {
      return NextResponse.json(
        { success: false, error: 'Missing required parameters: repoName or commitId' },
        { status: 400 }
      )
    }

    // 验证数字参数
    if (typeof totalCommentsNum !== 'number' || typeof validCommentsNum !== 'number') {
      return NextResponse.json(
        { success: false, error: 'totalCommentsNum and validCommentsNum must be numbers' },
        { status: 400 }
      )
    }

    // 准备更新数据，根据validCommentsNum条件决定是否更新reviewStatus
    const updateData: any = {
      validCommentsNum: validCommentsNum,
      totalCommentsNum: totalCommentsNum
    }

    // 当validCommentsNum为0时，同时更新reviewStatus为Passed
    if (validCommentsNum === 0) {
      updateData.reviewStatus = ReviewStatusEnum.Passed
    } else {
      updateData.reviewStatus = ReviewStatusEnum.Risky
    }

    // 直接更新所有字段
    const updatedReview = await prisma.review.update({
      where: {
        review_unique_constraint: {
          repoName: repoName,
          commitId: commitId
        }
      },
      data: updateData,
      select: {
        id: true,
        repoName: true,
        commitId: true,
        totalCommentsNum: true,
        validCommentsNum: true,
        reviewStatus: true,
        commitDate: true,
        authorName: true,
        authorEmail: true,
        commitMessage: true
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Valid comments number updated successfully',
      data: {
        id: updatedReview.id,
        repoName: updatedReview.repoName,
        commitId: updatedReview.commitId,
        totalCommentsNum: updatedReview.totalCommentsNum,
        validCommentsNum: updatedReview.validCommentsNum,
        commitDate: updatedReview.commitDate,
        authorName: updatedReview.authorName,
        authorEmail: updatedReview.authorEmail,
        commitMessage: updatedReview.commitMessage
      }
    })

  } catch (error) {
    log.error('Error updating valid comments number:', error)

    // 处理特定的Prisma错误
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json(
        { success: false, error: 'Review record not found' },
        { status: 404 })
    }

    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  } finally {
    await prisma.$disconnect()
  }
}
