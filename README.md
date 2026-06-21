# Tailyze — Tailscale Network Monitor

Web application for comprehensive monitoring of **Tailscale** private networks: real-time traffic metrics, distributed log aggregation, push alerts, and Zero Trust authentication.

## Services

| Service | Technology | Description |
|---|---|---|
| `backend` | FastAPI (Python) | REST API, JWT authentication, background tasks |
| `frontend` | React + TypeScript + Vite | Web interface |
| `timescaledb` | PostgreSQL + TimescaleDB | Log and configuration storage |
| `influxdb` | InfluxDB 2.7 | Time series for network metrics |
| `grafana` | Grafana 10 | Pre-configured metric dashboards |
| `vector` | Vector 0.34 | Server-side log aggregator |
| `nginx` | Nginx | Reverse proxy (single entry point) |
| `ntfy` | ntfy | Push notification server |

---

## Prerequisites

- Docker and Docker Compose
- A node on an active Tailscale network
- A Tailscale **API Client** with scopes `devices:read` and `users:read` ([create here](https://login.tailscale.com/admin/settings/oauth))

---

## Initial Setup

### 1. Copy and fill in the environment variables file

```bash
cp .env.example .env
```

Edit `.env` with the actual values:

| Variable | Description | Example |
|---|---|---|
| `HOST_IP` | IP of the Tailscale node where the server runs | `100.x.x.x` |
| `INFLUX_TOKEN` | InfluxDB admin token | long random string |
| `INFLUXDB_ADMIN_PASSWORD` | InfluxDB admin password | — |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` | TimescaleDB credentials | — |
| `GRAFANA_ADMIN_PASSWORD` | Grafana admin password | — |
| `TAILSCALE_CLIENT_ID` | Tailscale API Client ID | — |
| `TAILSCALE_CLIENT_SECRET` | API Client secret | — |
| `JWT_SECRET_KEY` | JWT signing key | `openssl rand -hex 32` |
| `VITE_API_BASE_URL` | API base URL for the frontend | `http://100.x.x.x` |
| `FRONTEND_URL` | Public frontend URL | `http://100.x.x.x` |
| `CORS_ORIGINS` | Allowed CORS origins (comma-separated) | `http://100.x.x.x` |

The remaining variables have valid default values for local development.

### 2. Enable metrics on client nodes

Each Tailscale node you want to monitor must expose its Prometheus endpoint:

```bash
tailscale set --webclient
# or on newer versions:
tailscale metrics debug --listen 0.0.0.0:5252
```

---

## Deployment

```bash
docker compose up -d --build
```

The first startup takes a few seconds while TimescaleDB and InfluxDB initialize their volumes.

### Access URLs

| Service | URL | Credentials |
|---|---|---|
| **App** | `http://<HOST_IP>/` | Automatic SSO via Tailscale |
| **API Docs** | `http://<HOST_IP>/docs` | JWT token (see below) |
| **Grafana** | `http://<HOST_IP>/grafana/` | admin / `GRAFANA_ADMIN_PASSWORD` |
| **ntfy** | `http://<HOST_IP>:2586` | No auth by default |

### Get a token for the API (Swagger)

```bash
curl -X GET "http://<HOST_IP>/api/auth/login"
# Copy the token from the redirect → /docs → 🔒 Authorize
```

---

## Configuring Vector Clients (logs)

From the web interface, go to **Settings → Vector Client** and download the generated configuration for your operating system. The backend validates that the node belongs to the Tailnet before delivering the template.

To install it as a systemd service on Linux:

```bash
# Download and install Vector
curl -1sLf 'https://repositories.timber.io/public/vector/cfg/setup/bash.deb.sh' | bash
apt-get install vector

# Get the configuration script from the app (Settings → Vector Client)
# and run it as root
```

---

## Repository Structure

```
monitor-tailscale/
├── .env.example              # Environment variables template
├── docker-compose.yml        # All services definition
├── nginx.conf                # Reverse proxy configuration
│
├── backend/                  # FastAPI API — see backend/README.md
├── frontend/                 # React+Vite interface
│
├── grafana/
│   ├── dashboards/           # Pre-configured JSON dashboards
│   └── datasources/          # InfluxDB datasource
│
├── timescaledb/
│   └── config/script_init.sql  # Initial database schema
│
├── vector/
│   └── config/config_server.yml  # Server-side Vector configuration
│
└── docs/                     # Additional documentation
```

---

## Stop and Clean Up

```bash
# Stop services while keeping data
docker compose down

# Stop and delete volumes (deletes metrics and logs)
docker compose down -v
```
