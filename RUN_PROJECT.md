# Run the Project

This guide shows how to start the full chat platform locally and the main commands to use.

## 1. Prerequisites

Make sure you have installed:
- Docker Desktop
- Node.js 20+
- npm
- Git

## 2. Start the full stack with Docker

From the project root:

```bash
docker compose up --build
```

This starts the core services:
- auth-service
- user-service
- chat-service
- dashboard-service
- api-gateway
- frontend
- supporting services such as PostgreSQL, MongoDB, Redis, RabbitMQ, Prometheus, and Grafana

To stop everything:

```bash
docker compose down
```

## 3. Run the frontend locally

From the project root:

```bash
cd frontend
npm install
npm run dev
```

Open the app in your browser at:
- http://localhost:5173
- http://localhost:5173/chat

If you are using the Docker-based stack, the frontend may also be available through the gateway at:
- http://localhost:8080

## 4. Open it in the browser

After the frontend is running:
1. Open your browser.
2. Go to http://localhost:5173.
3. If the app redirects to the login page, sign in with Google.
4. After authentication, you will be taken into the chat experience.

If you want to open the chat page directly, use:
- http://localhost:5173/chat

## 4. Run the chat service locally

From the project root:

```bash
cd services/chat-service
npm install
npm test
node src/server.js
```

The chat service runs on:
- http://localhost:3002

## 5. Run the auth service locally

From the project root:

```bash
cd services/auth-service
npm install
go run ./cmd/main
```

The auth service runs on:
- http://localhost:8081

## 6. Useful helper commands

### Docker
```bash
docker compose ps
docker compose logs -f chat-service
docker compose restart chat-service
```

### Frontend
```bash
cd frontend
npm run build
```

### Chat service tests
```bash
cd services/chat-service
npm test
```

## 7. Common troubleshooting

If the app does not start correctly:
- make sure Docker Desktop is running
- check container health with:

```bash
docker compose ps
```

- inspect logs:

```bash
docker compose logs -f
```

- rebuild a specific service:

```bash
docker compose up --build chat-service
```
