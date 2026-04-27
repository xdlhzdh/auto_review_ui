# Use official Node.js alpine image as base image
FROM node:alpine

# Set proxy environment variables
ARG HTTP_PROXY
ARG HTTPS_PROXY
ENV http_proxy=$HTTP_PROXY
ENV https_proxy=$HTTPS_PROXY

ENV ELECTRON_GET_USE_PROXY=true
ENV GLOBAL_AGENT_HTTP_PROXY=$HTTPS_PROXY
ENV GLOBAL_AGENT_HTTPS_PROXY=$HTTPS_PROXY

# Print HTTPS_PROXY environment variable
RUN echo "HTTPS_PROXY: $HTTPS_PROXY"

# install git, bash, findutils, openssh, curl and other dependencies
# Install Chromium and dependencies for Puppeteer, and sudo for privilege escalation
RUN apk add --no-cache git python3 py3-pip bash findutils openssh-client curl sudo \
    chromium nss freetype freetype-dev harfbuzz ca-certificates ttf-freefont tzdata \
    && rm -rf /var/cache/apk/*

# Build arguments for user creation
ARG USER
ARG UID
ARG GID

# Create user and group if UID and GID are provided
RUN if [ -n "$UID" ] && [ -n "$GID" ] && [ -n "$USER" ]; then \
    addgroup -g $GID $USER && \
    adduser -D -u $UID -G $USER -s /bin/bash $USER && \
    echo "$USER ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers; \
    fi

# Tell Puppeteer to skip downloading Chromium and use system-installed version
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser 

# Create and activate a Python virtual environment
RUN python3 -m venv /venv && \
    . /venv/bin/activate && \
    pip install --no-cache-dir atlassian-python-api beautifulsoup4 lxml cssutils unidiff GitPython

# Set the virtual environment path
ENV PATH="/venv/bin:$PATH"

# Set working directory
WORKDIR /app

# Test network connectivity
RUN echo "Testing network connectivity..." && \
    wget -q --spider https://registry.yarnpkg.com && \
    echo "Registry connection OK" || echo "Registry connection FAILED"

COPY package-production.json ./package.json
COPY yarn.lock ./

# Configure yarn proxy settings
RUN if [ -n "$HTTP_PROXY" ]; then \
    echo "Setting HTTP proxy: $HTTP_PROXY" && \
    yarn config set proxy $HTTP_PROXY; \
    fi && \
    if [ -n "$HTTPS_PROXY" ]; then \
    echo "Setting HTTPS proxy: $HTTPS_PROXY" && \
    yarn config set https-proxy $HTTPS_PROXY; \
    fi

# Install dependencies
RUN yarn install --frozen-lockfile --network-concurrency 8 --verbose || (echo "Yarn install failed. Check logs above for details." && exit 1)

# Copy prisma schema first
COPY prisma ./prisma/

# Generate Prisma client
RUN yarn prisma generate

# Copy source code
COPY . .

# Make start script executable
RUN chmod +x ./start-with-ssh.sh

# Build application
RUN yarn build

# Create /appuser directory with proper permissions during build (as root)
RUN mkdir -p /appuser/.ssh && \
    chmod 755 /appuser/.ssh && \
    chmod 755 /appuser && \
    echo "ALL ALL=(ALL) NOPASSWD: /bin/chown" >> /etc/sudoers

# Expose port 3000
EXPOSE 3000

# Create entrypoint script
RUN printf '#!/bin/sh\n\
    # Ensure all output goes to stdout/stderr for Docker logs\n\
    set -e\n\
    \n\
    echo "[ENTRYPOINT] Starting autoreview-ui container..."\n\
    \n\
    # Set ownership of directories to current user using sudo\n\
    echo "[ENTRYPOINT] Setting ownership of directories..."\n\
    sudo chown -R $(id -u):$(id -g) /appuser 2>/dev/null || true\n\
    \n\
    if [ -d "/tmp/host-ssh" ]; then\n\
    echo "[ENTRYPOINT] Setting up SSH keys..."\n\
    cp /tmp/host-ssh/* /appuser/.ssh/ 2>/dev/null || true\n\
    chmod 700 /appuser/.ssh 2>/dev/null || true\n\
    chmod 600 /appuser/.ssh/id_rsa* 2>/dev/null || true\n\
    chmod 600 /appuser/.ssh/known_hosts 2>/dev/null || true\n\
    chmod 600 /appuser/.ssh/config 2>/dev/null || true\n\
    sed -i "s|$HOST_HOME/.ssh/|/appuser/.ssh/|g" /appuser/.ssh/config 2>/dev/null || true\n\
    sed -i "s|~/.ssh|/appuser/.ssh|g" /appuser/.ssh/config 2>/dev/null || true\n\
    sed -i "/GSSAPIAuthentication/d" /appuser/.ssh/config 2>/dev/null || true\n\
    echo "[ENTRYPOINT] SSH setup completed"\n\
    # Configure Git credentials for Gerrit\n\
    echo "Configuring Git credentials for Gerrit...";\n\
    git config --global credential.helper store;\n\
    echo "https://${GERRIT_USERNAME}:${GERRIT_PASSWORD}@gerrit.company.example.com" > /appuser/.git-credentials;\n\
    chmod 600 /appuser/.git-credentials;\n\
    ssh -o BatchMode=yes -o StrictHostKeyChecking=no -F /appuser/.ssh/config gerrit.company.example.com -p 29418 2>/dev/null || echo "[WARNING] Could not connect to Gerrit"\n\
    \n\
    echo "[ENTRYPOINT] Starting SSH Agent..."\n\
    eval $(ssh-agent -s)\n\
    ssh-add /appuser/.ssh/id_rsa_gerrit 2>/dev/null || echo "[WARNING] Could not add SSH key"\n\
    echo "[ENTRYPOINT] SSH Agent started with PID: $SSH_AGENT_PID"\n\
    fi\n\
    \n\
    echo "[ENTRYPOINT] Starting cron service in background..."\n\
    yarn cron &\n\
    \n\
    echo "[ENTRYPOINT] Starting yarn application..."\n\
    exec yarn start' > /entrypoint.sh && chmod +x /entrypoint.sh

# Start application with SSH setup
ENTRYPOINT ["/entrypoint.sh"]
