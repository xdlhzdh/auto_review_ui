#!/bin/bash

# Review Script for Auto Review System
# 参数说明:
# $1: project (项目名称) - 必需
# $2: commit_id (提交ID) - 必需
# $3: ref (引用) - 必需
# $4: email (用户邮箱) - 必需

PROJECT="$1"
COMMIT_ID="$2"
REF="$3"
EMAIL="$4"

# 强制输出函数
log() {
    local message="$1"
    # 只输出一次，让Node.js的child.stdout处理前缀
    echo "[REVIEW-SH] $message"
}

log "Starting review for project: $PROJECT"
log "Commit ID: $COMMIT_ID"
log "Ref: $REF"
log "Email: $EMAIL"

# 检查必需参数
if [ -z "$PROJECT" ] || [ -z "$COMMIT_ID" ] || [ -z "$REF" ] || [ -z "$EMAIL" ]; then
    log "Error: Missing required parameters"
    log "Usage: $0 <project> <commit_id> <ref> <email>"
    exit 1
fi

# 提取项目名称（最后一个/后面的字符串并转为小写）
REPO_NAME=$(echo "$PROJECT" | awk -F'/' '{print tolower($NF)}')
log "Extracted repo name: $REPO_NAME"
log "Full project name: $PROJECT"

# 获取主review脚本路径，根据环境动态确定
if [ -f "/workspace/run_review_and_update_db.sh" ]; then
    # 生产环境：使用workspace目录
    RUN_REVIEW_SCRIPT="/workspace/run_review_and_update_db.sh"
else
    # 开发环境：使用相对路径
    SCRIPT_DIR=$(dirname $(dirname "$(dirname "$(readlink -f "$0")")"))
    RUN_REVIEW_SCRIPT="$SCRIPT_DIR/run_review_and_update_db.sh"
fi

log "Calling main review script..."
log "Command: bash \"$RUN_REVIEW_SCRIPT\" \"$REPO_NAME\" \"$COMMIT_ID\" --headless --force --gerrit-project \"$PROJECT\" --ref \"$REF\" --email \"$EMAIL\""

# 设置环境变量表示这是从Node.js环境调用的
export NODEJS_SPAWN_ENV=true

# 调用主要的review脚本，传递完整的项目名称、commit ID和ref，并强制输出
bash "$RUN_REVIEW_SCRIPT" "$REPO_NAME" "$COMMIT_ID" --headless --force --gerrit-project "$PROJECT" --ref "$REF" --email "$EMAIL" 2>&1 | while IFS= read -r line; do
    log "$line"
done

# 获取管道中第一个命令的退出码（即主脚本的退出码）
exit_code=${PIPESTATUS[0]}
log "Main review script finished with exit code: $exit_code"
printf "" >&1 # 强制刷新
exit $exit_code
