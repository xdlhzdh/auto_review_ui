# Docker Deployment Instructions

## Quick Start

### 1. Build and start all services
```bash
cd auto_review_ws/auto_review_ui
docker-compose up --build
```

### 2. Run in background
```bash
docker-compose up -d --build
```

### 3. Stop services
```bash
docker-compose down # Use -v to also remove volumes if needed (e.g., to reset the database [Danger!!! DATA LOSS !!!])
```

### 4. Rebuild a single service
```bash
# Rebuild only the UI service
docker-compose up --build autoreview-ui

# Rebuild only the database service
docker-compose up --build autoreview-db

# Rebuild only the Copilot service
docker-compose up --build copilot-svcs

# Rebuild and recreate the UI service
docker-compose up autoreview-ui --build --force-recreate -d

# Rebuild and recreate the Copilot service
docker-compose up copilot-svcs --build --force-recreate -d
```

## Service Access

- **Next.js App**: http://localhost:3009
- **PostgreSQL Database**: localhost:5439
- **Copilot Service**: http://localhost:8081

## Container Communication

- The `autoreview-ui` container can access the database via hostname `autoreview-db`
- The `autoreview-ui` container can access the Copilot service via hostname `copilot-svcs`
- The `autoreview-db` container can access the UI service via hostname `autoreview-ui`
- The `copilot-svcs` container can access the UI service via hostname `autoreview-ui`
- All containers are in the `autoreview-network` network

## Environment Variables

Containers use variables from the `.env` file, main configurations:
- `PGUSER`: Database username
- `PGPASSWORD`: Database password  
- `PGDATABASE`: Database name
- `TIME_ZONE`: Time zone setting
- `COPILOT_SERVICE_URL`: Copilot service URL (default: http://copilot-svcs:8081)
- `COPILOT_PORT`: Copilot service port (default: 8081)
- `COPILOT_LOG_LEVEL`: Copilot service log level (default: info)
- `COPILOT_SVCS_VERSION`: Copilot service version tag (default: docker)

## Data Persistence

Database data is stored in the Docker volume `db-data`, which is retained even if containers are deleted.

## Troubleshooting

### View logs
```bash
# View logs for all services
docker-compose logs

# View logs for a specific service
docker-compose logs autoreview-ui
docker-compose logs autoreview-db
docker-compose logs copilot-svcs
```

### Enter container
```bash
# Enter UI container
docker-compose exec autoreview-ui sh

# Enter database container
docker-compose exec autoreview-db sh

# Enter Copilot service container
docker-compose exec copilot-svcs sh
```
