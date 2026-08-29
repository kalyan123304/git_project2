# NEXUSDIST – REST & Internal RPC API Specifications

This document catalogs the REST API specifications for the **API Gateway** and upstream microservices in the NEXUSDIST mesh.

---

## 1. API Gateway Endpoints (`http://localhost:4000`)

### 1.1 Health & Diagnostics
- **`GET /healthz`**
  - **Description**: Basic liveness probe checking process availability.
  - **Response `200 OK`**:
    ```json
    {
      "status": "healthy",
      "timestamp": "2026-08-29T09:30:00.000Z",
      "uptime": 128.4
    }
    ```

- **`GET /readyz`**
  - **Description**: Readiness probe verifying upstream mesh connectivity and storage engine readiness.
  - **Response `200 OK`**:
    ```json
    {
      "status": "ready",
      "services": {
        "auth": "up",
        "user": "up",
        "task": "up",
        "analytics": "up"
      }
    }
    ```

- **`GET /metrics`**
  - **Description**: Prometheus-formatted telemetry metrics exporter.
  - **Response `200 OK` (text/plain)**:
    ```
    # HELP nexusdist_http_requests_total Total number of HTTP requests
    # TYPE nexusdist_http_requests_total counter
    nexusdist_http_requests_total{method="GET",status="200"} 4210
    ```

---

## 2. Microservices Directory

| Service | Port | Base Path | Core Responsibilities |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `4000` | `/api/v1` | Reverse proxy, dynamic rate limiting, token validation |
| **Auth Service** | `3001` | `/api/v1/auth` | JWT issuance, OAuth2 token rotation, SPIFFE identity |
| **User Service** | `3002` | `/api/v1/users` | User profile registry, RBAC roles, tenant isolation |
| **Task Service** | `3003` | `/api/v1/tasks` | Distributed job scheduler, DAG workflow execution |
| **Notification Service** | `3004` | `/api/v1/notifications`| Webhooks, pub/sub AMQP event dispatch |
| **Analytics Service** | `3005` | `/api/v1/analytics`| Stream interval joins, CEP sliding windows, OLAP queries |
| **Monitoring Service** | `3006` | `/api/v1/monitoring`| Distributed tracing spans, chaos injection triggers |

---

## 3. Authentication & Authorization

All protected endpoints require a Bearer token in the `Authorization` header:

```http
Authorization: Bearer <JWT_TOKEN>
```

When interacting with the distributed mesh directly, services present their **X.509 SVID** certificates for mutual TLS (mTLS) verification.
