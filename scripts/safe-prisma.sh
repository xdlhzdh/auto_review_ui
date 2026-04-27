#!/bin/bash

# Check for dangerous commands
if [[ "$*" == *"db push"* && "$*" == *"--force-reset"* ]] || [[ "$*" == *"migrate reset"* ]]; then
    echo -e "${RED}⚠️  Warning: You are running a dangerous command that will wipe the database!${NC}"
    echo "Command: prisma $*"
    # First confirmation
    read -p "First confirmation: Are you sure you want to continue? (yes/NO): " confirm1
    if [[ "$confirm1" != "yes" ]]; then
        echo "❌ Execution cancelled."
        exit 1
    fi

    # Second confirmation
    read -p "Second confirmation: Please enter 'I Confirm' to continue: " confirm2
    if [[ "$confirm2" != "I Confirm" ]]; then
        echo "❌ Second confirmation failed, execution cancelled."
        exit 1
    fi
fi

# Execute Prisma CLI
npx prisma "$@"
