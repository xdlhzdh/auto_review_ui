import { PrismaClient } from '@prisma/client';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

const prisma = new PrismaClient();

// 解析命令行参数
const argv = yargs(hideBin(process.argv))
    .option('repo-name', {
        alias: 'repo',
        description: 'Repository name',
        type: 'string',
        demandOption: true
    })
    .option('commit-id', {
        alias: 'coid',
        description: 'Commit ID',
        type: 'string',
        demandOption: true
    })
    .option('change-id', {
        alias: 'chid',
        description: 'Change ID',
        type: 'string',
        demandOption: true
    })
    .option('ref', {
        alias: 'ref',
        description: 'Gerrit Ref',
        type: 'string',
        demandOption: false
    })
    .help()
    .argv;

async function checkReviewStatus(repoName, commitId, changeId, ref) {
    try {
        let existingStatus;

        if (ref) {
            // 当 ref 不为空时，只需检查 repoName 和 commitId 是否有新的 commit
            existingStatus = await prisma.review.findFirst({
                where: {
                    repoName: repoName,
                    commitId: commitId
                }
            });
        } else {
            // 当 ref 为空时，检查 repoName 和 changeId 是否存在记录
            existingStatus = await prisma.review.findFirst({
                where: {
                    repoName: repoName,
                    changeId: changeId
                }
            });
        }

        // 如果存在记录，返回 true；否则返回 false
        return Boolean(existingStatus);
    } catch (error) {
        console.error(`Error checking review status: ${error.message}`);
        return false;
    } finally {
        await prisma.$disconnect();
    }
}

// 执行检查并输出结果
async function main() {
    const isReviewed = await checkReviewStatus(argv.repoName, argv.commitId, argv.changeId, argv.ref);
    // 直接输出 true 或 false 作为结果
    console.log(isReviewed);
    process.exit(0);
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
