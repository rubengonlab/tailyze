-- Enable UUID extension for generating IDs
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- Enable TimescaleDB extension
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- Create the Tailscale logs table
CREATE TABLE logs_tailscale (
    log_id       UUID NOT NULL DEFAULT uuid_generate_v4(), -- Sets the default value here
    timestamp    TIMESTAMPTZ NOT NULL,
    node_id      TEXT NOT NULL,
    user_id      TEXT,
    process      TEXT,
    priority     INTEGER,
    message_info TEXT,
    PRIMARY KEY (log_id, timestamp)
);

-- Convert to hypertable, using 'timestamp' as the time column
SELECT create_hypertable('logs_tailscale', 'timestamp');

-- Create additional indexes to optimize queries by node and priority
CREATE INDEX idx_logs_node_time
ON logs_tailscale (node_id, timestamp DESC);

CREATE INDEX idx_logs_priority_time
ON logs_tailscale (priority, timestamp DESC);

-- LOG RETENTION POLICY
SELECT add_retention_policy('logs_tailscale', INTERVAL '30 days');

\echo 'logs_tailscale schema, hypertable and retention policy created successfully.'

-- Table for the whitelist of users allowed in the app
CREATE TABLE allowed_users (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,           -- Email must be unique
    role TEXT NOT NULL DEFAULT 'viewer',  -- 'admin', owner, 'viewer'...
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookups during login
CREATE INDEX idx_users_email ON allowed_users(email);

\echo 'allowed_users table created successfully.'

-- Alert configuration table (one row per node)
CREATE TABLE node_alert_configs (
    id                   SERIAL PRIMARY KEY,
    node_id              TEXT        NOT NULL UNIQUE,
    is_enabled           BOOLEAN     NOT NULL DEFAULT FALSE,
    ntfy_topic           TEXT,                               -- Required when is_enabled = TRUE
    latency_threshold_ms INTEGER     NOT NULL DEFAULT 150,
    key_expiry_days      INTEGER     NOT NULL DEFAULT 15,
    notify_offline       BOOLEAN     NOT NULL DEFAULT TRUE,
    notify_updates       BOOLEAN     NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_alert_configs_node_id ON node_alert_configs(node_id);

-- Alert state table (anti-spam: only notifies on FALSE → TRUE transition)
CREATE TABLE node_alert_states (
    id                   SERIAL PRIMARY KEY,
    node_id              TEXT        NOT NULL UNIQUE
                             REFERENCES node_alert_configs(node_id) ON DELETE CASCADE,
    is_currently_offline BOOLEAN     NOT NULL DEFAULT FALSE,
    is_latency_high      BOOLEAN     NOT NULL DEFAULT FALSE,
    is_key_expiring      BOOLEAN     NOT NULL DEFAULT FALSE,
    has_update_available BOOLEAN     NOT NULL DEFAULT FALSE,
    last_checked_at      TIMESTAMPTZ
);

CREATE INDEX idx_alert_states_node_id ON node_alert_states(node_id);

\echo 'node_alert_configs and node_alert_states tables created successfully.'