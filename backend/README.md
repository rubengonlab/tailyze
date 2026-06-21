# Backend — FastAPI

Asynchronous REST API that centralizes Tailscale network monitoring: metric collection, log aggregation, push alert system, and Zero Trust authentication.

> For deployment instructions, environment variable configuration, and startup, see the [root README](../README.md).

---

## Technologies

| Library | Version | Use |
|---|---|---|
| FastAPI | 0.120 | Asynchronous web framework |
| SQLAlchemy | 2.0 | Async ORM (TimescaleDB/PostgreSQL) |
| Pydantic v2 | 2.12 | Validation and serialization |
| httpx | 0.28 | Async HTTP client |
| python-jose | 3.5 | JWT tokens (HS256) |
| influxdb-client | 1.49 | InfluxDB metric writing |
| uvicorn | 0.38 | ASGI server |

---

## Directory Structure

```
backend/
├── Dockerfile
├── requirements.txt
└── app/
    ├── main.py                        # Entry point: FastAPI, lifespan and router registration
    │
    ├── core/                          # Cross-cutting infrastructure
    │   ├── database.py                # SQLAlchemy engine, async session, declarative Base
    │   ├── logger.py                  # Global logging configuration
    │   └── security.py               # JWT token generation (access + refresh)
    │
    ├── api/                           # HTTP layer: FastAPI routers
    │   ├── deps.py                    # Reusable dependencies (get_current_user, require_owner)
    │   ├── exception_handler.py       # Global uncaught exception handler
    │   ├── auth.py                    # /api/auth  — Zero Trust login, Google OAuth, refresh, logout
    │   ├── devices.py                 # /api/devices — node list and health warnings
    │   ├── logs.py                    # /api/logs   — ingestion, pagination and log export
    │   ├── alerts.py                  # /api/devices/{id}/alerts — per-node alert configuration
    │   ├── config.py                  # /api/config — admin URL, Vector config generator
    │   ├── tailscale.py               # /api/integrations/tailscale — Tailnet users
    │   └── users.py                   # /api/users  — whitelist management
    │
    ├── models/                        # SQLAlchemy ORM models (PostgreSQL tables)
    │   ├── users.py                   # AllowedUser — access whitelist
    │   ├── logs.py                    # LogTailscale + insert_logs (bulk raw SQL)
    │   ├── alerts.py                  # NodeAlertConfig + NodeAlertState
    │   └── metrics.py                 # MetricInfluxWritter — InfluxDB write client
    │
    ├── schemas/                       # Pydantic schemas (validation + serialization)
    │   ├── config.py                  # Settings — environment variables (pydantic-settings)
    │   ├── devices.py                 # Device, DeviceExtended, HealthWarningItem…
    │   ├── logs.py                    # LogItem, LogFilterParams, PaginatedLogResponse…
    │   ├── alerts.py                  # NodeAlertConfigUpdate, NodeAlertConfigResponse
    │   ├── users.py                   # UserCreate, UserResponse
    │   └── tailscale.py               # TailnetUsersResponse, TailnetUserItem
    │
    └── services/                      # Business logic and background tasks
        ├── tailscale/
        │   └── tailscale_service.py   # Cached OAuth2 token, Tailscale API queries
        ├── metrics/
        │   ├── metrics_service.py     # Tasks: node discovery and metric collection
        │   ├── metrics_collector.py   # MetricsCollector class: scraping → parsing → InfluxDB
        │   └── utils_metrics.py       # fetch_metrics, parse_metrics (Prometheus), health warnings
        ├── logs/
        │   ├── logs_service.py        # Persistence, pagination, CSV/NDJSON export, Vector config
        │   └── vector_templates/      # Vector configuration templates per OS
        │       ├── linux.yaml
        │       ├── macos.toml
        │       ├── windows.toml
        │       └── script-linux.sh
        ├── alerts/
        │   └── alerts_service.py      # Alert engine with edge-triggering and ntfy delivery
        └── users/
            └── users_service.py       # Owner bootstrap on application startup
```

---

## Application Lifecycle

`main.py` uses FastAPI's `lifespan` hook to manage background tasks:

```
Startup
  ├── Create global HTTP client (httpx.AsyncClient)
  ├── Owner bootstrap (queries Tailscale and creates row in allowed_users if not exists)
  └── Launch three async tasks:
        ├── discover_nodes   — updates the list of active nodes every 60 s
        ├── collect_metrics  — Prometheus scraping and writes to InfluxDB every 10 s
        └── check_alerts     — evaluates thresholds and sends ntfy notifications every 60 s

Shutdown
  ├── Close HTTP client
  └── Cancel all tasks and wait for clean termination
```

---

## Zero Trust Authentication

The backend handles no passwords. It identifies each user by their Tailscale node IP (`100.x.x.x` / `fd7a:...`), queries the Tailscale API to get the associated email, and verifies that email is in the `allowed_users` table. If everything is valid, it issues two tokens:

- **Access token** — JWT signed with HS256, configurable duration (default 15 min).
- **Refresh token** — JWT in HttpOnly cookie, configurable duration (default 1 day). Allows transparent access token renewal without re-authentication.

Optionally, **Google OAuth2** can be enabled as an additional layer: the Google email must match the Tailscale email of the same IP.

**Roles:**

| Role | Permissions |
|---|---|
| `owner` | Manages the user whitelist, full access |
| `viewer` | Read-only; accesses the full interface without being able to modify configuration |

---

## Metric Collection

Two async tasks run continuously in parallel:

**Discovery** (`discover_nodes`, every 60 s): queries the Tailscale API and filters nodes connected to the control plane with desktop OS (Linux, Windows, macOS). Extracts the Tailscale IPv4 (`100.x.x.x`) from each.

**Collection** (`MetricsCollector`, every 10 s): scrapes the `http://<ip>:5252/metrics` endpoint of each active node, parses the Prometheus text and writes to InfluxDB.

Metrics stored per node and path type (`derp`, `direct_ipv4`, `direct_ipv6`, `peer_relay_*`):

| Measurement | Description |
|---|---|
| `inbound_bytes` | Bytes received |
| `outbound_bytes` | Bytes sent |
| `inbound_packets` | Packets received |
| `outbound_packets` | Packets sent |
| `dropped_packets` | Dropped packets (by reason: `error`, `multicast`, `unknown_protocol`) |

---

## Log Management

Vector clients send Tailscale logs to the `POST /api/logs` endpoint. The backend validates them with Pydantic, transforms and persists them in TimescaleDB using bulk raw SQL.

`GET /api/logs` offers pagination and filters by node, free text, syslog priority (0–7) and date range. `GET /api/logs/download` exports the result as a stream in **CSV** or **NDJSON**.

Clients get their validated Vector configuration from `GET /api/config/vector/file` (verifies that the node belongs to the Tailnet before delivering the template).

---

## Alert System

`check_alerts_task` runs every 60 s with **edge-triggering**: only notifies on the "normal → problem" transition, without spam if the state persists. When resolved, the flag resets silently.

| Condition | ntfy Priority |
|---|---|
| Node offline | 5 — urgent |
| Key expiring soon | 4 — high |
| High DERP latency | 3 — normal |
| Update available | 2 — low |

State is persisted in two PostgreSQL tables:

| Table | Content |
|---|---|
| `node_alert_configs` | Thresholds, ntfy topic, which alerts are active per node |
| `node_alert_states` | Current flag per alert type (prevents repeated notifications) |
