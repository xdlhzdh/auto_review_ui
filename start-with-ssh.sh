#!/bin/bash

echo "[STARTUP] Initializing SSH Agent for Node.js process..."

# First try to load SSH agent environment from file
if [ -f "/tmp/ssh-agent-env" ]; then
    echo "[STARTUP] Loading SSH Agent environment from /tmp/ssh-agent-env"
    source /tmp/ssh-agent-env
    echo "[STARTUP] Loaded SSH_AUTH_SOCK: $SSH_AUTH_SOCK"
    echo "[STARTUP] Loaded SSH_AGENT_PID: $SSH_AGENT_PID"
fi

# Start SSH agent if not running
if [ -z "$SSH_AUTH_SOCK" ]; then
    echo "[STARTUP] Starting SSH Agent..."
    eval $(ssh-agent -s)

    # Add SSH key if it exists
    if [ -f "/appuser/.ssh/id_rsa_gerrit" ]; then
        ssh-add /appuser/.ssh/id_rsa_gerrit
        echo "[STARTUP] SSH key added: id_rsa_gerrit"
    fi

    echo "[STARTUP] SSH Agent PID: $SSH_AGENT_PID"
    echo "[STARTUP] SSH Auth Socket: $SSH_AUTH_SOCK"
else
    echo "[STARTUP] SSH Agent already running"
    # Test if we can list SSH keys
    if ssh-add -l >/dev/null 2>&1; then
        echo "[STARTUP] SSH Agent is working, keys loaded:"
        ssh-add -l
    else
        echo "[STARTUP] SSH Agent connection failed"
    fi
fi

echo "[STARTUP] Starting Next.js application..."
exec yarn start
