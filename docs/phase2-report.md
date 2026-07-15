# Phase 2 Project Report: Scalable Real-Time Chat Platform

**Course:** Software Architecture — Phase 2  
**Project Name:** Scalable Real-Time Chat Platform  
**Architecture Style:** Microservices-based distributed system  

---

## Table of Contents
1. [Executive Summary](#section-1--executive-summary)
2. [System Architecture Overview](#section-2--system-architecture-overview)
3. [API Gateway Deep Dive](#section-3--api-gateway-deep-dive)
4. [Service Deep Dives](#section-4--service-deep-dives)
5. [Data Architecture](#section-5--data-architecture)
6. [Async Communication](#section-6--async-communication)
7. [Observability](#section-7--observability)
8. [Security Architecture](#section-8--security-architecture)
9. [Deployment Architecture](#section-9--deployment-architecture)
10. [Architecture Decisions Record (ADR) Summary](#section-10--architecture-decisions-record-summary)
11. [How to Run the Project](#section-11--how-to-run-the-project)
12. [Demo Scenarios](#section-12--demo-scenarios)
13. [Known Issues and Future Work](#section-13--known-issues-and-future-work)
14. [Glossary](#glossary)

---

## SECTION 1 — EXECUTIVE SUMMARY

The Scalable Real-Time Chat Platform is a comprehensive, distributed system designed to provide low-latency communication and real-time analytics. The system allows users to create chat rooms, exchange messages via WebSockets, and monitor platform-wide metrics through a specialized dashboard. By integrating advanced architectural patterns such as API gateways, message brokers, and polyglot persistence, the platform demonstrates a robust approach to modern web application development.

The project adopts a microservices architectural style, leveraging a "polyglot" approach where each service is built using the most appropriate technology for its specific domain. We utilize Go for high-performance authentication and user management, Node.js for event-driven real-time chat, and Python for data-intensive analytics. This separation of concerns ensures that individual components can be scaled, deployed, and maintained independently, significantly reducing the blast radius of potential failures.

Key technical achievements include the implementation of a high-performance API Gateway using OpenResty with custom Lua scripting for JWT validation and rate limiting. The system also features a resilient event-driven pipeline using RabbitMQ, ensuring that analytics data is processed asynchronously without impacting the core chat experience. Furthermore, a full observability stack (Prometheus, Grafana, OpenSearch) has been integrated to provide real-time visibility into system health, performance metrics, and logs.

This project successfully meets and exceeds the Phase 2 course requirements by implementing a distributed architecture that addresses scalability, security, and resilience. It demonstrates a practical application of complex architectural concepts, including database-per-service patterns, circuit breakers, and centralized observability, providing a production-ready foundation for a large-scale communication platform.

---

## SECTION 2 — SYSTEM ARCHITECTURE OVERVIEW

### 2.1 Architecture Style
The system is built using a **Microservices Architecture**. This decision was made to address the inherent limitations of monolithic applications when scaling for high concurrency and diverse feature sets.

**Trade-offs and Justifications:**
*   **Complexity vs. Scalability:** While microservices introduce operational complexity (service discovery, network latency, distributed tracing), they allow us to scale specific components (like the Chat Service) horizontally without over-provisioning resources for stable services (like the Auth Service).
*   **Independent Deployment:** Each service is containerized and versioned independently. A bug fix in the Dashboard Service can be deployed without restarting the entire platform, ensuring higher availability.
*   **Fault Isolation:** If the Dashboard Service fails due to a memory leak in its Python consumer, the core Chat and Auth functionalities remain operational.
*   **Technology Flexibility:** Different domains require different tools. We chose Go for its speed and concurrency model in core services, Node.js for its superior WebSocket ecosystem, and Python for its data processing capabilities.

**Polyglot Persistence:**
We avoid the "one size fits all" database approach.
*   **PostgreSQL:** Chosen for Auth and User data due to its strong consistency guarantees and relational capabilities, essential for identity management.
*   **MongoDB:** Chosen for Chat data because chat messages are naturally document-oriented, append-heavy, and benefit from MongoDB's horizontal scaling (sharding).
*   **Redis:** Utilized as a high-speed cache for session management and real-time counter aggregation in the Dashboard.

### 2.2 C4 Model Description

*   **Level 1: System Context:**
    *   **Users:** End-users who interact with the system via the React frontend.
    *   **External Systems:** Google OAuth 2.0 API is used for identity verification.
*   **Level 2: Container Diagram:**
    *   **API Gateway (OpenResty):** The entry point. Handles SSL, Routing, Auth, and Rate Limiting.
    *   **Auth Service:** Manages Google OAuth flow and issues JWTs.
    *   **User Service:** Manages user profiles and search.
    *   **Chat Service:** Handles real-time message exchange and WebSocket management.
    *   **Dashboard Service:** Consumes events and serves analytics.
    *   **Persistence Stores:** PostgreSQL, MongoDB, Redis.
    *   **Message Broker:** RabbitMQ for inter-service events.
*   **Level 3: Component Diagram:**
    *   Inside each service, we follow a layered architecture: **Handlers** (controllers), **Services** (business logic), and **Repositories** (data access).

### 2.3 Service Responsibilities

| Service | Technology | Primary Responsibility | Dependencies |
| :--- | :--- | :--- | :--- |
| **API Gateway** | OpenResty (Lua) | Routing, JWT Auth, Rate Limiting, SSL | Auth/User/Chat Services, Redis |
| **Auth Service** | Go | Google OAuth, JWT Issuance, Session Mgt | PostgreSQL, Redis, Google API |
| **User Service** | Go | Profile Mgt, User Search (ILIKE) | PostgreSQL |
| **Chat Service** | Node.js | WebSockets, Message Persist, Event Publish | MongoDB, RabbitMQ, Redis |
| **Dashboard** | Python | Analytics, Event Consumption, Metrics | RabbitMQ, Redis |

---

## SECTION 3 — API GATEWAY (Deep Dive)

### 3.1 Why OpenResty instead of Kong
While Kong is a popular enterprise gateway, we chose **OpenResty** for Phase 2 to minimize overhead and maximize customization.
*   **Control:** OpenResty allows us to write logic in Lua directly within the NGINX lifecycle without the "plugin bloat" of Kong.
*   **Performance:** LuaJIT provides near-C performance for auth checks.
*   **Simplicity:** Our requirements (JWT check, custom rate limit, header injection) were easily met with ~100 lines of Lua, avoiding the database dependency (Postgres/Cassandra) required by Kong.

### 3.2 JWT Authentication Flow
1.  **Request Arrival:** Client sends request to `https://localhost/api/...` with `Authorization: Bearer <token>`.
2.  **Extraction:** Lua script `jwt_auth.lua` extracts the token.
3.  **Signature Verification:** Verified using the `RS256` public key.
4.  **Expiry Check:** Validates the `exp` claim against current server time.
5.  **Blacklist Check:** Token hash is checked in Redis to ensure it wasn't revoked (logout).
6.  **Injection:** If valid, gateway injects `X-User-Id`, `X-User-Role`, and `X-User-Email` headers.
7.  **Proxy:** Request is sent to the target microservice.
8.  **Trust:** Microservices trust these headers as they are only reachable via the gateway.

### 3.3 Rate Limiting Algorithm
We use the **Token Bucket** algorithm via NGINX's `limit_req` module.
*   **Key:** Per-token (`$http_authorization`). This ensures that one user cannot starve another, even if they share a public IP.
*   **Rate:** 100 requests per minute (r/m).
*   **Burst:** `burst=20 nodelay` allows for short spikes in traffic (e.g., loading a complex UI) without 503 errors, but rejects sustained over-limit traffic with a **429 Too Many Requests**.

### 3.4 Load Balancing
Currently, the system runs single instances, but the `upstream` blocks are configured for scale:
*   **Algorithm:** `least_conn` is used to send requests to the service with the fewest active connections, which is ideal for requests with varying processing times.
*   **WebSockets:** For the Chat Service, `ip_hash` is recommended in multi-instance scenarios to ensure a user stays connected to the same WebSocket server.

### 3.5 WebSocket Proxying
The Gateway handles the `Upgrade` header required for WebSockets.
*   It routes `ws://localhost/ws` to the Chat Service.
*   It ensures `proxy_http_version 1.1` and `proxy_set_header Connection "upgrade"` are set, allowing the bidirectional TCP stream to persist.

---

## SECTION 4 — SERVICE DEEP DIVES

### 4.1 Auth Service (Go)
*   **Flow:** Handles `GET /auth/google/login` to redirect to Google and `GET /auth/google/callback` to process the return.
*   **JWT:** Issues **RS256** tokens. Asymmetric encryption allows the Gateway to verify tokens with a public key without ever having access to the private signing key.
*   **Session Store:** Redis stores active session data for instant revocation.

### 4.2 User Service (Go)
*   **RBAC:** Implements Role-Based Access Control. Admin endpoints check for `X-User-Role: admin`.
*   **Search:** Implements `ILIKE` search for user discovery, optimized with PostgreSQL indexes.
*   **Profile:** Provides endpoints for users to retrieve and update their own metadata (name, avatarUrl).

### 4.3 Chat Service (Node.js)
*   **WebSocket Engine:** Uses the `ws` library for lightweight communication.
*   **Rooms:** Messages are grouped by `roomId`. The service broadcasts messages to all connected clients in a room via an in-memory map.
*   **Persistence:** Every message is saved to MongoDB before being broadcasted.
*   **Broker:** Publishes `message.created` events to RabbitMQ for the Dashboard to consume.

### 4.4 Dashboard Service (Python)
*   **Event Pipeline:** A background thread consumes RabbitMQ events.
*   **Deduplication:** Uses Redis to store hashes of processed events, ensuring that RabbitMQ retries don't result in double-counting metrics.
*   **Circuit Breaker:** Implements a state-machine based breaker to stop calls to failing dependencies (like an external health check service).

---

## SECTION 5 — DATA ARCHITECTURE

### 5.1 Database-per-Service
We strictly follow the **Database-per-Service** pattern to prevent tight coupling.
*   No service can query another service's database.
*   This allows us to choose different scaling strategies for each DB (e.g., sharding MongoDB while keeping Postgres in a primary-replica setup).

### 5.2 PostgreSQL (Auth + User)
*   **Schema:** Relational schema with UUIDs for primary keys to ensure shard-compatibility.
*   **Consistency:** Critical for user identity and roles.

### 5.3 MongoDB (Chat)
*   **Schema:** JSON-like documents.
*   **Performance:** Optimized for writes. Each message is a document with a `roomId` index.

### 5.4 Redis (Cache + Sessions)
*   **Usage:** Shared across services for session validation (Gateway), blacklist management (Auth), and real-time counter storage (Dashboard).

---

## SECTION 6 — ASYNC COMMUNICATION

### 6.1 Why RabbitMQ
RabbitMQ provides **durability** and **routing flexibility**. It decouples the Chat Service (producer) from the Dashboard Service (consumer). If the Dashboard is down, RabbitMQ buffers the events until it returns.

### 6.2 Message Flow
`Chat Service` -> `[Exchange: chat_events]` -> `[Queue: dashboard_queue]` -> `Dashboard Service`

---

## SECTION 7 — OBSERVABILITY

### 7.1 Metrics Pipeline
*   **Prometheus:** Pulls metrics from `/metrics` endpoints of all services every 15 seconds.
*   **Grafana:** Provides a centralized dashboard for visualizing latency, request rates, and system resource usage.

### 7.2 Alerting Rules
The system includes pre-configured alerts for:
*   **ServiceDown:** Immediate alert if any container stops.
*   **HighErrorRate:** Alert if 5xx responses exceed 5% of traffic.
*   **ConsumerLag:** Alert if RabbitMQ queues grow beyond 1000 messages, indicating the Dashboard is falling behind.

---

## SECTION 8 — SECURITY ARCHITECTURE

### 8.1 Authentication Flow
The system utilizes Google OAuth 2.0 for user authentication, eliminating the need to store sensitive passwords. 
*   **Asymmetric Signing (RS256):** The Auth service uses a 2048-bit RSA private key to sign JWTs. The API Gateway uses only the public key for verification. This prevents the public-facing gateway from being a point of compromise for the signing key.
*   **Blacklisting:** On logout, the token hash is added to Redis with a TTL matching the token's expiry. The gateway rejects any blacklisted token.

### 8.2 Authorization
Role-Based Access Control (RBAC) is enforced at the service level.
*   **Roles:** `user` and `admin`.
*   **Enforcement:** The `User Service` checks the `X-User-Role` header injected by the gateway. Admin-only endpoints (like `DELETE /users/:id`) return `403 Forbidden` if the role is insufficient.

### 8.3 Network Security
*   **Encapsulation:** All microservices run on a private Docker bridge network (`infrastructure_app-network`).
*   **Single Entry Point:** Only the API Gateway exposes ports to the host machine. Direct access to databases or internal services from the outside is impossible.

### 8.4 Known Limitations
*   **HTTPS:** In the current local development environment, SSL is self-signed. Production would require Let's Encrypt certificates.
*   **State Parameter:** The OAuth state parameter is currently static; in production, this should be a randomized nonce to prevent CSRF.

---

## SECTION 9 — DEPLOYMENT ARCHITECTURE

### 9.1 Docker Compose Setup
The platform is orchestrated using Docker Compose, managing 15 distinct containers. 
*   **Networks:** All containers share a single bridge network for DNS resolution.
*   **Volumes:** Named volumes (e.g., `postgres-data`, `mongo-data`) ensure that data persists across container restarts.
*   **Health Checks:** Every service defines a health check. Upstream services (like the Gateway) use `depends_on` with `service_healthy` conditions to ensure they only start once their dependencies are fully operational.

### 9.2 Multi-Stage Builds (Go)
To keep production images small and secure, Go services use multi-stage Dockerfiles.
*   **Stage 1:** Compiles the binary using `golang:alpine`.
*   **Stage 2:** Copies only the binary into a minimal `alpine` image (~20MB), reducing the attack surface.

---

## SECTION 10 — ARCHITECTURE DECISIONS RECORD SUMMARY

| ADR | Title | Decision |
| :--- | :--- | :--- |
| **ADR-001** | Microservices Architecture | Adopt microservices for independent scalability and fault isolation. |
| **ADR-002** | Database per Service | Each service owns its data to prevent tight coupling. |
| **ADR-007** | Language Choices | Use Go (Performant/Type-safe), Node.js (IO-bound Chat), Python (Analytics). |
| **ADR-008** | API Gateway | OpenResty chosen for Lua-based customization and high throughput. |
| **ADR-011** | Resilience Patterns | Implement Circuit Breakers and Exponential Backoff for inter-service reliability. |

---

## SECTION 11 — HOW TO RUN THE PROJECT

### 11.1 Prerequisites
*   Docker & Docker Compose installed.
*   OpenSSL for key generation.

### 11.2 Setup Steps
1.  **Generate Keys:**
    ```bash
    mkdir -p keys
    openssl genrsa -out keys/private.pem 2048
    openssl rsa -in keys/private.pem -pubout -out keys/public.pem
    ```
2.  **Launch:**
    ```bash
    cd infrastructure
    docker compose up -d --build
    ```
3.  **Verify:** Run `docker compose ps` and ensure all services show `healthy`.

### 11.3 API Examples
*   **Login:** `GET http://localhost:8080/auth/google/login`
*   **Get Profile:** `GET http://localhost:8080/api/users/me` (Header: `Authorization: Bearer <token>`)
*   **Send Message:** `POST http://localhost:8080/rooms/<roomId>/messages` (Body: `{"content": "..."}`)

---

## SECTION 12 — DEMO SCENARIOS

1.  **Real-Time Broadcast:** Open two browser tabs on the chat room. Send a message in one; observe it appear instantly in the other via WebSockets.
2.  **Resilience (Broker):** Stop the Dashboard Service. Send 5 messages. Start the Dashboard Service. Observe that all 5 messages are processed eventually via RabbitMQ.
3.  **Rate Limiting:** Use a script to send 200 requests in 5 seconds. Observe the Gateway returning `429 Too Many Requests` after the burst limit is reached.

---

## SECTION 13 — KNOWN ISSUES AND FUTURE WORK

*   **Distributed WebSockets:** Currently, if the Chat Service is scaled horizontally, WebSockets in one instance cannot talk to those in another. **Future Work:** Implement Redis Pub/Sub to sync messages across Chat instances.
*   **Tracing:** Lack of distributed tracing (e.g., Jaeger) makes debugging multi-service hops difficult. **Future Work:** Integrate OpenTelemetry.

---

## GLOSSARY

*   **JWT:** JSON Web Token — a compact, URL-safe means of representing claims between two parties.
*   **RS256:** RSA Signature with SHA-256 — an asymmetric algorithm for signing tokens.
*   **OpenResty:** A dynamic web platform based on NGINX and LuaJIT.
*   **RabbitMQ:** An open-source message broker that implements AMQP.
*   **Circuit Breaker:** A design pattern used to detect failures and encapsulate logic of preventing a failure from constantly recurring.
*   **SLI/SLO:** Service Level Indicator (metric) and Service Level Objective (target).
*   **Polyglot Persistence:** Using different data storage technologies to handle different data storage needs.

